import { NextResponse } from "next/server";
import { auth, audit, bad } from "@/lib/api";
import { serverOpts, sshExec } from "@/lib/ssh";
import { MonitoringMetric, Server, ServerAlert, Types } from "@/models";

const MONITOR_CMD = [
  `echo "LOAD:$(cat /proc/loadavg)"`,
  `echo "CORES:$(nproc 2>/dev/null || echo 1)"`,
  `echo "UPTIME:$(cut -d. -f1 /proc/uptime)"`,
  `echo "MEM:$(free -m | awk '/Mem:/{print $2,$3}')"`,
  `echo "DISK:$(df -BG / | awk 'NR==2{gsub("G",""); print $2,$5}')"`,
  `echo "CPU:$(top -bn1 | awk '/Cpu\\(s\\)/{print 100-$8; exit}')"`,
  `echo "NET:$(awk '/:/{rx+=$2; tx+=$10} END{print rx,tx}' /proc/net/dev)"`,
  `echo "PROCS:$(ps -eo comm,%cpu,%mem --sort=-%cpu | awk 'NR>1 && NR<=6{print $1"|"$2"|"$3}' | paste -sd, -)"`,
].join("; ");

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

  const alertLimit = Math.min(50, Math.max(1, Number(u.searchParams.get("alertLimit") || 10)));
  const alertPage = Math.max(1, Number(u.searchParams.get("alertPage") || 1));

  const [servers, alerts, alertTotal, latest] = await Promise.all([
    Server.find({ org: oid }).select("name host status group lastSeenAt monitor os").lean(),
    ServerAlert.find({ org: oid })
      .populate("server", "name host")
      .sort({ openedAt: -1 })
      .skip((alertPage - 1) * alertLimit)
      .limit(alertLimit)
      .lean(),
    ServerAlert.countDocuments({ org: oid }),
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

  return NextResponse.json({
    servers,
    alerts,
    alertTotal,
    alertPage,
    alertPages: Math.max(1, Math.ceil(alertTotal / alertLimit)),
    latest: byServer,
  });
}

export async function POST(req: Request) {
  const a = await auth("operator");
  if ("err" in a) return a.err;
  const body = await req.json();

  if (body.action === "poll") {
    const serverId = String(body.serverId || "");
    if (!serverId) return bad("serverId required");
    const srv: any = await Server.findOne({ _id: serverId, org: a.s.org }).lean();
    if (!srv) return bad("Server not found", 404);
    const c = await serverOpts(serverId, a.s.org);
    if (!c) return bad("SSH credentials not found", 404);

    const t0 = Date.now();
    try {
      const { out } = await sshExec(c.opts, MONITOR_CMD, 15000);
      const sshMs = Date.now() - t0;
      const get = (k: string) => out.split("\n").find((l) => l.startsWith(k + ":"))?.slice(k.length + 1).trim() || "";
      const [load1, load5, load15] = get("LOAD").split(/\s+/).map(Number);
      const cores = Number(get("CORES")) || 1;
      const uptime = Number(get("UPTIME")) || 0;
      const [memTotalMb, memUsedMb] = get("MEM").split(/\s+/).map(Number);
      const mem = memTotalMb ? Math.round((memUsedMb / memTotalMb) * 100) : 0;
      const [diskTotalStr, diskPctStr] = get("DISK").split(/\s+/);
      const diskTotalGb = Number(diskTotalStr) || 0;
      const disk = Number((diskPctStr || "").replace("%", "")) || 0;
      const cpu = Math.min(100, Math.max(0, Math.round(Number(get("CPU")) || 0)));
      const [rx, tx] = get("NET").split(/\s+/).map(Number);
      const prev = srv.monitor?.prev || {};
      const dt = prev.ts ? Math.max(1, (Date.now() - new Date(prev.ts).getTime()) / 1000) : 60;
      const rxBps = prev.rx && rx >= prev.rx ? Math.round((rx - prev.rx) / dt) : 0;
      const txBps = prev.tx && tx >= prev.tx ? Math.round((tx - prev.tx) / dt) : 0;
      const procs = get("PROCS")
        .split(",")
        .filter(Boolean)
        .map((row) => {
          const [name, pcpu, pmem] = row.split("|");
          return { name, cpu: Number(pcpu) || 0, mem: Number(pmem) || 0 };
        });

      const metric = await MonitoringMetric.create({
        org: srv.org,
        server: srv._id,
        ok: true,
        sshMs,
        cpu,
        mem,
        memTotalMb,
        disk,
        diskTotalGb,
        load1,
        load5,
        load15,
        cores,
        rxBps,
        txBps,
        uptime,
        procs,
      });

      await Server.updateOne(
        { _id: srv._id },
        {
          status: "online",
          lastSeenAt: new Date(),
          "monitor.lastPollAt": new Date(),
          "monitor.fails": 0,
          "monitor.prev": { rx, tx, ts: new Date() },
        }
      );

      return NextResponse.json({ ok: true, metric });
    } catch (e: any) {
      return bad(`SSH poll failed: ${e?.message || "unknown error"}`, 502);
    }
  }

  const { alertId } = body;
  if (!alertId) return bad("alertId required");
  await ServerAlert.updateOne(
    { _id: alertId, org: a.s.org },
    { status: "resolved", resolvedAt: new Date() }
  );
  await audit(a.s, "alert.resolve", alertId);
  return NextResponse.json({ ok: true });
}
