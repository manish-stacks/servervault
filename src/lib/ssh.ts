import { Client, ConnectConfig } from "ssh2";
import { createHash } from "crypto";
import { Server, Credential } from "@/models";
import { decryptSecret } from "./crypto";
import { db } from "./db";

export const HEALTH_CMD = `. /etc/os-release 2>/dev/null; echo "OS:\${PRETTY_NAME:-$(uname -s)}"`;
export function parseHealth(out: string) {
  const os = out.split("\n").find((l) => l.startsWith("OS:"))?.slice(3).trim() || "Linux";
  return { os };
}

export interface ServerConnInfo {
  server: any;
  opts: ConnectConfig & { serverId?: string; fingerprint?: string };
}

export async function serverOpts(serverId: string, orgId: string): Promise<ServerConnInfo | null> {
  await db();
  const server: any = await Server.findOne({ _id: serverId, org: orgId }).lean();
  if (!server) return null;
  const cred: any = await Credential.findOne({ org: orgId, kind: "ssh", owner: server._id }).lean();
  if (!cred) return null;
  const secret = decryptSecret<{ password?: string; privateKey?: string; passphrase?: string }>(cred);
  const opts: ServerConnInfo["opts"] = {
    host: server.host,
    port: server.port || 22,
    username: server.username || "root",
    readyTimeout: 15000,
    keepaliveInterval: 15000,
    serverId: String(server._id),
    fingerprint: server.hostKeyFingerprint || undefined,
  };
  if (server.authMethod === "password") {
    opts.password = secret.password;
  } else {
    opts.privateKey = secret.privateKey;
    if (secret.passphrase) opts.passphrase = secret.passphrase;
  }
  return { server, opts };
}

export function connectSsh(opts: ServerConnInfo["opts"]): Promise<{ conn: Client; fingerprint: string }> {
  return new Promise((resolve, reject) => {
    const conn = new Client();
    let settled = false;
    let fp = "";
    let hostMismatch = false;

    const cfg: ConnectConfig = {
      ...opts,
      hostVerifier: (key: Buffer) => {
        fp = createHash("sha256").update(key).digest("hex");
        if (opts.fingerprint) {
          if (fp !== opts.fingerprint) {
            hostMismatch = true;
            return false;
          }
          return true;
        }
        if (opts.serverId) {
          Server.updateOne(
            { _id: opts.serverId, $or: [{ hostKeyFingerprint: { $exists: false } }, { hostKeyFingerprint: null }, { hostKeyFingerprint: "" }] },
            { $set: { hostKeyFingerprint: fp } }
          ).catch(() => {});
        }
        return true;
      },
    };

    conn
      .on("ready", () => {
        settled = true;
        resolve({ conn, fingerprint: fp });
      })
      .on("error", (err: any) => {
        if (!settled) {
          settled = true;
          if (hostMismatch) return reject(new Error("Host key mismatch"));
          if (err?.level === "client-authentication") return reject(new Error("Authentication failed"));
          reject(err);
        }
      })
      .connect(cfg);
  });
}

export async function sshExec(
  opts: ServerConnInfo["opts"],
  command: string,
  timeoutMs = 30000,
  stdin?: string
): Promise<{ out: string; err: string; code: number; fingerprint: string }> {
  const { conn, fingerprint } = await connectSsh(opts);
  return new Promise((resolve, reject) => {
    let out = "";
    let err = "";
    const timer = setTimeout(() => {
      conn.end();
      reject(new Error(`SSH command timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    conn.exec(command, (e, stream) => {
      if (e) {
        clearTimeout(timer);
        conn.end();
        return reject(e);
      }
      stream.on("data", (d: Buffer) => { out += d.toString(); });
      stream.stderr.on("data", (d: Buffer) => { err += d.toString(); });
      stream.on("close", (code: number | null) => {
        clearTimeout(timer);
        conn.end();
        const c = code ?? 0;
        if (c !== 0 && !out && err) {
          return reject(new Error(err.trim() || `SSH exited with code ${c}`));
        }
        resolve({ out, err, code: c, fingerprint });
      });
      if (stdin !== undefined) {
        stream.end(stdin);
      } else {
        stream.end();
      }
    });
  });
}

export async function sshStream(opts: ServerConnInfo["opts"], command: string) {
  const { conn } = await connectSsh(opts);
  return new Promise<{
    stdout: any;
    stdin: any;
    stderr: () => string;
    input: (s: string) => void;
    close: () => void;
    exit: Promise<number>;
  }>((resolve, reject) => {
    conn.exec(command, (e, stream) => {
      if (e) {
        conn.end();
        return reject(e);
      }
      let errBuf = "";
      stream.stderr.on("data", (d: Buffer) => { errBuf += d.toString(); });
      const exit = new Promise<number>((res) => {
        stream.on("close", (code: number | null) => {
          conn.end();
          res(code ?? 0);
        });
      });
      resolve({
        stdout: stream,
        stdin: stream,
        stderr: () => errBuf,
        input: (s: string) => stream.end(s),
        close: () => conn.end(),
        exit,
      });
    });
  });
}
