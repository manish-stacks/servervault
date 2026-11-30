import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { BackupJob, BackupSchedule } from "@/models";
import { loadStorage } from "./storage";
import { db } from "./db";

export async function applyRetention(jobOrScheduleId: any): Promise<number> {
  const scheduleId = typeof jobOrScheduleId === "string" ? jobOrScheduleId : jobOrScheduleId?.schedule;
  if (!scheduleId) return 0;

  await db();
  const sched: any = await BackupSchedule.findById(scheduleId).lean();
  if (!sched) return 0;
  const keepCount = sched.retention?.count || 0;
  const keepDays = sched.retention?.days || 0;
  if (!keepCount && !keepDays) return 0;

  const jobs: any[] = await BackupJob.find({
    schedule: scheduleId,
    status: "success",
  })
    .sort({ createdAt: -1 })
    .lean();

  const cutoff = keepDays ? Date.now() - keepDays * 86400_000 : 0;
  const toDelete: any[] = [];

  jobs.forEach((j, idx) => {
    const overCount = keepCount > 0 && idx >= keepCount;
    const overAge = cutoff > 0 && new Date(j.createdAt).getTime() < cutoff;
    if (overCount || overAge) toDelete.push(j);
  });

  if (!toDelete.length) return 0;
  const stor = await loadStorage(String(sched.storage), String(sched.org));

  for (const j of toDelete) {
    if (stor && j.objectKey) {
      await stor.client
        .send(new DeleteObjectCommand({ Bucket: stor.bucket, Key: j.objectKey }))
        .catch(() => {});
    }
    await BackupJob.deleteOne({ _id: j._id });
  }
  return toDelete.length;
}
