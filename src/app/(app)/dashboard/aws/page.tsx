"use client";
import { useEffect, useState } from "react";
import { Cloud, Plus, Search, Trash2 } from "lucide-react";
import { btn, btn2, btnDanger, card, inp, j } from "@/components/ui";

export default function AwsPage() {
  const [accounts, setAccounts] = useState<any[]>([]);
  const [instances, setInstances] = useState<any[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [msg, setMsg] = useState("");
  const [form, setForm] = useState({ alias: "", region: "us-east-1", accessKeyId: "", secretAccessKey: "", description: "" });

  const load = () => j("/api/aws").then((d) => Array.isArray(d) && setAccounts(d));
  useEffect(() => {
    load();
  }, []);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await j("/api/aws", "POST", form);
    if (d.error) return setMsg(d.error);
    setShowAdd(false);
    setForm({ alias: "", region: "us-east-1", accessKeyId: "", secretAccessKey: "", description: "" });
    setMsg("AWS account connected.");
    load();
  };

  const discover = async (id: string) => {
    setMsg("Scanning EC2 instances…");
    const d = await j(`/api/aws?discover=${id}`);
    if (d.error) return setMsg(d.error);
    setInstances(d.instances || []);
    setMsg(`Discovered ${(d.instances || []).length} EC2 instance(s).`);
  };

  const del = async (id: string) => {
    if (!confirm("Remove this AWS account?")) return;
    await j(`/api/aws?id=${id}`, "DELETE");
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">AWS Discovery</h1>
          <p className="text-sm text-slate-500 mt-0.5">Read-only EC2 discovery using encrypted IAM credentials.</p>
        </div>
        <button className={btn} onClick={() => setShowAdd(!showAdd)}>
          <Plus className="w-4 h-4" /> Connect AWS Account
        </button>
      </div>

      {msg && <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-4 py-2.5 text-sm text-indigo-900 font-medium">{msg}</div>}

      {showAdd && (
        <form onSubmit={add} className={`${card} space-y-3`}>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input className={inp} placeholder="Account alias (e.g. prod-aws)" required value={form.alias} onChange={(e) => setForm({ ...form, alias: e.target.value })} />
            <input className={inp} placeholder="Region (e.g. us-east-1)" required value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })} />
            <input className={inp} placeholder="IAM Access Key ID" required value={form.accessKeyId} onChange={(e) => setForm({ ...form, accessKeyId: e.target.value })} />
            <input type="password" className={inp} placeholder="IAM Secret Access Key" required value={form.secretAccessKey} onChange={(e) => setForm({ ...form, secretAccessKey: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className={btn2} onClick={() => setShowAdd(false)}>Cancel</button>
            <button className={btn}>Verify &amp; Save</button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {accounts.map((a) => (
          <div key={a._id} className={`${card} flex items-center justify-between gap-3`}>
            <div className="flex items-center gap-3 min-w-0">
              <Cloud className="w-5 h-5 text-amber-400 shrink-0" />
              <div className="truncate">
                <div className="font-semibold text-slate-900 truncate">{a.alias}</div>
                <div className="text-xs text-slate-500 font-mono truncate">{a.accountId} · {a.region}</div>
              </div>
            </div>
            <div className="flex gap-2">
              <button className={btn2} onClick={() => discover(a._id)}>
                <Search className="w-3.5 h-3.5" /> Discover
              </button>
              <button className={btnDanger} onClick={() => del(a._id)}>
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {instances.length > 0 && (
        <div className={`${card} p-0 overflow-x-auto`}>
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr className="[&>th]:px-5 [&>th]:py-3">
                <th>Name</th>
                <th>Instance ID</th>
                <th>Type</th>
                <th>State</th>
                <th>Public IP</th>
                <th>Private IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {instances.map((i) => (
                <tr key={i.id} className="[&>td]:px-5 [&>td]:py-3">
                  <td className="font-medium text-slate-900">{i.name}</td>
                  <td className="font-mono text-xs text-slate-500">{i.id}</td>
                  <td className="text-xs text-slate-700">{i.type}</td>
                  <td className="text-xs">{i.state}</td>
                  <td className="font-mono text-xs text-slate-700">{i.publicIp || "—"}</td>
                  <td className="font-mono text-xs text-slate-500">{i.privateIp || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
