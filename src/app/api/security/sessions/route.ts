import { NextResponse } from "next/server";
import { auth, audit } from "@/lib/api";
import { createSession } from "@/lib/auth";
import { User } from "@/models";
export async function POST() {
  const a = await auth("viewer"); if ("err" in a) return a.err;
  const u: any = await User.findByIdAndUpdate(a.s.uid, { $inc: { sessionVersion: 1 } }, { new: true }).select("sessionVersion");
  await createSession({ uid: a.s.uid, org: a.s.org, role: a.s.role, v: u.sessionVersion }); await audit(a.s, "security.signout_others");
  return NextResponse.json({ ok: true });
}
