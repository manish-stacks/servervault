import { Queue } from "bullmq";
import IORedis from "ioredis";
const g = globalThis as any;
export const BACKUP_JOB_OPTS = { attempts: 3, backoff: { type: "exponential" as const, delay: 60000 }, removeOnComplete: 100, removeOnFail: 500 };
export function backupQueue(): Queue {
  if (!process.env.REDIS_URL) throw new Error("REDIS_URL missing");
  g._bq ||= new Queue("backups", {
    connection: new IORedis(process.env.REDIS_URL, { maxRetriesPerRequest: null }),
    defaultJobOptions: BACKUP_JOB_OPTS,
  });
  return g._bq;
}
export const enqueueBackup = (id: string) => backupQueue().add("run", { jobId: id }, { jobId: `${id}-${Date.now()}` });
export function restoreQueue(): Queue {
  if (!process.env.REDIS_URL) throw new Error("REDIS_URL missing");
  g._rq ||= new Queue("restores", { connection: new IORedis(process.env.REDIS_URL, { maxRetriesPerRequest: null }), defaultJobOptions: { attempts: 1, removeOnComplete: 100, removeOnFail: 500 } });
  return g._rq;
}
export const enqueueRestore = (id: string) => restoreQueue().add("restore", { id }, { jobId: `${id}-${Date.now()}` });
export const enqueueVerify = (id: string) => restoreQueue().add("verify", { id }, { jobId: `v${id}-${Date.now()}` });
