"use client";
import { useEffect, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { btn2, card, j } from "@/components/ui";

export default function NotificationsPage() {
  const [items, setItems] = useState<any[]>([]);

  const load = () => j("/api/notifications").then((d) => Array.isArray(d) && setItems(d));
  useEffect(() => {
    load();
  }, []);

  const markAll = async () => {
    await j("/api/notifications", "PATCH", {});
    load();
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Notifications</h1>
          <p className="text-sm text-slate-500 mt-0.5">Backup completions, threshold alerts, and system events.</p>
        </div>
        <button className={btn2} onClick={markAll}>
          <CheckCheck className="w-4 h-4" /> Mark all read
        </button>
      </div>

      <div className="space-y-3">
        {items.length === 0 ? (
          <div className={`${card} text-center py-12 text-sm text-slate-500`}>No notifications yet.</div>
        ) : (
          items.map((n) => (
            <div key={n._id} className={`${card} flex items-start gap-3 ${n.read ? "opacity-60" : "border-primary/30"}`}>
              <Bell className={`w-4 h-4 mt-0.5 shrink-0 ${n.level === "error" ? "text-red-400" : n.level === "warn" ? "text-amber-400" : "text-blue-400"}`} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-slate-900">{n.title}</span>
                  <span className="text-[11px] text-slate-500">{new Date(n.createdAt).toLocaleString()}</span>
                </div>
                <p className="text-xs text-slate-500 mt-1">{n.body}</p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
