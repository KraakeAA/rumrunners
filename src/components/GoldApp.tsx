"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { GoldIcon } from "@/components/CurrencyIcons";
import { GoldItemIcon } from "@/components/GoldItemIcons";
import { useAppFit } from "@/lib/useAppFit";

// The phone-app look for every Gold screen: a gold banner, an icon tab bar, a body that fits the screen, and a floating bar.

export const APP_CARD: CSSProperties = {
  borderRadius: 18,
  background: "linear-gradient(160deg, #233428, #111c16)",
  border: "1px solid #3f5044"
};
export const APP_BTN: CSSProperties = {
  border: 0,
  cursor: "pointer",
  background: "linear-gradient(#e6c56f, #a98a3f)",
  color: "#1a1408",
  borderRadius: 16,
  fontFamily: "Georgia, serif",
  fontWeight: 700,
  fontSize: 14,
  padding: "9px 22px",
  boxShadow: "0 2px 10px rgba(228, 185, 63, 0.3)"
};
export const MUTED = "#a8a08a";

const n = (v: number) => v.toLocaleString("en-GB");

function Icon({ d, size = 20, color }: { d: string; size?: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

const NAV = [
  { name: "Shop", href: "/gold", d: "M4 8h16l-1 12H5zM8 8a4 4 0 0 1 8 0" },
  { name: "Bonds", href: "/gold/purchase", d: "M3 6h18v12H3zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z" },
  { name: "Market", href: "/marketplace", d: "M3 20h18M5 20V9l7-5 7 5v11M9 20v-6h6v6" },
  { name: "History", href: "/gold/transactions", d: "M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 8v4l3 2" },
  { name: "Referral", href: "/gold/reclaim", d: "M3 8h18v4H3zM12 8v13M5 12v9h14v-9M8 8a2.5 2.5 0 1 1 4-2c0 1-1 2-4 2zM16 8a2.5 2.5 0 1 0-4-2c0 1 1 2 4 2z" }
] as const;
export type AppGoldTab = (typeof NAV)[number]["name"];

// Replaces the old tab row inside the app. Each tab is its own page, so Back works.
export function AppNav({ active }: { active: AppGoldTab }) {
  const router = useRouter();
  return (
    <div style={{ display: "flex", gap: 4, background: "#0b110e", border: "1px solid #3a4a3f", borderRadius: 20, padding: 4, flexShrink: 0 }}>
      {NAV.map((t) => {
        const on = t.name === active;
        return (
          <button
            key={t.name}
            type="button"
            onClick={() => !on && router.push(t.href)}
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 2,
              padding: "6px 0 5px",
              border: 0,
              borderRadius: 16,
              cursor: "pointer",
              fontFamily: "Georgia, serif",
              fontSize: 10,
              color: on ? "#1a1408" : "#c9bfa6",
              fontWeight: on ? 700 : 400,
              background: on ? "linear-gradient(#e2c06a, #a98a3f)" : "transparent",
              boxShadow: on ? "0 2px 10px rgba(228, 185, 63, 0.35)" : "none"
            }}
          >
            <Icon d={t.d} color={on ? "#1a1408" : "#c9bfa6"} />
            {t.name}
          </button>
        );
      })}
    </div>
  );
}

// Swipe left or right to move to the next or previous Gold tab. The body follows your finger one for one, and the next page
// slides in from the side it was swiped from. Moves are written straight to the element so nothing re-renders while you drag.
export function SwipeBody({ active, style, children }: { active: AppGoldTab; style?: CSSProperties; children: ReactNode }) {
  const router = useRouter();
  const idx = NAV.findIndex((t) => t.name === active);
  const box = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number; t: number; lock: boolean | null } | null>(null);
  const dx = useRef(0);

  const move = (px: number, ms = 0) => {
    const el = box.current;
    if (!el) return;
    el.style.transition = ms ? `transform ${ms}ms ease-out, opacity ${ms}ms ease-out` : "none";
    el.style.transform = px ? `translate3d(${px}px, 0, 0)` : "none";
    el.style.opacity = px ? String(Math.max(0.6, 1 - Math.abs(px) / 500)) : "1";
  };

  // Get the neighbours ready so the swipe lands straight away.
  useEffect(() => {
    for (const k of [-1, 1]) {
      const t = NAV[idx + k];
      if (t) router.prefetch(t.href);
    }
  }, [idx, router]);

  // A page that was opened by a swipe slides in from the side it was swiped from.
  useLayoutEffect(() => {
    let d = 0;
    try {
      d = Number(sessionStorage.getItem("rr-gold-swipe") || 0);
      sessionStorage.removeItem("rr-gold-swipe");
    } catch {
      /* no storage, no slide */
    }
    if (!d) return;
    move(d * 34);
    const a = requestAnimationFrame(() => requestAnimationFrame(() => move(0, 200)));
    const b = window.setTimeout(() => {
      const el = box.current;
      if (el) el.style.transition = "none";
    }, 260);
    return () => {
      cancelAnimationFrame(a);
      window.clearTimeout(b);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={box}
      onTouchStart={(e) => {
        const el = e.target as HTMLElement;
        const t = e.touches[0];
        if (el.closest("[data-noswipe], input, textarea, select") || t.clientX < 24) {
          start.current = null;
          return;
        }
        start.current = { x: t.clientX, y: t.clientY, t: Date.now(), lock: null };
        dx.current = 0;
      }}
      onTouchMove={(e) => {
        const s = start.current;
        if (!s || s.lock === false) return;
        const x = e.touches[0].clientX - s.x;
        const y = e.touches[0].clientY - s.y;
        if (s.lock === null) {
          if (Math.abs(x) < 10 && Math.abs(y) < 10) return;
          s.lock = Math.abs(x) > Math.abs(y) * 1.2;
          if (!s.lock) return;
        }
        const has = !!NAV[idx + (x < 0 ? 1 : -1)];
        dx.current = has ? x : x * 0.25;
        move(dx.current);
      }}
      onTouchEnd={() => {
        const s = start.current;
        start.current = null;
        if (!s || !s.lock) return;
        const x = dx.current;
        const v = Math.abs(x) / Math.max(1, Date.now() - s.t);
        const step = x < 0 ? 1 : -1;
        const next = NAV[idx + step];
        if (next && (Math.abs(x) > 60 || (Math.abs(x) > 25 && v > 0.45))) {
          try {
            sessionStorage.setItem("rr-gold-swipe", String(step));
          } catch {
            /* fine */
          }
          router.push(next.href);
        } else {
          move(0, 180);
          window.setTimeout(() => {
            const el = box.current;
            if (el) el.style.transition = "none";
          }, 220);
        }
      }}
      onTouchCancel={() => {
        start.current = null;
        move(0, 180);
      }}
      style={{ ...style, touchAction: "pan-y" }}
    >
      {children}
    </div>
  );
}
// The whole screen: banner, tabs, body. `bar` floats over the bottom of the body.
export function AppFrame({
  active,
  gold,
  sub,
  message,
  good,
  bar,
  children
}: {
  active: AppGoldTab;
  gold: number;
  sub?: string;
  message?: string;
  good?: boolean;
  bar?: ReactNode;
  children: ReactNode;
}) {
  const { ref, h } = useAppFit();
  return (
    <div ref={ref} style={{ position: "relative", display: "flex", flexDirection: "column", gap: 8, minHeight: 0, fontFamily: "Georgia, serif", ...(h ? { height: h } : {}) }}>
      <div
        style={{
          position: "relative",
          overflow: "hidden",
          flexShrink: 0,
          borderRadius: 22,
          padding: "8px 16px",
          background: "linear-gradient(135deg, #3a2f12 0%, #1c2a20 55%, #12201a 100%)",
          border: "1px solid #b0904a",
          boxShadow: "inset 0 1px 0 rgba(255, 224, 138, 0.27), 0 6px 20px rgba(0, 0, 0, 0.5)"
        }}
      >
        <div aria-hidden="true" style={{ position: "absolute", right: -30, top: -40, width: 150, height: 150, borderRadius: "50%", background: "radial-gradient(circle, rgba(240, 207, 95, 0.4), transparent 65%)" }} />
        <div style={{ position: "relative" }}>
          <div style={{ fontSize: 11, letterSpacing: 3, color: "#c9b27a" }}>YOUR GOLD</div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 2 }}>
            <GoldIcon size={26} />
            <span style={{ fontSize: 28, lineHeight: 1.1, color: "#ffe9a8", textShadow: "0 0 18px rgba(228, 185, 63, 0.55)" }}>{n(gold)}</span>
          </div>
          {sub && <div style={{ fontSize: 12, color: "#b9b19a", marginTop: 1 }}>{sub}</div>}
        </div>
      </div>
      <AppNav active={active} />
      {message && (
        <p className="notice" style={{ color: good ? "#7fe08f" : "#f09a8c", margin: 0, fontSize: 12, flexShrink: 0 }}>
          {message}
        </p>
      )}
      <SwipeBody active={active} style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", paddingBottom: bar ? 62 : 0 }}>
        {children}
      </SwipeBody>
      {bar && (
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 4,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
            background: "rgba(9, 14, 11, 0.95)",
            border: "1px solid #b0904a",
            borderRadius: 24,
            padding: "7px 7px 7px 16px",
            boxShadow: "0 6px 20px rgba(0, 0, 0, 0.8), 0 0 18px rgba(228, 185, 63, 0.15)"
          }}
        >
          {bar}
        </div>
      )}
    </div>
  );
}
export function Stepper({ value, onChange, max = 99, width = 108 }: { value: number; onChange: (v: number) => void; max?: number; width?: number }) {
  const b: CSSProperties = { width: 32, border: 0, background: "transparent", color: "#ffe08a", fontSize: 18, padding: "4px 0", cursor: "pointer", fontFamily: "Georgia, serif" };
  return (
    <div style={{ display: "flex", alignItems: "center", width, background: "#0b110e", border: "1px solid #3f5044", borderRadius: 15, overflow: "hidden", flexShrink: 0 }}>
      <button type="button" aria-label="Less" style={b} onClick={() => onChange(Math.max(0, value - 1))}>
        −
      </button>
      <span style={{ flex: 1, textAlign: "center", fontSize: 14, color: "#f7efdb" }}>{value}</span>
      <button type="button" aria-label="More" style={b} onClick={() => onChange(Math.min(max, value + 1))}>
        +
      </button>
    </div>
  );
}

type Item = { key: string; name: string; note: string; cost: number };

// Six cards, two across. Tap one to choose it; its description shows on the line above.
export function ShopGrid({ items, costs, pick, onPick, gold }: { items: Item[]; costs: number[]; pick: string; onPick: (key: string) => void; gold: number }) {
  const chosen = items.find((i) => i.key === pick);
  return (
    <>
      <div style={{ fontSize: 11, lineHeight: 1.3, height: 29, overflow: "hidden", color: chosen ? "#d9cfae" : MUTED, fontStyle: "italic", margin: "0 4px 6px", flexShrink: 0 }}>
        {chosen ? chosen.note : "Tap an item to choose it."}
      </div>
      <div style={{ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: "1fr 1fr", gridAutoRows: "minmax(104px, 1fr)", gap: 9, overflowY: "auto", WebkitOverflowScrolling: "touch" }}>
        {items.map((i, k) => {
          const on = pick === i.key;
          const cost = costs[k];
          return (
            <button
              key={i.key}
              type="button"
              onClick={() => onPick(i.key)}
              style={{
                ...APP_CARD,
                borderRadius: 20,
                padding: "8px 8px 9px",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 4,
                cursor: "pointer",
                color: "#f7efdb",
                fontFamily: "Georgia, serif",
                opacity: gold < cost ? 0.6 : 1,
                border: on ? "1.5px solid #f0cf5f" : "1px solid #3f5044",
                boxShadow: on ? "0 0 0 3px rgba(228, 185, 63, 0.13), 0 0 22px rgba(228, 185, 63, 0.33)" : "none"
              }}
            >
              <GoldItemIcon k={i.key} size={44} />
              <span style={{ fontSize: 13, lineHeight: 1.2, textAlign: "center", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{i.name}</span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 5, background: "#0b110e", border: "1px solid #8a7438", borderRadius: 14, padding: "2px 12px", color: "#ffe08a", fontSize: 14 }}>
                <GoldIcon size={14} />
                {cost}
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}

type Tx = { at: string; who: string; amount: number };
const LONDON = "Europe/London";
const dayKey = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { timeZone: LONDON });

function dayLabel(iso: string) {
  const k = dayKey(iso);
  if (k === dayKey(new Date().toISOString())) return "Today";
  if (k === dayKey(new Date(Date.now() - 86400000).toISOString())) return "Yesterday";
  return new Date(iso).toLocaleDateString("en-GB", { timeZone: LONDON, day: "numeric", month: "short" });
}

// Received and sent totals, an Incoming / Outgoing switch, and rows grouped by day.
export function HistoryList({ incoming, outgoing, loaded }: { incoming?: Tx[]; outgoing?: Tx[]; loaded: boolean }) {
  const [dir, setDir] = useState<"in" | "out">("in");
  const inn = incoming ?? [];
  const out = outgoing ?? [];
  const rows = dir === "in" ? inn : out;
  const sum = (a: Tx[]) => a.reduce((t, x) => t + x.amount, 0);
  const groups: { day: string; rows: Tx[] }[] = [];
  for (const t of rows) {
    const d = dayLabel(t.at);
    const last = groups[groups.length - 1];
    if (last && last.day === d) last.rows.push(t);
    else groups.push({ day: d, rows: [t] });
  }
  const box: CSSProperties = { ...APP_CARD, flex: 1, padding: "8px 14px" };
  return (
    <>
      <div style={{ display: "flex", gap: 9, flexShrink: 0 }}>
        <div style={box}>
          <div style={{ fontSize: 11, color: MUTED }}>Received</div>
          <div style={{ fontSize: 21, color: "#7fe08f" }}>+{n(sum(inn))}</div>
        </div>
        <div style={box}>
          <div style={{ fontSize: 11, color: MUTED }}>Sent</div>
          <div style={{ fontSize: 21, color: "#f09a8c" }}>−{n(sum(out))}</div>
        </div>
      </div>
      <div style={{ display: "flex", background: "#0b110e", border: "1px solid #3a4a3f", borderRadius: 18, padding: 3, margin: "8px 0", flexShrink: 0 }}>
        {(["in", "out"] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setDir(k)}
            style={{
              flex: 1,
              border: 0,
              cursor: "pointer",
              padding: "7px 0",
              borderRadius: 15,
              fontFamily: "Georgia, serif",
              fontSize: 13,
              color: dir === k ? "#1a1408" : "#b9b19a",
              fontWeight: dir === k ? 700 : 400,
              background: dir === k ? "linear-gradient(#e2c06a, #a98a3f)" : "transparent"
            }}
          >
            {k === "in" ? "Incoming" : "Outgoing"}
          </button>
        ))}
      </div>
      <div style={{ flex: 1, minHeight: 0, overflowY: "auto", WebkitOverflowScrolling: "touch", display: "flex", flexDirection: "column", gap: 7 }}>
        {rows.length === 0 && <div style={{ textAlign: "center", color: MUTED, fontStyle: "italic", fontSize: 13, padding: 20 }}>{loaded ? "Nothing yet." : "Loading…"}</div>}
        {groups.map((g) => (
          <div key={g.day} style={{ display: "flex", flexDirection: "column", gap: 7 }}>
            <div style={{ fontSize: 11, letterSpacing: 2, color: "#c9b27a", margin: "2px 4px 0" }}>{g.day.toUpperCase()}</div>
            {g.rows.map((t, i) => (
              <div key={i} style={{ ...APP_CARD, display: "flex", alignItems: "center", gap: 11, padding: "8px 12px", borderRadius: 16 }}>
                <span
                  aria-hidden="true"
                  style={{
                    width: 34,
                    height: 34,
                    flexShrink: 0,
                    borderRadius: "50%",
                    display: "grid",
                    placeItems: "center",
                    fontSize: 16,
                    background: dir === "in" ? "#16301e" : "#33201c",
                    border: dir === "in" ? "1px solid #2f6a3c" : "1px solid #7a3a30",
                    color: dir === "in" ? "#7fe08f" : "#f09a8c"
                  }}
                >
                  {dir === "in" ? "↙" : "↗"}
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 15, color: "#f7efdb", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.who}</span>
                  <span style={{ fontSize: 11, color: MUTED }}>{new Date(t.at).toLocaleTimeString("en-GB", { timeZone: LONDON, hour: "2-digit", minute: "2-digit" })}</span>
                </span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 16, color: dir === "in" ? "#7fe08f" : "#f09a8c" }}>
                  {dir === "in" ? "+" : "−"}
                  {n(t.amount)}
                  <GoldIcon size={14} />
                </span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}

// The shared bottom sheet (Sell gold uses it).
export function AppSheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div data-noswipe="1" onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 900, background: "rgba(0, 0, 0, 0.7)", display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 560, maxHeight: "80vh", overflowY: "auto", background: "#101a14", border: "1px solid #b0904a", borderBottom: 0, borderRadius: "20px 20px 0 0", padding: "14px 14px 22px", fontFamily: "Georgia, serif" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <span style={{ fontSize: 17, letterSpacing: 2, color: "#ffe08a" }}>{title}</span>
          <button type="button" onClick={onClose} aria-label="Close" style={{ width: 30, height: 30, border: "1px solid #b0904a", borderRadius: 15, background: "#1f2a25", color: "#f7efdb", fontSize: 16, lineHeight: 1, cursor: "pointer" }}>
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
