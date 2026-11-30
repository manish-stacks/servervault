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
    { label: "Total Servers", value: s.servers, sub: `${s.online} online · ${s.offline} offline`, icon: Server, accent: "text-blue-400" },
    { label: "Backup Jobs", value: s.backups, sub: `${s.ok} succeeded · ${s.failed} failed`, icon: Archive, accent: "text-emerald-400" },
    { label: "Encrypted Storage", value: fmtBytes(s.storageBytes), sub: "AES-256-GCM at rest", icon: HardDrive, accent: "text-indigo-400" },
    {
      label: "Next Scheduled Run",
      value: s.nextRun ? new Date(s.nextRun).toLocaleString() : "None scheduled",
      sub: s.nextScheduleName || "Configure under Schedules",
      icon: CalendarClock,
      accent: "text-amber-400",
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
          <h1 className="text-2xl font-semibold tracking-tight text-white">Infrastructure Overview</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Real-time SSH telemetry, encrypted backup status, and fleet health.
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/dashboard/servers" className="rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 px-3.5 py-2 text-sm font-medium transition">
            Manage Servers
          </Link>
          <Link href="/dashboard/backups" className="rounded-xl bg-primary hover:bg-primary/90 px-4 py-2 text-sm font-medium text-white transition">
            Run Backup
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="bg-card/90 rounded-2xl border border-white/[0.07] p-5 shadow-lg shadow-black/20">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">{c.label}</span>
                <Icon className={`w-4 h-4 ${c.accent}`} />
              </div>
              <div className="text-2xl font-semibold text-white mt-2 truncate">{c.value}</div>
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
              className="group bg-card/70 hover:bg-card rounded-2xl border border-white/[0.06] hover:border-primary/40 p-4 transition flex items-start gap-3"
            >
              <div className="p-2 rounded-xl bg-primary/10 text-blue-400 group-hover:bg-primary/20 transition">
                <Icon className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-medium text-slate-100">{q.label}</div>
                <div className="text-xs text-slate-500 mt-0.5">{q.desc}</div>
              </div>
            </Link>
          );
        })}
      </div>

      {s.servers === 0 && (
        <div className="bg-card/60 rounded-2xl border border-dashed border-white/15 p-10 text-center">
          <p className="text-slate-300 font-medium mb-1">No servers connected yet</p>
          <p className="text-xs text-slate-500 mb-4">Add your first Linux host to start SSH monitoring and encrypted backups.</p>
          <Link href="/dashboard/servers" className="inline-block rounded-xl bg-primary px-4 py-2 text-sm font-medium text-white">
            Add your first server
          </Link>
        </div>
      )}
    </div>
  );
}
