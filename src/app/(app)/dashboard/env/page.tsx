"use client";
import { useEffect, useState } from "react";
import { FileCode2, Search, Save, RefreshCw, Eye, EyeOff, Plus } from "lucide-react";
import { btn, btn2, card, inp, j } from "@/components/ui";

export default function EnvironmentManagerPage() {
  const [servers, setServers] = useState<any[]>([]);
  const [serverId, setServerId] = useState("");
  const [files, setFiles] = useState<string[]>([]);
  const [selectedFile, setSelectedFile] = useState("");
  const [content, setContent] = useState("");
  const [mode, setMode] = useState<"kv" | "raw">("kv");
  const [reveal, setReveal] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    j("/api/servers").then((d) => {
      if (!Array.isArray(d)) return;
      setServers(d);
      const q = new URLSearchParams(location.search).get("server");
      const target = (q && d.find((x: any) => x._id === q)) || (d.length === 1 ? d[0] : null);
      if (target) {
        setServerId(target._id);
        scan(target._id);
      }
    });
  }, []);

  const scan = async (id = serverId) => {
    if (!id) return;
    setScanning(true);
    setMsg("");
    setFiles([]);
    setSelectedFile("");
    setContent("");
    const d = await j(`/api/servers/${id}/env`);
    setScanning(false);
    if (d.error) return setMsg(d.error);
    setFiles(d.files || []);
    if (!d.files?.length) setMsg("No .env files found in /var/www, /opt, /srv, /home, /app, or /root.");
  };

  const openFile = async (path: string) => {
    setSelectedFile(path);
    setMsg("");
    const d = await j(`/api/servers/${serverId}/env?path=${encodeURIComponent(path)}`);
    if (d.error) return setMsg(d.error);
    setContent(d.content || "");
  };

  const save = async () => {
    if (!serverId || !selectedFile) return;
    setSaving(true);
    const d = await j(`/api/servers/${serverId}/env`, "PUT", { path: selectedFile, content });
    setSaving(false);
    setMsg(d.error || `Saved ${selectedFile}`);
  };

  const lines = content.split("\n");
  const kvPairs = lines.map((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) return { idx, comment: line, key: "", val: "" };
    const eq = line.indexOf("=");
    if (eq === -1) return { idx, comment: line, key: "", val: "" };
    return { idx, comment: null as string | null, key: line.slice(0, eq), val: line.slice(eq + 1) };
  });

  const updateLine = (idx: number, key: string, val: string) => {
    const next = [...lines];
    next[idx] = `${key}=${val}`;
    setContent(next.join("\n"));
  };

  const addVar = () => {
    setContent((c) => (c.endsWith("\n") || !c ? `${c}NEW_KEY=value\n` : `${c}\nNEW_KEY=value\n`));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Environment Manager</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Discover and edit <code className="text-slate-700">.env</code> files across your servers over SFTP.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            className={`${inp} w-64`}
            value={serverId}
            onChange={(e) => {
              setServerId(e.target.value);
              scan(e.target.value);
            }}
          >
            <option value="">Select a server…</option>
            {servers.map((s) => (
              <option key={s._id} value={s._id}>
                {s.name} ({s.host})
              </option>
            ))}
          </select>
          <button className={btn2} disabled={!serverId || scanning} onClick={() => scan()}>
            <RefreshCw className={`w-4 h-4 ${scanning ? "animate-spin" : ""}`} /> Scan
          </button>
        </div>
      </div>

      {msg && (
        <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-4 py-2.5 text-sm text-indigo-900 font-medium">
          {msg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className={`${card} space-y-3`}>
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Search className="w-4 h-4 text-blue-400" /> Discovered .env Files
          </div>
          {files.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              {serverId ? "No .env files listed." : "Choose a server to scan for environment files."}
            </p>
          ) : (
            <div className="space-y-1.5 max-h-[520px] overflow-y-auto">
              {files.map((f) => (
                <button
                  key={f}
                  onClick={() => openFile(f)}
                  className={`w-full text-left px-3 py-2 rounded-xl text-xs font-mono truncate transition cursor-pointer ${
                    selectedFile === f
                      ? "bg-primary/20 text-blue-300 border border-primary/30"
                      : "bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <FileCode2 className="w-3.5 h-3.5 inline mr-2 text-slate-500" />
                  {f}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className={`${card} lg:col-span-2 space-y-4`}>
          {!selectedFile ? (
            <div className="py-16 text-center text-sm text-slate-500">
              Select a <code className="text-slate-700">.env</code> file on the left to inspect or edit its variables.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                <span className="font-mono text-xs text-blue-300">{selectedFile}</span>
                <div className="flex items-center gap-2">
                  <button className={btn2} onClick={() => setReveal(!reveal)}>
                    {reveal ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    {reveal ? "Mask" : "Reveal"}
                  </button>
                  <button className={btn2} onClick={() => setMode(mode === "kv" ? "raw" : "kv")}>
                    {mode === "kv" ? "Raw Editor" : "Key-Value View"}
                  </button>
                  {mode === "kv" && (
                    <button className={btn2} onClick={addVar}>
                      <Plus className="w-3.5 h-3.5" /> Add Key
                    </button>
                  )}
                  <button className={btn} disabled={saving} onClick={save}>
                    <Save className="w-3.5 h-3.5" /> {saving ? "Saving…" : "Save"}
                  </button>
                </div>
              </div>

              {mode === "raw" ? (
                <textarea
                  className={`${inp} font-mono text-xs h-96 leading-relaxed`}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                />
              ) : (
                <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                  {kvPairs.map((row) =>
                    row.comment !== null ? (
                      <div key={row.idx} className="text-xs font-mono text-slate-500 px-2 py-0.5">
                        {row.comment || " "}
                      </div>
                    ) : (
                      <div key={row.idx} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                        <input
                          className={`${inp} sm:col-span-2 font-mono text-xs`}
                          value={row.key}
                          onChange={(e) => updateLine(row.idx, e.target.value, row.val)}
                        />
                        <input
                          type={reveal ? "text" : "password"}
                          className={`${inp} sm:col-span-3 font-mono text-xs`}
                          value={row.val}
                          onChange={(e) => updateLine(row.idx, row.key, e.target.value)}
                        />
                      </div>
                    )
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
