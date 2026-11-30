import { S3Client } from "@aws-sdk/client-s3";
import { StorageProvider, Credential } from "@/models";
import { decryptSecret } from "./crypto";
import { db } from "./db";

export function s3For(
  sp: { type: string; region?: string; endpoint?: string },
  cred: { accessKeyId: string; secretAccessKey: string }
): S3Client {
  return new S3Client({
    region: sp.type === "r2" ? "auto" : sp.region || "us-east-1",
    endpoint: sp.endpoint || undefined,
    forcePathStyle: sp.type === "r2" || Boolean(sp.endpoint),
    credentials: {
      accessKeyId: cred.accessKeyId,
      secretAccessKey: cred.secretAccessKey,
    },
  });
}

export const createS3Client = (cfg: {
  type: string;
  region?: string;
  endpoint?: string;
  accessKeyId: string;
  secretAccessKey: string;
}) => s3For(cfg, cfg);

export async function loadStorage(storageId: string, orgId: string) {
  await db();
  const provider: any = await StorageProvider.findOne({ _id: storageId, org: orgId }).lean();
  if (!provider) return null;
  const cred: any = await Credential.findOne({ _id: provider.credential, org: orgId }).lean();
  if (!cred) return null;
  const secret = decryptSecret<{ accessKeyId: string; secretAccessKey: string }>(cred);
  const client = s3For(provider, secret);
  return { client, sp: provider, bucket: provider.bucket as string, provider };
}
