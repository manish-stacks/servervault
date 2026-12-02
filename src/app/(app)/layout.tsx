import { redirect } from "next/navigation";
import { liveSession } from "@/lib/api";
import Sidebar from "@/components/Sidebar";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await liveSession();
  if (!s) redirect("/login");
  return (
    <div className="min-h-screen flex bg-bg text-slate-900">
      <Sidebar />
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 border-b border-slate-200/90 bg-white/90 backdrop-blur-md px-6 lg:px-8 flex items-center justify-between sticky top-0 z-20">
          <div className="pl-10 lg:pl-0 text-xs text-slate-600 flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-700 font-medium">
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Control Plane Online
            </span>
            <span className="hidden sm:inline text-slate-400">·</span>
            <span className="hidden sm:inline text-slate-500">Agentless SSH &amp; Encrypted Backups</span>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200/80 text-indigo-700 font-medium capitalize">
              Role: {s.role}
            </span>
          </div>
        </header>
        <main className="flex-1 p-6 lg:p-8  w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
