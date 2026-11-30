import { NextResponse } from "next/server";
import { z } from "zod";
import { auth, audit, bad } from "@/lib/api";
import { buildCron, validateCron, nextRun } from "@/lib/schedule";
import { PATH_RE, EXC_RE } from "@/lib/backup";
import { BackupSchedule } from "@/models";

const Schema = z.object({
  name: z.string().min(1).max(100),
  servers: z.array(z.string()).min(1),
  storage: z.string().min(1),
  frequency: z.enum(["hourly", "6h", "12h", "daily", "weekly", "monthly", "custom"]).default("daily"),
  time: z.string().default("02:00"),
  cron: z.string().optional(),
  timezone: z.string().default("UTC"),
  paths: z.array(z.string().regex(PATH_RE, "Invalid path")).min(1),
  excludes: z.array(z.string().regex(EXC_RE, "Invalid exclude")).default([]),
  includeEnv: z.boolean().default(true),
  retentionCount: z.coerce.number().int().min(0).max(365).default(7),
  retentionDays: z.coerce.number().int().min(0).max(3650).default(30),
});

export async function GET() {
  const a = await auth("viewer");
  if ("err" in a) return a.err;
  const items = await BackupSchedule.find({ org: a.s.org })
    .populate("servers", "name host")
    .populate("storage", "name type")
    .sort({ createdAt: -1 })
    .lean();
  return NextResponse.json(items);
}

export async function POST(req: Request) {
  const a = await auth("admin");
  if ("err" in a) return a.err;
  const parsed = Schema.safeParse(await req.json());
  if (!parsed.success) return bad(parsed.error.issues[0].message);
  const d = parsed.data;

  const cron = d.frequency === "custom" ? (d.cron || "").trim() : buildCron(d.frequency, d.time);
  const err = validateCron(cron, d.timezone);
  if (err) return bad(err);

  const sched = await BackupSchedule.create({
    org: a.s.org,
    name: d.name,
    servers: d.servers,
    storage: d.storage,
    frequency: d.frequency,
    time: d.time,
    cron,
    timezone: d.timezone,
    paths: d.paths,
    excludes: d.excludes,
    includeEnv: d.includeEnv,
    retention: { count: d.retentionCount, days: d.retentionDays },
    enabled: true,
    nextRunAt: nextRun(cron, d.timezone),
  });

  await audit(a.s, "schedule.create", `${sched._id}:${d.name}`);
  return NextResponse.json(sched, { status: 201 });
}

export async function PATCH(req: Request) {
  const a = await auth("admin");
  if ("err" in a) return a.err;
  const { id, enabled } = await req.json();
  if (!id) return bad("Schedule ID required");
  const sched: any = await BackupSchedule.findOne({ _id: id, org: a.s.org });
  if (!sched) return bad("Schedule not found", 404);
  sched.enabled = Boolean(enabled);
  sched.nextRunAt = sched.enabled ? nextRun(sched.cron, sched.timezone || "UTC") : null;
  await sched.save();
  await audit(a.s, "schedule.toggle", `${id}:${sched.enabled}`);
  return NextResponse.json(sched);
}

export async function DELETE(req: Request) {
  const a = await auth("admin");
  if ("err" in a) return a.err;
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return bad("Schedule ID required");
  const res = await BackupSchedule.findOneAndDelete({ _id: id, org: a.s.org });
  if (!res) return bad("Schedule not found", 404);
  await audit(a.s, "schedule.delete", id);
  return NextResponse.json({ ok: true });
}
