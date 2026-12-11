"use client";

import { useEffect, useState } from "react";

type Status = {
  offer: { title: string; kind: string; endsAt: string | null; choices: string[]; city: string } | null;
  held: { title: string; since: string | null; earned: number } | null;
};

const box = { border: "1px solid #6b5d3a", borderRadius: 10, background: "rgba(0,0,0,0.35)", padding: 12, margin: "10px 8px", color: "#e8dfc4", fontSize: 13, lineHeight: 1.5 } as const;
const btn = { flex: 1, padding: "8px 0", borderRadius: 6, fontFamily: "Georgia, serif", fontSize: 14, letterSpacing: 2, textTransform: "uppercase", cursor: "pointer", color: "#f7efdb" } as const;

function left(iso: string | null, now: number) {
  if (!iso) return "";
  const m = Math.max(0, Math.floor((new Date(iso).getTime() - now) / 60_000));
  return `${Math.floor(m / 60)}h ${m % 60}m left`;
}

export default function OfficeSection() {
  const [s, setS] = useState<Status | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [city, setCity] = useState("");

  const load = () =>
    fetch("/api/titles", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setS(d))
      .catch(() => {});
  useEffect(() => {
    load();
    const t = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(t);
  }, []);

  async function act(action: "accept" | "decline") {
    if (busy) return;
    if (action === "decline" && !window.confirm("Decline? You will never be offered a title again.")) return;
    setBusy(true);
    try {
      const r = await fetch("/api/titles", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, city: city || s?.offer?.city || undefined }) });
      const d = await r.json().catch(() => ({}));
      setNote(d.error ?? d.message ?? "");
      if (r.ok) setS(d);
    } finally {
      setBusy(false);
    }
  }

  if (!s) return <div style={box}>Loading…</div>;
  return (
    <div>
      {note && <div style={{ ...box, color: "#f2cf5a" }}>{note}</div>}
      {s.offer && (
        <div style={box}>
          <div style={{ fontFamily: "Georgia, serif", fontSize: 16, color: "#f2cf5a" }}>{s.offer.title}</div>
          <div style={{ marginTop: 4 }}>The underworld has picked you. {left(s.offer.endsAt, now)}.</div>
          <div style={{ marginTop: 4, fontSize: 12, color: "#bfae7c" }}>
            You take 5% of the crime profit in your seat, plus a cut of bank transfers and organised crime. Decline and you are never asked again.
          </div>
          {s.offer.kind === "city" && s.offer.choices.length > 0 && (
            <div style={{ marginTop: 10 }}>
              <div style={{ fontSize: 12, color: "#bfae7c", marginBottom: 4 }}>Choose your city</div>
              <select
                value={city || s.offer.city}
                onChange={(e) => setCity(e.target.value)}
                style={{ width: "100%", height: 34, padding: "0 8px", fontSize: 16, borderRadius: 6, border: "1px solid #6b5d3a", background: "#161614", color: "#f1e8d3" }}
              >
                {s.offer.choices.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          )}
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <button type="button" disabled={busy} onClick={() => act("accept")} style={{ ...btn, border: "1px solid #6fcf8a", background: "#245337" }}>Accept</button>
            <button type="button" disabled={busy} onClick={() => act("decline")} style={{ ...btn, border: "1px solid #d9776a", background: "#632a24" }}>Decline</button>
          </div>
        </div>
      )}
      {s.held && (
        <div style={box}>
          <div style={{ fontFamily: "Georgia, serif", fontSize: 16, color: "#f2cf5a" }}>{s.held.title}</div>
          <div style={{ marginTop: 4 }}>Earned since you took the seat: <b>£{Math.floor(s.held.earned).toLocaleString("en-GB")}</b>. It is paid into your cash as it comes in.</div>
          <div style={{ marginTop: 4, fontSize: 12, color: "#bfae7c" }}>You keep the seat while you are alive and at top rank.</div>
        </div>
      )}
      {!s.offer && !s.held && <div style={box}>You hold no title and have no offer.</div>}
    </div>
  );
}
