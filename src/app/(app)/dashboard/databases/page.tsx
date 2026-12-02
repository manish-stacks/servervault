"use client";
import { useEffect, useState } from "react";
import { Database, Plus, Trash2 } from "lucide-react";
import { btn, btn2, btnDanger, card, inp, j } from "@/components/ui";

export default function DatabasesPage() {
  const [items, setItems] = useState<any[]>([]);
  const [servers, setServers] = useState<any[]>([]);
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState("");
  const [form, setForm] = useState({ server: "", type: "postgres", label: "", host: "127.0.0.1", port: "", username: "postgres", password: "" });

  const load = () => {
    j("/api/databases").then((d) => Array.isArray(d) && setItems(d));
    j("/api/servers").then((d) => Array.isArray(d) && setServers(d));
  };
  useEffect(() => {
    load();
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await j("/api/databases", "POST", form);
    if (d.error) return setMsg(d.error);
    setShow(false);
    setMsg(`Connected & discovered ${d.databases?.length || 0} database(s).`);
    load();
  };

  const del = async (id: string) => {
    if (!confirm("Remove database connection?")) return;
    await j(`/api/databases?id=${id}`, "DELETE");
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Databases</h1>
          <p className="text-sm text-slate-500 mt-0.5">MySQL, MariaDB, PostgreSQL, MongoDB, and Redis connections dumped over SSH.</p>
        </div>
        <button className={btn} onClick={() => setShow(!show)}>
          <Plus className="w-4 h-4" /> Add Database
        </button>
      </div>

      {msg && <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-4 py-2.5 text-sm text-indigo-900 font-medium">{msg}</div>}

      {show && (
        <form onSubmit={create} className={`${card} space-y-3`}>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <select className={inp} required value={form.server} onChange={(e) => setForm({ ...form, server: e.target.value })}>
              <option value="">Select host server…</option>
              {servers.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
            </select>
            <select className={inp} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              <option value="postgres">PostgreSQL</option>
              <option value="mysql">MySQL</option>
              <option value="mariadb">MariaDB</option>
              <option value="mongodb">MongoDB</option>
              <option value="redis">Redis</option>
            </select>
            <input className={inp} placeholder="Label (e.g. prod-pg)" required value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
            <input className={inp} placeholder="DB Host (127.0.0.1)" value={form.host} onChange={(e) => setForm({ ...form, host: e.target.value })} />
            <input className={inp} placeholder="Port (auto)" value={form.port} onChange={(e) => setForm({ ...form, port: e.target.value })} />
            <input className={inp} placeholder="Username" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
            <input type="password" className={inp} placeholder="Password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className={btn2} onClick={() => setShow(false)}>Cancel</button>
            <button className={btn}>Test &amp; Save</button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {items.map((c) => (
          <div key={c._id} className={`${card} flex items-center justify-between gap-3`}>
            <div className="flex items-center gap-3 min-w-0">
              <Database className="w-5 h-5 text-emerald-400 shrink-0" />
              <div className="truncate">
                <div className="font-semibold text-slate-900">{c.label} <span className="text-xs text-slate-500">({c.type})</span></div>
                <div className="text-xs text-slate-500 truncate">
                  {c.server?.name} · {c.databases?.length || 0} DB(s): {(c.databases || []).slice(0, 4).join(", ")}
                </div>
              </div>
            </div>
            <button className={btnDanger} onClick={() => del(c._id)}><Trash2 className="w-3.5 h-3.5" /></button>
          </div>
        ))}
      </div>
    </div>
  );
}
