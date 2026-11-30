import { describe, it, expect } from "vitest";
import { randomBytes } from "crypto";
import { Readable } from "stream";
import { Upload } from "@aws-sdk/lib-storage";
import { CreateBucketCommand, GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { s3For } from "@/lib/storage";
import { encryptStream, decryptStream } from "@/lib/streamcrypto";
// Needs an S3-compatible endpoint (minio in docker-compose.test.yml): SV_S3_ENDPOINT, SV_S3_KEY, SV_S3_SECRET
const on = !!process.env.SV_S3_ENDPOINT;
describe.skipIf(!on)("encrypted multipart upload to S3-compatible storage", () => {
  it("uploads 20 MB encrypted via multipart, verifies size and decrypts back", async () => {
    const c = s3For({ type: "s3", region: "us-east-1", endpoint: process.env.SV_S3_ENDPOINT }, { accessKeyId: process.env.SV_S3_KEY!, secretAccessKey: process.env.SV_S3_SECRET! }), Bucket = `svtest-${Date.now()}`, Key = "t/obj.enc";
    await c.send(new CreateBucketCommand({ Bucket }));
    const data = randomBytes(20 * 1024 * 1024), key = randomBytes(32); let bytes = 0;
    const body = Readable.from([data]).pipe(encryptStream(key)); body.on("data", (d: Buffer) => (bytes += d.length));
    await new Upload({ client: c, params: { Bucket, Key, Body: body }, partSize: 5 * 1024 * 1024, queueSize: 3 }).done();
    expect((await c.send(new HeadObjectCommand({ Bucket, Key }))).ContentLength).toBe(bytes);
    const out: Buffer[] = []; for await (const ch of (await c.send(new GetObjectCommand({ Bucket, Key }))).Body!.transformToWebStream() as any) out.push(Buffer.from(ch));
    const dec = Readable.from([Buffer.concat(out)]).pipe(decryptStream(key)), res: Buffer[] = []; for await (const ch of dec) res.push(ch); expect(Buffer.concat(res).equals(data)).toBe(true);
  });
});
