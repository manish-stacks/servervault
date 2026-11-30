import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { auth, audit, bad } from "@/lib/api";
import { createSession } from "@/lib/auth";
import { rateLimit } from "@/lib/ratelimit";
import { User } from "@/models";
export async function POST(req: Request) {
  const a = await auth(); if ("err" in a) return a.err;
  if (!(await rateLimit(`pw:${a.s.uid}`, 5, 900))) return bad("Too many attempts", 429);
  const p = z.object({ current: z.string(), next: z.string().min(10).max(200) }).safeParse(await req.json()); if (!p.success) return bad(p.error.issues[0].message);
  const u: any = await User.findById(a.s.uid).select("+passwordHash sessionVersion");
  if (!(await bcrypt.compare(p.data.current, u.passwordHash))) return bad("Current password is incorrect", 401);
  u.passwordHash = await bcrypt.hash(p.data.next, 12); u.sessionVersion = (u.sessionVersion || 0) + 1; await u.save(); // signs out every other session
  await createSession({ uid: a.s.uid, org: a.s.org, role: a.s.role, v: u.sessionVersion }); await audit(a.s, "security.password_change");
  return NextResponse.json({ ok: true });
}
