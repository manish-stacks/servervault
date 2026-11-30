import { NextResponse } from "next/server";
import { auth } from "@/lib/api";
import { RestoreJob } from "@/models";

export async function GET() {
  const a = await auth("viewer");
  if ("err" in a) return a.err;
  const jobs = await RestoreJob.find({ org: a.s.org })
    .populate("server", "name host")
    .populate("backup", "name createdAt")
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  return NextResponse.json(jobs);
}
