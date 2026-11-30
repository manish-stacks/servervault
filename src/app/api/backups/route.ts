import { NextResponse } from "next/server";
import { z } from "zod";
import { auth, audit, bad } from "@/lib/api";
import { enqueueBackup, PATH_RE, EXC_RE } from "@/lib/backup-helpers";
import { BackupJob, Server, StorageProvider } from "@/models";

const CreateBackupSchema = z.object({
  server: z.string().min(1),
  storage: z.string().optional(),
  name: z.string().max(120).optional(),
  paths: z.array(z.string().regex(PATH_RE, "Invalid path")).min(1),
  excludes: z.array(z.string().regex(EXC_RE, "Invalid exclude pattern")).default([]),
  includeEnv: z.boolean().default(true),
  databases: z.array(z.object({ connection: z.string(), names: z.array(z.string()) })).default([]),
});

export async function GET(req: Request) {
  const a = await auth("viewer");
  if ("err" in a) return a.err;
  const server = new URL(req.url).searchParams.get("server");
  const filter: any = { org: a.s.org };
  if (server) filter.server = server;
  const jobs = await BackupJob.find(filter)
    .populate("server", "name host")
    .populate("storage", "name type bucket")
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
  return NextResponse.json(jobs);
}

export async function POST(req: Request) {
  const a = await auth("operator");
  if ("err" in a) return a.err;

  const parsed = CreateBackupSchema.safeParse(await req.json());
  if (!parsed.success) return bad(parsed.error.issues[0].message);
  const d = parsed.data;

  const srv: any = await Server.findOne({ _id: d.server, org: a.s.org }).lean();
  if (!srv) return bad("Server not found", 404);

  const stor: any = d.storage
    ? await StorageProvider.findOne({ _id: d.storage, org: a.s.org }).lean()
    : await StorageProvider.findOne({ org: a.s.org, isDefault: true }).lean() ||
      await StorageProvider.findOne({ org: a.s.org }).lean();
  if (!stor) return bad("No storage provider configured. Add one under Storage first.");

  const job = await BackupJob.create({
    org: a.s.org,
    server: srv._id,
    storage: stor._id,
    type: "manual",
    name: d.name || `${srv.name} manual backup`,
    config: {
      paths: d.paths,
      excludes: d.excludes,
      includeEnv: d.includeEnv,
      databases: d.databases,
    },
  });

  await enqueueBackup(String(job._id));
  await audit(a.s, "backup.start", `${job._id}:${srv.name}`);
  return NextResponse.json(job, { status: 201 });
}
