import { db } from "./db";
import { Server, BackupJob, BackupSchedule, ServerAlert, Types } from "@/models";

export async function getStats(orgId: string) {
  await db();
  const oid = new Types.ObjectId(orgId);
  const [servers, online, offline, backups, ok, failed, sizeAgg, nextSched, openAlerts, serverList] = await Promise.all([
    Server.countDocuments({ org: oid }),
    Server.countDocuments({ org: oid, status: "online" }),
    Server.countDocuments({ org: oid, status: "offline" }),
    BackupJob.countDocuments({ org: oid }),
    BackupJob.countDocuments({ org: oid, status: "success" }),
    BackupJob.countDocuments({ org: oid, status: "failed" }),
    BackupJob.aggregate([{ $match: { org: oid, status: "success" } }, { $group: { _id: null, total: { $sum: "$sizeBytes" } } }]),
    BackupSchedule.findOne({ org: oid, enabled: true, nextRunAt: { $ne: null } }).sort({ nextRunAt: 1 }).select("nextRunAt name").lean(),
    ServerAlert.countDocuments({ org: oid, status: "open" }),
    Server.find({ org: oid }).sort({ createdAt: -1 }).limit(8).select("name host status os group lastSeenAt").lean(),
  ]);

  return {
    servers,
    online,
    offline,
    backups,
    ok,
    failed,
    storageBytes: sizeAgg[0]?.total || 0,
    nextRun: (nextSched as any)?.nextRunAt || null,
    nextScheduleName: (nextSched as any)?.name || null,
    openAlerts,
    serverList: serverList.map((srv: any) => ({
      _id: String(srv._id),
      name: srv.name,
      host: srv.host,
      status: srv.status || "unknown",
      os: srv.os || "",
      group: srv.group || "default",
    })),
  };
}
