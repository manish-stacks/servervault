import { WebSocketServer, WebSocket } from "ws";
import { jwtVerify } from "jose";
import { db } from "../src/lib/db";
import { serverOpts, connectSsh } from "../src/lib/ssh";
import { TerminalSession } from "../src/models";

const PORT = Number(process.env.TERMINAL_PORT || 4001);
const IDLE_MS = Math.max(1, Number(process.env.TERMINAL_IDLE_MIN || 15)) * 60_000;
const MAX_DURATION_MS = 8 * 60 * 60 * 1000; // 8-hour hard limit

const allowedOrigins = (process.env.APP_ORIGIN || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const jwtKey = () => new TextEncoder().encode(process.env.JWT_SECRET);

const wss = new WebSocketServer({
  port: PORT,
  verifyClient: ({ origin }, cb) => {
    if (!allowedOrigins.length || !origin) return cb(true);
    cb(allowedOrigins.includes(origin));
  },
});

console.log(`[terminal] gateway listening on :${PORT} (idle=${IDLE_MS / 60000}m, max=8h)`);

wss.on("connection", (ws: WebSocket) => {
  let authed = false;
  let sshConn: any = null;
  let stream: any = null;
  let sessionId = "";
  let bytesIn = 0;
  let bytesOut = 0;
  let idleTimer: NodeJS.Timeout | null = null;
  let maxTimer: NodeJS.Timeout | null = null;
  let closed = false;

  const send = (obj: object) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(obj));
  };

  const cleanup = async (reason: string, msg?: string) => {
    if (closed) return;
    closed = true;
    if (idleTimer) clearTimeout(idleTimer);
    if (maxTimer) clearTimeout(maxTimer);
    if (msg) send({ s: "closed", m: msg });
    try { stream?.end(); } catch {}
    try { sshConn?.end(); } catch {}
    try { ws.close(); } catch {}
    if (sessionId) {
      await TerminalSession.updateOne(
        { _id: sessionId },
        { status: "closed", endedAt: new Date(), closeReason: reason, bytesIn, bytesOut }
      ).catch(() => {});
    }
  };

  const resetIdle = () => {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => cleanup("idle_timeout", "Session closed due to inactivity"), IDLE_MS);
  };

  const authTimeout = setTimeout(() => {
    if (!authed) cleanup("auth_timeout", "Authentication timed out");
  }, 10_000);

  ws.on("message", async (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      if (!authed) {
        clearTimeout(authTimeout);
        const { payload } = await jwtVerify(msg.token, jwtKey());
        const sid = String(payload.sid || "");
        const org = String(payload.org || "");
        const serverId = String(payload.serverId || "");
        if (!sid || !org || !serverId) return cleanup("invalid_token", "Invalid session token");

        await db();
        const sess: any = await TerminalSession.findOne({ _id: sid, org, status: "pending" });
        if (!sess) return cleanup("invalid_session", "Terminal session not found or already used");
        sessionId = sid;

        const target = await serverOpts(serverId, org);
        if (!target) return cleanup("server_missing", "Server or SSH credentials not found");

        authed = true;
        await TerminalSession.updateOne({ _id: sid }, { status: "active", startedAt: new Date() });

        const connRes = await connectSsh(target.opts);
        sshConn = connRes.conn;
        sshConn.on("close", () => cleanup("ssh_closed", "Remote SSH connection closed"));
        sshConn.on("error", (e: any) => cleanup("ssh_error", e?.message || "SSH error"));

        sshConn.shell(
          { term: "xterm-256color", cols: Number(msg.cols) || 80, rows: Number(msg.rows) || 24 },
          (err: any, sh: any) => {
            if (err) return cleanup("shell_error", err.message);
            stream = sh;
            send({ s: "connected" });
            resetIdle();
            maxTimer = setTimeout(
              () => cleanup("max_duration", "Session reached the 8-hour maximum limit"),
              MAX_DURATION_MS
            );

            sh.on("data", (d: Buffer) => {
              bytesOut += d.length;
              send({ t: "o", d: d.toString("utf8") });
            });
            sh.stderr.on("data", (d: Buffer) => {
              bytesOut += d.length;
              send({ t: "o", d: d.toString("utf8") });
            });
            sh.on("close", () => cleanup("shell_exit", "Shell exited"));
          }
        );
        return;
      }

      if (msg.t === "i" && typeof msg.d === "string" && stream) {
        bytesIn += Buffer.byteLength(msg.d);
        resetIdle();
        stream.write(msg.d);
      } else if (msg.t === "r" && stream && msg.c && msg.r) {
        stream.setWindow(Number(msg.r), Number(msg.c), 0, 0);
      }
    } catch (e: any) {
      cleanup("error", e?.message || "Terminal error");
    }
  });

  ws.on("close", () => cleanup("client_closed"));
  ws.on("error", () => cleanup("ws_error"));
});
