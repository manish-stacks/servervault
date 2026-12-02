import { Schema, model, models, Types } from "mongoose";
const opts = { timestamps: true };
const ref = (n: string) => ({ type: Schema.Types.ObjectId, ref: n, index: true });
const secret = { wrappedKey: String, data: String };
const m = (n: string, s: Schema) => models[n] || model(n, s);

export const User = m("User", new Schema({
  email: { type: String, unique: true, lowercase: true, required: true },
  name: String, passwordHash: { type: String, required: true, select: false },
  twoFactor: { enabled: { type: Boolean, default: false }, secret, pending: { wrappedKey: String, data: String }, lastStep: Number },
  sessionVersion: { type: Number, default: 0 },
}, opts));

export const Organization = m("Organization", new Schema({
  name: String, owner: ref("User"),
  members: [{ user: ref("User"), role: { type: String, enum: ["owner", "admin", "operator", "viewer"] } }],
}, opts));

export const Server = m("Server", new Schema({
  org: ref("Organization"), name: String, provider: String, host: String,
  port: { type: Number, default: 22 }, username: String, authMethod: { type: String, enum: ["key", "password"] },
  os: String, tags: [String], group: String, description: String, hostKeyFingerprint: String,
  status: { type: String, enum: ["online", "offline", "unknown"], default: "unknown" }, lastSeenAt: Date,
  monitor: {
    enabled: { type: Boolean, default: true }, intervalSec: { type: Number, default: 60 }, lastPollAt: Date, fails: { type: Number, default: 0 },
    thresholds: { cpu: { type: Number, default: 90 }, mem: { type: Number, default: 90 }, disk: { type: Number, default: 85 } },
    prev: Schema.Types.Mixed, breach: Schema.Types.Mixed,
  },
}, opts)); // credentials live in Credential, never here

export const Credential = m("Credential", new Schema({
  org: ref("Organization"), kind: { type: String, enum: ["ssh", "aws", "storage", "database"] },
  owner: ref("Server"), ...secret,
}, opts));

export const AwsAccount = m("AwsAccount", new Schema({
  org: ref("Organization"), alias: String, description: String, region: String, authType: String, accountId: String, arn: String, credential: ref("Credential"),
}, opts));

export const StorageProvider = m("StorageProvider", new Schema({
  org: ref("Organization"), type: { type: String, enum: ["r2", "s3"] }, name: String, bucket: String,
  region: String, endpoint: String, isDefault: Boolean, quotaGb: Number, quotaAlert: Boolean, health: { type: String, default: "unknown" }, credential: ref("Credential"),
}, opts));

export const BackupJob = m("BackupJob", new Schema({
  org: ref("Organization"), server: ref("Server"), schedule: ref("BackupSchedule"), storage: ref("StorageProvider"),
  name: String, type: { type: String, default: "manual" },
  status: { type: String, enum: ["queued", "running", "success", "failed"], default: "queued", index: true },
  progress: { type: Number, default: 0 }, sizeBytes: { type: Number, default: 0 }, checksum: String, objectKey: String, verified: Boolean,
  config: { paths: [String], excludes: [String], includeEnv: Boolean, databases: [{ connection: Schema.Types.ObjectId, names: [String] }] },
  keyEnc: { wrappedKey: { type: String, select: false }, data: { type: String, select: false } },
  log: [String], startedAt: Date, finishedAt: Date, error: String,
  verifyStatus: String, lastVerifiedAt: Date, verifyError: String, dbCount: Number, manifest: { type: Schema.Types.Mixed, select: false },
}, opts));

export const RestoreJob = m("RestoreJob", new Schema({
  org: ref("Organization"), backup: ref("BackupJob"), server: ref("Server"), type: String,
  status: { type: String, enum: ["queued", "running", "success", "failed"], default: "queued", index: true }, progress: { type: Number, default: 0 },
  plan: { members: [String], crontab: Boolean, snapshot: Boolean, databases: [{ dumpFile: String, connection: Schema.Types.ObjectId, sourceName: String, targetName: String }] },
  snapshotJob: ref("BackupJob"), rollbackOf: ref("RestoreJob"), createdBy: ref("User"),
  log: [String], report: Schema.Types.Mixed, error: String, startedAt: Date, finishedAt: Date,
}, opts));

export const DatabaseConnection = m("DatabaseConnection", new Schema({
  org: ref("Organization"), server: ref("Server"), type: { type: String, enum: ["mysql", "mariadb", "postgres", "mongodb", "redis"] },
  label: String, host: String, port: Number, username: String, databases: [String], credential: ref("Credential"),
}, opts));

export const BackupSchedule = m("BackupSchedule", new Schema({
  org: ref("Organization"), name: String, servers: [ref("Server")], storage: ref("StorageProvider"),
  frequency: String, time: String, cron: String, timezone: { type: String, default: "UTC" },
  paths: [String], excludes: [String], includeEnv: Boolean, databases: [{ connection: Schema.Types.ObjectId, names: [String] }],
  retention: { count: Number, days: Number }, enabled: { type: Boolean, default: true }, nextRunAt: { type: Date, index: true }, lastRunAt: Date,
}, opts));

export const AuditLog = m("AuditLog", new Schema({
  org: ref("Organization"), user: ref("User"), action: String, target: String, ip: String,
}, opts));

export const Notification = m("Notification", new Schema({
  org: ref("Organization"), level: String, title: String, body: String, read: { type: Boolean, default: false },
}, opts));
export { Types };

export const TerminalSession = m("TerminalSession", new Schema({
  org: ref("Organization"), user: ref("User"), server: ref("Server"), status: { type: String, enum: ["pending", "active", "closed"], default: "pending" },
  ip: String, startedAt: Date, endedAt: Date, closeReason: String, bytesIn: { type: Number, default: 0 }, bytesOut: { type: Number, default: 0 },
}, opts));

export const MonitoringMetric = m("MonitoringMetric", new Schema({
  org: ref("Organization"), server: ref("Server"), ts: { type: Date, default: Date.now, index: { expireAfterSeconds: 2592000 } }, ok: Boolean, sshMs: Number,
  cpu: Number, mem: Number, memTotalMb: Number, disk: Number, diskTotalGb: Number, load1: Number, load5: Number, load15: Number, cores: Number,
  rxBps: Number, txBps: Number, rdBps: Number, wrBps: Number, uptime: Number,
  procs: [{ name: String, cpu: Number, mem: Number }], dbs: [{ id: String, label: String, up: Boolean }],
}));
MonitoringMetric.schema.index({ server: 1, ts: -1 });

export const ServerAlert = m("ServerAlert", new Schema({
  org: ref("Organization"), server: ref("Server"), type: String, severity: { type: String, enum: ["warning", "critical"] },
  status: { type: String, enum: ["open", "resolved"], default: "open", index: true }, message: String, openedAt: { type: Date, default: Date.now }, resolvedAt: Date,
}, opts));

export const Invitation = m("Invitation", new Schema({
  org: ref("Organization"), email: { type: String, lowercase: true }, role: String, tokenHash: { type: String, index: true }, invitedBy: ref("User"),
  expiresAt: { type: Date, index: { expireAfterSeconds: 0 } },
}, opts));
AuditLog.schema.index({ org: 1, createdAt: -1 }); BackupJob.schema.index({ org: 1, createdAt: -1 }); Notification.schema.index({ org: 1, createdAt: -1 }); ServerAlert.schema.index({ org: 1, openedAt: -1 });
const notifTtlDays = Math.max(1, Number(process.env.NOTIFICATION_TTL_DAYS || 30) || 30);
Notification.schema.index({ createdAt: 1 }, { expireAfterSeconds: notifTtlDays * 86400 });
