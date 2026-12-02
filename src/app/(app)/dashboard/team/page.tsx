"use client";
import { useEffect, useState } from "react";
import { Users, UserPlus, ShieldAlert, Trash2 } from "lucide-react";
import { btn, btn2, btnDanger, card, inp, j } from "@/components/ui";

const RANK = ["viewer", "operator", "admin", "owner"];

export default function TeamPage() {
  const [m, setM] = useState<any[] | null>(null);
  const [inv, setInv] = useState<any[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("operator");
  const [link, setLink] = useState("");
  const [msg, setMsg] = useState("");
  const [me, setMe] = useState<any>(null);

  const load = () => {
    j("/api/team").then((d) => (d.error ? setMsg(d.error) : setM(d)));
    j("/api/team/invites").then((d) => Array.isArray(d) && setInv(d));
  };

  useEffect(() => {
    load();
    j("/api/security").then(setMe);
  }, []);

  const act = async (p: Promise<any>) => {
    const d = await p;
    setMsg(d.error || "");
    load();
    return d;
  };

  const below = (r: string) => me && RANK.indexOf(r) < RANK.indexOf(me.role);

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Team &amp; Access</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Invite members, manage RBAC roles, and perform admin 2FA resets. Each account belongs to one organization.
        </p>
      </div>

      {msg && <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-4 py-2.5 text-sm text-indigo-900 font-medium">{msg}</div>}

      <div className={`${card} space-y-3`}>
        <div className="flex items-center gap-2 font-semibold text-slate-900 text-sm">
          <UserPlus className="w-4 h-4 text-blue-400" /> Invite a Member
        </div>
        <div className="flex gap-2.5 flex-wrap">
          <input className={`${inp} flex-1 min-w-48`} placeholder="Email address" value={email} onChange={(e) => setEmail(e.target.value)} />
          <select className={`${inp} w-36`} value={role} onChange={(e) => setRole(e.target.value)}>
            {["admin", "operator", "viewer"].filter(below).map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
          <button
            className={btn}
            disabled={!email}
            onClick={async () => {
              const d = await act(j("/api/team/invites", "POST", { email, role }));
              if (d.link) {
                setLink(d.link);
                setEmail("");
              }
            }}
          >
            Create Invite
          </button>
        </div>

        {link && (
          <div className="text-xs space-y-1 pt-1">
            <p className="text-slate-500">Share this single-use link (valid 7 days). Shown only once:</p>
            <p className="font-mono break-all select-all bg-slate-50 p-3 rounded-xl border border-slate-200 text-blue-300">{link}</p>
          </div>
        )}

        {inv.length > 0 && (
          <div className="pt-2 space-y-2">
            {inv.map((i) => (
              <div key={i._id} className="flex items-center justify-between text-xs border-t border-slate-200 pt-2 text-slate-700">
                <span>
                  {i.email} · <span className="capitalize">{i.role}</span> · expires {new Date(i.expiresAt).toLocaleDateString()}
                </span>
                <button className="text-red-400 hover:underline cursor-pointer" onClick={() => act(j(`/api/team/invites?id=${i._id}`, "DELETE"))}>
                  Revoke
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className={`${card} p-0 overflow-x-auto`}>
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Users className="w-4 h-4 text-blue-400" /> Organization Members
        </div>
        {m === null ? (
          <p className="p-8 text-center text-sm text-slate-500">Loading members…</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr className="[&>th]:px-5 [&>th]:py-3">
                <th>Member</th>
                <th>Role</th>
                <th>2FA</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {m.map((x) => (
                <tr key={x.id} className="[&>td]:px-5 [&>td]:py-3.5">
                  <td>
                    <div className="font-medium text-slate-900">{x.name}</div>
                    <div className="text-xs text-slate-500">{x.email}</div>
                  </td>
                  <td>
                    {below(x.role) ? (
                      <select
                        className={`${inp} w-32 py-1 text-xs`}
                        value={x.role}
                        onChange={(e) => act(j(`/api/team/${x.id}`, "PATCH", { role: e.target.value }))}
                      >
                        {["admin", "operator", "viewer"].filter(below).map((r) => (
                          <option key={r}>{r}</option>
                        ))}
                      </select>
                    ) : (
                      <span className="capitalize text-xs px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">{x.role}</span>
                    )}
                  </td>
                  <td>
                    <span className={`text-xs ${x.twoFactor ? "text-emerald-400" : "text-slate-500"}`}>
                      {x.twoFactor ? "Enabled" : "Off"}
                    </span>
                  </td>
                  <td className="text-right space-x-1.5 whitespace-nowrap">
                    {below(x.role) && (
                      <>
                        {x.twoFactor && (
                          <button
                            className={btn2}
                            onClick={() => confirm("Reset this member's 2FA and revoke their active sessions?") && act(j(`/api/team/${x.id}`, "PATCH", { action: "reset2fa" }))}
                          >
                            <ShieldAlert className="w-3.5 h-3.5" /> Reset 2FA
                          </button>
                        )}
                        <button
                          className={btnDanger}
                          onClick={() => confirm("Remove this member? Their open terminal sessions will end at idle timeout or the 8-hour limit.") && act(j(`/api/team/${x.id}`, "DELETE"))}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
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
