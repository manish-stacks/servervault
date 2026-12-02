import { NextResponse } from "next/server";
import { z } from "zod";
import { HeadBucketCommand } from "@aws-sdk/client-s3";
import { auth, audit, bad } from "@/lib/api";
import { encryptSecret } from "@/lib/crypto";
import { createS3Client } from "@/lib/storage";
import { StorageProvider, Credential } from "@/models";

const Schema = z.object({
  type: z.enum(["r2", "s3"]),
  name: z.string().min(1).max(80),
  bucket: z.string().min(1).max(120),
  region: z.string().max(40).default("us-east-1"),
  endpoint: z.string().max(300).optional(),
  accessKeyId: z.string().min(1),
  secretAccessKey: z.string().min(1),
  isDefault: z.boolean().default(false),
  quotaGb: z.coerce.number().min(0).default(0),
});

export async function GET() {
  const a = await auth("viewer");
  if ("err" in a) return a.err;
  const items = await StorageProvider.find({ org: a.s.org }).sort({ isDefault: -1, createdAt: -1 }).lean();
  return NextResponse.json(items);
}

export async function POST(req: Request) {
  const a = await auth("admin");
  if ("err" in a) return a.err;
  const parsed = Schema.safeParse(await req.json());
  if (!parsed.success) return bad(parsed.error.issues[0].message);
  const d = parsed.data;
  if (d.type === "r2" && d.endpoint && /^[a-f0-9]{32}$/i.test(d.endpoint.trim())) {
    d.endpoint = `https://${d.endpoint.trim()}.r2.cloudflarestorage.com`;
  }

  // Verify bucket access before saving
  const client = createS3Client(d);
  let health = "ok";
  try {
    await client.send(new HeadBucketCommand({ Bucket: d.bucket }));
  } catch (e: any) {
    return bad(`Storage check failed: ${e?.message || "Cannot access bucket"}`, 400);
  }

  if (d.isDefault) {
    await StorageProvider.updateMany({ org: a.s.org }, { isDefault: false });
  }

  const cred = await Credential.create({
    org: a.s.org,
    kind: "storage",
    ...encryptSecret({ accessKeyId: d.accessKeyId, secretAccessKey: d.secretAccessKey }),
  });

  const item = await StorageProvider.create({
    org: a.s.org,
    type: d.type,
    name: d.name,
    bucket: d.bucket,
    region: d.region,
    endpoint: d.endpoint,
    isDefault: d.isDefault,
    quotaGb: d.quotaGb,
    health,
    credential: cred._id,
  });

  await audit(a.s, "storage.create", `${item._id}:${d.name}`);
  return NextResponse.json(item, { status: 201 });
}

export async function DELETE(req: Request) {
  const a = await auth("admin");
  if ("err" in a) return a.err;
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return bad("ID required");
  const item: any = await StorageProvider.findOneAndDelete({ _id: id, org: a.s.org });
  if (!item) return bad("Storage provider not found", 404);
  if (item.credential) await Credential.deleteOne({ _id: item.credential });
  await audit(a.s, "storage.delete", id);
  return NextResponse.json({ ok: true });
}
