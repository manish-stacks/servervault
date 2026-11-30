"use client";
import { useEffect, useState } from "react";
import { ScrollText } from "lucide-react";
import { card, inp, j } from "@/components/ui";

export default function AuditPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [q, setQ] = useState("");

  useEffect(() => {
    j("/api/audit").then((d) => Array.isArray(d) && setLogs(d));
  }, []);

  const filtered = logs.filter(
    (l) =>
      !q ||
      l.action?.toLowerCase().includes(q.toLowerCase()) ||
      l.target?.toLowerCase().includes(q.toLowerCase()) ||
      l.user?.email?.toLowerCase().includes(q.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">Audit Logs</h1>
          <p className="text-sm text-slate-400 mt-0.5">Immutable record of authentication, SSH, backup, and team events.</p>
        </div>
        <input className={`${inp} w-64`} placeholder="Filter action, user, target…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <div className={`${card} p-0 overflow-x-auto`}>
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase text-slate-500 border-b border-white/[0.06]">
            <tr className="[&>th]:px-5 [&>th]:py-3">
              <th>Time</th>
              <th>User</th>
              <th>Action</th>
              <th>Target</th>
              <th>IP</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05]">
            {filtered.length === 0 ? (
              <tr><td colSpan={5} className="p-8 text-center text-slate-500">No audit entries found.</td></tr>
            ) : (
              filtered.map((l) => (
                <tr key={l._id} className="[&>td]:px-5 [&>td]:py-3 text-xs">
                  <td className="text-slate-400 whitespace-nowrap">{new Date(l.createdAt).toLocaleString()}</td>
                  <td className="text-slate-200">{l.user?.email || "system"}</td>
                  <td>
                    <span className="inline-flex items-center gap-1.5 font-mono text-blue-300">
                      <ScrollText className="w-3 h-3" /> {l.action}
                    </span>
                  </td>
                  <td className="font-mono text-slate-400 truncate max-w-xs">{l.target || "—"}</td>
                  <td className="font-mono text-slate-500">{l.ip || "—"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
