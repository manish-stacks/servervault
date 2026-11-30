"use client";
import { useEffect, useState } from "react";
import { Folder, FileText, Upload, Download, FolderPlus, Trash2, ArrowUp, Save } from "lucide-react";
import { btn, btn2, btnDanger, card, fmtBytes, inp, j } from "@/components/ui";

export default function FilesPage() {
  const [servers, setServers] = useState<any[]>([]);
  const [serverId, setServerId] = useState("");
  const [path, setPath] = useState("/var/www");
  const [items, setItems] = useState<any[]>([]);
  const [editing, setEditing] = useState<{ path: string; content: string } | null>(null);
  const [msg, setMsg] = useState("");
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    j("/api/servers").then((d) => Array.isArray(d) && setServers(d));
  }, []);

  const loadDir = async (id = serverId, p = path) => {
    if (!id) return;
    setMsg("");
    const d = await j(`/api/servers/${id}/files?action=list&path=${encodeURIComponent(p)}`);
    if (d.error) return setMsg(d.error);
    setPath(d.path);
    setItems(d.items || []);
  };

  const openItem = async (item: any) => {
    const next = path === "/" ? `/${item.name}` : `${path}/${item.name}`;
    if (item.dir) return loadDir(serverId, next);
    const d = await j(`/api/servers/${serverId}/files?action=read&path=${encodeURIComponent(next)}`);
    if (d.error) return setMsg(d.error);
    setEditing({ path: next, content: d.content });
  };

  const saveEdit = async () => {
    if (!editing) return;
    const d = await j(`/api/servers/${serverId}/files`, "POST", { action: "write", path: editing.path, content: editing.content });
    setMsg(d.error || `Saved ${editing.path}`);
    if (!d.error) setEditing(null);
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

  const del = async (name: string) => {
    if (!confirm(`Delete "${name}"?`)) return;
    const target = path === "/" ? `/${name}` : `${path}/${name}`;
    const d = await j(`/api/servers/${serverId}/files`, "POST", { action: "delete", path: target });
    setMsg(d.error || "Deleted");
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
          <h1 className="text-2xl font-semibold text-white">File Manager</h1>
          <p className="text-sm text-slate-400 mt-0.5">Streamed SFTP browser with unbuffered large file uploads.</p>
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
        <div className="rounded-xl bg-blue-500/10 border border-blue-500/20 px-4 py-2.5 text-sm text-blue-200">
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
            <button className={btn2} onClick={mkdir}>
              <FolderPlus className="w-4 h-4" /> New Folder
            </button>
            <label className={btn}>
              <Upload className="w-4 h-4" /> {uploading ? "Uploading…" : "Upload"}
              <input type="file" className="hidden" onChange={uploadFile} disabled={uploading} />
            </label>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase text-slate-500 border-b border-white/[0.06]">
                <tr className="[&>th]:py-2.5 [&>th]:px-3">
                  <th>Name</th>
                  <th>Size</th>
                  <th>Mode</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {items.map((it) => {
                  const full = path === "/" ? `/${it.name}` : `${path}/${it.name}`;
                  return (
                    <tr key={it.name} className="hover:bg-white/[0.02] [&>td]:py-2.5 [&>td]:px-3">
                      <td>
                        <button onClick={() => openItem(it)} className="flex items-center gap-2 text-slate-200 hover:text-blue-400 cursor-pointer">
                          {it.dir ? <Folder className="w-4 h-4 text-amber-400" /> : <FileText className="w-4 h-4 text-slate-400" />}
                          <span className="font-mono text-xs">{it.name}</span>
                        </button>
                      </td>
                      <td className="text-xs text-slate-400">{it.dir ? "—" : fmtBytes(it.size)}</td>
                      <td className="text-xs font-mono text-slate-500">{it.mode}</td>
                      <td className="text-right space-x-2">
                        {!it.dir && (
                          <a
                            href={`/api/servers/${serverId}/files?action=download&path=${encodeURIComponent(full)}`}
                            className={`${btn2} py-1 px-2.5 text-xs`}
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button className={`${btnDanger} py-1 px-2.5 text-xs`} onClick={() => del(it.name)}>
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

      {editing && (
        <div className={`${card} space-y-3`}>
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs text-blue-300">{editing.path}</span>
            <div className="flex gap-2">
              <button className={btn2} onClick={() => setEditing(null)}>Close</button>
              <button className={btn} onClick={saveEdit}>
                <Save className="w-4 h-4" /> Save File
              </button>
            </div>
          </div>
          <textarea
            className={`${inp} font-mono text-xs h-80`}
            value={editing.content}
            onChange={(e) => setEditing({ ...editing, content: e.target.value })}
          />
        </div>
      )}
    </div>
  );
}
