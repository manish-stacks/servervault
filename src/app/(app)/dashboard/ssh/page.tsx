"use client";
import { useEffect, useState } from "react";
import { KeyRound, ShieldAlert, CheckCircle2, RefreshCw, Lock } from "lucide-react";
import { btn, btn2, card, inp, j } from "@/components/ui";

export default function SshConnectionsPage() {
  const [servers, setServers] = useState<any[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [authMethod, setAuthMethod] = useState<"key" | "password">("key");
  const [secret, setSecret] = useState("");
  const [port, setPort] = useState("22");
  const [username, setUsername] = useState("root");
  const [msg, setMsg] = useState("");

  const load = () => j("/api/servers").then((d) => Array.isArray(d) && setServers(d));
  useEffect(() => {
    load();
  }, []);

  const openEdit = (s: any) => {
    setEditing(s._id);
    setAuthMethod(s.authMethod || "key");
    setPort(String(s.port || 22));
    setUsername(s.username || "root");
    setSecret("");
  };

  const save = async (id: string) => {
    const body: any = { port: Number(port), username, authMethod };
    if (secret.trim()) {
      if (authMethod === "key") body.privateKey = secret;
      else body.password = secret;
    }
    const d = await j(`/api/servers/${id}`, "PATCH", body);
    setMsg(d.error || "SSH connection settings updated.");
    if (!d.error) {
      setEditing(null);
      setSecret("");
      load();
    }
  };

  const resetHostKey = async (id: string, name: string) => {
    if (!confirm(`Clear pinned SSH host key fingerprint for "${name}"? It will be re-pinned on next connect.`)) return;
    const d = await j(`/api/servers/${id}`, "PATCH", { resetHostKey: true });
    setMsg(d.error || "Host key fingerprint cleared.");
    load();
  };

  const test = async (id: string) => {
    setMsg("Verifying SSH handshake…");
    const d = await j(`/api/servers/${id}/test`, "POST");
    setMsg(d.error || `SSH handshake succeeded in ${d.latencyMs}ms`);
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">SSH Connections</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Manage encrypted SSH credentials, rotate keys, and inspect pinned SHA-256 host key fingerprints.
        </p>
      </div>

      {msg && (
        <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-4 py-2.5 text-sm text-indigo-900 font-medium">
          {msg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4">
        {servers.length === 0 ? (
          <div className={`${card} text-center py-12 text-sm text-slate-500`}>No servers configured.</div>
        ) : (
          servers.map((s) => (
            <div key={s._id} className={`${card} space-y-4`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-slate-100 border border-slate-200">
                    <KeyRound className="w-4 h-4 text-blue-400" />
                  </div>
                  <div>
                    <div className="font-semibold text-slate-900">{s.name}</div>
                    <div className="text-xs font-mono text-slate-500">
                      ssh {s.username}@{s.host} -p {s.port} ({s.authMethod})
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {s.hostKeyFingerprint ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-300 font-mono">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      SHA256:{s.hostKeyFingerprint.slice(0, 18)}…
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300">
                      <ShieldAlert className="w-3.5 h-3.5" /> Unpinned (TOFU on next connect)
                    </span>
                  )}
                  <button className={btn2} onClick={() => test(s._id)}>
                    <RefreshCw className="w-3.5 h-3.5" /> Test
                  </button>
                  {s.hostKeyFingerprint && (
                    <button className={btn2} onClick={() => resetHostKey(s._id, s.name)}>
                      Reset Pin
                    </button>
                  )}
                  <button className={btn} onClick={() => (editing === s._id ? setEditing(null) : openEdit(s))}>
                    <Lock className="w-3.5 h-3.5" /> {editing === s._id ? "Cancel" : "Rotate / Edit"}
                  </button>
                </div>
              </div>

              {editing === s._id && (
                <div className="pt-3 border-t border-slate-200 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input className={inp} value={username} onChange={(e) => setUsername(e.target.value)} placeholder="SSH Username" />
                    <input className={inp} value={port} onChange={(e) => setPort(e.target.value)} placeholder="Port" />
                    <select className={inp} value={authMethod} onChange={(e) => setAuthMethod(e.target.value as any)}>
                      <option value="key">SSH Private Key</option>
                      <option value="password">Password</option>
                    </select>
                  </div>
                  {authMethod === "key" ? (
                    <textarea
                      className={`${inp} font-mono text-xs h-24`}
                      placeholder="New SSH private key (leave blank to keep existing key)"
                      value={secret}
                      onChange={(e) => setSecret(e.target.value)}
                    />
                  ) : (
                    <input
                      type="password"
                      className={inp}
                      placeholder="New SSH password (leave blank to keep existing)"
                      value={secret}
                      onChange={(e) => setSecret(e.target.value)}
                    />
                  )}
                  <div className="flex justify-end">
                    <button className={btn} onClick={() => save(s._id)}>Save Credentials</button>
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
