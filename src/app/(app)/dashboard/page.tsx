import Link from "next/link";
import { liveSession } from "@/lib/api";
import HealthOverview from "@/components/HealthOverview";
import { getStats } from "@/lib/stats";
import { fmtBytes } from "@/components/ui";
import { Server, Archive, HardDrive, CalendarClock, Terminal, FolderKanban, FileCode2, KeyRound, FolderOpen, Activity } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const s = await getStats((await liveSession())!.org);

  const cards = [
    { label: "Total Servers", value: s.servers, sub: `${s.online} online · ${s.offline} offline`, icon: Server, accent: "text-indigo-600 bg-indigo-50 ring-1 ring-indigo-200/70" },
    { label: "Backup Jobs", value: s.backups, sub: `${s.ok} succeeded · ${s.failed} failed`, icon: Archive, accent: "text-emerald-600 bg-emerald-50 ring-1 ring-emerald-200/70" },
    { label: "Encrypted Storage", value: fmtBytes(s.storageBytes), sub: "AES-256-GCM at rest", icon: HardDrive, accent: "text-cyan-600 bg-cyan-50 ring-1 ring-cyan-200/70" },
    {
      label: "Next Scheduled Run",
      value: s.nextRun ? new Date(s.nextRun).toLocaleString() : "None scheduled",
      sub: s.nextScheduleName || "Configure under Schedules",
      icon: CalendarClock,
      accent: "text-amber-600 bg-amber-50 ring-1 ring-amber-200/70",
    },
  ];

  const quick = [
    { href: "/dashboard/terminal", label: "Open Web Terminal", desc: "Interactive SSH over WSS", icon: Terminal, accent: "bg-indigo-50 text-indigo-600 group-hover:bg-indigo-100" },
    { href: "/dashboard/groups", label: "Server Groups", desc: "Organize & bulk-test hosts", icon: FolderKanban, accent: "bg-violet-50 text-violet-600 group-hover:bg-violet-100" },
    { href: "/dashboard/ssh", label: "SSH Connections", desc: "Keys, passwords & host pins", icon: KeyRound, accent: "bg-cyan-50 text-cyan-600 group-hover:bg-cyan-100" },
    { href: "/dashboard/env", label: "Environment Manager", desc: "Inspect & edit .env files", icon: FileCode2, accent: "bg-emerald-50 text-emerald-600 group-hover:bg-emerald-100" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Infrastructure Overview</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Real-time SSH telemetry, encrypted backup status, and fleet health.
          </p>
        </div>
        <div className="flex gap-2.5">
          <Link href="/dashboard/servers" className="rounded-xl bg-white hover:bg-slate-50 border border-slate-200/90 px-3.5 py-2 text-sm font-medium text-slate-700 shadow-xs transition">
            Manage Servers
          </Link>
          <Link href="/dashboard/backups" className="rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-sm font-medium text-white shadow-sm shadow-indigo-600/25 transition">
            Run Backup
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="bg-card rounded-2xl border border-slate-200/90 p-5 shadow-sm shadow-slate-900/5 hover:border-slate-300/90 transition">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">{c.label}</span>
                <div className={`p-2 rounded-xl ${c.accent}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-semibold text-slate-900 mt-2.5 truncate">{c.value}</div>
              <div className="text-xs text-slate-500 mt-1 truncate">{c.sub}</div>
            </div>
          );
        })}
      </div>

      <HealthOverview />

      {s.serverList.length > 0 && (
        <div className="bg-card rounded-2xl border border-slate-200/90 p-5 shadow-sm shadow-slate-900/5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Connected Fleet</h2>
              <p className="text-xs text-slate-500 mt-0.5">Jump directly into a server&apos;s terminal, files, .env config, or backups.</p>
            </div>
            <Link href="/dashboard/servers" className="text-xs font-medium text-indigo-600 hover:text-indigo-700 hover:underline">
              All servers →
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {s.serverList.map((srv: any) => (
              <div key={srv._id} className="py-3 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${srv.status === "online" ? "bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/70" : "bg-slate-100 text-slate-500 ring-1 ring-slate-200"}`}>
                    <Server className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900 truncate">{srv.name}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${srv.status === "online" ? "bg-emerald-50 text-emerald-700 border border-emerald-200/80" : "bg-slate-100 text-slate-600 border border-slate-200"}`}>
                        {srv.status}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      {srv.host}{srv.os ? ` · ${srv.os}` : ""}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Link href={`/dashboard/terminal?server=${srv._id}`} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition">
                    <Terminal className="w-3.5 h-3.5 text-cyan-400" /> Terminal
                  </Link>
                  <Link href={`/dashboard/files?server=${srv._id}`} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium transition">
                    <FolderOpen className="w-3.5 h-3.5 text-indigo-600" /> Files
                  </Link>
                  <Link href={`/dashboard/env?server=${srv._id}`} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium transition">
                    <FileCode2 className="w-3.5 h-3.5 text-emerald-600" /> .env
                  </Link>
                  <Link href={`/dashboard/monitoring`} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium transition">
                    <Activity className="w-3.5 h-3.5 text-amber-600" /> Metrics
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {quick.map((q) => {
          const Icon = q.icon;
          return (
            <Link
              key={q.href}
              href={q.href}
              className="group bg-card hover:bg-white rounded-2xl border border-slate-200/90 hover:border-indigo-300/80 p-4 shadow-xs hover:shadow-md hover:shadow-indigo-950/5 transition flex items-start gap-3"
            >
              <div className={`p-2.5 rounded-xl transition ${q.accent}`}>
                <Icon className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-medium text-slate-900 group-hover:text-indigo-700 transition">{q.label}</div>
                <div className="text-xs text-slate-500 mt-0.5">{q.desc}</div>
              </div>
            </Link>
          );
        })}
      </div>

      {s.servers === 0 && (
        <div className="bg-gradient-to-br from-white via-white to-indigo-50/50 rounded-2xl border border-slate-200/90 p-10 text-center shadow-sm shadow-slate-900/5">
          <div className="mx-auto mb-3 h-11 w-11 rounded-2xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200/70 flex items-center justify-center">
            <Server className="w-5 h-5" />
          </div>
          <p className="text-slate-900 font-semibold mb-1">No servers connected yet</p>
          <p className="text-xs text-slate-500 mb-5 max-w-md mx-auto">Add your first Linux host to start agentless SSH monitoring, web terminal access, and encrypted backups.</p>
          <Link href="/dashboard/servers" className="inline-block rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-sm font-medium text-white shadow-sm shadow-indigo-600/25 transition">
            Add your first server
          </Link>
        </div>
      )}
    </div>
  );
}
