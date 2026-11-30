import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { createHash } from "crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { createSession } from "@/lib/auth";
import { rateLimit, clientIp } from "@/lib/ratelimit";
import { User, Organization, Invitation, AuditLog } from "@/models";
const S = z.object({ name: z.string().min(2).max(80), email: z.string().email(), password: z.string().min(10).max(200), org: z.string().min(2).max(80).optional(), invite: z.string().optional() });
export async function POST(req: Request) {
  if (!(await rateLimit(`register:${clientIp(req)}`, 10, 3600))) return NextResponse.json({ error: "Too many attempts" }, { status: 429 });
  const p = S.safeParse(await req.json());
  if (!p.success) return NextResponse.json({ error: p.error.issues[0].message }, { status: 400 });
  const d = p.data, email = d.email.toLowerCase(); await db();
  let inv: any = null;
  if (d.invite) {
    inv = await Invitation.findOne({ tokenHash: createHash("sha256").update(d.invite).digest("hex"), expiresAt: { $gt: new Date() } });
    if (!inv || inv.email !== email) return NextResponse.json({ error: "Invitation is invalid, expired or for a different email" }, { status: 400 });
  } else if (!d.org) return NextResponse.json({ error: "Organization name required" }, { status: 400 });
  if (await User.exists({ email })) return NextResponse.json({ error: "Email already registered" }, { status: 409 });
  const user = await User.create({ name: d.name, email, passwordHash: await bcrypt.hash(d.password, 12) });
  let org: any, role = "owner";
  if (inv) { org = await Organization.findByIdAndUpdate(inv.org, { $push: { members: { user: user._id, role: inv.role } } }, { new: true }); role = inv.role; await inv.deleteOne(); }
  else org = await Organization.create({ name: d.org, owner: user._id, members: [{ user: user._id, role: "owner" }] });
  await AuditLog.create({ org: org._id, user: user._id, action: inv ? "auth.register_invited" : "auth.register" });
  await createSession({ uid: String(user._id), org: String(org._id), role, v: 0 });
  return NextResponse.json({ ok: true });
}
