import { createCipheriv, createDecipheriv, randomBytes } from "crypto";
// Envelope encryption: random DEK per record, DEK wrapped by MASTER_KEY (env, never in DB).
const master = () => {
  const k = Buffer.from(process.env.MASTER_KEY || "", "base64");
  if (k.length !== 32) throw new Error("MASTER_KEY must be 32 bytes base64");
  return k;
};
const enc = (key: Buffer, data: Buffer) => {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([c.update(data), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64");
};
const dec = (key: Buffer, b64: string) => {
  const b = Buffer.from(b64, "base64"), d = createDecipheriv("aes-256-gcm", key, b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]);
};
export function encryptSecret(obj: unknown) {
  const dek = randomBytes(32);
  return { wrappedKey: enc(master(), dek), data: enc(dek, Buffer.from(JSON.stringify(obj))) };
}
export function decryptSecret<T = any>(p: { wrappedKey: string; data: string }): T {
  return JSON.parse(dec(dec(master(), p.wrappedKey), p.data).toString());
}
// Key rotation: re-wrap a record's data key from OLD to NEW master key without touching the ciphertext.
export function rewrapKey(p: { wrappedKey: string; data: string }, oldKeyB64: string, newKeyB64: string) {
  const o = Buffer.from(oldKeyB64, "base64"), n = Buffer.from(newKeyB64, "base64");
  if (o.length !== 32 || n.length !== 32) throw new Error("Master keys must be 32 bytes base64");
  return { wrappedKey: enc(n, dec(o, p.wrappedKey)), data: p.data };
}
