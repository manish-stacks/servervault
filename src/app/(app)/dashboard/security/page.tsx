"use client";
import { useEffect, useState } from "react";
import { ShieldCheck, KeyRound, LogOut, Info } from "lucide-react";
import { btn, btn2, card, inp, j } from "@/components/ui";

export default function SecurityPage() {
  const [s, setS] = useState<any>(null);
  const [setup, setSetup] = useState<any>(null);
  const [code, setCode] = useState("");
  const [pw, setPw] = useState({ current: "", next: "" });
  const [dpw, setDpw] = useState("");
  const [msg, setMsg] = useState("");

  const load = () => j("/api/security").then(setS);
  useEffect(() => {
    load();
  }, []);

  const tfa = async (b: any, ok: string) => {
    const d = await j("/api/security/2fa", "POST", b);
    setMsg(d.error || ok);
    return d;
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Security &amp; 2FA</h1>
        <p className="text-sm text-slate-500 mt-0.5">Manage TOTP two-factor authentication, password, and active sessions.</p>
      </div>

      {msg && <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-4 py-2.5 text-sm text-indigo-900 font-medium">{msg}</div>}

      {s && (
        <div className={`${card} space-y-4`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold text-slate-900 text-sm">
              <ShieldCheck className="w-4 h-4 text-blue-400" /> Two-Factor Authentication (TOTP)
            </div>
            <span className={`text-xs px-2.5 py-0.5 rounded-full ${s.twoFactor ? "bg-emerald-500/15 text-emerald-300" : "bg-slate-100 text-slate-500"}`}>
              {s.twoFactor ? "Enabled" : "Not enabled"}
            </span>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-500 flex gap-2.5">
            <Info className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
            <span>
              ServerVault does not issue backup codes. If you lose your authenticator device, recovery is performed via an organization admin reset under{" "}
              <strong className="text-slate-800">Team &amp; Access</strong> or by running{" "}
              <code className="text-slate-800">npm run reset-2fa -- &lt;email&gt;</code> on the server.
            </span>
          </div>

          {s.twoFactor ? (
            <div className="space-y-3">
              <input className={inp} type="password" placeholder="Current password" value={dpw} onChange={(e) => setDpw(e.target.value)} />
              <input className={inp} placeholder="Current 6-digit authenticator code" value={code} onChange={(e) => setCode(e.target.value)} />
              <button
                className={btn2}
                onClick={async () => {
                  const d = await tfa({ action: "disable", password: dpw, code }, "2FA disabled.");
                  if (!d.error) {
                    setCode("");
                    setDpw("");
                    load();
                  }
                }}
              >
                Disable 2FA
              </button>
            </div>
          ) : setup ? (
            <div className="space-y-3">
              <img src={setup.qr} alt="TOTP QR Code" className="w-44 h-44 bg-white p-1.5 rounded-xl" />
              <p className="text-xs text-slate-500 break-all font-mono">Manual key: {setup.secret}</p>
              <input className={inp} placeholder="Enter 6-digit code from authenticator app" value={code} onChange={(e) => setCode(e.target.value)} />
              <button
                className={btn}
                onClick={async () => {
                  const d = await tfa({ action: "enable", code }, "Two-factor authentication enabled.");
                  if (!d.error) {
                    setSetup(null);
                    setCode("");
                    load();
                  }
                }}
              >
                Confirm &amp; Enable 2FA
              </button>
            </div>
          ) : (
            <button
              className={btn}
              onClick={async () => {
                const d = await tfa({ action: "setup" }, "");
                if (!d.error) setSetup(d);
              }}
            >
              Set up 2FA
            </button>
          )}
        </div>
      )}

      <div className={`${card} space-y-3`}>
        <div className="flex items-center gap-2 font-semibold text-slate-900 text-sm">
          <KeyRound className="w-4 h-4 text-blue-400" /> Change Password
        </div>
        <input className={inp} type="password" placeholder="Current password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
        <input className={inp} type="password" placeholder="New password (min 10 characters)" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
        <button
          className={btn}
          onClick={async () => {
            const d = await j("/api/security/password", "POST", pw);
            setMsg(d.error || "Password updated. Other sessions were signed out.");
            if (!d.error) setPw({ current: "", next: "" });
          }}
        >
          Update Password
        </button>
      </div>

      <div className={`${card} flex items-center justify-between gap-4`}>
        <div>
          <div className="font-semibold text-slate-900 text-sm flex items-center gap-2">
            <LogOut className="w-4 h-4 text-slate-500" /> Active Sessions
          </div>
          <p className="text-xs text-slate-500 mt-0.5">Sign out everywhere except this browser.</p>
        </div>
        <button
          className={btn2}
          onClick={async () => {
            const d = await j("/api/security/sessions", "POST");
            setMsg(d.error || "Other sessions signed out.");
          }}
        >
          Sign out others
        </button>
      </div>
    </div>
  );
}
