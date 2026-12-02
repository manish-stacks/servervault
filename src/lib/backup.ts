import { pipeline, Transform } from "stream";
import { randomBytes, createHash } from "crypto";
import { Upload } from "@aws-sdk/lib-storage";
import { HeadObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { db } from "./db";
import { decryptSecret, encryptSecret } from "./crypto";
import { encryptStream } from "./streamcrypto";
import { loadStorage } from "./storage";
import { serverOpts, sshExec, sshStream } from "./ssh";
import { notify } from "./notify";
import { applyRetention } from "./retention";
import { BackupJob, DatabaseConnection, Credential } from "@/models";

export const BT = "`";
export const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
export const PATH_RE = /^\/[A-Za-z0-9._\/@+-]*$/, EXC_RE = /^[A-Za-z0-9._\/@+*-]+$/, NAME_RE = /^[A-Za-z0-9_.-]+$/;
// Remote wrapper: script arrives on stdin, is stored 0600 in /tmp, executed with stdin=/dev/null, then removed.
export const WRAP = `F=$(mktemp /tmp/svs.XXXXXX) && chmod 600 "$F" && cat > "$F"; bash "$F" </dev/null; c=$?; rm -f "$F"; exit $c`;
export const runScript = (o: any, script: string) => sshExec(o, WRAP, 30000, script);
export const DEFAULT_PORT: Record<string, number> = { mysql: 3306, mariadb: 3306, postgres: 5432, mongodb: 27017, redis: 6379 };
export const dumpFile = (type: string, name: string, id?: string) =>
  type === "mysql" || type === "mariadb" ? `${type}_${name}.sql.gz` : type === "postgres" ? `pg_${name}.dump` : type === "mongodb" ? `mongo_${name}.archive.gz` : `redis_${id}.rdb`;
const SYSTEM_DBS = new Set(["information_schema", "performance_schema", "sys", "mysql", "admin", "local", "config"]);

export function listDbsScript(c: any, pw: string) {
  const h = q(c.host), p = q(String(c.port)), u = q(c.username);
  switch (c.type) {
    case "mysql": case "mariadb": return `MYSQL_PWD=${q(pw)} mysql -h ${h} -P ${p} -u ${u} -N -e 'SHOW DATABASES' 2>&1`;
    case "postgres": return `PGPASSWORD=${q(pw)} psql -h ${h} -p ${p} -U ${u} -At -d postgres -c 'SELECT datname FROM pg_database WHERE NOT datistemplate' 2>&1`;
    case "mongodb": return `mongosh --quiet --host ${h} --port ${p} -u ${u} -p ${q(pw)} --authenticationDatabase admin --eval 'db.adminCommand({listDatabases:1}).databases.map(d=>d.name).join(String.fromCharCode(10))' 2>&1`;
    default: return `${pw ? `REDISCLI_AUTH=${q(pw)} ` : ""}redis-cli -h ${h} -p ${p} PING 2>&1`;
  }
}
export function parseDbs(type: string, out: string): string[] {
  if (type === "redis") return out.includes("PONG") ? ["dump"] : [];
  return out.split("\n").map((l) => l.trim()).filter((l) => NAME_RE.test(l) && !SYSTEM_DBS.has(l));
}
function dumpCmd(c: any, pw: string, db: string) {
  const h = q(c.host), p = q(String(c.port)), u = q(c.username);
  switch (c.type) {
    case "mysql": case "mariadb": return `MYSQL_PWD=${q(pw)} mysqldump -h ${h} -P ${p} -u ${u} --single-transaction --routines --events --triggers ${q(db)} | gzip > "$T/db/${dumpFile(c.type, db)}"`;
    case "postgres": return `PGPASSWORD=${q(pw)} pg_dump -h ${h} -p ${p} -U ${u} -Fc ${q(db)} > "$T/db/${dumpFile(c.type, db)}"`;
    case "mongodb": return `mongodump --host ${h} --port ${p} -u ${u} -p ${q(pw)} --authenticationDatabase admin --db ${q(db)} --archive --gzip > "$T/db/${dumpFile(c.type, db)}"`;
    default: return `${pw ? `REDISCLI_AUTH=${q(pw)} ` : ""}redis-cli -h ${h} -p ${p} --rdb "$T/db/${dumpFile(c.type, db, String(c._id))}"`;
  }
}

export function buildBackupScript(o: { paths: string[]; excludes: string[]; includeEnv: boolean; dumps: string[]; root?: string }) {
  const roots = [...new Set(["/var/www", "/opt", "/srv", "/home", "/root", ...o.paths])].map(q).join(" ");
  const ex = o.excludes.map((e) => `--exclude=${q(e.replace(/^\//, ""))}`).join(" ");
  return [
    "set -o pipefail", `R=${q(o.root || "")}`, `T=$(mktemp -d /tmp/sv.XXXXXX)`, `trap 'rm -rf "$T"' EXIT`, `mkdir -p "$T/db"`,
    `crontab -l > "$T/crontab.txt" 2>/dev/null || true`, ...o.dumps,
    `P=""`, `for p in ${o.paths.map(q).join(" ")}; do [ -e "$R$p" ] && P="$P \${p#/}"; done`, `: > "$T/envlist"`,
    ...(o.includeEnv ? [`for r in ${roots}; do [ -d "$R$r" ] && find "$R$r" -maxdepth 5 -type f \\( -name '.env' -o -name '.env.*' \\) -not -path '*/node_modules/*' 2>/dev/null; done | sed "s#^$R/##" > "$T/envlist"`] : []),
    `tar czf - ${ex} --warning=no-file-changed -C "$T" . -C "\${R:-/}" -T "$T/envlist" $P`,
    `c=$?; [ $c -le 1 ] && exit 0; exit $c`,
  ].join("\n") + "\n";
}

export async function runBackup(jobId: string, opts: { final?: boolean } = { final: true }) {
  await db();
  const job: any = await BackupJob.findById(jobId);
  if (!job) return;
  const log = (m: string) => job.log.push(`${new Date().toISOString()} ${m}`);
  let objectKey = "", stor: any = null;
  try {
    if (await BackupJob.exists({ _id: { $ne: job._id }, server: job.server, status: "running" })) throw new Error("Another backup is running on this server");
    Object.assign(job, { status: "running", startedAt: new Date(), progress: 2, error: undefined, sizeBytes: 0 }); log("Started"); await job.save();
    const org = String(job.org), c = await serverOpts(String(job.server), org);
    if (!c) throw new Error("Server or credentials missing");
    stor = await loadStorage(String(job.storage), org);
    if (!stor) throw new Error("Storage provider missing");
    const cfg = job.config, wantDbs = cfg.databases.length > 0;
    const pre = await sshExec(c.opts, `df -Pk /tmp | awk 'NR==2{print $4}'`);
    if (wantDbs && Number(pre.out.trim()) < 524288) throw new Error("Insufficient free space in /tmp for database dumps (need 512 MB)");
    log("Connectivity and disk check passed"); job.progress = 5; await job.save();

    const dumps: string[] = [];
    if (wantDbs) {
      const conns = await DatabaseConnection.find({ _id: { $in: cfg.databases.map((d: any) => d.connection) }, org, server: job.server });
      for (const sel of cfg.databases) {
        const conn: any = conns.find((x: any) => String(x._id) === String(sel.connection));
        if (!conn) throw new Error("Database connection not found");
        const pw = decryptSecret((await Credential.findById(conn.credential)) as any).password || "";
        for (const name of conn.type === "redis" ? ["dump"] : sel.names) {
          if (!NAME_RE.test(name)) throw new Error("Invalid database name");
          dumps.push(`${dumpCmd(conn, pw, name)} || { echo "DUMP_FAILED ${conn.type}:${name}" >&2; exit 3; }`);
        }
      }
    }
    const script = buildBackupScript({ paths: cfg.paths, excludes: cfg.excludes, includeEnv: cfg.includeEnv, dumps });

    const dek = randomBytes(32);
    job.keyEnc = encryptSecret({ key: dek.toString("base64") }); // saved before upload so the archive is always recoverable
    objectKey = `${org}/${job.server}/${job._id}.tar.gz.enc`;
    log(`Packaging${wantDbs ? " with database dumps" : ""}, encrypting and uploading`); job.progress = 10; await job.save();

    const s = await sshStream(c.opts, WRAP); s.input(script);
    const hash = createHash("sha256"); let bytes = 0;
    const tap = new Transform({ transform(ch, _, cb) { hash.update(ch); bytes += ch.length; cb(null, ch); } });
    const body = pipeline(s.stdout, encryptStream(dek), tap, () => {});
    const timer = setInterval(() => { BackupJob.updateOne({ _id: job._id }, { sizeBytes: bytes, progress: Math.round(10 + 80 * (1 - Math.exp(-bytes / 2e8))) }).catch(() => {}); }, 2000);
    const up = new Upload({ client: stor.client, params: { Bucket: stor.sp.bucket, Key: objectKey, Body: body }, queueSize: 3, partSize: 8 * 1024 * 1024 });
    const upP = up.done(); upP.catch(() => s.close());
    const [ur, code] = await Promise.allSettled([upP, s.exit]);
    clearInterval(timer);
    if (code.status === "fulfilled" && code.value !== 0) throw new Error(`Remote packaging failed (exit ${code.value}): ${s.stderr().trim().slice(-300)}`);
    if (ur.status === "rejected") throw new Error(`Upload failed: ${ur.reason?.message || ur.reason}`);
    const head = await stor.client.send(new HeadObjectCommand({ Bucket: stor.sp.bucket, Key: objectKey }));
    if (head.ContentLength !== bytes) throw new Error("Upload verification failed (size mismatch)");
    log(`Verified object (${bytes} bytes)`);
    Object.assign(job, { status: "success", progress: 100, sizeBytes: bytes, checksum: hash.digest("hex"), objectKey, verified: true, finishedAt: new Date() });
    await job.save();
    if (job.type !== "snapshot") await notify(job.org, { level: "success", title: "Backup completed", body: job.name }).catch(() => {});
    try { const n = await applyRetention(job); if (n) { log(`Retention removed ${n} old backup(s)`); await job.save(); } } catch (e: any) { log(`Retention error: ${e.message}`); await job.save().catch(() => {}); }
  } catch (e: any) {
    if (objectKey && stor) await stor.client.send(new DeleteObjectCommand({ Bucket: stor.sp.bucket, Key: objectKey })).catch(() => {});
    log(`Failed: ${e.message}${opts.final ? "" : " (will retry)"}`);
    Object.assign(job, opts.final ? { status: "failed", error: e.message, finishedAt: new Date() } : { status: "queued", error: e.message });
    await job.save().catch(() => {});
    if (opts.final && job.type !== "snapshot") await notify(job.org, { level: "error", title: "Backup failed", body: `${job.name}: ${e.message}` }).catch(() => {});
    throw e;
  }
}
