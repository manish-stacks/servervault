import { Worker } from "bullmq";
import IORedis from "ioredis";
import { db } from "../src/lib/db";
import { runBackup } from "../src/lib/backup";
import { runRestore } from "../src/lib/restore";
import { scanBackup } from "../src/lib/verify";
import { enqueueBackup } from "../src/lib/queue";
import { nextRun } from "../src/lib/schedule";
import { serverOpts, sshExec } from "../src/lib/ssh";
import { notify } from "../src/lib/notify";
import { BackupJob, BackupSchedule, MonitoringMetric, Server, ServerAlert } from "../src/models";

const REDIS_URL = process.env.REDIS_URL;
if (!REDIS_URL) throw new Error("REDIS_URL is required for worker");

const CONCURRENCY = Math.max(1, Number(process.env.WORKER_CONCURRENCY || 2));
const connection = new IORedis(REDIS_URL, { maxRetriesPerRequest: null });

const backupWorker = new Worker(
  "backups",
  async (job) => {
    const id = job.data?.jobId;
    if (!id) return;
    const isFinal = job.attemptsMade + 1 >= (job.opts.attempts || 1);
    await runBackup(id, { final: isFinal });
  },
  { connection, concurrency: CONCURRENCY }
);

const restoreWorker = new Worker(
  "restores",
  async (job) => {
    const id = job.data?.id;
    if (!id) return;
    if (job.name === "verify") {
      await db();
      const b = await BackupJob.findById(id).select("+keyEnc.wrappedKey +keyEnc.data");
      if (b) await scanBackup(b);
    } else {
      await runRestore(id);
    }
  },
  { connection, concurrency: 1 }
);

backupWorker.on("failed", (job, err) => console.error(`[worker] backup ${job?.id} failed:`, err.message));
restoreWorker.on("failed", (job, err) => console.error(`[worker] restore ${job?.id} failed:`, err.message));

// Scheduler tick: every 30s check due schedules
async function runSchedulerTick() {
  try {
    await db();
    const now = new Date();
    const due: any[] = await BackupSchedule.find({ enabled: true, nextRunAt: { $lte: now } });
    for (const s of due) {
      for (const serverId of s.servers || []) {
        const job = await BackupJob.create({
          org: s.org,
          server: serverId,
          schedule: s._id,
          storage: s.storage,
          type: "scheduled",
          name: `${s.name} (${now.toISOString().slice(0, 16)})`,
          config: {
            paths: s.paths || [],
            excludes: s.excludes || [],
            includeEnv: Boolean(s.includeEnv),
            databases: s.databases || [],
          },
        });
        await enqueueBackup(String(job._id));
      }
      s.lastRunAt = now;
      s.nextRunAt = nextRun(s.cron, s.timezone || "UTC", now);
      await s.save();
    }
  } catch (e: any) {
    console.error("[scheduler] error:", e.message);
  }
}

// SSH-based agentless monitoring probe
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

async function pollServer(srv: any) {
  const t0 = Date.now();
  const org = String(srv.org);
  try {
    const c = await serverOpts(String(srv._id), org);
    if (!c) return;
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

    await MonitoringMetric.create({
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

    // Threshold alerting
    const th = srv.monitor?.thresholds || { cpu: 90, mem: 90, disk: 85 };
    const checks: [string, number, number][] = [
      ["cpu", cpu, th.cpu ?? 90],
      ["mem", mem, th.mem ?? 90],
      ["disk", disk, th.disk ?? 85],
    ];
    for (const [metric, val, limit] of checks) {
      if (val >= limit) {
        const exists = await ServerAlert.exists({ server: srv._id, type: metric, status: "open" });
        if (!exists) {
          const message = `${srv.name}: ${metric.toUpperCase()} at ${val}% (threshold ${limit}%)`;
          await ServerAlert.create({ org: srv.org, server: srv._id, type: metric, severity: val >= 95 ? "critical" : "warning", message });
          await notify(org, { level: "warn", title: `Alert: ${srv.name}`, body: message });
        }
      } else {
        await ServerAlert.updateMany({ server: srv._id, type: metric, status: "open" }, { status: "resolved", resolvedAt: new Date() });
      }
    }
    await ServerAlert.updateMany({ server: srv._id, type: "offline", status: "open" }, { status: "resolved", resolvedAt: new Date() });
  } catch (e: any) {
    const fails = (srv.monitor?.fails || 0) + 1;
    await MonitoringMetric.create({ org: srv.org, server: srv._id, ok: false, sshMs: Date.now() - t0 });
    await Server.updateOne(
      { _id: srv._id },
      {
        status: fails >= 2 ? "offline" : srv.status,
        "monitor.lastPollAt": new Date(),
        "monitor.fails": fails,
      }
    );
    if (fails === 2) {
      const exists = await ServerAlert.exists({ server: srv._id, type: "offline", status: "open" });
      if (!exists) {
        const message = `${srv.name} unreachable over SSH: ${e?.message || "connection failed"}`;
        await ServerAlert.create({ org: srv.org, server: srv._id, type: "offline", severity: "critical", message });
        await notify(org, { level: "error", title: `Server offline: ${srv.name}`, body: message });
      }
    }
  }
}

async function runMonitoringTick() {
  try {
    await db();
    const servers: any[] = await Server.find({ "monitor.enabled": { $ne: false } }).lean();
    const now = Date.now();
    const due = servers.filter((s) => {
      const interval = (s.monitor?.intervalSec || 60) * 1000;
      const last = s.monitor?.lastPollAt ? new Date(s.monitor.lastPollAt).getTime() : 0;
      return now - last >= interval;
    });
    await Promise.allSettled(due.slice(0, 10).map(pollServer));
  } catch (e: any) {
    console.error("[monitor] error:", e.message);
  }
}

console.log(`[worker] started (concurrency=${CONCURRENCY})`);
setInterval(runSchedulerTick, 30_000);
setInterval(runMonitoringTick, 30_000);
runSchedulerTick();
runMonitoringTick();
