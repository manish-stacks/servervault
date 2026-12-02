import { NextResponse } from "next/server";
import { z } from "zod";
import { auth, audit, bad } from "@/lib/api";
import { encryptSecret } from "@/lib/crypto";
import { Server, Credential } from "@/models";

const CreateServerSchema = z.object({
  name: z.string().min(1).max(80),
  host: z.string().min(1).max(255),
  port: z.coerce.number().int().min(1).max(65535).default(22),
  username: z.string().min(1).max(64).default("root"),
  authMethod: z.enum(["key", "password"]).default("key"),
  privateKey: z.string().optional(),
  passphrase: z.string().optional(),
  password: z.string().optional(),
  provider: z.string().max(40).default("custom"),
  group: z.string().max(60).default("default"),
  tags: z.array(z.string()).default([]),
  description: z.string().max(300).default(""),
});

export async function GET() {
  const a = await auth("viewer");
  if ("err" in a) return a.err;
  const servers = await Server.find({ org: a.s.org }).sort({ group: 1, name: 1 }).lean();
  return NextResponse.json(servers);
}

export async function POST(req: Request) {
  const a = await auth("admin");
  if ("err" in a) return a.err;

  const parsed = CreateServerSchema.safeParse(await req.json());
  if (!parsed.success) return bad(parsed.error.issues[0].message);
  const d = parsed.data;

  if (d.authMethod === "key" && !d.privateKey?.trim()) {
    return bad("SSH private key is required for key authentication");
  }
  if (d.authMethod === "password" && !d.password) {
    return bad("SSH password is required for password authentication");
  }

  const enc = encryptSecret(
    d.authMethod === "password"
      ? { password: d.password }
      : { privateKey: d.privateKey, passphrase: d.passphrase || undefined }
  );

  const server = await Server.create({
    org: a.s.org,
    name: d.name,
    host: d.host,
    port: d.port,
    username: d.username,
    authMethod: d.authMethod,
    provider: d.provider,
    group: d.group || "default",
    tags: d.tags,
    description: d.description,
  });

  await Credential.create({
    org: a.s.org,
    kind: "ssh",
    owner: server._id,
    ...enc,
  });

  await audit(a.s, "server.create", `${server._id}:${d.name}`);
  return NextResponse.json(server, { status: 201 });
}
