export const card =
  "bg-card rounded-2xl border border-slate-200/90 p-5 shadow-sm shadow-slate-900/5";

export const inp =
  "w-full rounded-xl bg-white border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition";

export const btn =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-sm font-medium text-white shadow-sm shadow-indigo-600/25 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer";

export const btn2 =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/90 px-3.5 py-2 text-sm font-medium text-slate-700 shadow-xs disabled:opacity-50 transition cursor-pointer";

export const btnDanger =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 px-3.5 py-2 text-sm font-medium text-red-600 disabled:opacity-50 transition cursor-pointer";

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
