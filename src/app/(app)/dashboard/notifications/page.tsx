"use client";
import { useCallback, useEffect, useState } from "react";
import { Bell, CheckCheck, ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import { btn2, btnDanger, card, j } from "@/components/ui";

const PAGE_SIZE = 20;

export default function NotificationsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [unreadCount, setUnreadCount] = useState(0);
  const [ttlDays, setTtlDays] = useState(30);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (targetPage = page) => {
    setLoading(true);
    const d = await j(`/api/notifications?page=${targetPage}&limit=${PAGE_SIZE}`);
    if (d && Array.isArray(d.items)) {
      setItems(d.items);
      setTotal(d.total ?? d.items.length);
      setTotalPages(d.totalPages ?? 1);
      setUnreadCount(d.unreadCount ?? 0);
      if (d.ttlDays) setTtlDays(d.ttlDays);
      if (targetPage > (d.totalPages ?? 1)) setPage(d.totalPages ?? 1);
    }
    setLoading(false);
  }, [page]);

  useEffect(() => {
    load(page);
  }, [page, load]);

  const markAll = async () => {
    await j("/api/notifications", "PATCH", {});
    load(page);
  };

  const markOne = async (id: string) => {
    await j("/api/notifications", "PATCH", { id });
    load(page);
  };

  const clearAll = async () => {
    await j("/api/notifications", "DELETE", { all: true });
    setPage(1);
    load(1);
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">
            Notifications
            {unreadCount > 0 && (
              <span className="ml-2 inline-flex items-center rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                {unreadCount} unread
              </span>
            )}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Backup completions, threshold alerts, and system events. Auto-deleted after {ttlDays} days.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button className={btn2} onClick={markAll} disabled={unreadCount === 0}>
            <CheckCheck className="w-4 h-4" /> Mark all read
          </button>
          <button className={btnDanger} onClick={clearAll} disabled={total === 0}>
            <Trash2 className="w-4 h-4" /> Clear all
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {loading && items.length === 0 ? (
          <div className={`${card} text-center py-12 text-sm text-slate-500`}>Loading notifications...</div>
        ) : items.length === 0 ? (
          <div className={`${card} text-center py-12 text-sm text-slate-500`}>No notifications yet.</div>
        ) : (
          items.map((n) => (
            <div
              key={n._id}
              onClick={() => !n.read && markOne(n._id)}
              className={`${card} flex items-start gap-3 ${n.read ? "opacity-60" : "border-indigo-300 cursor-pointer"}`}
            >
              <Bell
                className={`w-4 h-4 mt-0.5 shrink-0 ${
                  n.level === "error" ? "text-red-400" : n.level === "warn" ? "text-amber-400" : "text-blue-400"
                }`}
              />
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

      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <span className="text-xs text-slate-500">
            Page {page} of {totalPages} ({total} total)
          </span>
          <div className="flex items-center gap-2">
            <button
              className={btn2}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1 || loading}
            >
              <ChevronLeft className="w-4 h-4" /> Prev
            </button>
            <button
              className={btn2}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages || loading}
            >
              Next <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
