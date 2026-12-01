"use client";
import { useEffect, useState } from "react";
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip } from "recharts";
import { Activity, AlertTriangle, CheckCircle2 } from "lucide-react";
import { btn2, card, inp, j } from "@/components/ui";

export default function MonitoringPage() {
  const [data, setData] = useState<any>(null);
  const [selected, setSelected] = useState("");
  const [history, setHistory] = useState<any[]>([]);

  const load = () =>
    j("/api/monitoring").then((d) => {
      if (!d.error) {
        setData(d);
        if (!selected && d.servers?.[0]?._id) {
          setSelected(d.servers[0]._id);
        }
      }
    });

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!selected) return;
    j(`/api/monitoring?server=${selected}`).then((d) => setHistory(d.metrics || []));
  }, [selected]);

  const resolve = async (alertId: string) => {
    await j("/api/monitoring", "POST", { alertId });
    load();
  };

  const chartData = history.map((m) => ({
    time: new Date(m.ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    cpu: m.cpu ?? 0,
    mem: m.mem ?? 0,
    disk: m.disk ?? 0,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">SSH-Based Monitoring</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Agentless telemetry collected periodically over SSH — no remote daemon or agent required.
          </p>
        </div>
        <select className={`${inp} w-64`} value={selected} onChange={(e) => setSelected(e.target.value)}>
          <option value="">Select server…</option>
          {(data?.servers || []).map((s: any) => (
            <option key={s._id} value={s._id}>{s.name} ({s.status})</option>
          ))}
        </select>
      </div>

      <div className={`${card} space-y-4`}>
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Activity className="w-4 h-4 text-blue-400" /> Resource History
        </div>
        {chartData.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">No metrics recorded for this server yet.</div>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <XAxis dataKey="time" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748b" fontSize={11} domain={[0, 100]} unit="%" tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ backgroundColor: "#0f172a", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 12, fontSize: 12 }} />
                <Area type="monotone" dataKey="cpu" name="CPU %" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.18} />
                <Area type="monotone" dataKey="mem" name="Mem %" stroke="#10b981" fill="#10b981" fillOpacity={0.15} />
                <Area type="monotone" dataKey="disk" name="Disk %" stroke="#f59e0b" fill="#f59e0b" fillOpacity={0.12} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className={`${card} space-y-3`}>
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <AlertTriangle className="w-4 h-4 text-amber-400" /> Alerts
        </div>
        {(data?.alerts || []).length === 0 ? (
          <div className="py-6 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" /> No alerts recorded.
          </div>
        ) : (
          <div className="space-y-2">
            {data.alerts.map((a: any) => (
              <div key={a._id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 text-xs">
                <div>
                  <span className="font-semibold text-slate-900">{a.server?.name}</span> · <span className="text-slate-700">{a.message}</span>
                  <div className="text-slate-500 mt-0.5">{new Date(a.openedAt).toLocaleString()}</div>
                </div>
                {a.status === "open" ? (
                  <button className={btn2} onClick={() => resolve(a._id)}>Resolve</button>
                ) : (
                  <span className="text-emerald-400">Resolved</span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
