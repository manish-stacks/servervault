import { NextResponse } from "next/server";
import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { auth, audit, bad } from "@/lib/api";
import { enqueueRestore, enqueueVerify } from "@/lib/queue";
import { loadStorage } from "@/lib/storage";
import { safeMember } from "@/lib/restore";
import { BackupJob, RestoreJob } from "@/models";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_: Request, { params }: Ctx) {
  const a = await auth("viewer");
  if ("err" in a) return a.err;
  const job = await BackupJob.findOne({ _id: (await params).id, org: a.s.org })
    .select("+manifest")
    .populate("server", "name host")
    .populate("storage", "name type bucket")
    .lean();
  if (!job) return bad("Backup not found", 404);
  return NextResponse.json(job);
}

export async function POST(req: Request, { params }: Ctx) {
  const a = await auth("operator");
  if ("err" in a) return a.err;
  const id = (await params).id;
  const b = await req.json();

  const job: any = await BackupJob.findOne({ _id: id, org: a.s.org }).lean();
  if (!job) return bad("Backup not found", 404);

  if (b.action === "verify") {
    await enqueueVerify(id);
    await audit(a.s, "backup.verify", id);
    return NextResponse.json({ ok: true });
  }

  if (b.action === "restore") {
    const members: string[] = Array.isArray(b.members) ? b.members : [];
    if (members.some((m) => !safeMember(m))) {
      return bad("Unsafe restore member path rejected");
    }
    const r = await RestoreJob.create({
      org: a.s.org,
      backup: job._id,
      server: b.targetServer || job.server,
      type: "restore",
      createdBy: a.s.uid,
      plan: {
        members,
        crontab: Boolean(b.crontab),
        snapshot: b.snapshot !== false,
        databases: Array.isArray(b.databases) ? b.databases : [],
      },
    });
    await enqueueRestore(String(r._id));
    await audit(a.s, "restore.start", `${r._id}:${id}`);
    return NextResponse.json(r, { status: 201 });
  }

  return bad("Unknown action");
}

export async function DELETE(_: Request, { params }: Ctx) {
  const a = await auth("admin");
  if ("err" in a) return a.err;
  const id = (await params).id;
  const job: any = await BackupJob.findOneAndDelete({ _id: id, org: a.s.org });
  if (!job) return bad("Backup not found", 404);

  if (job.objectKey && job.storage) {
    const stor = await loadStorage(String(job.storage), a.s.org);
    if (stor) {
      await stor.client
        .send(new DeleteObjectCommand({ Bucket: stor.bucket, Key: job.objectKey }))
        .catch(() => {});
    }
  }
  await audit(a.s, "backup.delete", id);
  return NextResponse.json({ ok: true });
}
