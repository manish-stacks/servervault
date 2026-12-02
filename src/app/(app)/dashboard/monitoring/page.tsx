"use client";
import { useEffect, useState } from "react";
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { Activity, AlertTriangle, CheckCircle2, Cpu, HardDrive, MemoryStick, Network, RefreshCw } from "lucide-react";
import { btn, btn2, card, fmtBytes, inp, j } from "@/components/ui";

function fmtUptime(sec?: number) {
  if (!sec || sec <= 0) return "—";
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

function barColor(pct: number) {
  if (pct >= 85) return "bg-red-500";
  if (pct >= 65) return "bg-amber-500";
  return "bg-emerald-500";
}

export default function MonitoringPage() {
  const [data, setData] = useState<any>(null);
  const [selected, setSelected] = useState("");
  const [history, setHistory] = useState<any[]>([]);
  const [polling, setPolling] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [alertPage, setAlertPage] = useState(1);
  const [msg, setMsg] = useState("");

  const loadHistory = (id: string) => {
    if (!id) return;
    j(`/api/monitoring?server=${id}`).then((d) => !d.error && setHistory(d.metrics || []));
  };

  const load = (page = alertPage) =>
    j(`/api/monitoring?alertPage=${page}&alertLimit=10`).then((d) => {
      if (!d.error) {
        setData(d);
        setSelected((prev) => prev || d.servers?.[0]?._id || "");
      }
    });

  useEffect(() => {
    load(alertPage);
  }, [alertPage]);

  useEffect(() => {
    if (selected) loadHistory(selected);
  }, [selected]);

  useEffect(() => {
    if (!autoRefresh || !selected) return;
    const id = setInterval(() => {
      load(alertPage);
      loadHistory(selected);
    }, 15000);
    return () => clearInterval(id);
  }, [autoRefresh, selected, alertPage]);

  const pollNow = async () => {
    if (!selected || polling) return;
    setPolling(true);
    setMsg("");
    const d = await j("/api/monitoring", "POST", { action: "poll", serverId: selected });
    setPolling(false);
    if (d.error) return setMsg(d.error);
    await load();
    await loadHistory(selected);
  };

  const resolve = async (alertId: string) => {
    await j("/api/monitoring", "POST", { alertId });
    load();
  };

  const latest = history[history.length - 1] || (selected ? data?.latest?.[selected] : null);
  const srv = (data?.servers || []).find((s: any) => s._id === selected);

  const chartData = history.map((m) => ({
    time: new Date(m.ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    cpu: m.cpu ?? 0,
    mem: m.mem ?? 0,
    disk: m.disk ?? 0,
  }));

  const cpu = latest?.cpu ?? 0;
  const mem = latest?.mem ?? 0;
  const disk = latest?.disk ?? 0;
  const procs: any[] = latest?.procs || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">SSH-Based Monitoring</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Agentless telemetry collected over SSH — CPU, memory, disk, network, and top processes.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <select className={`${inp} w-56`} value={selected} onChange={(e) => setSelected(e.target.value)}>
            <option value="">Select server…</option>
            {(data?.servers || []).map((s: any) => (
              <option key={s._id} value={s._id}>
                {s.name} ({s.status})
              </option>
            ))}
          </select>
          <button className={btn} disabled={!selected || polling} onClick={pollNow}>
            <RefreshCw className={`w-4 h-4 ${polling ? "animate-spin" : ""}`} />
            {polling ? "Polling…" : "Poll Now"}
          </button>
          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="accent-indigo-600"
            />
            Auto (15s)
          </label>
        </div>
      </div>

      {msg && (
        <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-4 py-2.5 text-sm text-indigo-900 font-medium">
          {msg}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className={card}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">CPU Utilization</span>
            <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200/70">
              <Cpu className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-semibold text-slate-900 mt-2">{latest ? `${cpu}%` : "—"}</div>
          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-2">
            <div className={`h-full ${barColor(cpu)} transition-all`} style={{ width: `${cpu}%` }} />
          </div>
          <div className="text-xs text-slate-500 mt-2">
            {latest ? `Load: ${latest.load1 ?? 0} / ${latest.load5 ?? 0} / ${latest.load15 ?? 0} (${latest.cores ?? 1}c)` : "No sample yet"}
          </div>
        </div>

        <div className={card}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Memory Usage</span>
            <div className="p-2 rounded-xl bg-cyan-50 text-cyan-600 ring-1 ring-cyan-200/70">
              <MemoryStick className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-semibold text-slate-900 mt-2">{latest ? `${mem}%` : "—"}</div>
          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-2">
            <div className={`h-full ${barColor(mem)} transition-all`} style={{ width: `${mem}%` }} />
          </div>
          <div className="text-xs text-slate-500 mt-2">
            {latest?.memTotalMb ? `${(latest.memTotalMb / 1024).toFixed(1)} GB total RAM` : "No sample yet"}
          </div>
        </div>

        <div className={card}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Disk Usage (/)</span>
            <div className="p-2 rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-200/70">
              <HardDrive className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-semibold text-slate-900 mt-2">{latest ? `${disk}%` : "—"}</div>
          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-2">
            <div className={`h-full ${barColor(disk)} transition-all`} style={{ width: `${disk}%` }} />
          </div>
          <div className="text-xs text-slate-500 mt-2">
            {latest?.diskTotalGb ? `${latest.diskTotalGb} GB root volume` : "No sample yet"}
          </div>
        </div>

        <div className={card}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Uptime &amp; Network</span>
            <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/70">
              <Network className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-semibold text-slate-900 mt-2">{fmtUptime(latest?.uptime)}</div>
          <div className="text-xs text-slate-600 mt-2">
            {latest ? `↓ ${fmtBytes(latest.rxBps || 0)}/s · ↑ ${fmtBytes(latest.txBps || 0)}/s` : "—"}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {latest?.sshMs ? `SSH latency: ${latest.sshMs} ms` : srv?.os || "Click Poll Now to sample"}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className={`${card} xl:col-span-2 space-y-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <div className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600">
                <Activity className="w-4 h-4" />
              </div>
              Resource History
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-indigo-600" /> CPU</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-cyan-500" /> Mem</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Disk</span>
            </div>
          </div>
          {chartData.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              No metrics recorded for this server yet. Click <span className="font-medium text-slate-800">Poll Now</span> to fetch live telemetry.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="time" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis stroke="#64748b" fontSize={11} domain={[0, 100]} unit="%" tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#ffffff",
                      border: "1px solid #e2e8f0",
                      borderRadius: 12,
                      fontSize: 12,
                      color: "#0f172a",
                      boxShadow: "0 4px 12px rgba(15,23,42,0.08)",
                    }}
                  />
                  <Area type="monotone" dataKey="cpu" name="CPU %" stroke="#4f46e5" strokeWidth={2} fill="#4f46e5" fillOpacity={0.14} />
                  <Area type="monotone" dataKey="mem" name="Mem %" stroke="#06b6d4" strokeWidth={2} fill="#06b6d4" fillOpacity={0.14} />
                  <Area type="monotone" dataKey="disk" name="Disk %" stroke="#f59e0b" strokeWidth={2} fill="#f59e0b" fillOpacity={0.1} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className={`${card} space-y-3`}>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Top Processes</h2>
            {latest?.ts && (
              <span className="text-[11px] text-slate-400">
                {new Date(latest.ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
              </span>
            )}
          </div>
          {procs.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">No process data captured yet.</div>
          ) : (
            <table className="w-full text-xs">
              <thead className="text-left text-[11px] uppercase text-slate-400 border-b border-slate-200">
                <tr>
                  <th className="py-2">Process</th>
                  <th className="py-2 text-right">CPU</th>
                  <th className="py-2 text-right">Mem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {procs.map((p, idx) => (
                  <tr key={`${p.name}-${idx}`}>
                    <td className="py-2 font-mono text-slate-800 truncate max-w-[140px]">{p.name}</td>
                    <td className="py-2 text-right font-medium text-indigo-600">{p.cpu}%</td>
                    <td className="py-2 text-right text-slate-600">{p.mem}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div className={`${card} space-y-3`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <AlertTriangle className="w-4 h-4 text-amber-500" /> Alerts
            {typeof data?.alertTotal === "number" && (
              <span className="text-xs font-normal text-slate-500">({data.alertTotal})</span>
            )}
          </div>
          {(data?.alertPages || 1) > 1 && (
            <div className="flex items-center gap-2 text-xs">
              <button
                className={`${btn2} py-1 px-2.5 text-xs`}
                disabled={alertPage <= 1}
                onClick={() => setAlertPage((p) => Math.max(1, p - 1))}
              >
                Prev
              </button>
              <span className="text-slate-600 font-medium">
                Page {alertPage} of {data.alertPages}
              </span>
              <button
                className={`${btn2} py-1 px-2.5 text-xs`}
                disabled={alertPage >= data.alertPages}
                onClick={() => setAlertPage((p) => Math.min(data.alertPages, p + 1))}
              >
                Next
              </button>
            </div>
          )}
        </div>
        {(data?.alerts || []).length === 0 ? (
          <div className="py-6 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" /> No alerts recorded. All systems nominal.
          </div>
        ) : (
          <div className="space-y-2">
            {data.alerts.map((a: any) => (
              <div key={a._id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 border border-slate-200/80 px-4 py-3 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900">{a.server?.name}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                        a.severity === "critical" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"
                      }`}
                    >
                      {a.severity}
                    </span>
                  </div>
                  <p className="text-slate-700 mt-0.5">{a.message}</p>
                  <div className="text-slate-400 mt-0.5">{new Date(a.openedAt).toLocaleString()}</div>
                </div>
                {a.status === "open" ? (
                  <button className={btn2} onClick={() => resolve(a._id)}>Resolve</button>
                ) : (
                  <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">
                    Resolved
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
