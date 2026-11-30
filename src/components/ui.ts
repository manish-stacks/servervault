export const card =
  "bg-card/90 backdrop-blur rounded-2xl border border-white/[0.07] p-5 shadow-lg shadow-black/20";

export const inp =
  "w-full rounded-xl bg-bg/80 border border-white/10 px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 outline-none focus:border-primary focus:ring-1 focus:ring-primary/40 transition";

export const btn =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-primary hover:bg-primary/90 px-4 py-2 text-sm font-medium text-white shadow-sm shadow-primary/20 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer";

export const btn2 =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/10 px-3.5 py-2 text-sm font-medium text-slate-200 disabled:opacity-50 transition cursor-pointer";

export const btnDanger =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-bad/15 hover:bg-bad/25 border border-bad/30 px-3.5 py-2 text-sm font-medium text-red-300 disabled:opacity-50 transition cursor-pointer";

export async function j(url: string, method = "GET", body?: unknown): Promise<any> {
  try {
    const res = await fetch(url, {
      method,
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch {
      return res.ok ? { ok: true } : { error: `HTTP ${res.status}` };
    }
  } catch (e: any) {
    return { error: e?.message || "Network error" };
  }
}

export function fmtBytes(b: number): string {
  if (!b) return "0 B";
  const u = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  let n = b;
  while (n >= 1024 && i < u.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n.toFixed(1)} ${u[i]}`;
}
