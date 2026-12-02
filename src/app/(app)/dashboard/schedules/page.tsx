"use client";
import { useEffect, useState } from "react";
import { CalendarClock, Plus, Trash2 } from "lucide-react";
import { btn, btn2, btnDanger, card, inp, j } from "@/components/ui";

export default function SchedulesPage() {
  const [items, setItems] = useState<any[]>([]);
  const [servers, setServers] = useState<any[]>([]);
  const [storages, setStorages] = useState<any[]>([]);
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState("");
  const [form, setForm] = useState({
    name: "",
    server: "",
    storage: "",
    frequency: "daily",
    time: "02:00",
    timezone: "UTC",
    paths: "/var/www, /etc/nginx",
    retentionCount: "7",
    retentionDays: "30",
  });

  const load = () => {
    j("/api/schedules").then((d) => Array.isArray(d) && setItems(d));
    j("/api/servers").then((d) => Array.isArray(d) && setServers(d));
    j("/api/storage").then((d) => Array.isArray(d) && setStorages(d));
  };
  useEffect(() => {
    load();
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await j("/api/schedules", "POST", {
      name: form.name,
      servers: [form.server],
      storage: form.storage,
      frequency: form.frequency,
      time: form.time,
      timezone: form.timezone,
      paths: form.paths.split(",").map((s) => s.trim()).filter(Boolean),
      retentionCount: Number(form.retentionCount),
      retentionDays: Number(form.retentionDays),
    });
    if (d.error) return setMsg(d.error);
    setShow(false);
    setMsg("Schedule created.");
    load();
  };

  const toggle = async (id: string, enabled: boolean) => {
    await j("/api/schedules", "PATCH", { id, enabled: !enabled });
    load();
  };

  const del = async (id: string) => {
    if (!confirm("Delete this schedule?")) return;
    await j(`/api/schedules?id=${id}`, "DELETE");
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Backup Schedules</h1>
          <p className="text-sm text-slate-500 mt-0.5">Automated timezone-aware cron schedules with retention pruning.</p>
        </div>
        <button className={btn} onClick={() => setShow(!show)}>
          <Plus className="w-4 h-4" /> New Schedule
        </button>
      </div>

      {msg && <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-4 py-2.5 text-sm text-indigo-900 font-medium">{msg}</div>}

      {show && (
        <form onSubmit={create} className={`${card} space-y-3`}>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input className={inp} placeholder="Schedule name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <select className={inp} required value={form.server} onChange={(e) => setForm({ ...form, server: e.target.value })}>
              <option value="">Select server…</option>
              {servers.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
            </select>
            <select className={inp} required value={form.storage} onChange={(e) => setForm({ ...form, storage: e.target.value })}>
              <option value="">Select storage…</option>
              {storages.map((st) => <option key={st._id} value={st._id}>{st.name}</option>)}
            </select>
            <select className={inp} value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value })}>
              <option value="hourly">Hourly</option>
              <option value="6h">Every 6 hours</option>
              <option value="12h">Every 12 hours</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
            </select>
            <input className={inp} placeholder="HH:MM (e.g. 02:00)" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} />
            <input className={inp} placeholder="Timezone (e.g. UTC, Asia/Kolkata)" value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })} />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input className={`${inp} md:col-span-1 font-mono text-xs`} placeholder="Paths" value={form.paths} onChange={(e) => setForm({ ...form, paths: e.target.value })} />
            <input className={inp} placeholder="Keep last N backups" value={form.retentionCount} onChange={(e) => setForm({ ...form, retentionCount: e.target.value })} />
            <input className={inp} placeholder="Keep N days" value={form.retentionDays} onChange={(e) => setForm({ ...form, retentionDays: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className={btn2} onClick={() => setShow(false)}>Cancel</button>
            <button className={btn}>Save Schedule</button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 gap-4">
        {items.length === 0 ? (
          <div className={`${card} text-center py-12 text-sm text-slate-500`}>No schedules configured.</div>
        ) : (
          items.map((s) => (
            <div key={s._id} className={`${card} flex flex-wrap items-center justify-between gap-4`}>
              <div className="flex items-center gap-3">
                <CalendarClock className="w-5 h-5 text-blue-400" />
                <div>
                  <div className="font-semibold text-slate-900">{s.name}</div>
                  <div className="text-xs text-slate-500 font-mono">
                    {s.cron} ({s.timezone}) · Next: {s.nextRunAt ? new Date(s.nextRunAt).toLocaleString() : "Paused"}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button className={btn2} onClick={() => toggle(s._id, s.enabled)}>
                  {s.enabled ? "Pause" : "Resume"}
                </button>
                <button className={btnDanger} onClick={() => del(s._id)}>
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
