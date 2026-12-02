import { NextResponse } from "next/server";
import { auth } from "@/lib/api";
import { Notification } from "@/models";

const getTtlDays = () => Math.max(1, Number(process.env.NOTIFICATION_TTL_DAYS || 30) || 30);

export async function GET(req: Request) {
  const a = await auth("viewer");
  if ("err" in a) return a.err;

  const { searchParams } = new URL(req.url);
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "20", 10) || 20));
  const filter = { org: a.s.org };

  const [items, total, unreadCount] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ ...filter, read: false }),
  ]);

  return NextResponse.json({
    items,
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    unreadCount,
    ttlDays: getTtlDays(),
  });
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

export async function DELETE(req: Request) {
  const a = await auth("operator");
  if ("err" in a) return a.err;
  const b = await req.json().catch(() => ({}));
  if (b.id) {
    await Notification.deleteOne({ _id: b.id, org: a.s.org });
  } else if (b.all) {
    await Notification.deleteMany({ org: a.s.org });
  }
  return NextResponse.json({ ok: true });
}
