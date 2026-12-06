"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import GravePage from "@/components/GravePage";

type Grave = {
  id: string | null;
  name: string;
  rank: string;
  diedAt: string;
  killedBy: string | null;
  city: string | null;
  picture: string | null;
  crewName: string | null;
  crewColor: string | null;
  comments: number;
};

const bar: CSSProperties = {
  padding: "6px 8px",
  textAlign: "center",
  fontFamily: "Georgia, serif",
  fontSize: 15,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  borderTop: "1px solid #b0904a",
  borderBottom: "1px solid #b0904a",
  textShadow: "0 1px 2px #000"
};
const box: CSSProperties = { border: "1px solid #6b5d3a", borderTop: 0, background: "#1f2a25", padding: "8px 10px", fontSize: 13 };

const LONDON = "Europe/London";
const dayKey = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: LONDON });

const ordinal = (n: number) => {
  const t = n % 100;
  const suffix = t >= 11 && t <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10 > 3 ? 0 : n % 10];
  return `${n}${suffix}`;
};

// The last seven days, newest first.
function lastSevenDays(): { key: string; label: string }[] {
  const out: { key: string; label: string }[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
    const dom = Number(d.toLocaleDateString("en-GB", { day: "numeric", timeZone: LONDON }));
    out.push({
      key: dayKey(d),
      label: `${d.toLocaleDateString("en-GB", { weekday: "short", timeZone: LONDON })} ${ordinal(dom)}`
    });
  }
  return out;
}

// A round badge in the crew colour carrying the first letter of the crew's name.
function Crest({ name, color }: { name: string; color: string }) {
  return (
    <span
      title={name}
      style={{
        width: 34,
        height: 34,
        borderRadius: "50%",
        display: "grid",
        placeItems: "center",
        background: `radial-gradient(circle at 35% 30%, ${color}, #14110a 135%)`,
        border: "2px solid #b0904a",
        color: "#f7efdb",
        fontFamily: "Georgia, serif",
        fontWeight: 700,
        fontSize: 15,
        textShadow: "0 1px 2px #000"
      }}
    >
      {(name.trim()[0] ?? "?").toUpperCase()}
    </span>
  );
}

const CREW_W = 52;
const PIC_W = 76;
const nameLink: CSSProperties = {
  color: "#ffe08a",
  textDecoration: "underline",
  textDecorationColor: "#6b5d3a",
  textUnderlineOffset: 3
};

export default function GraveyardSection() {
  const [graves, setGraves] = useState<Grave[] | null>(null);
  const [error, setError] = useState("");
  const [day, setDay] = useState(0);
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async (term: string) => {
    setBusy(true);
    setError("");
    try {
      const r = await fetch(`/api/graveyard${term ? `?q=${encodeURIComponent(term)}` : ""}`, { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) setError(String(d.error ?? "The graveyard could not be reached."));
      else {
        setGraves(d.graves ?? []);
        setSearch(term);
      }
    } catch {
      setError("Unable to connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    load("");
  }, [load]);

  const days = useMemo(lastSevenDays, []);
  const shown = useMemo(() => {
    if (!graves) return [];
    if (search) return graves;
    return graves.filter((g) => dayKey(new Date(g.diedAt)) === days[day].key);
  }, [graves, day, days, search]);

  if (open) return <GravePage id={open} onBack={() => setOpen(null)} />;

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <div style={bar}>Graveyard</div>

      <div style={{ ...box, textAlign: "center", color: "#d4cab2", lineHeight: 1.45, fontSize: 12 }}>
        Those who have fallen across Britain. Below are the deaths of the last seven days, and the search finds the
        grave of anyone who has ever died. Death is final: a name that comes back starts again from nothing, and
        its grave stays here.
        <br />
        <br />
        There is a guestbook for each grave so that you may leave behind a memory or thought about the deceased.
        <form
          onSubmit={(e) => {
            e.preventDefault();
            load(q.trim());
          }}
          style={{ display: "flex", gap: 8, alignItems: "center", justifyContent: "center", marginTop: 10 }}
        >
          <label htmlFor="grave-search" style={{ fontSize: 13 }}>
            Search records:
          </label>
          <input
            id="grave-search"
            value={q}
            maxLength={30}
            onChange={(e) => setQ(e.target.value)}
            style={{ flex: "0 1 170px", minWidth: 0, boxSizing: "border-box", height: 30, padding: "0 8px", border: "1px solid #a08340", borderRadius: 0, background: "#fff", color: "#111", fontSize: 16, fontFamily: "inherit" }}
          />
          <button type="submit" className="button" disabled={busy} style={{ padding: "4px 12px", fontSize: 13, opacity: busy ? 0.6 : 1 }}>
            Search!
          </button>
        </form>
        {search && (
          <button
            type="button"
            onClick={() => {
              setQ("");
              load("");
            }}
            style={{ marginTop: 6, background: "none", border: 0, color: "#e4c04d", textDecoration: "underline", cursor: "pointer", fontSize: 12 }}
          >
            Clear search
          </button>
        )}
      </div>

      <div style={{ ...bar, marginTop: 8 }}>{search ? `Records for "${search}"` : "Recent deaths"}</div>

      {!search && (
        <div style={{ display: "flex", border: "1px solid #6b5d3a", borderTop: 0 }}>
          {days.map((d, i) => (
            <button
              key={d.key}
              type="button"
              onClick={() => setDay(i)}
              style={{
                flex: "1 1 0",
                minWidth: 0,
                padding: "7px 1px",
                fontSize: 11,
                lineHeight: 1.2,
                border: 0,
                borderRight: i < days.length - 1 ? "1px solid #3d4a40" : 0,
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

      {error && <div role="alert" style={{ ...box, color: "#fff", background: "#b3261e", textAlign: "center" }}>{error}</div>}
      {!graves && !error && <div style={{ ...box, color: "#b7ad93" }}>Loading…</div>}
      {graves && shown.length === 0 && (
        <div style={{ ...box, color: "#c9bfa6", textAlign: "center" }}>
          {search ? "No records found." : "No one died on this day."}
        </div>
      )}

      {shown.map((g) => {
        const when = new Date(g.diedAt);
        const date = when.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: LONDON });
        const time = when.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: LONDON });
        const rows: [string, string[]][] = [
          ["Death Location/Time:", [g.city ?? "Unknown", `${date}, ${time}`]],
          ["Visits:", [`${g.comments} comment${g.comments === 1 ? "" : "s"}`]]
        ];
        return (
          <div key={g.name + g.diedAt} style={{ marginTop: 8, border: "1px solid #6b5d3a", background: "#1f2a25" }}>
            <div style={{ height: 22, background: "linear-gradient(180deg, #8a7038, #4d3d1c)", borderBottom: "1px solid #b0904a" }} />
            <div style={{ display: "flex", alignItems: "stretch" }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", borderBottom: "1px solid #3d4a40" }}>
                  <div style={{ width: CREW_W, flexShrink: 0, display: "grid", placeItems: "center", background: "#17201c", borderRight: "1px solid #3d4a40" }}>
                    {g.crewName && g.crewColor ? <Crest name={g.crewName} color={g.crewColor} /> : null}
                  </div>
                  <div
                    style={{
                      width: PIC_W,
                      height: 76,
                      flexShrink: 0,
                      display: "grid",
                      placeItems: "center",
                      background: "#0e1411",
                      borderRight: "1px solid #3d4a40",
                      overflow: "hidden",
                      textAlign: "center",
                      fontFamily: "Georgia, serif",
                      fontSize: 10,
                      color: "#6f6a5a",
                      letterSpacing: 1
                    }}
                  >
                    {g.picture ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={g.picture} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                    ) : (
                      <span>
                        NO
                        <br />
                        PICTURE
                      </span>
                    )}
                  </div>
                  <div style={{ flex: 1, minWidth: 0, padding: "8px 10px", alignSelf: "center" }}>
                    <div style={{ fontSize: 17, fontWeight: 700, color: "#f7efdb", overflowWrap: "anywhere", lineHeight: 1.2 }}>
                      {g.id ? (
                        <button
                          type="button"
                          onClick={() => setOpen(g.id as string)}
                          style={{ ...nameLink, background: "none", border: 0, padding: 0, font: "inherit", cursor: "pointer", textAlign: "left", overflowWrap: "anywhere" }}
                        >
                          {g.name}
                        </button>
                      ) : (
                        <Link href={`/profile/${encodeURIComponent(g.name)}`} style={nameLink}>
                          {g.name}
                        </Link>
                      )}
                    </div>
                    <div style={{ fontStyle: "italic", fontSize: 14, color: "#d2b783", marginTop: 2 }}>{g.rank}</div>
                  </div>
                </div>
                {rows.map(([label, lines]) => (
                  <div key={label} style={{ display: "flex", borderBottom: "1px solid #2f3b34", fontSize: 12 }}>
                    <div style={{ width: CREW_W + PIC_W, flexShrink: 0, boxSizing: "border-box", padding: "5px 8px", color: "#d4cab2", background: "#17201c", borderRight: "1px solid #2f3b34" }}>
                      {label}
                    </div>
                    <div style={{ flex: 1, minWidth: 0, padding: "5px 8px", color: "#e4dac3", textAlign: "center", lineHeight: 1.35 }}>
                      {lines.map((l, i) => (
                        <div key={i}>{l}</div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              {g.id ? (
                <button
                  type="button"
                  onClick={() => setOpen(g.id as string)}
                  style={{ width: 62, flexShrink: 0, border: 0, borderLeft: "1px solid #6b5d3a", background: "#4a4030", color: "#f1e8d3", fontSize: 13, fontFamily: "inherit", cursor: "pointer" }}
                >
                  Visit
                </button>
              ) : (
                <Link
                  href={`/profile/${encodeURIComponent(g.name)}`}
                  style={{ width: 62, flexShrink: 0, display: "grid", placeItems: "center", borderLeft: "1px solid #6b5d3a", background: "#4a4030", color: "#f1e8d3", fontSize: 13 }}
                >
                  Visit
                </Link>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
