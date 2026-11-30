import { NextResponse } from "next/server";
import { auth } from "@/lib/api";
import { AuditLog } from "@/models";

export async function GET() {
  const a = await auth("viewer");
  if ("err" in a) return a.err;
  const logs = await AuditLog.find({ org: a.s.org })
    .populate("user", "name email")
    .sort({ createdAt: -1 })
    .limit(150)
    .lean();
  return NextResponse.json(logs);
}
