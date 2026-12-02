"use client";
import "@xterm/xterm/css/xterm.css";
import { useEffect, useRef, useState } from "react";
import { Terminal as TerminalIcon, Maximize2, Copy, ClipboardPaste, RotateCw } from "lucide-react";
import { btn, btn2, inp, j } from "@/components/ui";

const wsUrl = () => {
  const u = process.env.NEXT_PUBLIC_TERMINAL_URL;
  return u?.startsWith("/") ? `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}${u}` : u;
};
const wsUrlDefault = () => wsUrl() || `${location.protocol === "https:" ? "wss" : "ws"}://${location.hostname}:4001`;

function Tab({ server, active }: { server: any; active: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const api = useRef<any>({});
  const [status, setStatus] = useState("connecting");
  const [note, setNote] = useState("");

  useEffect(() => {
    let dead = false;
    let ws: WebSocket | null = null;
    let ro: ResizeObserver | null = null;
    let term: any;

    (async () => {
      const [{ Terminal }, { FitAddon }] = await Promise.all([import("@xterm/xterm"), import("@xterm/addon-fit")]);
      if (dead || !box.current) return;
      term = new Terminal({
        cursorBlink: true,
        fontSize: 13,
        scrollback: 5000,
        theme: { background: "#070b14", foreground: "#e2e8f0" },
      });
      const fit = new FitAddon();
      term.loadAddon(fit);
      term.open(box.current);
      fit.fit();

      const send = (m: object) => ws?.readyState === 1 && ws.send(JSON.stringify(m));
      term.onData((d: string) => send({ t: "i", d }));
      ro = new ResizeObserver(() => {
        try {
          fit.fit();
          send({ t: "r", c: term.cols, r: term.rows });
        } catch {}
      });
      ro.observe(box.current);

      const connect = async () => {
        setStatus("connecting");
        setNote("");
        term.reset();
        const d = await j("/api/terminal/session", "POST", { server: server._id });
        if (!d.token) {
          setStatus("closed");
          return setNote(d.error || "Failed to start session");
        }
        ws = new WebSocket(wsUrlDefault());
        ws.onopen = () => ws!.send(JSON.stringify({ token: d.token, cols: term.cols, rows: term.rows }));
        ws.onmessage = (e) => {
          const m = JSON.parse(e.data);
          if (m.t === "o") term.write(m.d);
          else if (m.s === "connected") {
            setStatus("connected");
            term.focus();
          } else if (m.s === "closed") {
            setStatus("closed");
            setNote(m.m || "");
          }
        };
        ws.onclose = () => setStatus((s) => (s === "connected" ? "closed" : s));
        ws.onerror = () => {
          setStatus("closed");
          setNote("Cannot reach terminal gateway on :4001 — run `npm run terminal` (or `npm run dev:all`)");
        };
      };

      api.current = {
        connect,
        copy: () => navigator.clipboard.writeText(term.getSelection()),
        paste: async () => term.paste(await navigator.clipboard.readText()),
        focus: () => term.focus(),
        fit: () => fit.fit(),
      };
      connect();
    })();

    return () => {
      dead = true;
      ws?.close();
      ro?.disconnect();
      term?.dispose();
    };
  }, [server._id]);

  useEffect(() => {
    if (active) {
      setTimeout(() => {
        api.current.fit?.();
        api.current.focus?.();
      }, 50);
    }
  }, [active]);

  const c = status === "connected" ? "text-emerald-400" : status === "connecting" ? "text-amber-400" : "text-red-400";

  return (
    <div className={active ? "flex flex-col h-full" : "hidden"}>
      <div className="flex items-center gap-3 text-xs py-2 px-1">
        <span className={`${c} font-medium`}>● {status}</span>
        <span className="text-slate-500">{note}</span>
        <div className="ml-auto flex gap-1.5">
          <button className={`${btn2} py-1 px-2.5 text-xs`} onClick={() => api.current.copy?.()}>
            <Copy className="w-3.5 h-3.5" /> Copy
          </button>
          <button className={`${btn2} py-1 px-2.5 text-xs`} onClick={() => api.current.paste?.()}>
            <ClipboardPaste className="w-3.5 h-3.5" /> Paste
          </button>
          {status === "closed" && (
            <button className={`${btn} py-1 px-2.5 text-xs`} onClick={() => api.current.connect?.()}>
              <RotateCw className="w-3.5 h-3.5" /> Reconnect
            </button>
          )}
        </div>
      </div>
      <div ref={box} className="flex-1 min-h-0 rounded-xl overflow-hidden bg-[#070b14] border border-slate-800 p-1.5" />
    </div>
  );
}

export default function TerminalPage() {
  const [servers, setServers] = useState<any[]>([]);
  const [pick, setPick] = useState("");
  const [tabs, setTabs] = useState<{ id: number; server: any }[]>([]);
  const [cur, setCur] = useState(0);
  const n = useRef(0);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    j("/api/servers").then((d) => {
      if (!Array.isArray(d)) return;
      setServers(d);
      const q = new URLSearchParams(location.search).get("server");
      const target = (q && d.find((x: any) => x._id === q)) || (d.length === 1 ? d[0] : null);
      if (target) {
        setPick(target._id);
        const id = ++n.current;
        setTabs([{ id, server: target }]);
        setCur(id);
      }
    });
  }, []);

  const open = () => {
    const s = servers.find((x) => x._id === pick);
    if (s) {
      const id = ++n.current;
      setTabs([...tabs, { id, server: s }]);
      setCur(id);
    }
  };

  const close = (id: number) => {
    const t = tabs.filter((x) => x.id !== id);
    setTabs(t);
    if (cur === id) setCur(t.at(-1)?.id || 0);
  };

  return (
    <div ref={wrap} className="flex flex-col h-[calc(100vh-7.5rem)]">
      <div className="flex gap-2.5 items-center flex-wrap pb-3">
        <div className="flex items-center gap-2 mr-2">
          <TerminalIcon className="w-5 h-5 text-blue-400" />
          <h1 className="text-xl font-semibold text-slate-900">Web Terminal</h1>
        </div>
        <select className={`${inp} w-64`} value={pick} onChange={(e) => setPick(e.target.value)}>
          <option value="">Select server…</option>
          {servers.map((s) => (
            <option key={s._id} value={s._id}>
              {s.name} ({s.host})
            </option>
          ))}
        </select>
        <button className={btn} disabled={!pick} onClick={open}>
          New Terminal
        </button>
        <button
          className={btn2}
          onClick={() => (document.fullscreenElement ? document.exitFullscreen() : wrap.current?.requestFullscreen())}
        >
          <Maximize2 className="w-4 h-4" /> Fullscreen
        </button>
      </div>

      <div className="flex gap-1 text-xs">
        {tabs.map((t) => (
          <div
            key={t.id}
            onClick={() => setCur(t.id)}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-t-xl cursor-pointer border-t border-x ${
              cur === t.id
                ? "bg-white border-slate-200 text-slate-900 font-medium"
                : "bg-slate-50 border-transparent text-slate-500 hover:text-slate-900"
            }`}
          >
            <span>{t.server.name}</span>
            <button
              onClick={(e) => {
                e.stopPropagation();
                close(t.id);
              }}
              className="hover:text-red-400"
            >
              ×
            </button>
          </div>
        ))}
      </div>

      <div className="flex-1 min-h-0 bg-white border border-slate-200 rounded-b-2xl rounded-tr-2xl p-3">
        {tabs.length === 0 ? (
          <div className="h-full grid place-items-center text-center text-sm text-slate-500 p-6">
            <div>
              <p className="text-slate-800 font-medium mb-1">No active terminal tabs</p>
              <p className="text-xs text-slate-500">
                Select a server above to open an encrypted SSH session over WebSocket. Sessions end after 15 minutes of inactivity or at the 8-hour limit.
              </p>
            </div>
          </div>
        ) : (
          tabs.map((t) => <Tab key={t.id} server={t.server} active={cur === t.id} />)
        )}
      </div>
    </div>
  );
}
