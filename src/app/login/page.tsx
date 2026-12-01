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
    const res = await fetch(`/api/auth/${reg ? "register" : "login"}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(b),
    });
    const d = await res.json();
    setBusy(false);
    if (d.needs2fa) {
      setNeed2fa(true);
      if (d.error) setErr(d.error);
      return;
    }
    res.ok ? r.replace("/dashboard") : setErr(d.error || "Authentication failed");
  }

  const i =
    "w-full rounded-xl bg-white border border-slate-200 pl-10 pr-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 transition";

  return (
    <main className="min-h-screen grid place-items-center p-4 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-blue-50 via-slate-50 to-indigo-50/40">
      <form
        onSubmit={submit}
        className="w-full max-w-md bg-white rounded-2xl border border-slate-200/80 p-7 space-y-4 shadow-xl shadow-slate-900/5"
      >
        <div className="flex items-center gap-3 pb-2">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center shadow-md shadow-blue-600/20">
            <ShieldCheck className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-slate-900">ServerVault</h1>
            <p className="text-xs text-slate-500">
              {invite ? "Accept your organization invitation" : reg ? "Create your workspace" : "Sign in to your organization"}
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
          className="w-full rounded-xl bg-primary hover:bg-blue-700 py-2.5 text-sm font-medium text-white shadow-md shadow-blue-600/20 disabled:opacity-50 transition cursor-pointer"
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
            className="text-xs text-slate-500 hover:text-slate-900 w-full text-center pt-1 cursor-pointer"
          >
            {reg ? "Already have an account? Sign in" : "New to ServerVault? Create an account"}
          </button>
        )}
      </form>
    </main>
  );
}
