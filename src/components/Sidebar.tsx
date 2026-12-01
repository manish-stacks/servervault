"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard, Activity, Bell, Server, FolderKanban, KeyRound,
  Terminal, FolderOpen, FileCode2, Cloud, Archive, CalendarClock,
  HardDrive, Database, Users, ShieldCheck, ScrollText, LogOut, Menu, X,
} from "lucide-react";
import { useState } from "react";

const GROUPS = [
  {
    label: "Overview",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/dashboard/monitoring", label: "Monitoring", icon: Activity },
      { href: "/dashboard/notifications", label: "Notifications", icon: Bell },
    ],
  },
  {
    label: "Infrastructure",
    items: [
      { href: "/dashboard/servers", label: "Servers", icon: Server },
      { href: "/dashboard/groups", label: "Server Groups", icon: FolderKanban },
      { href: "/dashboard/ssh", label: "SSH Connections", icon: KeyRound },
      { href: "/dashboard/terminal", label: "Web Terminal", icon: Terminal },
      { href: "/dashboard/files", label: "File Manager", icon: FolderOpen },
      { href: "/dashboard/env", label: "Environment Manager", icon: FileCode2 },
      { href: "/dashboard/aws", label: "AWS Discovery", icon: Cloud },
    ],
  },
  {
    label: "Data & Backups",
    items: [
      { href: "/dashboard/backups", label: "Backups & Restores", icon: Archive },
      { href: "/dashboard/schedules", label: "Schedules", icon: CalendarClock },
      { href: "/dashboard/storage", label: "Storage Providers", icon: HardDrive },
      { href: "/dashboard/databases", label: "Databases", icon: Database },
    ],
  },
  {
    label: "Administration",
    items: [
      { href: "/dashboard/team", label: "Team & Access", icon: Users },
      { href: "/dashboard/security", label: "Security & 2FA", icon: ShieldCheck },
      { href: "/dashboard/audit", label: "Audit Logs", icon: ScrollText },
    ],
  },
];

export default function Sidebar() {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
  };

  const navContent = (
    <div className="flex flex-col h-full bg-side border-r border-slate-200/80 w-64 select-none">
      <div className="flex items-center gap-3 px-5 h-16 border-b border-slate-200/80">
        <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center shadow-md shadow-blue-600/20">
          <ShieldCheck className="w-5 h-5 text-white" />
        </div>
        <div>
          <div className="font-semibold text-sm tracking-tight text-slate-900">ServerVault</div>
          <div className="text-[11px] text-slate-500">Encrypted Ops Console</div>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {GROUPS.map((g) => (
          <div key={g.label}>
            <div className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {g.label}
            </div>
            <div className="space-y-0.5">
              {g.items.map((item) => {
                const Icon = item.icon;
                const active = item.href === "/dashboard" ? path === "/dashboard" : path.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm transition ${
                      active
                        ? "bg-blue-50 text-blue-700 font-medium border border-blue-200/70"
                        : "text-slate-600 hover:text-slate-900 hover:bg-slate-100/80"
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? "text-blue-600" : "text-slate-400"}`} />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-slate-200/80">
        <button
          onClick={logout}
          className="flex items-center gap-2.5 w-full px-3 py-2 rounded-xl text-sm text-slate-600 hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <div className="lg:hidden fixed top-3 left-3 z-40">
        <button
          onClick={() => setOpen(!open)}
          className="p-2 rounded-xl bg-white border border-slate-200 text-slate-700 shadow-sm"
          aria-label="Toggle navigation"
        >
          {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>
      {open && (
        <div className="lg:hidden fixed inset-0 z-30 bg-slate-900/30 backdrop-blur-xs" onClick={() => setOpen(false)}>
          <div className="h-full w-64" onClick={(e) => e.stopPropagation()}>
            {navContent}
          </div>
        </div>
      )}
      <aside className="hidden lg:block shrink-0 sticky top-0 h-screen">{navContent}</aside>
    </>
  );
}
