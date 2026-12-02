import { NextResponse } from "next/server";
import { auth, audit, bad } from "@/lib/api";
import { serverOpts, sshExec } from "@/lib/ssh";
import { openSftp, readText, writeText, cleanPath, isProtected } from "@/lib/sftp";
import { q } from "@/lib/backup";

type Ctx = { params: Promise<{ id: string }> };

const ENV_ROOTS = ["/var/www", "/opt", "/srv", "/home", "/app", "/root"];

export async function GET(req: Request, { params }: Ctx) {
  const a = await auth("operator");
  if ("err" in a) return a.err;
  const id = (await params).id;
  const c = await serverOpts(id, a.s.org);
  if (!c) return bad("Server not found", 404);

  const u = new URL(req.url);
  const file = u.searchParams.get("path");

  if (!file) {
    try {
      const rootArg = u.searchParams.get("root");
      const roots = rootArg && cleanPath(rootArg) ? [cleanPath(rootArg)!] : ENV_ROOTS;
      const cmd = `for r in ${roots.map(q).join(" ")}; do [ -d "$r" ] && find "$r" -maxdepth 5 -type f \\( -name '.env' -o -name '.env.*' \\) -not -path '*/node_modules/*' 2>/dev/null; done | head -200`;
      const { out } = await sshExec(c.opts, cmd, 15000);
      const files = out.split("\n").map((s) => s.trim()).filter(Boolean);
      return NextResponse.json({ files });
    } catch (e: any) {
      return bad(e?.message || "Failed to scan .env files", 502);
    }
  }

  const p = cleanPath(file);
  if (!p || !/\/\.env(\.[A-Za-z0-9._-]+)?$/.test(p)) return bad("Only .env files can be opened here");
  const { sftp, close } = await openSftp(c.opts).catch(() => ({ sftp: null as any, close: () => {} }));
  if (!sftp) return bad("SFTP connection failed", 502);
  try {
    const content = await readText(sftp, p);
    close();
    await audit(a.s, "env.read", `${id}:${p}`);
    return NextResponse.json({ path: p, content });
  } catch (e: any) {
    close();
    return bad(e?.message || "Failed to read .env file", 400);
  }
}

export async function PUT(req: Request, { params }: Ctx) {
  const a = await auth("admin");
  if ("err" in a) return a.err;
  const id = (await params).id;
  const c = await serverOpts(id, a.s.org);
  if (!c) return bad("Server not found", 404);

  const b = await req.json();
  const p = cleanPath(b.path);
  if (!p || isProtected(p) || !/\/\.env(\.[A-Za-z0-9._-]+)?$/.test(p)) {
    return bad("Invalid or protected .env path");
  }
  if (typeof b.content !== "string" || b.content.length > 512 * 1024) {
    return bad("Invalid content or file too large");
  }

  const { sftp, close } = await openSftp(c.opts).catch(() => ({ sftp: null as any, close: () => {} }));
  if (!sftp) return bad("SFTP connection failed", 502);
  try {
    await writeText(sftp, p, b.content);
    close();
    await audit(a.s, "env.write", `${id}:${p}`);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    close();
    return bad(e?.message || "Failed to write .env file", 400);
  }
}
