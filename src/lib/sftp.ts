import { posix } from "path";
import type { SFTPWrapper } from "ssh2";
import { connectSsh, ServerConnInfo } from "./ssh";

const PROTECTED_PATHS = new Set([
  "/", "/bin", "/sbin", "/usr", "/lib", "/lib32", "/lib64",
  "/boot", "/dev", "/proc", "/sys", "/run", "/etc", "/root",
]);

export function cleanPath(p: string | null | undefined): string | null {
  if (!p || typeof p !== "string" || p.includes("\0")) return null;
  if (!p.startsWith("/")) return null;
  const norm = posix.normalize(p);
  if (!norm.startsWith("/")) return null;
  return norm.length > 1 && norm.endsWith("/") ? norm.slice(0, -1) : norm;
}

export function isProtected(p: string): boolean {
  const c = cleanPath(p);
  if (!c) return true;
  if (PROTECTED_PATHS.has(c)) return true;
  return /^\/(proc|sys|dev|boot)(\/|$)/.test(c);
}

export function isSecret(p: string): boolean {
  const c = cleanPath(p);
  if (!c) return true;
  if (c === "/etc/shadow" || c === "/etc/gshadow" || c === "/etc/sudoers") return true;
  if (/\/\.ssh\/(id_[^/]+|authorized_keys)$/.test(c)) return true;
  if (/^\/etc\/ssh\/ssh_host_/.test(c)) return true;
  return false;
}

export async function openSftp(opts: ServerConnInfo["opts"]): Promise<{ sftp: SFTPWrapper; close: () => void }> {
  const { conn } = await connectSsh(opts);
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) {
        conn.end();
        return reject(err);
      }
      resolve({ sftp, close: () => conn.end() });
    });
  });
}

export const ls = (sftp: SFTPWrapper, path: string) =>
  new Promise<any[]>((res, rej) => sftp.readdir(path, (e, list) => (e ? rej(e) : res(list))));

export const stat = (sftp: SFTPWrapper, path: string) =>
  new Promise<any>((res, rej) => sftp.stat(path, (e, st) => (e ? rej(e) : res(st))));

export const mkdir = (sftp: SFTPWrapper, path: string) =>
  new Promise<void>((res, rej) => sftp.mkdir(path, (e) => (e ? rej(e) : res())));

export const rename = (sftp: SFTPWrapper, from: string, to: string) =>
  new Promise<void>((res, rej) => sftp.rename(from, to, (e) => (e ? rej(e) : res())));

export async function rmrf(sftp: SFTPWrapper, path: string): Promise<void> {
  const st = await new Promise<any>((res, rej) => sftp.lstat(path, (e, s) => (e ? rej(e) : res(s))));
  if (st.isDirectory()) {
    const entries = await ls(sftp, path);
    for (const entry of entries) {
      await rmrf(sftp, posix.join(path, entry.filename));
    }
    await new Promise<void>((res, rej) => sftp.rmdir(path, (e) => (e ? rej(e) : res())));
  } else {
    await new Promise<void>((res, rej) => sftp.unlink(path, (e) => (e ? rej(e) : res())));
  }
}

export async function readText(sftp: SFTPWrapper, path: string, maxBytes = 1 << 20): Promise<string> {
  const st = await stat(sftp, path);
  if (st.isDirectory()) throw new Error("Cannot read a directory");
  if (st.size > maxBytes) throw new Error("File is too large to edit in browser (max 1 MB)");
  return new Promise((res, rej) => {
    const chunks: Buffer[] = [];
    const rs = sftp.createReadStream(path);
    rs.on("data", (d: Buffer) => chunks.push(d));
    rs.on("error", rej);
    rs.on("end", () => res(Buffer.concat(chunks).toString("utf8")));
  });
}

export async function writeText(sftp: SFTPWrapper, path: string, content: string): Promise<void> {
  return new Promise((res, rej) => {
    const ws = sftp.createWriteStream(path);
    ws.on("error", rej);
    ws.on("close", () => res());
    ws.end(Buffer.from(content, "utf8"));
  });
}
