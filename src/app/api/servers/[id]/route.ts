import { NextResponse } from "next/server";
import { auth, audit, bad } from "@/lib/api";
import { encryptSecret } from "@/lib/crypto";
import { Server, Credential } from "@/models";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_: Request, { params }: Ctx) {
  const a = await auth("viewer");
  if ("err" in a) return a.err;
  const server = await Server.findOne({ _id: (await params).id, org: a.s.org }).lean();
  if (!server) return bad("Server not found", 404);
  return NextResponse.json(server);
}

export async function PATCH(req: Request, { params }: Ctx) {
  const a = await auth("admin");
  if ("err" in a) return a.err;
  const id = (await params).id;
  const b = await req.json();

  const updates: any = {};
  for (const k of ["name", "host", "port", "username", "authMethod", "provider", "group", "tags", "description", "os"]) {
    if (b[k] !== undefined) updates[k] = b[k];
  }
  if (b.monitor !== undefined) updates.monitor = b.monitor;
  if (b.resetHostKey) updates.hostKeyFingerprint = null;

  const server = await Server.findOneAndUpdate({ _id: id, org: a.s.org }, { $set: updates }, { new: true });
  if (!server) return bad("Server not found", 404);

  if (b.privateKey || b.password) {
    const enc = encryptSecret(
      (b.authMethod || server.authMethod) === "password"
        ? { password: b.password }
        : { privateKey: b.privateKey, passphrase: b.passphrase || undefined }
    );
    await Credential.findOneAndUpdate(
      { org: a.s.org, kind: "ssh", owner: server._id },
      { $set: enc },
      { upsert: true }
    );
  }

  await audit(a.s, "server.update", id);
  return NextResponse.json(server);
}

export async function DELETE(_: Request, { params }: Ctx) {
  const a = await auth("admin");
  if ("err" in a) return a.err;
  const id = (await params).id;
  const server = await Server.findOneAndDelete({ _id: id, org: a.s.org });
  if (!server) return bad("Server not found", 404);
  await Credential.deleteMany({ org: a.s.org, kind: "ssh", owner: id });
  await audit(a.s, "server.delete", `${id}:${server.name}`);
  return NextResponse.json({ ok: true });
}
