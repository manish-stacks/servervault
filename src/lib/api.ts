import { NextResponse } from "next/server";
import { getSession, can, Session } from "./auth";
import { db } from "./db";
import { AuditLog, User, Organization } from "@/models";
// Re-checks session version and role in the database on every call, so removed users and demotions take effect immediately.
export async function liveSession(): Promise<Session | null> {
  const s = await getSession(); if (!s) return null;
  await db();
  const [u, o]: any[] = await Promise.all([User.findById(s.uid).select("sessionVersion").lean(), Organization.findOne({ _id: s.org, "members.user": s.uid }).select("members.$").lean()]);
  if (!u || !o || (u.sessionVersion || 0) !== (s.v || 0)) return null;
  return { ...s, role: o.members[0].role };
}
export async function auth(min = "viewer"): Promise<{ s: Session } | { err: NextResponse }> {
  const s = await liveSession();
  if (!s) return { err: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  if (!can(s.role, min)) return { err: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  return { s };
}
export const audit = (s: Session, action: string, target?: string) => AuditLog.create({ org: s.org, user: s.uid, action, target });
export const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
