import { createCipheriv, createDecipheriv, randomBytes } from "crypto";
import { Transform } from "stream";

// Chunked AES-256-GCM stream encryption.
// Format: [4-byte magic "SVE1"] + repeated chunks of [4-byte uint32BE plaintext_len][12-byte IV][16-byte authTag][ciphertext]
// Final sentinel chunk has plaintext_len = 0 with its own authenticated empty payload so truncation is detected.
const MAGIC = Buffer.from("SVE1");
const CHUNK_SIZE = 64 * 1024;

export function encryptStream(key: Buffer): Transform {
  if (key.length !== 32) throw new Error("Stream encryption key must be 32 bytes");
  let buf = Buffer.alloc(0);
  let headerSent = false;

  const sealChunk = (chunk: Buffer): Buffer => {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    const ct = Buffer.concat([cipher.update(chunk), cipher.final()]);
    const tag = cipher.getAuthTag();
    const len = Buffer.alloc(4);
    len.writeUInt32BE(chunk.length, 0);
    return Buffer.concat([len, iv, tag, ct]);
  };

  return new Transform({
    transform(chunk: Buffer, _enc, cb) {
      try {
        if (!headerSent) {
          this.push(MAGIC);
          headerSent = true;
        }
        buf = Buffer.concat([buf, chunk]);
        while (buf.length >= CHUNK_SIZE) {
          const slice = buf.subarray(0, CHUNK_SIZE);
          buf = buf.subarray(CHUNK_SIZE);
          this.push(sealChunk(slice));
        }
        cb();
      } catch (e: any) {
        cb(e);
      }
    },
    flush(cb) {
      try {
        if (!headerSent) {
          this.push(MAGIC);
          headerSent = true;
        }
        if (buf.length > 0) {
          this.push(sealChunk(buf));
          buf = Buffer.alloc(0);
        }
        // End-of-stream authenticated sentinel
        this.push(sealChunk(Buffer.alloc(0)));
        cb();
      } catch (e: any) {
        cb(e);
      }
    },
  });
}

export function decryptStream(key: Buffer): Transform {
  if (key.length !== 32) throw new Error("Stream decryption key must be 32 bytes");
  let buf = Buffer.alloc(0);
  let headerChecked = false;
  let sawSentinel = false;

  return new Transform({
    transform(chunk: Buffer, _enc, cb) {
      try {
        buf = Buffer.concat([buf, chunk]);
        if (!headerChecked) {
          if (buf.length < 4) return cb();
          if (!buf.subarray(0, 4).equals(MAGIC)) {
            return cb(new Error("Stream integrity check failed: invalid header"));
          }
          buf = buf.subarray(4);
          headerChecked = true;
        }
        while (buf.length >= 4) {
          const len = buf.readUInt32BE(0);
          if (len > CHUNK_SIZE) {
            return cb(new Error("Stream integrity check failed: invalid chunk size"));
          }
          const frameLen = 4 + 12 + 16 + len;
          if (buf.length < frameLen) break;
          const iv = buf.subarray(4, 16);
          const tag = buf.subarray(16, 32);
          const ct = buf.subarray(32, frameLen);
          buf = buf.subarray(frameLen);

          try {
            const decipher = createDecipheriv("aes-256-gcm", key, iv);
            decipher.setAuthTag(tag);
            const pt = Buffer.concat([decipher.update(ct), decipher.final()]);
            if (len === 0) {
              sawSentinel = true;
            } else {
              this.push(pt);
            }
          } catch {
            return cb(new Error("Stream integrity check failed: authentication failed"));
          }
        }
        cb();
      } catch (e: any) {
        cb(e);
      }
    },
    flush(cb) {
      if (!headerChecked || !sawSentinel || buf.length > 0) {
        return cb(new Error("Stream integrity check failed: truncated stream"));
      }
      cb();
    },
  });
}
