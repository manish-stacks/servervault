import { describe, it, expect } from "vitest";
import { randomBytes } from "crypto";
import { Readable, Writable } from "stream";
import { pipeline } from "stream/promises";
import { encryptSecret, decryptSecret, rewrapKey } from "@/lib/crypto";
import { encryptStream, decryptStream } from "@/lib/streamcrypto";
const run = async (src: Buffer[], ...t: any[]) => { const out: Buffer[] = []; await (pipeline as any)(Readable.from(src), ...t, new Writable({ write(c, _, cb) { out.push(c); cb(); } })); return Buffer.concat(out); };
describe("credential encryption", () => {
  it("round-trips and never stores plaintext", () => {
    const p = encryptSecret({ password: "hunter2-secret", privateKey: "KEY" });
    expect(JSON.stringify(p)).not.toContain("hunter2"); expect(decryptSecret(p)).toEqual({ password: "hunter2-secret", privateKey: "KEY" });
  });
  it("uses a fresh data key per record", () => { const a = encryptSecret({ x: 1 }), b = encryptSecret({ x: 1 }); expect(a.wrappedKey).not.toBe(b.wrappedKey); expect(a.data).not.toBe(b.data); });
  it("detects tampering", () => { const p = encryptSecret({ x: 1 }), b = Buffer.from(p.data, "base64"); b[20] ^= 1; expect(() => decryptSecret({ ...p, data: b.toString("base64") })).toThrow(); });
  it("rotates the master key without touching ciphertext", () => {
    const old = process.env.MASTER_KEY!, next = randomBytes(32).toString("base64"), p = encryptSecret({ s: "v" }), r = rewrapKey(p, old, next);
    expect(r.data).toBe(p.data); process.env.MASTER_KEY = next; expect(decryptSecret(r)).toEqual({ s: "v" });
    process.env.MASTER_KEY = old; expect(() => decryptSecret(r)).toThrow();
  });
});
describe("backup stream encryption", () => {
  const data = randomBytes(300000);
  it("round-trips across chunk boundaries", async () => { const k = randomBytes(32); expect((await run([data.subarray(0, 7), data.subarray(7)], encryptStream(k), decryptStream(k))).equals(data)).toBe(true); });
  it("handles empty input", async () => { const k = randomBytes(32); expect((await run([], encryptStream(k), decryptStream(k))).length).toBe(0); });
  it("rejects tampered or wrong-key data", async () => {
    const k = randomBytes(32), enc = await run([data], encryptStream(k)), t = Buffer.from(enc); t[1000] ^= 1;
    await expect(run([t], decryptStream(k))).rejects.toThrow(/integrity/i); await expect(run([enc], decryptStream(randomBytes(32)))).rejects.toThrow(/integrity/i);
  });
});
