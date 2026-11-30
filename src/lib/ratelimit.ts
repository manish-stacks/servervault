import IORedis from "ioredis";
const g = globalThis as any, mem = new Map<string, { n: number; t: number }>();
export const clientIp = (req: Request) => (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "local";
// Fixed-window limiter. Uses Redis (shared across processes); falls back to process memory if Redis is unavailable.
export async function rateLimit(key: string, limit: number, windowSec: number): Promise<boolean> {
  if (process.env.REDIS_URL) {
    try {
      g._rl ||= new IORedis(process.env.REDIS_URL, { maxRetriesPerRequest: 1, enableOfflineQueue: false });
      const k = `rl:${key}`, n = await g._rl.incr(k); if (n === 1) await g._rl.expire(k, windowSec); return n <= limit;
    } catch { /* fall through */ }
  }
  const now = Date.now(), e = mem.get(key); if (!e || now - e.t > windowSec * 1000) { mem.set(key, { n: 1, t: now }); return true; } return ++e.n <= limit;
}
