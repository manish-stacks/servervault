import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { db } from "@/lib/db";
export const dynamic = "force-dynamic";
export async function GET() {
  try { await db(); await mongoose.connection.db!.admin().ping(); return NextResponse.json({ ok: true }); }
  catch { return NextResponse.json({ ok: false }, { status: 503 }); }
}
