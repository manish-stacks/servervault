import { Readable, Transform, pipeline } from "stream";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { db } from "./db";
import { decryptSecret } from "./crypto";
import { decryptStream } from "./streamcrypto";
import { loadStorage } from "./storage";
import { serverOpts, sshExec, sshStream } from "./ssh";
import { runBackup, q, BT } from "./backup";
import { scanBackup } from "./verify";
import { notify } from "./notify";
import { BackupJob, RestoreJob, DatabaseConnection, Credential } from "@/models";

export const REL_RE = /^[A-Za-z0-9._\/@+-]+$/;
export const CRITICAL_RE = /^(bin|sbin|usr|lib|lib32|lib64|boot|dev|proc|sys|run)(\/|$)|^etc\/(passwd|shadow|group|gshadow|fstab|sudoers|ssh)(\/|$)/;
export const safeMember = (m: string) => REL_RE.test(m) && !m.startsWith("/") && !m.split("/").includes("..") && !CRITICAL_RE.test(m);

function restoreCmd(c: any, pw: string, file: string, src: string, dst: string) {
  const h = q(c.host), p = q(String(c.port)), u = q(c.username), f = `"$D/db/${file}"`;
  switch (c.type) {
    case "mysql": case "mariadb":
      return `MYSQL_PWD=${q(pw)} mysql -h ${h} -P ${p} -u ${u} -e ${q(`CREATE DATABASE IF NOT EXISTS ${BT}${dst}${BT}`)} && gunzip -c ${f} | MYSQL_PWD=${q(pw)} mysql -h ${h} -P ${p} -u ${u} ${q(dst)}`;
    case "postgres":
      return `{ PGPASSWORD=${q(pw)} psql -h ${h} -p ${p} -U ${u} -d postgres -Atc ${q(`SELECT 1 FROM pg_database WHERE datname='${dst}'`)} | grep -q 1 || PGPASSWORD=${q(pw)} createdb -h ${h} -p ${p} -U ${u} ${q(dst)}; } && PGPASSWORD=${q(pw)} pg_restore --clean --if-exists --no-owner --no-privileges -h ${h} -p ${p} -U ${u} -d ${q(dst)} ${f}`;
    case "mongodb":
      return `mongorestore --host ${h} --port ${p} -u ${u} -p ${q(pw)} --authenticationDatabase admin --archive=${f} --gzip --drop --nsFrom ${q(src + ".*")} --nsTo ${q(dst + ".*")}`;
    default: throw new Error(`Restore is not supported for ${c.type}`);
  }
}
const TOOL: Record<string, string> = { mysql: "mysql", mariadb: "mysql", postgres: "pg_restore", mongodb: "mongorestore" };

export function buildRestoreScript(o: { members: string[]; steps: string[]; crontab: boolean; root?: string }) {
  return [
    "set -o pipefail", `D=$(cd "$(dirname "$0")" && pwd)`, `trap 'rm -rf "$D"' EXIT`, `SUDO=""; [ "$(id -u)" = 0 ] || SUDO="sudo -n"`, `mkdir -p "$D/db"`,
    `cat > "$D/members" <<'SV_EOM'`, ...o.members, "SV_EOM",
    `echo "SV:60:Extracting archive"`,
    `$SUDO tar xzf - -C ${q(o.root || "/")} -p --transform "s,^\\./db/,\${D#/}/db/," --transform "s,^\\./crontab\\.txt\$,\${D#/}/crontab.txt," -T "$D/members" || { echo "SV:ERR:Extraction failed (exit $?). Root or passwordless sudo is required."; exit 4; }`,
    `$SUDO chown -R "$(id -u):$(id -g)" "$D" 2>/dev/null; chmod -R u+rwX "$D" 2>/dev/null`,
    ...o.steps,
    ...(o.crontab ? [`if [ -s "$D/crontab.txt" ]; then crontab "$D/crontab.txt" 2>/dev/null && echo "SV:97:Crontab restored" || echo "SV:WARN:Crontab not restored"; fi`] : []),
    `echo "SV:100:Done"`,
  ].join("\n") + "\n";
}

export async function runRestore(id: string) {
  await db();
  const r: any = await RestoreJob.findById(id).lean(); if (!r) return;
  const t0 = Date.now(), logs: string[] = []; let progress = 1, snapshotId: any = null, dir = "", target: any = null;
  const log = (m: string) => logs.push(`${new Date().toISOString()} ${m}`);
  const flush = (extra: any = {}) => RestoreJob.updateOne({ _id: id }, { $set: { progress, log: logs, ...extra } });
  try {
    log("Started"); await flush({ status: "running", startedAt: new Date() });
    const org = String(r.org);
    const backup: any = await BackupJob.findOne({ _id: r.backup, org }).select("+keyEnc.wrappedKey +keyEnc.data");
    target = await serverOpts(String(r.server), org);
    if (!backup || !target) throw new Error("Backup or target server not found");
    const stor = await loadStorage(String(backup.storage), org); if (!stor) throw new Error("Storage provider missing");
    const plan = { ...r.plan, members: [...r.plan.members] };

    // 1. integrity (full download, checksum + AES-GCM tag + tar parse)
    let mf: any;
    if (backup.verifyStatus !== "ok") { log("Verifying backup integrity (full download)"); mf = await scanBackup(backup); log("Integrity verified"); }
    else { log("Backup integrity previously verified"); mf = ((await BackupJob.findById(backup._id).select("+manifest").lean()) as any)?.manifest; }
    if (r.type === "rollback" && mf) plan.members = plan.members.filter((m: string) => mf.groups.some((g: any) => m === g.path.slice(1) || m.startsWith(g.path.slice(1) + "/")));
    progress = 25; await flush();

    // 2. target pre-flight
    const dbConns: any[] = plan.databases.length ? await DatabaseConnection.find({ _id: { $in: plan.databases.map((d: any) => d.connection) }, org, server: r.server }) : [];
    const tools = [...new Set(dbConns.map((c) => TOOL[c.type]))];
    const pre = await sshExec(target.opts, `df -Pk /tmp | awk 'NR==2{print "F:"$4}'; ${tools.map((t) => `command -v ${t} >/dev/null || echo "M:${t}"`).join("; ")}`);
    const miss = pre.out.split("\n").filter((l) => l.startsWith("M:")).map((l) => l.slice(2));
    if (miss.length) throw new Error(`Missing tools on target: ${miss.join(", ")}`);
    if (plan.databases.length && Number(pre.out.match(/F:(\d+)/)?.[1] || 0) < 524288) throw new Error("Insufficient free space in /tmp on target (need 512 MB)");
    log("Target pre-flight passed");

    // 3. safety snapshot: a normal encrypted backup of everything about to be overwritten
    if (plan.snapshot) {
      log("Creating safety snapshot of the target"); progress = 30; await flush();
      const byConn = new Map<string, string[]>();
      for (const d of plan.databases) { const c = dbConns.find((x) => String(x._id) === String(d.connection)); if (c?.databases.includes(d.targetName)) byConn.set(String(c._id), [...(byConn.get(String(c._id)) || []), d.targetName]); }
      const snap = await BackupJob.create({ org, server: r.server, storage: backup.storage, type: "snapshot", name: `Safety snapshot before restore ${id}`, config: { paths: plan.members.filter((m: string) => !m.startsWith("./")).map((m: string) => "/" + m), excludes: [], includeEnv: false, databases: [...byConn].map(([connection, names]) => ({ connection, names })) } });
      snapshotId = snap._id; await flush({ snapshotJob: snap._id });
      await runBackup(String(snap._id), { final: true });
      log("Safety snapshot completed");
    } else log("Safety snapshot skipped by request");
    progress = 55; await flush();

    // 4. restore script (runs on the target; secrets only in a 0600 temp file that is deleted afterwards)
    const dumps: string[] = [], steps: string[] = [];
    for (const d of plan.databases) {
      const c = dbConns.find((x) => String(x._id) === String(d.connection)); if (!c) throw new Error("Database connection not found on target");
      const pw = decryptSecret((await Credential.findById(c.credential)) as any).password || "";
      dumps.push(`./db/${d.dumpFile}`);
      steps.push(`echo "SV:90:Restoring database ${d.targetName}"`, `( ${restoreCmd(c, pw, d.dumpFile, d.sourceName, d.targetName)} ) 2>"$D/err" || { echo "SV:ERR:Database ${d.targetName} restore failed (exit $?)"; exit 6; }`);
    }
    const members = [...plan.members, ...dumps, ...(plan.crontab ? ["./crontab.txt"] : [])];
    const script = buildRestoreScript({ members, steps, crontab: plan.crontab });

    // 5. stream the decrypted archive into tar on the target
    dir = (await sshExec(target.opts, `D=$(mktemp -d /tmp/svr.XXXXXX) && chmod 700 "$D" && cat > "$D/run.sh" && echo "$D"`, 20000, script)).out.trim();
    if (!/^\/tmp\/svr\.[A-Za-z0-9]+$/.test(dir)) throw new Error("Could not stage restore script");
    log(`Restoring ${plan.members.length} path(s), ${plan.databases.length} database(s)${plan.crontab ? ", crontab" : ""}`);
    const s = await sshStream(target.opts, `bash ${q(dir + "/run.sh")}`);
    const obj = await stor.client.send(new GetObjectCommand({ Bucket: stor.sp.bucket, Key: backup.objectKey }));
    const total = obj.ContentLength || 1; let sent = 0, buf = ""; const errs: string[] = [];
    s.stdout.on("data", (d: Buffer) => {
      buf += d; const lines = buf.split("\n"); buf = lines.pop() || "";
      for (const l of lines) { const m = l.match(/^SV:(ERR|WARN|\d+):(.*)$/); if (!m) continue; if (m[1] === "ERR") errs.push(m[2]); else if (m[1] === "WARN") log(`Warning: ${m[2]}`); else { progress = Math.max(progress, Math.round(Number(m[1]) * 0.98)); log(m[2]); } }
    });
    const count = new Transform({ transform(c, _, cb) { sent += c.length; cb(null, c); } });
    pipeline(obj.Body as Readable, count, decryptStream(Buffer.from(decryptSecret(backup.keyEnc).key, "base64")), s.stdin as any, () => {});
    const timer = setInterval(() => { progress = Math.max(progress, Math.min(88, 55 + Math.round(30 * sent / total))); flush().catch(() => {}); }, 2000);
    const code = await s.exit; clearInterval(timer);
    if (code !== 0) throw new Error(errs[0] || `Restore failed on target (exit ${code}): ${s.stderr().trim().slice(-300)}`);

    // 6. report
    const report = {
      target: target.server.name, backup: backup.name, backupDate: backup.createdAt, type: r.type, filesRestored: plan.members, crontabRestored: plan.crontab,
      databases: plan.databases.map((d: any) => ({ dump: d.dumpFile, target: d.targetName, ok: true })), safetySnapshot: snapshotId,
      bytesStreamed: sent, durationSec: Math.round((Date.now() - t0) / 1000),
      notes: ["File ownership is restored by numeric UID/GID; verify service users when restoring to a different server.", "Rollback restores the previous contents of overwritten paths but does not delete files the restore newly created."],
    };
    progress = 100; log("Restore completed"); await flush({ status: "success", finishedAt: new Date(), report });
    await notify(org, { level: "success", title: "Restore completed", body: `${backup.name} → ${target.server.name}` }).catch(() => {});
  } catch (e: any) {
    if (dir && target) await sshExec(target.opts, `rm -rf ${q(dir)}`).catch(() => {});
    log(`Failed: ${e.message}`);
    await flush({ status: "failed", error: e.message, finishedAt: new Date(), report: { failed: true, safetySnapshot: snapshotId, durationSec: Math.round((Date.now() - t0) / 1000) } }).catch(() => {});
    await notify(r.org, { level: "error", title: "Restore failed", body: `${e.message}${snapshotId ? " A safety snapshot exists and can be used to roll back." : ""}` }).catch(() => {});
  }
}
