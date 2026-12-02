"use client";
import { useEffect, useState } from "react";
import { FolderKanban, Server, RefreshCw, ArrowRightLeft } from "lucide-react";
import { btn2, card, inp, j } from "@/components/ui";

export default function ServerGroupsPage() {
  const [servers, setServers] = useState<any[]>([]);
  const [newGroup, setNewGroup] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const [testingGroup, setTestingGroup] = useState("");

  const load = () => j("/api/servers").then((d) => Array.isArray(d) && setServers(d));
  useEffect(() => {
    load();
  }, []);

  const grouped = servers.reduce<Record<string, any[]>>((acc, s) => {
    const g = s.group || "default";
    (acc[g] ||= []).push(s);
    return acc;
  }, {});

  const moveServer = async (id: string) => {
    const group = (newGroup[id] || "").trim();
    if (!group) return;
    const d = await j(`/api/servers/${id}`, "PATCH", { group });
    setMsg(d.error || `Moved server to group "${group}".`);
    setNewGroup({ ...newGroup, [id]: "" });
    load();
  };

  const testGroup = async (groupName: string, list: any[]) => {
    setTestingGroup(groupName);
    setMsg(`Testing ${list.length} server(s) in "${groupName}"…`);
    let ok = 0;
    for (const s of list) {
      const r = await j(`/api/servers/${s._id}/test`, "POST");
      if (!r.error) ok++;
    }
    setTestingGroup("");
    setMsg(`Group "${groupName}": ${ok}/${list.length} servers reachable over SSH.`);
    load();
  };

  const groupNames = Object.keys(grouped).sort();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Server Groups</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Organize your fleet into logical environments (e.g. production, staging, db-cluster) and run group-wide checks.
        </p>
      </div>

      {msg && (
        <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-4 py-2.5 text-sm text-indigo-900 font-medium">
          {msg}
        </div>
      )}

      {groupNames.length === 0 ? (
        <div className={`${card} text-center py-12 text-sm text-slate-500`}>
          No servers yet. Add servers first to organize them into groups.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {groupNames.map((g) => {
            const list = grouped[g];
            const online = list.filter((s) => s.status === "online").length;
            return (
              <div key={g} className={`${card} space-y-4`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-primary/15 text-blue-400">
                      <FolderKanban className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="font-semibold text-slate-900 capitalize">{g}</h2>
                      <p className="text-xs text-slate-500">
                        {list.length} server{list.length !== 1 ? "s" : ""} · {online} online
                      </p>
                    </div>
                  </div>
                  <button
                    className={btn2}
                    disabled={testingGroup === g}
                    onClick={() => testGroup(g, list)}
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${testingGroup === g ? "animate-spin" : ""}`} />
                    Test Group
                  </button>
                </div>

                <div className="space-y-2">
                  {list.map((s) => (
                    <div
                      key={s._id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            s.status === "online" ? "bg-emerald-400" : s.status === "offline" ? "bg-red-400" : "bg-slate-500"
                          }`}
                        />
                        <Server className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <div className="truncate">
                          <div className="text-sm font-medium text-slate-800 truncate">{s.name}</div>
                          <div className="text-[11px] font-mono text-slate-500">{s.host}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          className={`${inp} w-32 py-1 text-xs`}
                          placeholder="Move to group…"
                          value={newGroup[s._id] || ""}
                          onChange={(e) => setNewGroup({ ...newGroup, [s._id]: e.target.value })}
                        />
                        <button className={`${btn2} py-1 px-2.5 text-xs`} onClick={() => moveServer(s._id)}>
                          <ArrowRightLeft className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
