import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/db";
import { createSession } from "@/lib/auth";
import { decryptSecret } from "@/lib/crypto";
import { verifyTotp } from "@/lib/totp";
import { rateLimit, clientIp } from "@/lib/ratelimit";
import { User, Organization, AuditLog } from "@/models";
let dummy: string | undefined;
export async function POST(req: Request) {
  const ip = clientIp(req);
  if (!(await rateLimit(`login:ip:${ip}`, 30, 900))) return NextResponse.json({ error: "Too many attempts. Try again later." }, { status: 429 });
  const p = z.object({ email: z.string().email(), password: z.string().min(1), code: z.string().optional() }).safeParse(await req.json());
  if (!p.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  const email = p.data.email.toLowerCase();
  if (!(await rateLimit(`login:acct:${email}`, 8, 900))) return NextResponse.json({ error: "Too many attempts. Try again later." }, { status: 429 });
  try {
    await db();
  } catch (err) {
    console.error("Database connection failed in /api/auth/login:", err);
    return NextResponse.json({ error: "Database connection failed. Please try again later." }, { status: 503 });
  }
  const u: any = await User.findOne({ email }).select("+passwordHash");
  dummy ||= bcrypt.hashSync("servervault-dummy", 12);
  const ok = await bcrypt.compare(p.data.password, u?.passwordHash || dummy); // constant work whether or not the user exists
  if (!u || !ok) return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
  if (u.twoFactor?.enabled) {
    if (!p.data.code) return NextResponse.json({ needs2fa: true });
    const step = verifyTotp(decryptSecret(u.twoFactor.secret).secret, p.data.code.trim());
    if (step === null || step <= (u.twoFactor.lastStep || 0)) return NextResponse.json({ error: "Invalid verification code", needs2fa: true }, { status: 401 });
    await User.updateOne({ _id: u._id }, { "twoFactor.lastStep": step });
  }
  const org: any = await Organization.findOne({ "members.user": u._id });
  if (!org) return NextResponse.json({ error: "No organization" }, { status: 403 });
  const role = org.members.find((m: any) => String(m.user) === String(u._id)).role;
  await AuditLog.create({ org: org._id, user: u._id, action: "auth.login", ip });
  await createSession({ uid: String(u._id), org: String(org._id), role, v: u.sessionVersion || 0 });
  return NextResponse.json({ ok: true });
}
