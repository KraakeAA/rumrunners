"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// Chat for a Game Room game. Everyone watching can read it and, while alive, write in it. The host's lines are gold.
// An admin sees a small cross on each line to remove it. It never touches the game itself (src/app/api/gamechat).

type Line = { id: string; name: string; host: boolean; body: string; t: string };

const CSS = `
.gc{border:1px solid rgba(176,144,74,.35);border-radius:16px;background:rgba(0,0,0,.28);overflow:hidden;flex:0 0 auto;font-family:Georgia,"Times New Roman",serif}
.gc-h{display:flex;justify-content:space-between;align-items:center;padding:8px 12px;border-bottom:1px solid rgba(255,255,255,.07);font:700 10px Arial;letter-spacing:1.8px;color:#c9a959;text-transform:uppercase}
.gc-h span{font-weight:400;color:#80866f;letter-spacing:.5px;text-transform:none}
.gc-l{height:150px;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:8px 12px;font:13px/1.45 Arial;color:#cfc6ab}
.gc-l .row{margin-bottom:5px;overflow-wrap:anywhere}
.gc-l .n{font-weight:700;color:#e9dcb4}
.gc-l .host{color:#f3e6bd;background:rgba(176,144,74,.14);border-left:2px solid #c9a959;padding:3px 7px;border-radius:0 8px 8px 0}
.gc-l .host .n{color:#e0b94a}
.gc-l .x{background:none;border:0;color:#8a4a44;cursor:pointer;font-size:11px;padding:0 0 0 6px}
.gc-l .none{color:#80866f;text-align:center;margin-top:50px}
.gc-f{display:flex;gap:6px;padding:8px;border-top:1px solid rgba(255,255,255,.07)}
.gc-f input{flex:1;min-width:0;box-sizing:border-box;border:1px solid rgba(255,255,255,.14);border-radius:10px;background:rgba(0,0,0,.35);padding:9px 11px;font:14px Arial;color:#f1e8d3}
.gc-f button{flex:0 0 auto;padding:0 16px;border-radius:10px;border:0;background:linear-gradient(180deg,#cfae5c,#a98a3e);color:#1a1405;font:700 12px Arial;letter-spacing:1px;text-transform:uppercase;cursor:pointer}
.gc-f button:disabled{opacity:.45}
.gc-e{padding:0 12px 8px;font:12px Arial;color:#e8a89f}
`;

export function GameChat({ kind, gameId, isAdmin, hostName, canWrite = true }: { kind: "roulette" | "heist"; gameId: string; isAdmin: boolean; hostName: string; canWrite?: boolean }) {
  const [lines, setLines] = useState<Line[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const lastT = useRef("");
  const box = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  const load = useCallback(async () => {
    try {
      const q = `kind=${kind}&id=${encodeURIComponent(gameId)}${lastT.current ? `&since=${encodeURIComponent(lastT.current)}` : ""}`;
      const r = await fetch(`/api/gamechat?${q}`, { cache: "no-store" });
      if (!r.ok) return;
      const d = (await r.json()) as { messages?: Line[] };
      const got = d.messages ?? [];
      if (!got.length) return;
      lastT.current = got[got.length - 1].t;
      setLines((cur) => {
        const seen = new Set(cur.map((l) => l.id));
        return [...cur, ...got.filter((l) => !seen.has(l.id))].slice(-100);
      });
    } catch {
      /* try again next time */
    }
  }, [kind, gameId]);

  useEffect(() => {
    setLines([]);
    lastT.current = "";
    load();
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, 2500);
    return () => window.clearInterval(t);
  }, [load]);

  useEffect(() => {
    const el = box.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [lines]);

  async function send() {
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    setErr("");
    try {
      const r = await fetch("/api/gamechat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "send", kind, id: gameId, body }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) setErr(d.error || "That didn't send.");
      else {
        setText("");
        stick.current = true;
        load();
      }
    } catch {
      setErr("That didn't send.");
    }
    setBusy(false);
  }

  async function remove(lineId: string) {
    setLines((cur) => cur.filter((l) => l.id !== lineId));
    await fetch("/api/gamechat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "delete", lineId }) }).catch(() => {});
  }

  return (
    <div className="gc">
      <style>{CSS}</style>
      <div className="gc-h">
        Table talk <span>host: {hostName}</span>
      </div>
      <div
        className="gc-l"
        ref={box}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 30;
        }}
      >
        {lines.length === 0 ? <div className="none">Nothing said yet.</div> : null}
        {lines.map((l) => (
          <div key={l.id} className={`row${l.host ? " host" : ""}`}>
            <span className="n">{l.host ? `${l.name} (host)` : l.name}:</span> {l.body}
            {isAdmin ? (
              <button type="button" className="x" aria-label="Remove this line" onClick={() => remove(l.id)}>
                ✕
              </button>
            ) : null}
          </div>
        ))}
      </div>
      {err ? <div className="gc-e">{err}</div> : null}
      {canWrite ? (
        <form
          className="gc-f"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <input value={text} maxLength={200} onChange={(e) => setText(e.target.value)} placeholder="Say something..." />
          <button type="submit" disabled={busy || !text.trim()}>
            Send
          </button>
        </form>
      ) : null}
    </div>
  );
}
