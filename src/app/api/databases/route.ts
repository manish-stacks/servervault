import { NextResponse } from "next/server";
import { z } from "zod";
import { auth, audit, bad } from "@/lib/api";
import { encryptSecret } from "@/lib/crypto";
import { serverOpts, sshExec } from "@/lib/ssh";
import { DEFAULT_PORT, listDbsScript, parseDbs } from "@/lib/backup";
import { DatabaseConnection, Credential } from "@/models";

const Schema = z.object({
  server: z.string().min(1),
  type: z.enum(["mysql", "mariadb", "postgres", "mongodb", "redis"]),
  label: z.string().min(1).max(80),
  host: z.string().min(1).default("127.0.0.1"),
  port: z.coerce.number().int().min(1).max(65535).optional(),
  username: z.string().default("root"),
  password: z.string().default(""),
});

export async function GET(req: Request) {
  const a = await auth("viewer");
  if ("err" in a) return a.err;
  const server = new URL(req.url).searchParams.get("server");
  const q: any = { org: a.s.org };
  if (server) q.server = server;
  const list = await DatabaseConnection.find(q).populate("server", "name host").sort({ createdAt: -1 }).lean();
  return NextResponse.json(list);
}

export async function POST(req: Request) {
  const a = await auth("admin");
  if ("err" in a) return a.err;
  const parsed = Schema.safeParse(await req.json());
  if (!parsed.success) return bad(parsed.error.issues[0].message);
  const d = parsed.data;
  const port = d.port || DEFAULT_PORT[d.type];

  const srv = await serverOpts(d.server, a.s.org);
  if (!srv) return bad("Server not found", 404);

  let databases: string[] = [];
  try {
    const cmd = listDbsScript({ type: d.type, host: d.host, port, username: d.username }, d.password);
    const { out } = await sshExec(srv.opts, cmd, 15000);
    databases = parseDbs(d.type, out);
  } catch (e: any) {
    return bad(`Database test failed: ${e?.message || "Connection error"}`, 400);
  }

  const cred = await Credential.create({
    org: a.s.org,
    kind: "database",
    owner: srv.server._id,
    ...encryptSecret({ password: d.password }),
  });

  const conn = await DatabaseConnection.create({
    org: a.s.org,
    server: srv.server._id,
    type: d.type,
    label: d.label,
    host: d.host,
    port,
    username: d.username,
    databases,
    credential: cred._id,
  });

  await audit(a.s, "db.create", `${conn._id}:${d.label}`);
  return NextResponse.json(conn, { status: 201 });
}

export async function DELETE(req: Request) {
  const a = await auth("admin");
  if ("err" in a) return a.err;
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return bad("ID required");
  const conn: any = await DatabaseConnection.findOneAndDelete({ _id: id, org: a.s.org });
  if (!conn) return bad("Database connection not found", 404);
  if (conn.credential) await Credential.deleteOne({ _id: conn.credential });
  await audit(a.s, "db.delete", id);
  return NextResponse.json({ ok: true });
}
