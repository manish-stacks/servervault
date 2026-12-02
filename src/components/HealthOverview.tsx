"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from "recharts";
import { Activity, AlertTriangle, CheckCircle2, Server } from "lucide-react";
import { card, j } from "./ui";

export default function HealthOverview() {
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    j("/api/monitoring").then((d) => !d.error && setData(d));
  }, []);

  if (!data) {
    return (
      <div className={`${card} animate-pulse h-56 flex items-center justify-center text-slate-500 text-sm`}>
        Loading SSH monitoring telemetry…
      </div>
    );
  }

  const servers: any[] = data.servers || [];
  const latest: Record<string, any> = data.latest || {};
  const openAlerts: any[] = (data.alerts || []).filter((a: any) => a.status === "open");

  const chartData = servers.map((s) => {
    const m = latest[s._id] || {};
    return {
      name: s.name,
      cpu: m.cpu ?? 0,
      mem: m.mem ?? 0,
      disk: m.disk ?? 0,
    };
  });

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
      <div className={`${card} xl:col-span-2 flex flex-col`}>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600">
              <Activity className="w-4 h-4" />
            </div>
            <h2 className="font-semibold text-sm text-slate-900">SSH-Based Resource Utilization</h2>
          </div>
          <Link href="/dashboard/monitoring" className="text-xs text-indigo-600 hover:text-indigo-700 hover:underline font-medium">
            Full telemetry →
          </Link>
        </div>
        {chartData.length === 0 ? (
          <div className="flex-1 grid place-items-center py-10 text-sm text-slate-500">
            No servers polled yet. Monitoring runs agentlessly over SSH.
          </div>
        ) : (
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} barGap={4}>
                <XAxis dataKey="name" stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748b" fontSize={12} domain={[0, 100]} unit="%" tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{ backgroundColor: "#ffffff", border: "1px solid #e2e8f0", borderRadius: 12, fontSize: 12, color: "#0f172a", boxShadow: "0 4px 12px rgba(15,23,42,0.08)" }}
                />
                <Bar dataKey="cpu" name="CPU %" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                <Bar dataKey="mem" name="Mem %" fill="#06b6d4" radius={[4, 4, 0, 0]} />
                <Bar dataKey="disk" name="Disk %" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className={`${card} flex flex-col`}>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-500" />
            <h2 className="font-semibold text-sm text-slate-900">Open Alerts ({openAlerts.length})</h2>
          </div>
          <Link href="/dashboard/monitoring" className="text-xs text-slate-500 hover:text-slate-900 font-medium">
            Manage
          </Link>
        </div>
        {openAlerts.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
            <CheckCircle2 className="w-8 h-8 text-emerald-500 mb-2" />
            <p className="text-sm font-medium text-slate-800">All systems nominal</p>
            <p className="text-xs text-slate-500 mt-1">No active CPU, memory, disk, or reachability alerts.</p>
          </div>
        ) : (
          <div className="space-y-2.5 overflow-y-auto max-h-56">
            {openAlerts.slice(0, 6).map((a) => (
              <div key={a._id} className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 text-xs">
                <div className="flex items-center justify-between mb-1">
                  <span className="font-medium text-slate-800 flex items-center gap-1.5">
                    <Server className="w-3.5 h-3.5 text-slate-400" />
                    {a.server?.name || "Server"}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                      a.severity === "critical" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"
                    }`}
                  >
                    {a.severity}
                  </span>
                </div>
                <p className="text-slate-600">{a.message}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
