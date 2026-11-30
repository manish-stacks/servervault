// CSRF defence for cookie auth: state-changing requests must come from our own origin (Origin header, or Sec-Fetch-Site as fallback).
export function csrfOk(req: Request): boolean {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return true;
  const o = req.headers.get("origin"), host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  if (o) { try { return new URL(o).host === host || (process.env.APP_ORIGIN || "").split(",").map((s) => s.trim()).includes(o); } catch { return false; } }
  return req.headers.get("sec-fetch-site") === "same-origin";
}
