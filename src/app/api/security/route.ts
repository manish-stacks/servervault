import { NextResponse } from "next/server";
import { auth } from "@/lib/api";
import { User } from "@/models";
export async function GET() {
  const a = await auth(); if ("err" in a) return a.err;
  const u: any = await User.findById(a.s.uid).select("email twoFactor.enabled").lean();
  return NextResponse.json({ email: u.email, role: a.s.role, twoFactor: !!u.twoFactor?.enabled });
}
