import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import QRCode from "qrcode";
import { auth, audit, bad } from "@/lib/api";
import { encryptSecret, decryptSecret } from "@/lib/crypto";
import { newSecret, otpauth, verifyTotp } from "@/lib/totp";
import { rateLimit } from "@/lib/ratelimit";
import { User } from "@/models";
export async function POST(req: Request) {
  const a = await auth(); if ("err" in a) return a.err;
  if (!(await rateLimit(`2fa:${a.s.uid}`, 10, 900))) return bad("Too many attempts", 429);
  const b = await req.json(), u: any = await User.findById(a.s.uid).select("+passwordHash email twoFactor");
  if (b.action === "setup") {
    if (u.twoFactor?.enabled) return bad("Two-factor authentication is already enabled", 409);
    const secret = newSecret(); u.twoFactor.pending = encryptSecret({ secret }); await u.save();
    const uri = otpauth(secret, u.email); return NextResponse.json({ secret, uri, qr: await QRCode.toDataURL(uri) });
  }
  if (b.action === "enable") {
    if (!u.twoFactor?.pending?.data) return bad("Start setup first");
    const secret = decryptSecret(u.twoFactor.pending).secret, step = verifyTotp(secret, String(b.code || "").trim());
    if (step === null) return bad("Invalid code");
    u.twoFactor.secret = encryptSecret({ secret }); u.twoFactor.pending = undefined; u.twoFactor.enabled = true; u.twoFactor.lastStep = step; await u.save();
    await audit(a.s, "security.2fa_enable"); return NextResponse.json({ ok: true });
  }
  if (b.action === "disable") {
    if (!u.twoFactor?.enabled) return bad("Not enabled");
    const step = verifyTotp(decryptSecret(u.twoFactor.secret).secret, String(b.code || "").trim());
    if (!(await bcrypt.compare(String(b.password || ""), u.passwordHash)) || step === null) return bad("Password or code incorrect", 401);
    u.twoFactor.enabled = false; u.twoFactor.secret = undefined; await u.save(); await audit(a.s, "security.2fa_disable"); return NextResponse.json({ ok: true });
  }
  return bad("Unknown action");
}
