import { Readable, pipeline } from "stream";
import { createGunzip } from "zlib";
import { createHash } from "crypto";
import { promisify } from "util";
import { Parser } from "tar";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { decryptStream } from "./streamcrypto";
import { decryptSecret } from "./crypto";
import { loadStorage } from "./storage";
import { BackupJob } from "@/models";
import { db } from "./db";

const pipe = promisify(pipeline);

export interface BackupManifest {
  groups: { path: string; files: number; size: number }[];
  env: string[];
  databases: string[];
  hasCrontab: boolean;
  totalFiles: number;
  totalBytes: number;
}

export async function scanObject(encryptedStream: Readable, key: Buffer): Promise<BackupManifest> {
  const env: string[] = [];
  const databases: string[] = [];
  const groupMap = new Map<string, { files: number; size: number }>();
  let hasCrontab = false;
  let totalFiles = 0;
  let totalBytes = 0;

  const parser = new Parser({
    onReadEntry: (entry) => {
      const p = entry.path.replace(/^\.\//, "");
      const size = entry.size || 0;

      if (p === "crontab.txt") {
        hasCrontab = true;
      } else if (p.startsWith("db/") && entry.type === "File") {
        databases.push(p.slice(3));
      } else if (entry.type === "File") {
        totalFiles++;
        totalBytes += size;
        const base = p.split("/").pop() || "";
        if (base === ".env" || base.startsWith(".env.")) {
          env.push(p);
        }
        // Group by top 3 path segments (e.g. /var/www/site1 or /etc/nginx)
        const parts = p.split("/").filter(Boolean);
        const grp = parts.length >= 3 && (parts[0] === "var" || parts[0] === "home" || parts[0] === "opt" || parts[0] === "srv")
          ? `/${parts.slice(0, 3).join("/")}`
          : parts.length >= 2
          ? `/${parts.slice(0, 2).join("/")}`
          : `/${parts[0] || ""}`;
        const cur = groupMap.get(grp) || { files: 0, size: 0 };
        cur.files += 1;
        cur.size += size;
        groupMap.set(grp, cur);
      }
      entry.resume();
    },
  });

  await pipe(encryptedStream, decryptStream(key), createGunzip(), parser);

  const groups = [...groupMap.entries()].map(([path, v]) => ({ path, ...v }));
  return { groups, env, databases, hasCrontab, totalFiles, totalBytes };
}

export async function scanBackup(backup: any): Promise<BackupManifest> {
  await db();
  const job: any = backup.keyEnc
    ? backup
    : await BackupJob.findById(backup._id).select("+keyEnc.wrappedKey +keyEnc.data");
  if (!job?.keyEnc) throw new Error("Backup decryption key is missing");
  const stor = await loadStorage(String(job.storage), String(job.org));
  if (!stor) throw new Error("Storage provider missing");

  const obj = await stor.client.send(new GetObjectCommand({ Bucket: stor.bucket, Key: job.objectKey }));
  if (!obj.Body) throw new Error("Empty object body from storage");

  const keyB64 = decryptSecret<{ key: string }>(job.keyEnc).key;
  const key = Buffer.from(keyB64, "base64");
  const hash = createHash("sha256");
  const src = obj.Body as Readable;
  src.on("data", (c: Buffer) => hash.update(c));

  const manifest = await scanObject(src, key);
  const actualChecksum = hash.digest("hex");
  if (job.checksum && actualChecksum !== job.checksum) {
    await BackupJob.updateOne({ _id: job._id }, { verifyStatus: "failed", verifyError: "Checksum mismatch" });
    throw new Error("Backup checksum mismatch");
  }

  await BackupJob.updateOne(
    { _id: job._id },
    {
      verified: true,
      verifyStatus: "ok",
      lastVerifiedAt: new Date(),
      verifyError: undefined,
      manifest,
    }
  );
  return manifest;
}
