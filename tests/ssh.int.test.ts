import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { sshExec, sshStream, HEALTH_CMD, parseHealth } from "@/lib/ssh";
import { openSftp, ls, mkdir, rename, rmrf, readText, writeText } from "@/lib/sftp";
import { runScript } from "@/lib/backup";
// Runs against the sample VPS in docker-compose.test.yml (or any sshd): SV_SSH_PORT, SV_SSH_USER, SV_SSH_KEY [, SV_SSH_HOST]
const on = !!process.env.SV_SSH_PORT;
const o: any = on ? { host: process.env.SV_SSH_HOST || "127.0.0.1", port: Number(process.env.SV_SSH_PORT), username: process.env.SV_SSH_USER!, privateKey: readFileSync(process.env.SV_SSH_KEY!, "utf8") } : {};
describe.skipIf(!on)("SSH / SFTP against a real server", () => {
  it("health check and host-key pinning", async () => {
    const r = await sshExec(o, HEALTH_CMD); expect(parseHealth(r.out).os).toBeTruthy(); expect(r.fingerprint).toMatch(/^[0-9a-f]{64}$/);
    await expect(sshExec({ ...o, fingerprint: "deadbeef" }, "id")).rejects.toThrow(/Host key mismatch/);
    expect((await sshExec({ ...o, fingerprint: r.fingerprint }, "echo ok")).out.trim()).toBe("ok");
  });
  it("rejects bad credentials", async () => { await expect(sshExec({ ...o, privateKey: undefined, password: "wrong" }, "id")).rejects.toThrow(/Authentication failed/); });
  it("SFTP create, rename, read, delete", async () => {
    const { sftp, close } = await openSftp(o), base = `/tmp/svit-${Date.now()}`;
    await mkdir(sftp, base); await writeText(sftp, `${base}/a.txt`, "hi\n"); await rename(sftp, `${base}/a.txt`, `${base}/b.txt`);
    expect((await ls(sftp, base)).map((e) => e.filename)).toEqual(["b.txt"]); expect(await readText(sftp, `${base}/b.txt`)).toBe("hi\n"); await rmrf(sftp, base); close();
  });
  it("runs scripts via stdin and streams output", async () => {
    expect((await runScript(o, "id -un")).out.trim()).toBe(o.username);
    const s = await sshStream(o, "cat | tr a-z A-Z"); let out = ""; s.stdout.on("data", (d: Buffer) => (out += d)); s.stdin.end("stream\n"); expect(await s.exit).toBe(0); expect(out.trim()).toBe("STREAM");
  });
});
