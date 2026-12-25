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
  crewId: string | null;
  comments: number;
};

const bar: CSSProperties = {
  padding: "3px 8px",
  textAlign: "center",
  fontFamily: "Georgia, serif",
  fontSize: 14,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  border: "1px solid #b0904a",
  borderRadius: "9px 9px 0 0",
  textShadow: "0 1px 2px #000"
};
const box: CSSProperties = { border: "1px solid #6b5d3a", borderTop: 0, background: "#1f2a25", padding: "6px 8px", fontSize: 12 };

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

// A round badge in the crew colour.
function Crest({ name, color, size = 34 }: { name: string; color: string; size?: number }) {
  return (
    <span
      title={name}
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        display: "block",
        background: `radial-gradient(circle at 35% 30%, ${color}, #14110a 135%)`,
        border: "1.5px solid #b0904a"
      }}
    />
  );
}

const PER_PAGE = 20;
const CREW_W = 34;
const PIC_W = 48;
const nameLink: CSSProperties = {
  color: "#fff",
  textDecoration: "underline",
  textDecorationColor: "#8a8a8a",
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
  const [page, setPage] = useState(0);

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
        setPage(0);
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

  const pages = Math.max(1, Math.ceil(shown.length / PER_PAGE));
  const current = Math.min(page, pages - 1);
  const pageItems = shown.slice(current * PER_PAGE, (current + 1) * PER_PAGE);
  const pager =
    pages > 1 ? (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 6, fontFamily: "Georgia, serif", fontSize: 12, color: "#d4cab2" }}>
        <button type="button" className="button" disabled={current === 0} onClick={() => setPage(current - 1)} style={{ padding: "3px 12px", fontSize: 12, opacity: current === 0 ? 0.4 : 1 }}>
          « Newer
        </button>
        <span>
          Page {current + 1} of {pages}
        </span>
        <button type="button" className="button" disabled={current >= pages - 1} onClick={() => setPage(current + 1)} style={{ padding: "3px 12px", fontSize: 12, opacity: current >= pages - 1 ? 0.4 : 1 }}>
          Older »
        </button>
      </div>
    ) : null;

  if (open) return <GravePage id={open} onBack={() => setOpen(null)} />;

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <div style={bar}>Graveyard</div>

      <div style={{ ...box, borderRadius: "0 0 9px 9px", textAlign: "center", color: "#d4cab2", lineHeight: 1.35, fontSize: 11 }}>
        Those who have fallen across Britain. Below are the deaths of the last seven days, and the search finds the
        grave of anyone who has ever died. Death is final: a name that comes back starts again from nothing, and
        its grave stays here.
        <br />
        There is a guestbook for each grave so that you may leave behind a memory or thought about the deceased.
        <form
          onSubmit={(e) => {
            e.preventDefault();
            load(q.trim());
          }}
          style={{ display: "flex", gap: 8, alignItems: "center", justifyContent: "center", marginTop: 6 }}
        >
                    <label htmlFor="grave-search" style={{ fontSize: 12 }}>
            Search records:
          </label>
          <input
            id="grave-search"
            value={q}
            maxLength={30}
            onChange={(e) => setQ(e.target.value)}
            style={{ flex: "0 1 150px", minWidth: 0, boxSizing: "border-box", height: 26, padding: "0 8px", border: "1px solid #a08340", borderRadius: 8, background: "#fff", color: "#111", fontSize: 16, fontFamily: "inherit" }}
          />
          <button type="submit" className="button" disabled={busy} style={{ padding: "2px 10px", fontSize: 12, opacity: busy ? 0.6 : 1 }}>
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
            <div style={{ ...bar, marginTop: 6, borderRadius: search ? 9 : "9px 9px 0 0" }}>{search ? `Records for "${search}"` : "Recent deaths"}</div>

      {!search && (
        <div style={{ display: "flex", border: "1px solid #6b5d3a", borderTop: 0, borderRadius: "0 0 9px 9px", overflow: "hidden" }}>
          {days.map((d, i) => (
            <button
              key={d.key}
              type="button"
              onClick={() => {
                setDay(i);
                setPage(0);
              }}
              style={{
                flex: "1 1 0",
                minWidth: 0,
                padding: "10px 1px",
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

      {error && <div role="alert" style={{ ...box, borderTop: "1px solid #6b5d3a", borderRadius: 9, marginTop: 6, color: "#fff", background: "#b3261e", textAlign: "center" }}>{error}</div>}
      {!graves && !error && <div style={{ ...box, borderTop: "1px solid #6b5d3a", borderRadius: 9, marginTop: 6, color: "#b7ad93" }}>Loading…</div>}
      {graves && shown.length === 0 && (
        <div style={{ ...box, borderTop: "1px solid #6b5d3a", borderRadius: 9, marginTop: 6, color: "#c9bfa6", textAlign: "center" }}>
          {search ? "No records found." : "No one died on this day."}
        </div>
      )}

      {pager}
      {pageItems.map((g) => {
        const when = new Date(g.diedAt);
        const date = when.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: LONDON });
        const time = when.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: LONDON });
        const rows: [string, string[]][] = [
          ["Death Location/Time:", [g.city ?? "Unknown", `${date}, ${time}`]],
          ["Visits:", [`${g.comments} comment${g.comments === 1 ? "" : "s"}`]]
        ];
        const visit: CSSProperties = { width: 46, flexShrink: 0, border: 0, borderLeft: "1px solid #6b5d3a", background: "#4a4030", color: "#f1e8d3", fontSize: 11, fontFamily: "inherit", cursor: "pointer", display: "grid", placeItems: "center" };
        return (
          <div key={g.name + g.diedAt} style={{ marginTop: 6, border: "1px solid #6b5d3a", borderRadius: 9, overflow: "hidden", background: "#1f2a25" }}>
            <div style={{ ...bar, border: 0, borderBottom: "1px solid #b0904a", borderRadius: 0 }}>&nbsp;</div>
            <div style={{ display: "flex", alignItems: "stretch" }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", borderBottom: "1px solid #3d4a40" }}>
                  <div style={{ width: CREW_W, flexShrink: 0, display: "grid", placeItems: "center", background: "#17201c", borderRight: "1px solid #3d4a40" }}>
                    {g.crewName && g.crewColor ? (
                      g.crewId ? (
                        <Link href={`/crew/${g.crewId}`} title={g.crewName} style={{ display: "grid" }}>
                          <Crest name={g.crewName} color={g.crewColor} size={22} />
                        </Link>
                      ) : (
                        <span title="This crew no longer exists" style={{ fontSize: 9, color: "#d4cab2", textAlign: "center", lineHeight: 1.1, padding: "0 2px", overflowWrap: "anywhere" }}>
                          {g.crewName}
                        </span>
                      )
                    ) : null}
                  </div>
                  <div
                    style={{
                      width: PIC_W,
                      height: PIC_W,
                      flexShrink: 0,
                      display: "grid",
                      placeItems: "center",
                      background: "#0e1411",
                      borderRight: "1px solid #3d4a40",
                      overflow: "hidden",
                      textAlign: "center",
                      fontFamily: "Georgia, serif",
                      fontSize: 9,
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
                  <div style={{ flex: 1, minWidth: 0, padding: "4px 8px", alignSelf: "center" }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: "#f7efdb", overflowWrap: "anywhere", lineHeight: 1.2 }}>
                      <Link href={`/profile/${encodeURIComponent(g.name)}`} style={nameLink}>
                        {g.name}
                      </Link>
                    </div>
                    <div style={{ fontStyle: "italic", fontSize: 11, color: "#fff", marginTop: 0 }}>{g.rank}</div>
                  </div>
                </div>
                {rows.map(([label, lines]) => (
                  <div key={label} style={{ display: "flex", borderBottom: "1px solid #2f3b34", fontSize: 10 }}>
                    <div style={{ width: CREW_W + PIC_W, flexShrink: 0, boxSizing: "border-box", padding: "2px 6px", color: "#d4cab2", background: "#17201c", borderRight: "1px solid #2f3b34" }}>
                      {label}
                    </div>
                    <div style={{ flex: 1, minWidth: 0, padding: "2px 6px", color: "#e4dac3", textAlign: "center", lineHeight: 1.3 }}>
                      {lines.map((l, i) => (
                        <div key={i}>{l}</div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              {g.id ? (
                <button type="button" onClick={() => setOpen(g.id as string)} style={visit}>
                  Visit
                </button>
              ) : (
                <Link href={`/profile/${encodeURIComponent(g.name)}`} style={visit}>
                  Visit
                </Link>
              )}
            </div>
          </div>
        );
      })}
      {pager}
    </div>
  );
}
