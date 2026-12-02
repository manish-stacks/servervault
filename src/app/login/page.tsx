"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, Lock, Mail, User, Building2, KeyRound } from "lucide-react";

export default function Login() {
  const r = useRouter();
  const [reg, setReg] = useState(false);
  const [invite, setInvite] = useState("");
  const [need2fa, setNeed2fa] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const t = new URLSearchParams(location.search).get("invite");
    if (t) {
      setInvite(t);
      setReg(true);
    }
  }, []);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const b: any = Object.fromEntries(new FormData(e.currentTarget));
    if (invite) b.invite = invite;
    try {
      const res = await fetch(`/api/auth/${reg ? "register" : "login"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(b),
      });
      const text = await res.text();
      let d: any = {};
      if (text) {
        try {
          d = JSON.parse(text);
        } catch {
          d = {};
        }
      }
      if (d.needs2fa) {
        setNeed2fa(true);
        if (d.error) setErr(d.error);
        return;
      }
      res.ok ? r.replace("/dashboard") : setErr(d.error || `Authentication failed (${res.status})`);
    } catch {
      setErr("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const i =
    "w-full rounded-xl bg-slate-50/70 border border-slate-200 pl-10 pr-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition";

  return (
    <main className="min-h-screen bg-slate-950 bg-[radial-gradient(ellipse_at_top_left,_rgba(79,70,229,0.22),_transparent_55%),radial-gradient(ellipse_at_bottom_right,_rgba(6,182,212,0.16),_transparent_55%)] grid place-items-center p-4 sm:p-6">
      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 rounded-3xl overflow-hidden border border-slate-800/80 shadow-2xl shadow-black/50 bg-slate-900/70 backdrop-blur-xl">
        <div className="hidden md:flex flex-col justify-between p-8 lg:p-10 bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950/90 text-white border-r border-slate-800/80">
          <div>
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-indigo-500 via-indigo-600 to-cyan-500 flex items-center justify-center shadow-lg shadow-indigo-500/30 ring-1 ring-white/20">
                <ShieldCheck className="w-5 h-5 text-white" />
              </div>
              <div>
                <div className="font-semibold text-lg tracking-tight">ServerVault</div>
                <div className="text-xs text-slate-400">Encrypted Ops Console</div>
              </div>
            </div>

            <h2 className="mt-8 text-2xl font-semibold tracking-tight leading-snug text-white">
              Agentless SSH monitoring &amp; encrypted backups.
            </h2>
            <p className="mt-3 text-sm text-slate-400 leading-relaxed">
              Manage your Linux fleet, inspect environment files, open web terminals, and automate AES-256-GCM backups from one control plane.
            </p>
          </div>

          <div className="space-y-3 pt-8">
            <div className="flex items-center gap-3 text-xs text-slate-300 bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
              <span>AES-256-GCM encrypted backup archives</span>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-300 bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5">
              <span className="w-2 h-2 rounded-full bg-cyan-400 shrink-0" />
              <span>Zero-agent SSH telemetry &amp; WSS terminal</span>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-300 bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5">
              <span className="w-2 h-2 rounded-full bg-indigo-400 shrink-0" />
              <span>Role-based access &amp; TOTP 2FA</span>
            </div>
          </div>
        </div>

        <form
          onSubmit={submit}
          className="bg-white p-7 sm:p-9 space-y-4 flex flex-col justify-center"
        >
          <div className="flex items-center gap-3 pb-2">
            <div className="md:hidden h-10 w-10 rounded-xl bg-gradient-to-br from-indigo-500 via-indigo-600 to-cyan-500 flex items-center justify-center shadow-md shadow-indigo-600/20">
              <ShieldCheck className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-semibold text-slate-900">
                {invite ? "Accept Invitation" : reg ? "Create Workspace" : "Welcome back"}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {invite ? "Join your organization on ServerVault" : reg ? "Set up your ServerVault organization" : "Sign in to your ServerVault console"}
              </p>
            </div>
          </div>

        {reg && (
          <div className="relative">
            <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input name="name" placeholder="Full name" required className={i} />
          </div>
        )}
        {reg && !invite && (
          <div className="relative">
            <Building2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input name="org" placeholder="Organization name" required className={i} />
          </div>
        )}
        <div className="relative">
          <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input name="email" type="email" placeholder="Email address" required className={i} />
        </div>
        <div className="relative">
          <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input name="password" type="password" placeholder="Password (min 10 characters)" required className={i} />
        </div>
        {need2fa && (
          <div className="space-y-2">
            <div className="relative">
              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="6-digit authenticator code"
                required
                autoFocus
                className={i}
              />
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              No backup codes are used. If you lost your authenticator, ask an organization admin to reset 2FA under Team &amp; Access, or run{" "}
              <code className="text-slate-700 bg-slate-100 px-1 py-0.5 rounded">npm run reset-2fa -- &lt;email&gt;</code> on the server.
            </p>
          </div>
        )}

        {err && <p className="text-red-600 text-xs bg-red-50 border border-red-200 rounded-xl px-3 py-2">{err}</p>}

        <button
          disabled={busy}
          className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-700 py-2.5 text-sm font-medium text-white shadow-md shadow-indigo-600/25 disabled:opacity-50 transition cursor-pointer"
        >
          {busy ? "Please wait…" : reg ? "Create Workspace" : "Sign in"}
        </button>

        {!invite && (
          <button
            type="button"
            onClick={() => {
              setReg(!reg);
              setErr("");
              setNeed2fa(false);
            }}
            className="text-xs text-slate-500 hover:text-indigo-600 w-full text-center pt-1 transition cursor-pointer"
          >
            {reg ? "Already have an account? Sign in" : "New to ServerVault? Create an account"}
          </button>
        )}
      </form>
      </div>
    </main>
  );
}
