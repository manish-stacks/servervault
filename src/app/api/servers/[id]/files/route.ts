import { NextResponse } from "next/server";
import { Readable } from "stream";
import { pipeline } from "stream/promises";
import { posix } from "path";
import { auth, audit, bad } from "@/lib/api";
import { csrfOk } from "@/lib/csrf";
import { serverOpts, sshExec, sshStream } from "@/lib/ssh";
import { q } from "@/lib/backup";
import { openSftp, ls, stat, mkdir, rename, rmrf, readText, writeText, cleanPath, isProtected, isSecret } from "@/lib/sftp";
type Ctx = { params: Promise<{ id: string }> };
const fail = (e: any) => bad(e?.message?.includes("No such file") ? "Not found" : e?.message?.includes("ermission") ? "Permission denied" : e?.message || "Operation failed", 400);
async function ctx(params: Ctx["params"], min: string) {
  const a = await auth(min); if ("err" in a) return { err: a.err };
  const c = await serverOpts((await params).id, a.s.org); return c ? { s: a.s, c } : { err: bad("Server not found", 404) };
}
export async function GET(req: Request, { params }: Ctx) {
  const x = await ctx(params, "operator"); if ("err" in x) return x.err;
  const u = new URL(req.url), action = u.searchParams.get("action") || "list", path = cleanPath(u.searchParams.get("path") || "/");
  if (!path) return bad("Invalid path");
  if (action === "search") {
    const term = u.searchParams.get("q") || ""; if (!/^[A-Za-z0-9._ -]{1,60}$/.test(term)) return bad("Invalid search term");
    try { const r = await sshExec(x.c.opts, `find ${q(path)} -xdev -maxdepth 6 -iname ${q(`*${term}*`)} 2>/dev/null | head -200`); return NextResponse.json({ results: r.out.split("\n").filter(Boolean) }); } catch (e) { return fail(e); }
  }
  if (action === "download-clean") {
    if (path === "/" || /^\/(proc|sys|dev|boot)(\/|$)/.test(path)) return bad("Cannot archive this path");
    const parent = posix.dirname(path);
    const name = posix.basename(path);
    const excludes = ["node_modules", ".git", ".next", "dist", "build", ".cache", ".turbo"]
      .flatMap((d) => [`--exclude=${q(`*/${d}`)}`, `--exclude=${q(d)}`])
      .join(" ");
    const cmd = `tar czf - ${excludes} -C ${q(parent)} ${q(name)}`;
    try {
      const s = await sshStream(x.c.opts, cmd);
      await audit(x.s, "file.download_clean", `${(await params).id}:${path}`);
      const safeName = name.replace(/[^A-Za-z0-9._-]/g, "_") || "archive";
      return new Response(Readable.toWeb(s.stdout) as any, {
        headers: {
          "Content-Type": "application/gzip",
          "Content-Disposition": `attachment; filename="${safeName}.tar.gz"`,
          "Cache-Control": "no-store",
        },
      });
    } catch (e) {
      return fail(e);
    }
  }
  if ((action === "read" || action === "download") && isSecret(path)) return bad("Access to this file is blocked");
  const { sftp, close } = await openSftp(x.c.opts).catch((e) => ({ sftp: null as any, close: () => {}, e }));
  if (!sftp) return bad("SFTP connection failed", 502);
  try {
    if (action === "list") {
      const hidden = u.searchParams.get("hidden") === "1";
      const items = (await ls(sftp, path)).filter((e) => hidden || !e.filename.startsWith(".")).map((e) => ({ name: e.filename, dir: e.attrs.isDirectory(), link: e.attrs.isSymbolicLink(), size: e.attrs.size, mtime: e.attrs.mtime * 1000, mode: (e.attrs.mode & 0o777).toString(8) }));
      close(); return NextResponse.json({ path, items: items.sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name)) });
    }
    if (action === "read") { const content = await readText(sftp, path); close(); return NextResponse.json({ content }); }
    if (action === "download") {
      const st = await stat(sftp, path); if (st.isDirectory()) throw new Error("Cannot download a directory");
      const rs = sftp.createReadStream(path); rs.on("close", close).on("error", close); await audit(x.s, "file.download", `${(await params).id}:${path}`);
      return new Response(Readable.toWeb(rs) as any, { headers: { "Content-Type": "application/octet-stream", "Content-Length": String(st.size), "Content-Disposition": `attachment; filename="${posix.basename(path).replace(/[^A-Za-z0-9._-]/g, "_")}"`, "Cache-Control": "no-store" } });
    }
    close(); return bad("Unknown action");
  } catch (e) { close(); return fail(e); }
}
export async function POST(req: Request, { params }: Ctx) {
  if (!csrfOk(req)) return bad("CSRF check failed", 403);
  const b = await req.json(), del = b.action === "delete", x = await ctx(params, del ? "admin" : "operator"); if ("err" in x) return x.err;
  const path = cleanPath(b.path), to = b.to !== undefined ? cleanPath(b.to) : null; if (!path) return bad("Invalid path");
  if (b.action === "rename" && !to) return bad("Invalid destination");
  if (isProtected(path) || (to && isProtected(to)) || (b.action !== "rename" && !del && isProtected(posix.dirname(path)) && /^\/(proc|sys|dev|boot)/.test(path))) return bad("This path is protected");
  if ((b.action === "write" && isSecret(path))) return bad("Access to this file is blocked");
  const { sftp, close } = await openSftp(x.c.opts).catch(() => ({ sftp: null as any, close: () => {} }));
  if (!sftp) return bad("SFTP connection failed", 502);
  try {
    if (b.action === "mkdir") await mkdir(sftp, path);
    else if (b.action === "rename") await rename(sftp, path, to!);
    else if (del) await rmrf(sftp, path);
    else if (b.action === "write") { if (typeof b.content !== "string" || b.content.length > 1 << 20) throw new Error("Content too large"); await writeText(sftp, path, b.content); }
    else throw new Error("Unknown action");
    close(); await audit(x.s, `file.${b.action}`, `${(await params).id}:${path}`); return NextResponse.json({ ok: true });
  } catch (e) { close(); return fail(e); }
}
export async function PUT(req: Request, { params }: Ctx) {
  if (!csrfOk(req)) return bad("CSRF check failed", 403);
  const x = await ctx(params, "operator"); if ("err" in x) return x.err;
  const path = cleanPath(new URL(req.url).searchParams.get("path")); if (!path || isProtected(path) || /^\/(proc|sys|dev|boot)\//.test(path)) return bad("Invalid or protected path");
  if (!req.body) return bad("No file body");
  const { sftp, close } = await openSftp(x.c.opts).catch(() => ({ sftp: null as any, close: () => {} }));
  if (!sftp) return bad("SFTP connection failed", 502);
  try { await pipeline(Readable.fromWeb(req.body as any), sftp.createWriteStream(path)); close(); await audit(x.s, "file.upload", `${(await params).id}:${path}`); return NextResponse.json({ ok: true }); }
  catch (e) { close(); return fail(e); }
}
