"use client";

import { useEffect, useState } from "react";
import { TESTER_KIT } from "@/lib/testing";
import { RANKS } from "@/lib/ranks";
import { GUNS, PROTECTION } from "@/lib/store";

type View = {
  on: boolean;
  wait?: number;
  me?: { rank: number; strength: number; agility: number; stamina: number; bullets: number; city: string } | null;
  targets?: { name: string; alive: boolean; city: string }[];
};

const box = { flex: 1, minWidth: 0, padding: "3px 2px", fontSize: 11, background: "#0e1411", color: "#e8dfc8", border: "1px solid #3d4a41", borderRadius: 3 } as const;
const btn = { padding: "4px 8px", fontSize: 11, border: "1px solid #b0904a", borderRadius: 3, background: "linear-gradient(180deg, #8a7038, #4d3d1c)", color: "#f7efdb", cursor: "pointer" } as const;

const KEY = "rr-testerkit";

// Testing only. Shown on the Whack page when NEXT_PUBLIC_TESTER_KIT=true (see lib/testing.ts).
export default function TesterKit() {
  const [v, setV] = useState<View | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [rank, setRank] = useState(1);
  const [st, setSt] = useState(0);
  const [ag, setAg] = useState(0);
  const [sta, setSta] = useState(0);
  const [gun, setGun] = useState("thompson");
  const [prot, setProt] = useState("vest");
  const [left, setLeft] = useState(0);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!TESTER_KIT) return;
    // What he last chose sticks: the bar stays open and keeps his gun, protection and build, even after a reload.
    let saved: Partial<{ open: boolean; gun: string; prot: string; rank: number; st: number; ag: number; sta: number }> | null = null;
    try {
      saved = JSON.parse(window.localStorage.getItem(KEY) ?? "null");
    } catch {
      saved = null;
    }
    fetch("/api/testkit", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: View | null) => {
        if (!d || !d.on) return;
        setV(d);
        if (Number(d.wait) > 0) setLeft(Number(d.wait));
        if (d.me) {
          setRank(d.me.rank);
          setSt(d.me.strength);
          setAg(d.me.agility);
          setSta(d.me.stamina);
        }
        if (saved) {
          if (typeof saved.open === "boolean") setOpen(saved.open);
          if (typeof saved.gun === "string") setGun(saved.gun);
          if (typeof saved.prot === "string") setProt(saved.prot);
          if (typeof saved.rank === "number") setRank(saved.rank);
          if (typeof saved.st === "number") setSt(saved.st);
          if (typeof saved.ag === "number") setAg(saved.ag);
          if (typeof saved.sta === "number") setSta(saved.sta);
        }
        setLoaded(true);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(KEY, JSON.stringify({ open, gun, prot, rank, st, ag, sta }));
    } catch {
      /* private mode: it just won't stick */
    }
  }, [loaded, open, gun, prot, rank, st, ag, sta]);

  useEffect(() => {
    if (left <= 0) return;
    const t = window.setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => window.clearTimeout(t);
  }, [left]);

  if (!TESTER_KIT || !v) return null;

  async function act(body: Record<string, unknown>, reload: boolean) {
    setBusy(true);
    setMsg("");
    try {
      const r = await fetch("/api/testkit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      if (r.ok) {
        setMsg(d.message ?? "Done.");
        if (d.on) setV(d);
        if (Number(d.wait) > 0) setLeft(Number(d.wait));
        if (reload) window.setTimeout(() => window.location.reload(), 900);
      } else {
        if (Number(d.wait) > 0) setLeft(Number(d.wait));
        setMsg(d.error ?? "That did not work.");
      }
    } catch {
      setMsg("Could not reach the server.");
    }
    setBusy(false);
  }

  const num = (val: number, set: (n: number) => void, max: number) => (
    <input type="number" inputMode="numeric" min={0} max={max} value={val} onChange={(e) => set(Math.max(0, Math.min(max, Math.floor(Number(e.target.value) || 0))))} style={box} />
  );

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto 8px", padding: "6px 8px", border: "1px dashed #a08340", borderRadius: 4, background: "#17201c", boxSizing: "border-box" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span style={{ flex: 1, fontSize: 11, color: "#b7ad93" }}>Test kit. Testers only. This will be removed.</span>
        <button type="button" onClick={() => setOpen(!open)} style={btn}>
          {open ? "Hide" : "Open"}
        </button>
      </div>
      {open && (
        <div style={{ marginTop: 6, display: "grid", gap: 6 }}>
          <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
            <select value={gun} onChange={(e) => setGun(e.target.value)} style={{ ...box, flex: 2 }}>
              {GUNS.map((g) => (
                <option key={g.key} value={g.key}>
                  {g.name} ({g.value})
                </option>
              ))}
            </select>
            <select value={prot} onChange={(e) => setProt(e.target.value)} style={{ ...box, flex: 2 }}>
              <option value="none">No protection</option>
              {PROTECTION.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.name} ({p.value})
                </option>
              ))}
            </select>
          </div>
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <button type="button" disabled={busy || left > 0} onClick={() => act({ action: "kit", gun, protection: prot }, true)} style={{ ...btn, opacity: busy || left > 0 ? 0.55 : 1 }}>
              {left > 0 ? `Wait ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : "Get 100,000 bullets and this gear"}
            </button>
            <span style={{ fontSize: 10, color: "#9a917a" }}>{v.me ? `${Math.floor(v.me.bullets).toLocaleString("en-GB")} bullets` : ""}</span>
          </div>
          <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
            <select value={rank} onChange={(e) => setRank(Number(e.target.value))} style={{ ...box, flex: 2 }}>
              {RANKS.map((r, i) => (
                <option key={r} value={i + 1}>
                  {i + 1}. {r}
                </option>
              ))}
            </select>
            {num(st, setSt, 30)}
            {num(ag, setAg, 30)}
            {num(sta, setSta, 30)}
            <button type="button" disabled={busy} onClick={() => act({ action: "build", rank, strength: st, agility: ag, stamina: sta }, true)} style={btn}>
              Set build
            </button>
          </div>
          <div style={{ fontSize: 10, color: "#9a917a" }}>Rank, then Strength, Agility, Stamina (0 to 30).</div>
          <div style={{ display: "flex", gap: 6 }}>
            <button type="button" disabled={busy} onClick={() => act({ action: "targets" }, false)} style={btn}>
              Call up targets here
            </button>
            <button type="button" disabled={busy} onClick={() => act({ action: "remove-targets" }, false)} style={btn}>
              Remove targets
            </button>
          </div>
          {v.targets && v.targets.length > 0 && (
            <div style={{ fontSize: 10, color: "#9a917a", lineHeight: 1.5 }}>
              Targets ({v.targets[0].city}): {v.targets.map((t) => `${t.name}${t.alive ? "" : " (dead)"}`).join(", ")}
            </div>
          )}
        </div>
      )}
      {msg && <div style={{ marginTop: 6, fontSize: 11, color: "#c9bfa6" }}>{msg}</div>}
    </div>
  );
}
