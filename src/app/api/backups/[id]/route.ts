import { NextResponse } from "next/server";
import { Readable } from "stream";
import { DeleteObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { auth, audit, bad } from "@/lib/api";
import { decryptSecret } from "@/lib/crypto";
import { decryptStream } from "@/lib/streamcrypto";
import { enqueueRestore, enqueueVerify } from "@/lib/queue";
import { loadStorage } from "@/lib/storage";
import { safeMember } from "@/lib/restore";
import { BackupJob, RestoreJob } from "@/models";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const id = (await params).id;
  const download = new URL(req.url).searchParams.get("download") === "1";
  const a = await auth(download ? "operator" : "viewer");
  if ("err" in a) return a.err;

  if (download) {
    const job: any = await BackupJob.findOne({ _id: id, org: a.s.org })
      .select("+keyEnc.wrappedKey +keyEnc.data")
      .lean();
    if (!job || !job.objectKey || !job.storage || !job.keyEnc) {
      return bad("Backup archive not available for download", 404);
    }
    const stor = await loadStorage(String(job.storage), a.s.org);
    if (!stor) return bad("Storage provider missing", 404);

    const dek = Buffer.from(decryptSecret<{ key: string }>(job.keyEnc).key, "base64");
    const obj = await stor.client.send(new GetObjectCommand({ Bucket: stor.bucket, Key: job.objectKey }));
    if (!obj.Body) return bad("Empty backup object", 502);

    const src = obj.Body instanceof Readable ? obj.Body : Readable.fromWeb(obj.Body as any);
    const dec = src.pipe(decryptStream(dek));
    const safeName = String(job.name || "backup").replace(/[^A-Za-z0-9._-]/g, "_");
    await audit(a.s, "backup.download", id);
    return new Response(Readable.toWeb(dec) as any, {
      headers: {
        "Content-Type": "application/gzip",
        "Content-Disposition": `attachment; filename="${safeName}.tar.gz"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const job = await BackupJob.findOne({ _id: id, org: a.s.org })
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
