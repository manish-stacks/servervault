"use client";
import { useEffect, useState } from "react";
import { Archive, Download, Play, ShieldCheck, RotateCcw, Trash2, CheckCircle2, XCircle, Clock } from "lucide-react";
import { btn, btn2, btnDanger, card, fmtBytes, inp, j } from "@/components/ui";

export default function BackupsPage() {
  const [backups, setBackups] = useState<any[]>([]);
  const [restores, setRestores] = useState<any[]>([]);
  const [servers, setServers] = useState<any[]>([]);
  const [storages, setStorages] = useState<any[]>([]);
  const [showNew, setShowNew] = useState(false);
  const [msg, setMsg] = useState("");
  const [form, setForm] = useState({ server: "", storage: "", name: "", paths: "/var/www", excludes: "*/node_modules, */.git, */.next, */dist, */build, */.cache, */.npm, */.pm2, */.nvm, *.log", includeEnv: true });

  const load = () => {
    j("/api/backups").then((d) => Array.isArray(d) && setBackups(d));
    j("/api/restores").then((d) => Array.isArray(d) && setRestores(d));
    j("/api/servers").then((d) => Array.isArray(d) && setServers(d));
    j("/api/storage").then((d) => Array.isArray(d) && setStorages(d));
  };
  useEffect(() => {
    load();
  }, []);

  const start = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await j("/api/backups", "POST", {
      server: form.server,
      storage: form.storage || undefined,
      name: form.name || undefined,
      paths: form.paths.split(",").map((s) => s.trim()).filter(Boolean),
      excludes: form.excludes.split(",").map((s) => s.trim()).filter(Boolean),
      includeEnv: form.includeEnv,
    });
    if (d.error) return setMsg(d.error);
    setShowNew(false);
    setMsg("Backup job queued.");
    load();
  };

  const verify = async (id: string) => {
    const d = await j(`/api/backups/${id}`, "POST", { action: "verify" });
    setMsg(d.error || "Verification job queued.");
  };

  const restore = async (b: any) => {
    const detail = await j(`/api/backups/${b._id}`);
    const groups = detail.manifest?.groups?.map((g: any) => g.path.replace(/^\//, "")) || [];
    if (!groups.length && !confirm("No manifest cached yet. Queue restore of default paths?")) return;
    if (groups.length && !confirm(`Restore ${groups.length} group(s) to ${b.server?.name} with a safety snapshot first?`)) return;
    const d = await j(`/api/backups/${b._id}`, "POST", { action: "restore", members: groups, snapshot: true, crontab: false });
    setMsg(d.error || "Restore job queued (safety snapshot enabled).");
    load();
  };

  const del = async (id: string) => {
    if (!confirm("Delete this backup archive from storage?")) return;
    const d = await j(`/api/backups/${id}`, "DELETE");
    setMsg(d.error || "Backup deleted.");
    load();
  };

  const statusBadge = (s: string) => {
    if (s === "success") return <span className="inline-flex items-center gap-1 text-xs text-emerald-400"><CheckCircle2 className="w-3.5 h-3.5" /> Success</span>;
    if (s === "failed") return <span className="inline-flex items-center gap-1 text-xs text-red-400"><XCircle className="w-3.5 h-3.5" /> Failed</span>;
    return <span className="inline-flex items-center gap-1 text-xs text-amber-400"><Clock className="w-3.5 h-3.5" /> {s}</span>;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Backups &amp; Restores</h1>
          <p className="text-sm text-slate-500 mt-0.5">Client-side AES-256-GCM encrypted archives streamed to R2/S3.</p>
        </div>
        <button className={btn} onClick={() => setShowNew(!showNew)}>
          <Play className="w-4 h-4" /> New Manual Backup
        </button>
      </div>

      {msg && <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-4 py-2.5 text-sm text-indigo-900 font-medium">{msg}</div>}

      {showNew && (
        <form onSubmit={start} className={`${card} space-y-3`}>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <select className={inp} required value={form.server} onChange={(e) => setForm({ ...form, server: e.target.value })}>
              <option value="">Select server…</option>
              {servers.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
            </select>
            <select className={inp} value={form.storage} onChange={(e) => setForm({ ...form, storage: e.target.value })}>
              <option value="">Default storage provider</option>
              {storages.map((st) => <option key={st._id} value={st._id}>{st.name} ({st.type})</option>)}
            </select>
            <input className={inp} placeholder="Job label (optional)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input className={`${inp} font-mono text-xs`} placeholder="Paths (comma-separated)" value={form.paths} onChange={(e) => setForm({ ...form, paths: e.target.value })} />
            <input className={`${inp} font-mono text-xs`} placeholder="Excludes (comma-separated)" value={form.excludes} onChange={(e) => setForm({ ...form, excludes: e.target.value })} />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input type="checkbox" checked={form.includeEnv} onChange={(e) => setForm({ ...form, includeEnv: e.target.checked })} />
            Auto-discover and include .env files
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" className={btn2} onClick={() => setShowNew(false)}>Cancel</button>
            <button className={btn}>Queue Backup</button>
          </div>
        </form>
      )}

      <div className={`${card} p-0 overflow-x-auto`}>
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase text-slate-500 border-b border-slate-200">
            <tr className="[&>th]:px-5 [&>th]:py-3.5">
              <th>Backup</th>
              <th>Server</th>
              <th>Size</th>
              <th>Status</th>
              <th>Verified</th>
              <th className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {backups.length === 0 ? (
              <tr><td colSpan={6} className="p-8 text-center text-slate-500">No backup jobs yet.</td></tr>
            ) : (
              backups.map((b) => (
                <tr key={b._id} className="hover:bg-slate-50 [&>td]:px-5 [&>td]:py-3.5">
                  <td>
                    <div className="font-medium text-slate-900 flex items-center gap-2">
                      <Archive className="w-4 h-4 text-blue-400" />
                      {b.name}
                    </div>
                    <div className="text-xs text-slate-500">{new Date(b.createdAt).toLocaleString()}</div>
                  </td>
                  <td className="text-xs text-slate-700">{b.server?.name || "—"}</td>
                  <td className="text-xs font-mono text-slate-700">{fmtBytes(b.sizeBytes || 0)}</td>
                  <td>{statusBadge(b.status)}</td>
                  <td className="text-xs text-slate-500">{b.verifyStatus === "ok" || b.verified ? "Verified" : "Unverified"}</td>
                  <td className="text-right space-x-1.5 whitespace-nowrap">
                    {b.status === "success" && (
                      <>
                        <a
                          href={`/api/backups/${b._id}?download=1`}
                          className={btn2}
                          title="Download decrypted .tar.gz"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </a>
                        <button className={btn2} onClick={() => verify(b._id)} title="Verify integrity">
                          <ShieldCheck className="w-3.5 h-3.5" />
                        </button>
                        <button className={btn2} onClick={() => restore(b)} title="Restore">
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                    <button className={btnDanger} onClick={() => del(b._id)}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {restores.length > 0 && (
        <div className={`${card} space-y-3`}>
          <h2 className="font-semibold text-slate-900 text-sm">Recent Restore Jobs</h2>
          <div className="space-y-2">
            {restores.slice(0, 10).map((r) => (
              <div key={r._id} className="flex items-center justify-between text-xs bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5">
                <span>{r.server?.name} ← {r.backup?.name || "Backup"}</span>
                <span className="text-slate-500">{r.status} ({r.progress}%)</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
