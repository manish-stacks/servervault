import { NextResponse } from "next/server";
import { createHash, randomBytes } from "crypto";
import { z } from "zod";
import { auth, audit, bad } from "@/lib/api";
import { rank } from "@/lib/auth";
import { notify } from "@/lib/notify";
import { Invitation, User } from "@/models";
export async function GET() {
  const a = await auth("admin"); if ("err" in a) return a.err;
  return NextResponse.json(await Invitation.find({ org: a.s.org }).select("email role expiresAt").lean());
}
export async function POST(req: Request) {
  const a = await auth("admin"); if ("err" in a) return a.err;
  const p = z.object({ email: z.string().email(), role: z.enum(["admin", "operator", "viewer"]) }).safeParse(await req.json()); if (!p.success) return bad(p.error.issues[0].message);
  if (rank(p.data.role) >= rank(a.s.role)) return bad("You can only invite roles below your own", 403);
  const email = p.data.email.toLowerCase(); if (await User.exists({ email })) return bad("This email already has an account", 409);
  const token = randomBytes(24).toString("base64url");
  await Invitation.deleteMany({ org: a.s.org, email });
  await Invitation.create({ org: a.s.org, email, role: p.data.role, tokenHash: createHash("sha256").update(token).digest("hex"), invitedBy: a.s.uid, expiresAt: new Date(Date.now() + 7 * 864e5) });
  await audit(a.s, "team.invite", `${email}:${p.data.role}`);
  const proto = req.headers.get("x-forwarded-proto") || "http", host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  return NextResponse.json({ link: `${proto}://${host}/login?invite=${token}` });
}
export async function DELETE(req: Request) {
  const a = await auth("admin"); if ("err" in a) return a.err;
  await Invitation.deleteOne({ _id: new URL(req.url).searchParams.get("id"), org: a.s.org }); return NextResponse.json({ ok: true });
}
