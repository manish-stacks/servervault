import { describe, it, expect } from "vitest";
import { execSync } from "child_process";
import { can, rank } from "@/lib/auth";
import { totp, verifyTotp, newSecret } from "@/lib/totp";
import { csrfOk } from "@/lib/csrf";
import { cleanPath, isProtected, isSecret } from "@/lib/sftp";
import { safeMember } from "@/lib/restore";
import { q, PATH_RE, NAME_RE } from "@/lib/backup";
import { BACKUP_JOB_OPTS } from "@/lib/queue";
import { buildCron, validateCron, nextRun } from "@/lib/schedule";
describe("RBAC", () => {
  it("orders roles", () => { expect(can("owner", "admin")).toBe(true); expect(can("operator", "admin")).toBe(false); expect(can("viewer", "viewer")).toBe(true); expect(can("viewer", "operator")).toBe(false); expect(can("nope", "viewer")).toBe(false); expect(rank("admin")).toBeGreaterThan(rank("operator")); });
});
describe("TOTP", () => {
  const rfc = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"; // RFC 6238 test secret
  it("matches the RFC 6238 vector", () => expect(totp(rfc, 59000, 8)).toBe("94287082"));
  it("accepts ±1 step and returns the step for replay protection", () => { const t = 1700000000000, c = totp(rfc, t); expect(verifyTotp(rfc, c, t + 25000)).toBe(Math.floor(t / 30000)); expect(verifyTotp(rfc, c, t + 120000)).toBeNull(); });
  it("rejects malformed codes", () => { expect(verifyTotp(rfc, "abc")).toBeNull(); expect(newSecret()).toMatch(/^[A-Z2-7]{32}$/); });
});
describe("CSRF", () => {
  const r = (m: string, h: Record<string, string>) => new Request("http://x/api", { method: m, headers: h });
  it("allows safe methods and same-origin writes only", () => {
    expect(csrfOk(r("GET", {}))).toBe(true); expect(csrfOk(r("POST", { host: "a.com", origin: "https://a.com" }))).toBe(true);
    expect(csrfOk(r("POST", { host: "a.com", origin: "https://evil.com" }))).toBe(false); expect(csrfOk(r("POST", { host: "a.com" }))).toBe(false); expect(csrfOk(r("POST", { host: "a.com", "sec-fetch-site": "same-origin" }))).toBe(true);
  });
});
describe("path and shell safety", () => {
  it("normalises and guards file paths", () => { expect(cleanPath("/a/../etc/")).toBe("/etc"); expect(cleanPath("rel")).toBeNull(); expect(cleanPath("/a\0b")).toBeNull(); expect(isProtected("/etc")).toBe(true); expect(isProtected("/proc/1")).toBe(true); expect(isProtected("/home/u/app")).toBe(false); expect(isSecret("/etc/shadow")).toBe(true); expect(isSecret("/home/u/.ssh/id_ed25519")).toBe(true); });
  it("rejects dangerous restore members", () => { for (const m of ["../etc/x", "/etc/x", "etc/passwd", "etc/ssh/sshd_config", "usr/bin/x", "boot/vmlinuz", "var/www/a b", "var/www/$(id)"]) expect(safeMember(m)).toBe(false); expect(safeMember("var/www/site1")).toBe(true); expect(safeMember("etc/nginx/conf.d")).toBe(true); });
  it("quotes shell input so it cannot inject", () => { const evil = `a'; echo PWNED; '`; expect(execSync(`echo ${q(evil)}`, { shell: "/bin/bash" }).toString().trim()).toBe(evil); });
  it("validates paths and names", () => { expect(PATH_RE.test("/var/www/app")).toBe(true); expect(PATH_RE.test("/var/www;rm")).toBe(false); expect(NAME_RE.test("shop_db-1")).toBe(true); expect(NAME_RE.test("a b")).toBe(false); });
});
describe("scheduling and retries", () => {
  it("builds and validates cron", () => { expect(buildCron("daily", "02:30")).toBe("30 2 * * *"); expect(buildCron("6h", "00:15")).toBe("15 */6 * * *"); expect(validateCron("*/2 * * * *", "UTC")).toMatch(/5 minutes/); expect(validateCron("0 */6 * * *", "UTC")).toBeNull(); expect(validateCron("0 0 * * *", "Bad/Zone")).toBeTruthy(); });
  it("respects timezones", () => expect(nextRun("30 2 * * *", "Asia/Kolkata", new Date("2026-01-01T00:00:00Z"))!.toISOString()).toBe("2026-01-01T21:00:00.000Z"));
  it("retries failed backups 3 times with exponential backoff", () => { expect(BACKUP_JOB_OPTS.attempts).toBe(3); expect(BACKUP_JOB_OPTS.backoff.type).toBe("exponential"); });
});
