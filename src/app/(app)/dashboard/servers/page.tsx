"use client";
import { useEffect, useState } from "react";
import { Server as ServerIcon, Plus, RefreshCw, Trash2, CheckCircle2, XCircle } from "lucide-react";
import { btn, btn2, btnDanger, card, inp, j } from "@/components/ui";

export default function ServersPage() {
  const [servers, setServers] = useState<any[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    name: "",
    host: "",
    port: "22",
    username: "root",
    authMethod: "key",
    privateKey: "",
    password: "",
    group: "production",
    provider: "custom",
    description: "",
  });

  const load = () => j("/api/servers").then((d) => Array.isArray(d) && setServers(d));
  useEffect(() => {
    load();
  }, []);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    const d = await j("/api/servers", "POST", form);
    setBusy(false);
    if (d.error) return setMsg(d.error);
    setShowAdd(false);
    setForm({ ...form, name: "", host: "", privateKey: "", password: "", description: "" });
    setMsg("Server added successfully.");
    load();
  };

  const test = async (id: string) => {
    setMsg("Testing SSH connection…");
    const d = await j(`/api/servers/${id}/test`, "POST");
    setMsg(d.error || `Connected in ${d.latencyMs}ms (${d.os})`);
    load();
  };

  const del = async (id: string, name: string) => {
    if (!confirm(`Delete server "${name}"?`)) return;
    const d = await j(`/api/servers/${id}`, "DELETE");
    setMsg(d.error || "Server deleted.");
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Servers</h1>
          <p className="text-sm text-slate-500 mt-0.5">Manage Linux hosts connected via SSH.</p>
        </div>
        <button className={btn} onClick={() => setShowAdd(!showAdd)}>
          <Plus className="w-4 h-4" />
          {showAdd ? "Close" : "Add Server"}
        </button>
      </div>

      {msg && (
        <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-4 py-2.5 text-sm text-indigo-900 font-medium">
          {msg}
        </div>
      )}

      {showAdd && (
        <form onSubmit={add} className={`${card} space-y-4`}>
          <h2 className="font-semibold text-slate-900">New Server</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input className={inp} placeholder="Display name (e.g. web-01)" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <input className={inp} placeholder="Hostname or IP" required value={form.host} onChange={(e) => setForm({ ...form, host: e.target.value })} />
            <div className="grid grid-cols-2 gap-2">
              <input className={inp} placeholder="Port" value={form.port} onChange={(e) => setForm({ ...form, port: e.target.value })} />
              <input className={inp} placeholder="User" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
            </div>
            <input className={inp} placeholder="Group (e.g. production)" value={form.group} onChange={(e) => setForm({ ...form, group: e.target.value })} />
            <select className={inp} value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value })}>
              <option value="custom">Custom / Bare Metal</option>
              <option value="aws">AWS EC2</option>
              <option value="digitalocean">DigitalOcean</option>
              <option value="hetzner">Hetzner</option>
            </select>
            <select className={inp} value={form.authMethod} onChange={(e) => setForm({ ...form, authMethod: e.target.value })}>
              <option value="key">SSH Private Key</option>
              <option value="password">Password</option>
            </select>
          </div>
          {form.authMethod === "key" ? (
            <textarea
              className={`${inp} font-mono text-xs h-28`}
              placeholder="Paste PEM / OpenSSH private key (encrypted with AES-256-GCM)"
              value={form.privateKey}
              onChange={(e) => setForm({ ...form, privateKey: e.target.value })}
            />
          ) : (
            <input
              type="password"
              className={inp}
              placeholder="SSH password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className={btn2} onClick={() => setShowAdd(false)}>Cancel</button>
            <button disabled={busy} className={btn}>{busy ? "Saving…" : "Save Server"}</button>
          </div>
        </form>
      )}

      <div className={`${card} p-0 overflow-x-auto`}>
        {servers.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">No servers added yet.</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wider text-slate-500 border-b border-slate-200">
              <tr className="[&>th]:px-5 [&>th]:py-3.5">
                <th>Server</th>
                <th>Group</th>
                <th>SSH Target</th>
                <th>OS</th>
                <th>Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {servers.map((s) => (
                <tr key={s._id} className="hover:bg-slate-50 [&>td]:px-5 [&>td]:py-3.5">
                  <td>
                    <div className="font-medium text-slate-900 flex items-center gap-2">
                      <ServerIcon className="w-4 h-4 text-slate-500" />
                      {s.name}
                    </div>
                    <div className="text-xs text-slate-500">{s.provider || "custom"}</div>
                  </td>
                  <td>
                    <span className="px-2.5 py-0.5 rounded-full text-xs bg-slate-100 text-slate-700">
                      {s.group || "default"}
                    </span>
                  </td>
                  <td className="font-mono text-xs text-slate-700">
                    {s.username}@{s.host}:{s.port}
                  </td>
                  <td className="text-xs text-slate-500">{s.os || "—"}</td>
                  <td>
                    {s.status === "online" ? (
                      <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Online
                      </span>
                    ) : s.status === "offline" ? (
                      <span className="inline-flex items-center gap-1 text-xs text-red-400">
                        <XCircle className="w-3.5 h-3.5" /> Offline
                      </span>
                    ) : (
                      <span className="text-xs text-slate-500">Unknown</span>
                    )}
                  </td>
                  <td className="text-right space-x-2 whitespace-nowrap">
                    <button className={btn2} onClick={() => test(s._id)}>
                      <RefreshCw className="w-3.5 h-3.5" /> Test
                    </button>
                    <button className={btnDanger} onClick={() => del(s._id, s.name)}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
