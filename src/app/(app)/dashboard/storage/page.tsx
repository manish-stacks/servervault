"use client";
import { useEffect, useState } from "react";
import { HardDrive, Plus, Trash2, CheckCircle2 } from "lucide-react";
import { btn, btn2, btnDanger, card, inp, j } from "@/components/ui";

export default function StoragePage() {
  const [items, setItems] = useState<any[]>([]);
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState("");
  const [form, setForm] = useState({
    type: "r2",
    name: "",
    bucket: "",
    region: "auto",
    endpoint: "",
    accessKeyId: "",
    secretAccessKey: "",
    isDefault: true,
    quotaGb: "100",
  });

  const load = () => j("/api/storage").then((d) => Array.isArray(d) && setItems(d));
  useEffect(() => {
    load();
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await j("/api/storage", "POST", form);
    if (d.error) return setMsg(d.error);
    setShow(false);
    setMsg("Storage provider verified & saved.");
    load();
  };

  const del = async (id: string) => {
    if (!confirm("Delete storage provider?")) return;
    await j(`/api/storage?id=${id}`, "DELETE");
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Storage Providers</h1>
          <p className="text-sm text-slate-500 mt-0.5">Cloudflare R2 &amp; AWS S3 destinations for encrypted backup archives.</p>
        </div>
        <button className={btn} onClick={() => setShow(!show)}>
          <Plus className="w-4 h-4" /> Add Provider
        </button>
      </div>

      {msg && <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-4 py-2.5 text-sm text-indigo-900 font-medium">{msg}</div>}

      {show && (
        <form onSubmit={create} className={`${card} space-y-3`}>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <select className={inp} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              <option value="r2">Cloudflare R2</option>
              <option value="s3">AWS S3 / Compatible</option>
            </select>
            <input className={inp} placeholder="Display name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <input className={inp} placeholder="Bucket name" required value={form.bucket} onChange={(e) => setForm({ ...form, bucket: e.target.value })} />
            <input className={inp} placeholder="Region (auto for R2)" value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })} />
            <input className={inp} placeholder="Endpoint (https://<ACCOUNT_ID>.r2.cloudflarestorage.com)" value={form.endpoint} onChange={(e) => setForm({ ...form, endpoint: e.target.value })} />
            <input className={inp} placeholder="Quota GB" value={form.quotaGb} onChange={(e) => setForm({ ...form, quotaGb: e.target.value })} />
            <input className={inp} placeholder="Access Key ID" required value={form.accessKeyId} onChange={(e) => setForm({ ...form, accessKeyId: e.target.value })} />
            <input type="password" className={inp} placeholder="Secret Access Key" required value={form.secretAccessKey} onChange={(e) => setForm({ ...form, secretAccessKey: e.target.value })} />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input type="checkbox" checked={form.isDefault} onChange={(e) => setForm({ ...form, isDefault: e.target.checked })} />
            Set as default storage provider
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" className={btn2} onClick={() => setShow(false)}>Cancel</button>
            <button className={btn}>Test &amp; Save</button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {items.map((st) => (
          <div key={st._id} className={`${card} flex items-center justify-between gap-3`}>
            <div className="flex items-center gap-3 min-w-0">
              <HardDrive className="w-5 h-5 text-indigo-400 shrink-0" />
              <div className="truncate">
                <div className="font-semibold text-slate-900 flex items-center gap-2">
                  {st.name}
                  {st.isDefault && <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">Default</span>}
                </div>
                <div className="text-xs text-slate-500 font-mono truncate">{st.type.toUpperCase()} · {st.bucket}</div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-emerald-400 flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> {st.health}</span>
              <button className={btnDanger} onClick={() => del(st._id)}><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
