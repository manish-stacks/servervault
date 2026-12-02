"use client";
import { useEffect, useRef, useState } from "react";
import { Folder, FileText, Upload, Download, FolderPlus, Trash2, ArrowUp, Save } from "lucide-react";
import { btn, btn2, btnDanger, card, fmtBytes, inp, j } from "@/components/ui";

export default function FilesPage() {
  const [servers, setServers] = useState<any[]>([]);
  const [serverId, setServerId] = useState("");
  const [path, setPath] = useState("/var/www");
  const [items, setItems] = useState<any[]>([]);
  const [editing, setEditing] = useState<{ path: string; content: string; original: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [wrap, setWrap] = useState(false);
  const gutterRef = useRef<HTMLPreElement>(null);
  const [msg, setMsg] = useState("");
  const [uploading, setUploading] = useState(false);
  const [showHidden, setShowHidden] = useState(true);
  const [confirmDel, setConfirmDel] = useState<{ name: string; target: string; dir: boolean } | null>(null);

  useEffect(() => {
    j("/api/servers").then((d) => {
      if (!Array.isArray(d)) return;
      setServers(d);
      const q = new URLSearchParams(location.search).get("server");
      const target = (q && d.find((x: any) => x._id === q)) || (d.length === 1 ? d[0] : null);
      if (target) {
        setServerId(target._id);
        loadDir(target._id, "/root", true);
      }
    });
  }, []);

  const loadDir = async (id = serverId, p = path, hidden = showHidden) => {
    if (!id) return;
    setMsg("");
    const d = await j(`/api/servers/${id}/files?action=list&path=${encodeURIComponent(p)}&hidden=${hidden ? "1" : "0"}`);
    if (d.error) return setMsg(d.error);
    setPath(d.path);
    setItems(d.items || []);
  };

  const openItem = async (item: any) => {
    const next = path === "/" ? `/${item.name}` : `${path}/${item.name}`;
    if (item.dir) return loadDir(serverId, next);
    const d = await j(`/api/servers/${serverId}/files?action=read&path=${encodeURIComponent(next)}`);
    if (d.error) return setMsg(d.error);
    setEditing({ path: next, content: d.content, original: d.content });
  };

  const saveEdit = async () => {
    if (!editing || saving) return;
    setSaving(true);
    const d = await j(`/api/servers/${serverId}/files`, "POST", { action: "write", path: editing.path, content: editing.content });
    setSaving(false);
    setMsg(d.error || `Saved ${editing.path}`);
    if (!d.error) {
      setEditing({ ...editing, original: editing.content });
      loadDir();
    }
  };

  const uploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !serverId) return;
    setUploading(true);
    setMsg(`Uploading ${file.name} (${fmtBytes(file.size)})…`);
    const target = path === "/" ? `/${file.name}` : `${path}/${file.name}`;
    const res = await fetch(`/api/servers/${serverId}/files?path=${encodeURIComponent(target)}`, {
      method: "PUT",
      body: file,
    });
    const d = await res.json();
    setUploading(false);
    setMsg(d.error || `Uploaded ${file.name}`);
    loadDir();
  };

  const mkdir = async () => {
    const name = prompt("New folder name:");
    if (!name) return;
    const target = path === "/" ? `/${name}` : `${path}/${name}`;
    const d = await j(`/api/servers/${serverId}/files`, "POST", { action: "mkdir", path: target });
    setMsg(d.error || "Folder created");
    loadDir();
  };

  const del = async () => {
    if (!confirmDel) return;
    const target = confirmDel.target;
    setConfirmDel(null);
    const d = await j(`/api/servers/${serverId}/files`, "POST", { action: "delete", path: target });
    setMsg(d.error || `Deleted ${target}`);
    loadDir();
  };

  const up = () => {
    if (path === "/") return;
    const parent = path.split("/").slice(0, -1).join("/") || "/";
    loadDir(serverId, parent);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">File Manager</h1>
          <p className="text-sm text-slate-500 mt-0.5">Streamed SFTP browser with unbuffered large file uploads.</p>
        </div>
        <select
          className={`${inp} w-64`}
          value={serverId}
          onChange={(e) => {
            setServerId(e.target.value);
            loadDir(e.target.value, path);
          }}
        >
          <option value="">Select server…</option>
          {servers.map((s) => (
            <option key={s._id} value={s._id}>
              {s.name} ({s.host})
            </option>
          ))}
        </select>
      </div>

      {msg && (
        <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-4 py-2.5 text-sm text-indigo-900 font-medium">
          {msg}
        </div>
      )}

      {serverId && (
        <div className={`${card} space-y-4`}>
          <div className="flex flex-wrap items-center gap-2">
            <button className={btn2} onClick={up}>
              <ArrowUp className="w-4 h-4" />
            </button>
            <input
              className={`${inp} flex-1 font-mono text-xs`}
              value={path}
              onChange={(e) => setPath(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && loadDir()}
            />
            <button className={btn2} onClick={() => loadDir()}>Go</button>
            <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showHidden}
                onChange={(e) => {
                  const next = e.target.checked;
                  setShowHidden(next);
                  loadDir(serverId, path, next);
                }}
                className="accent-indigo-600"
              />
              Show hidden (.env)
            </label>
            <button className={btn2} onClick={mkdir}>
              <FolderPlus className="w-4 h-4" /> New Folder
            </button>
            {path !== "/" && (
              <a
                href={`/api/servers/${serverId}/files?action=download-clean&path=${encodeURIComponent(path)}`}
                className={btn2}
                title="Download current folder + .env (excludes node_modules, .git, .next)"
              >
                <Download className="w-4 h-4" /> Download Folder
              </a>
            )}
            <label className={btn}>
              <Upload className="w-4 h-4" /> {uploading ? "Uploading…" : "Upload"}
              <input type="file" className="hidden" onChange={uploadFile} disabled={uploading} />
            </label>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr className="[&>th]:py-2.5 [&>th]:px-3">
                  <th>Name</th>
                  <th>Size</th>
                  <th>Mode</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {items.map((it) => {
                  const full = path === "/" ? `/${it.name}` : `${path}/${it.name}`;
                  return (
                    <tr key={it.name} className="hover:bg-slate-50 [&>td]:py-2.5 [&>td]:px-3">
                      <td>
                        <button onClick={() => openItem(it)} className="flex items-center gap-2 text-slate-800 hover:text-blue-400 cursor-pointer">
                          {it.dir ? <Folder className="w-4 h-4 text-amber-400" /> : <FileText className="w-4 h-4 text-slate-500" />}
                          <span className="font-mono text-xs">{it.name}</span>
                        </button>
                      </td>
                      <td className="text-xs text-slate-500">{it.dir ? "—" : fmtBytes(it.size)}</td>
                      <td className="text-xs font-mono text-slate-500">{it.mode}</td>
                      <td className="text-right space-x-2">
                        <a
                          href={`/api/servers/${serverId}/files?action=${it.dir ? "download-clean" : "download"}&path=${encodeURIComponent(full)}`}
                          className={`${btn2} py-1 px-2.5 text-xs`}
                          title={it.dir ? "Download clean folder + .env (.tar.gz)" : "Download file"}
                        >
                          <Download className="w-3.5 h-3.5" />
                        </a>
                        <button
                          className={`${btnDanger} py-1 px-2.5 text-xs`}
                          onClick={() => setConfirmDel({ name: it.name, target: full, dir: it.dir })}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {confirmDel && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs grid place-items-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-900">
              Confirm Delete {confirmDel.dir ? "Folder" : "File"}
            </h3>
            <p className="text-sm text-slate-600">
              Are you sure you want to permanently delete{" "}
              <code className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-900 font-mono text-xs">{confirmDel.target}</code>?
              {confirmDel.dir && " This will recursively delete all files inside this folder."}
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button className={btn2} onClick={() => setConfirmDel(null)}>Cancel</button>
              <button className={btnDanger} onClick={del}>Delete Permanently</button>
            </div>
          </div>
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs grid place-items-center p-3 sm:p-6">
          <div className="bg-slate-950 border border-slate-800 rounded-2xl shadow-2xl w-full max-w-5xl h-[82vh] flex flex-col overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-slate-900/90 border-b border-slate-800">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileText className="w-4 h-4 text-cyan-400 shrink-0" />
                <span className="font-mono text-xs font-medium text-slate-200 truncate">{editing.path}</span>
                {editing.content !== editing.original && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-medium">
                    Unsaved
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setWrap(!wrap)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                    wrap ? "bg-indigo-500/20 border-indigo-400/40 text-indigo-200" : "bg-slate-800 border-slate-700 text-slate-300 hover:text-white"
                  }`}
                >
                  Wrap: {wrap ? "On" : "Off"}
                </button>
                <button
                  type="button"
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition cursor-pointer"
                  onClick={() => {
                    if (editing.content === editing.original || confirm("Discard unsaved changes?")) {
                      setEditing(null);
                    }
                  }}
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={saveEdit}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm disabled:opacity-50 transition cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" /> {saving ? "Saving…" : "Save (Ctrl+S)"}
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 flex overflow-hidden bg-[#0b1120]">
              <pre
                ref={gutterRef}
                aria-hidden="true"
                className="select-none py-3 px-3 text-right font-mono text-xs leading-6 text-slate-600 bg-slate-900/40 border-r border-slate-800/80 overflow-hidden min-w-[3rem]"
              >
                {editing.content.split("\n").map((_, idx) => idx + 1).join("\n")}
              </pre>
              <textarea
                spellCheck={false}
                value={editing.content}
                onScroll={(e) => {
                  if (gutterRef.current) gutterRef.current.scrollTop = e.currentTarget.scrollTop;
                }}
                onChange={(e) => setEditing({ ...editing, content: e.target.value })}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
                    e.preventDefault();
                    saveEdit();
                  } else if (e.key === "Tab") {
                    e.preventDefault();
                    const el = e.currentTarget;
                    const start = el.selectionStart;
                    const end = el.selectionEnd;
                    const next = editing.content.slice(0, start) + "  " + editing.content.slice(end);
                    setEditing({ ...editing, content: next });
                    requestAnimationFrame(() => {
                      el.selectionStart = el.selectionEnd = start + 2;
                    });
                  }
                }}
                className={`flex-1 w-full h-full p-3 bg-transparent font-mono text-xs leading-6 text-slate-100 outline-none resize-none ${
                  wrap ? "whitespace-pre-wrap" : "whitespace-pre overflow-x-auto"
                }`}
              />
            </div>

            <div className="flex items-center justify-between px-4 py-2 bg-slate-900/90 border-t border-slate-800 text-[11px] text-slate-400">
              <span>{editing.content.split("\n").length} lines · {editing.content.length} chars</span>
              <span>Tab = 2 spaces · Ctrl+S = Save</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
