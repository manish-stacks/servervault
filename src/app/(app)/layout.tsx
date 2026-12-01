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
        <header className="h-14 border-b border-slate-200/80 bg-white/85 backdrop-blur px-6 lg:px-8 flex items-center justify-between sticky top-0 z-20">
          <div className="pl-10 lg:pl-0 text-xs text-slate-500 flex items-center gap-2">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-500" />
            <span>Agentless SSH &amp; Encrypted Backup Control Plane</span>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-700 font-medium capitalize">
              Role: {s.role}
            </span>
          </div>
        </header>
        <main className="flex-1 p-6 lg:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
