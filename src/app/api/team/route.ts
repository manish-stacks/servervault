import { NextResponse } from "next/server";
import { auth } from "@/lib/api";
import { Organization } from "@/models";
export async function GET() {
  const a = await auth("admin"); if ("err" in a) return a.err;
  const o: any = await Organization.findById(a.s.org).populate("members.user", "email name twoFactor.enabled").lean();
  return NextResponse.json(o.members.map((m: any) => ({ id: String(m.user._id), email: m.user.email, name: m.user.name, role: m.role, twoFactor: !!m.user.twoFactor?.enabled })));
}
