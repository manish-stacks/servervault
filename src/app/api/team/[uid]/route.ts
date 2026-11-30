import { NextResponse } from "next/server";
import { auth, audit, bad } from "@/lib/api";
import { rank } from "@/lib/auth";
import { Organization, User } from "@/models";
type Ctx = { params: Promise<{ uid: string }> };
async function target(uid: string, org: string, me: any) {
  const o: any = await Organization.findById(org), m = o.members.find((x: any) => String(x.user) === uid);
  if (!m) return { err: bad("Member not found", 404) };
  if (uid === me.uid) return { err: bad("You cannot change your own membership", 403) };
  if (m.role === "owner" || rank(m.role) >= rank(me.role)) return { err: bad("You can only manage members below your own role", 403) };
  return { o, m };
}
export async function PATCH(req: Request, { params }: Ctx) {
  const a = await auth("admin"); if ("err" in a) return a.err;
  const uid = (await params).uid, b = await req.json(), t = await target(uid, a.s.org, a.s); if ("err" in t) return t.err;
  if (b.action === "reset2fa") { await User.updateOne({ _id: uid }, { "twoFactor.enabled": false, $unset: { "twoFactor.secret": 1, "twoFactor.pending": 1 }, $inc: { sessionVersion: 1 } }); await audit(a.s, "team.reset2fa", uid); return NextResponse.json({ ok: true }); }
  if (!["admin", "operator", "viewer"].includes(b.role) || rank(b.role) >= rank(a.s.role)) return bad("Invalid role", 400);
  t.m.role = b.role; await t.o.save(); await audit(a.s, "team.role", `${uid}:${b.role}`); return NextResponse.json({ ok: true });
}
export async function DELETE(_: Request, { params }: Ctx) {
  const a = await auth("admin"); if ("err" in a) return a.err;
  const uid = (await params).uid, t = await target(uid, a.s.org, a.s); if ("err" in t) return t.err;
  t.o.members = t.o.members.filter((x: any) => String(x.user) !== uid); await t.o.save(); await audit(a.s, "team.remove", uid);
  return NextResponse.json({ ok: true });
}
