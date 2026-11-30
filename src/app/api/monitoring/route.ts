import { NextResponse } from "next/server";
import { auth, audit, bad } from "@/lib/api";
import { MonitoringMetric, Server, ServerAlert, Types } from "@/models";

export async function GET(req: Request) {
  const a = await auth("viewer");
  if ("err" in a) return a.err;

  const u = new URL(req.url);
  const serverId = u.searchParams.get("server");
  const oid = new Types.ObjectId(a.s.org);

  if (serverId) {
    const metrics = await MonitoringMetric.find({ org: oid, server: serverId })
      .sort({ ts: -1 })
      .limit(60)
      .lean();
    return NextResponse.json({ metrics: metrics.reverse() });
  }

  const [servers, alerts, latest] = await Promise.all([
    Server.find({ org: oid }).select("name host status group lastSeenAt monitor os").lean(),
    ServerAlert.find({ org: oid }).populate("server", "name host").sort({ openedAt: -1 }).limit(50).lean(),
    MonitoringMetric.aggregate([
      { $match: { org: oid } },
      { $sort: { ts: -1 } },
      { $group: { _id: "$server", doc: { $first: "$$ROOT" } } },
    ]),
  ]);

  const byServer: Record<string, any> = {};
  for (const row of latest) {
    byServer[String(row._id)] = row.doc;
  }

  return NextResponse.json({ servers, alerts, latest: byServer });
}

export async function POST(req: Request) {
  const a = await auth("operator");
  if ("err" in a) return a.err;
  const { alertId } = await req.json();
  if (!alertId) return bad("alertId required");
  await ServerAlert.updateOne(
    { _id: alertId, org: a.s.org },
    { status: "resolved", resolvedAt: new Date() }
  );
  await audit(a.s, "alert.resolve", alertId);
  return NextResponse.json({ ok: true });
}
