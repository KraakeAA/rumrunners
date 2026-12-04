"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";

type Grave = { name: string; rank: string; diedAt: string; killedBy: string | null; revived: boolean };

const bar: CSSProperties = {
  padding: "3px 8px",
  textAlign: "center",
  fontFamily: "Georgia, serif",
  fontSize: 13,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  borderTop: "1px solid #b0904a",
  borderBottom: "1px solid #b0904a",
  textShadow: "0 1px 2px #000"
};
const box: CSSProperties = { border: "1px solid #6b5d3a", background: "#1f2a25", padding: "7px 9px", fontSize: 13 };

const dayKey = (d: Date) => d.toISOString().slice(0, 10);

const ordinal = (n: number) => {
  const t = n % 100;
  const suffix = t >= 11 && t <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10 > 3 ? 0 : n % 10];
  return `${n}${suffix}`;
};

// The last seven days, newest first.
function lastSevenDays(): { key: string; label: string }[] {
  const out: { key: string; label: string }[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - i);
    out.push({
      key: dayKey(d),
      label: `${d.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" })} ${ordinal(d.getUTCDate())}`
    });
  }
  return out;
}

function cause(g: Grave) {
  return g.killedBy === "suicide" ? "Retired" : g.killedBy ? "Shot dead" : "Cause unknown";
}

export default function GraveyardSection() {
  const [graves, setGraves] = useState<Grave[] | null>(null);
  const [error, setError] = useState("");
  const [day, setDay] = useState(0);
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    fetch("/api/graveyard", { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) setError(String(d.error ?? "The graveyard could not be reached."));
        else setGraves(d.graves ?? []);
      })
      .catch(() => setError("Unable to connect. Please try again."));
  }, []);

  const days = useMemo(lastSevenDays, []);
  const shown = useMemo(() => {
    if (!graves) return [];
    if (search.trim()) {
      const s = search.trim().toLowerCase();
      return graves.filter((g) => g.name.toLowerCase().includes(s));
    }
    return graves.filter((g) => dayKey(new Date(g.diedAt)) === days[day].key);
  }, [graves, day, days, search]);

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <div style={bar}>Graveyard</div>
      <div style={{ ...box, borderTop: 0, color: "#c9bfa6", fontSize: 12 }}>
        Those who have fallen. Death is final: a name that comes back starts again from nothing.
      </div>

      <div style={{ ...box, borderTop: 0, display: "flex", gap: 6, alignItems: "center" }}>
        <input
          value={q}
          placeholder="Search records"
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") setSearch(q);
          }}
          style={{ flex: 1, minWidth: 0, boxSizing: "border-box", padding: "4px 8px", border: "1px solid #a08340", borderRadius: 0, background: "#0e1411", color: "#f7efdb", fontSize: 16, fontFamily: "inherit" }}
        />
        <button type="button" className="button" onClick={() => setSearch(q)} style={{ padding: "4px 10px", fontSize: 12 }}>
          Search
        </button>
        {search && (
          <button
            type="button"
            onClick={() => {
              setQ("");
              setSearch("");
            }}
            style={{ background: "none", border: 0, color: "#e4c04d", textDecoration: "underline", cursor: "pointer", fontSize: 11 }}
          >
            Clear
          </button>
        )}
      </div>

      <div style={{ ...bar, marginTop: 6 }}>{search ? `Results for "${search}"` : "Recent deaths"}</div>

      {!search && (
        <div style={{ display: "flex", border: "1px solid #3d4a40" }}>
          {days.map((d, i) => (
            <button
              key={d.key}
              type="button"
              onClick={() => setDay(i)}
              style={{
                flex: "1 1 0",
                minWidth: 0,
                padding: "5px 1px",
                fontSize: 10,
                lineHeight: 1.2,
                border: 0,
                borderRight: "1px solid #3d4a40",
                background: i === day ? "#2f6b3a" : "#2a3630",
                color: i === day ? "#fff" : "#c9bfa6",
                cursor: "pointer"
              }}
            >
              {d.label}
            </button>
          ))}
        </div>
      )}

      {error && <p className="notice" style={{ color: "#f09a8c" }}>{error}</p>}
      {!graves && !error && <div style={{ ...box, borderTop: 0, color: "#b7ad93" }}>Loading…</div>}
      {graves && shown.length === 0 && (
        <div style={{ ...box, borderTop: 0, color: "#c9bfa6", textAlign: "center" }}>
          {search ? "No records found." : "No one died on this day."}
        </div>
      )}
      {shown.map((g) => (
        <div key={g.name + g.diedAt} style={{ ...box, borderTop: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline" }}>
            <strong style={{ fontFamily: "Georgia, serif", overflowWrap: "anywhere" }}>† {g.name}</strong>
            <em style={{ fontSize: 11, color: "#b7ad93", flexShrink: 0 }}>{g.rank}</em>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", columnGap: 10, rowGap: 1, marginTop: 3, fontSize: 12 }}>
            <span style={{ color: "#9d9580" }}>Cause</span>
            <span style={{ color: "#e4dac3" }}>{cause(g)}{g.revived ? " · name revived" : ""}</span>
            <span style={{ color: "#9d9580" }}>Time</span>
            <span style={{ color: "#e4dac3" }}>
              {new Date(g.diedAt).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}
