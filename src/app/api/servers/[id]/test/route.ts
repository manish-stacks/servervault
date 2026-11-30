import { NextResponse } from "next/server";
import { auth, bad } from "@/lib/api";
import { serverOpts, sshExec } from "@/lib/ssh";
import { Server } from "@/models";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_: Request, { params }: Ctx) {
  const a = await auth("operator");
  if ("err" in a) return a.err;
  const id = (await params).id;
  const c = await serverOpts(id, a.s.org);
  if (!c) return bad("Server or credentials not found", 404);

  const t0 = Date.now();
  try {
    const { out } = await sshExec(
      c.opts,
      `uname -srm; . /etc/os-release 2>/dev/null && echo "OS:$PRETTY_NAME"`,
      12000
    );
    const ms = Date.now() - t0;
    const osLine = out.split("\n").find((l) => l.startsWith("OS:"))?.slice(3).trim();
    const os = osLine || out.split("\n")[0]?.trim() || "Linux";
    await Server.updateOne({ _id: id }, { status: "online", lastSeenAt: new Date(), os });
    return NextResponse.json({ ok: true, latencyMs: ms, os });
  } catch (e: any) {
    await Server.updateOne({ _id: id }, { status: "offline" });
    return bad(`SSH connection failed: ${e?.message || "unknown error"}`, 502);
  }
}
