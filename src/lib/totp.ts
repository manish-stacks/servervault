import { createHmac, randomBytes } from "crypto";
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export const newSecret = () => { let bits = "", s = ""; for (const x of randomBytes(20)) bits += x.toString(2).padStart(8, "0"); for (let i = 0; i < bits.length; i += 5) s += B32[parseInt(bits.slice(i, i + 5), 2)]; return s; };
const unb32 = (s: string) => { let bits = ""; for (const c of s) bits += B32.indexOf(c).toString(2).padStart(5, "0"); const o: number[] = []; for (let i = 0; i + 8 <= bits.length; i += 8) o.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(o); };
export function totp(secret: string, t = Date.now(), digits = 6) {
  const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(Math.floor(t / 30000)));
  const h = createHmac("sha1", unb32(secret)).update(b).digest(), o = h[19] & 15;
  return String((((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 10 ** digits).padStart(digits, "0");
}
// Returns the matched 30-second step (±1 window) or null; callers store it to reject replays.
export function verifyTotp(secret: string, code: string, t = Date.now()): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  for (const d of [-1, 0, 1]) if (totp(secret, t + d * 30000) === code) return Math.floor(t / 30000) + d;
  return null;
}
export const otpauth = (secret: string, email: string) => `otpauth://totp/ServerVault:${encodeURIComponent(email)}?secret=${secret}&issuer=ServerVault`;
