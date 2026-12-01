import Link from "next/link";
import { liveSession } from "@/lib/api";
import HealthOverview from "@/components/HealthOverview";
import { getStats } from "@/lib/stats";
import { fmtBytes } from "@/components/ui";
import { Server, Archive, HardDrive, CalendarClock, Terminal, FolderKanban, FileCode2, KeyRound } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const s = await getStats((await liveSession())!.org);

  const cards = [
    { label: "Total Servers", value: s.servers, sub: `${s.online} online · ${s.offline} offline`, icon: Server, accent: "text-blue-600 bg-blue-50" },
    { label: "Backup Jobs", value: s.backups, sub: `${s.ok} succeeded · ${s.failed} failed`, icon: Archive, accent: "text-emerald-600 bg-emerald-50" },
    { label: "Encrypted Storage", value: fmtBytes(s.storageBytes), sub: "AES-256-GCM at rest", icon: HardDrive, accent: "text-indigo-600 bg-indigo-50" },
    {
      label: "Next Scheduled Run",
      value: s.nextRun ? new Date(s.nextRun).toLocaleString() : "None scheduled",
      sub: s.nextScheduleName || "Configure under Schedules",
      icon: CalendarClock,
      accent: "text-amber-600 bg-amber-50",
    },
  ];

  const quick = [
    { href: "/dashboard/terminal", label: "Open Web Terminal", desc: "Interactive SSH over WSS", icon: Terminal },
    { href: "/dashboard/groups", label: "Server Groups", desc: "Organize & bulk-test hosts", icon: FolderKanban },
    { href: "/dashboard/ssh", label: "SSH Connections", desc: "Keys, passwords & host pins", icon: KeyRound },
    { href: "/dashboard/env", label: "Environment Manager", desc: "Inspect & edit .env files", icon: FileCode2 },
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
        <div className="flex gap-2">
          <Link href="/dashboard/servers" className="rounded-xl bg-white hover:bg-slate-50 border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 shadow-xs transition">
            Manage Servers
          </Link>
          <Link href="/dashboard/backups" className="rounded-xl bg-primary hover:bg-blue-700 px-4 py-2 text-sm font-medium text-white shadow-sm shadow-blue-600/20 transition">
            Run Backup
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="bg-card rounded-2xl border border-slate-200/80 p-5 shadow-sm shadow-slate-900/5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">{c.label}</span>
                <div className={`p-2 rounded-xl ${c.accent}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-semibold text-slate-900 mt-2 truncate">{c.value}</div>
              <div className="text-xs text-slate-500 mt-1 truncate">{c.sub}</div>
            </div>
          );
        })}
      </div>

      <HealthOverview />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {quick.map((q) => {
          const Icon = q.icon;
          return (
            <Link
              key={q.href}
              href={q.href}
              className="group bg-card hover:bg-slate-50/70 rounded-2xl border border-slate-200/80 hover:border-blue-300 p-4 shadow-xs transition flex items-start gap-3"
            >
              <div className="p-2 rounded-xl bg-blue-50 text-blue-600 group-hover:bg-blue-100 transition">
                <Icon className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-medium text-slate-900">{q.label}</div>
                <div className="text-xs text-slate-500 mt-0.5">{q.desc}</div>
              </div>
            </Link>
          );
        })}
      </div>

      {s.servers === 0 && (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center">
          <p className="text-slate-800 font-medium mb-1">No servers connected yet</p>
          <p className="text-xs text-slate-500 mb-4">Add your first Linux host to start SSH monitoring and encrypted backups.</p>
          <Link href="/dashboard/servers" className="inline-block rounded-xl bg-primary hover:bg-blue-700 px-4 py-2 text-sm font-medium text-white shadow-sm shadow-blue-600/20">
            Add your first server
          </Link>
        </div>
      )}
    </div>
  );
}
