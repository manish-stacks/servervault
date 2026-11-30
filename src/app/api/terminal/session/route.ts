import { NextResponse } from "next/server";
import { SignJWT } from "jose";
import { auth, audit, bad } from "@/lib/api";
import { clientIp } from "@/lib/ratelimit";
import { Server, TerminalSession } from "@/models";

const key = () => new TextEncoder().encode(process.env.JWT_SECRET);

export async function POST(req: Request) {
  const a = await auth("operator");
  if ("err" in a) return a.err;

  const { server } = await req.json();
  if (!server) return bad("Server ID required");

  const srv: any = await Server.findOne({ _id: server, org: a.s.org }).select("_id name").lean();
  if (!srv) return bad("Server not found", 404);

  const ip = clientIp(req);
  const sess = await TerminalSession.create({
    org: a.s.org,
    user: a.s.uid,
    server: srv._id,
    status: "pending",
    ip,
  });

  const token = await new SignJWT({
    sid: String(sess._id),
    uid: a.s.uid,
    org: a.s.org,
    serverId: String(srv._id),
  })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("60s")
    .sign(key());

  await audit(a.s, "terminal.open", `${srv._id}`);
  return NextResponse.json({ token, sessionId: String(sess._id) });
}
