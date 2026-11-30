import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
const key = () => new TextEncoder().encode(process.env.JWT_SECRET);
export type Session = { uid: string; org: string; role: string; v?: number };
export async function createSession(s: Session) {
  const t = await new SignJWT(s).setProtectedHeader({ alg: "HS256" }).setExpirationTime("7d").sign(key());
  (await cookies()).set("sv_session", t, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 604800 });
}
export async function getSession(): Promise<Session | null> {
  const t = (await cookies()).get("sv_session")?.value;
  if (!t) return null;
  try { return (await jwtVerify(t, key())).payload as unknown as Session; } catch { return null; }
}
const ORDER = ["viewer", "operator", "admin", "owner"];
export const can = (role: string, min: string) => ORDER.indexOf(role) >= ORDER.indexOf(min);
export const rank = (role: string) => ORDER.indexOf(role);
