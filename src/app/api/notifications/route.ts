import { NextResponse } from "next/server";
import { auth } from "@/lib/api";
import { Notification } from "@/models";

export async function GET() {
  const a = await auth("viewer");
  if ("err" in a) return a.err;
  const items = await Notification.find({ org: a.s.org }).sort({ createdAt: -1 }).limit(100).lean();
  return NextResponse.json(items);
}

export async function PATCH(req: Request) {
  const a = await auth("viewer");
  if ("err" in a) return a.err;
  const b = await req.json().catch(() => ({}));
  if (b.id) {
    await Notification.updateOne({ _id: b.id, org: a.s.org }, { read: true });
  } else {
    await Notification.updateMany({ org: a.s.org, read: false }, { read: true });
  }
  return NextResponse.json({ ok: true });
}
