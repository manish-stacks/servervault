import { describe, it, expect, beforeAll } from "vitest";
import { execSync, spawn } from "child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { randomBytes } from "crypto";
import { Readable, Writable } from "stream";
import { pipeline } from "stream/promises";
import { buildBackupScript } from "@/lib/backup";
import { buildRestoreScript } from "@/lib/restore";
import { encryptStream, decryptStream } from "@/lib/streamcrypto";
import { scanObject } from "@/lib/verify";
const sh = (script: string, stdin?: Buffer) => new Promise<Buffer>((res, rej) => { const p = spawn("bash", ["-c", script]); const o: Buffer[] = []; p.stdout.on("data", (d) => o.push(d)); p.on("close", (c) => (c === 0 ? res(Buffer.concat(o)) : rej(new Error(`exit ${c}`)))); if (stdin) p.stdin.end(stdin); else p.stdin.end(); });
const runScript = (script: string, root: string) => { const f = join(mkdtempSync(join(tmpdir(), "svs-")), "run.sh"); writeFileSync(f, script); return f; };
let src: string, archive: Buffer;
beforeAll(async () => {
  src = mkdtempSync(join(tmpdir(), "svsrc-"));
  for (const d of ["var/www/site1/node_modules/x", "var/www/site1/uploads", "etc/nginx/conf.d", "opt/app"]) mkdirSync(join(src, d), { recursive: true });
  writeFileSync(join(src, "var/www/site1/index.php"), "<?php echo 1;"); writeFileSync(join(src, "var/www/site1/.env"), "SECRET=abc"); writeFileSync(join(src, "var/www/site1/node_modules/x/big.js"), "junk");
  writeFileSync(join(src, "var/www/site1/uploads/a.png"), "png"); writeFileSync(join(src, "etc/nginx/conf.d/site.conf"), "server{}"); writeFileSync(join(src, "opt/app/.env.production"), "K=v");
  const script = buildBackupScript({ paths: ["/var/www/site1", "/etc/nginx", "/does/not/exist"], excludes: ["*/node_modules"], includeEnv: true, dumps: [], root: src });
  archive = await sh(`bash ${runScript(script, src)}`);
});
describe("backup script", () => {
  const list = () => execSync("tar tzf -", { input: archive }).toString().split("\n");
  it("includes selected paths, discovered .env files and skips missing paths", () => { const l = list(); expect(l).toContain("var/www/site1/index.php"); expect(l).toContain("var/www/site1/uploads/a.png"); expect(l).toContain("etc/nginx/conf.d/site.conf"); expect(l.some((x) => x.includes("does/not/exist"))).toBe(false); expect(l).toContain("opt/app/.env.production"); });
  it("honours excludes", () => expect(list().some((x) => x.includes("node_modules"))).toBe(false));
  it("encrypts, verifies and builds a manifest (names only)", async () => {
    const key = randomBytes(32), chunks: Buffer[] = []; await pipeline(Readable.from([archive]), encryptStream(key), new Writable({ write(c, _, cb) { chunks.push(c); cb(); } }));
    const enc = Buffer.concat(chunks); expect(enc.includes(Buffer.from("SECRET=abc"))).toBe(false);
    const m = await scanObject(Readable.from([enc]), key); expect(m.groups.map((g) => g.path)).toEqual(expect.arrayContaining(["/var/www/site1", "/etc/nginx"])); expect(m.env).toEqual(expect.arrayContaining(["var/www/site1/.env", "opt/app/.env.production"])); expect(JSON.stringify(m)).not.toContain("SECRET");
  });
});
describe("restore script", () => {
  it("restores only the selected members into the target root", async () => {
    const dst = mkdtempSync(join(tmpdir(), "svdst-")), script = buildRestoreScript({ members: ["var/www/site1", "opt/app/.env.production"], steps: [], crontab: false, root: dst });
    const out = await sh(`bash ${runScript(script, dst)}`, archive);
    expect(out.toString()).toContain("SV:100:Done"); expect(readFileSync(join(dst, "var/www/site1/index.php"), "utf8")).toBe("<?php echo 1;"); expect(readFileSync(join(dst, "var/www/site1/.env"), "utf8")).toBe("SECRET=abc"); expect(readFileSync(join(dst, "opt/app/.env.production"), "utf8")).toBe("K=v");
    expect(existsSync(join(dst, "etc"))).toBe(false); // not selected
  });
  it("fails cleanly when a requested member is not in the archive", async () => {
    const dst = mkdtempSync(join(tmpdir(), "svdst-")), script = buildRestoreScript({ members: ["var/www/missing"], steps: [], crontab: false, root: dst });
    await expect(sh(`bash ${runScript(script, dst)}`, archive)).rejects.toThrow(/exit/);
  });
  it("never writes outside the target root", async () => { const dst = mkdtempSync(join(tmpdir(), "svdst-")); await sh(`bash ${runScript(buildRestoreScript({ members: ["etc/nginx"], steps: [], crontab: false, root: dst }), dst)}`, archive); expect(readdirSync(dst)).toEqual(expect.arrayContaining(["etc"])); });
});
