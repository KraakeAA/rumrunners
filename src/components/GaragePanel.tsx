"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";

type StoredCar = {
  id: string;
  name: string;
  plate: string;
  city: string;
  speed: number;
  boot: number;
  garaged: boolean;
};

const toolBtn: CSSProperties = {
  flex: 1,
  minWidth: 0,
  padding: "5px 2px",
  border: "1px solid #5a5a54",
  borderRadius: 3,
  background: "linear-gradient(180deg, #5b5b56, #333330)",
  color: "#f1e8d3",
  fontSize: 12,
  fontFamily: "inherit",
  cursor: "pointer"
};

// The garage: cars kept here are always green, can't be found by the police and can't be used.
// Send a car here from the Cars tab; take it out again here.
export default function GaragePanel() {
  const [cars, setCars] = useState<StoredCar[]>([]);
  const [slots, setSlots] = useState(0);
  const [held, setHeld] = useState(0);
  const [maxHeld, setMaxHeld] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/garage", { cache: "no-store" });
      if (!r.ok) return;
      const d = await r.json();
      const all: StoredCar[] = Array.isArray(d.cars) ? d.cars : [];
      const inside = all.filter((c) => c.garaged);
      setCars(inside);
      setHeld(all.length - inside.length);
      setSlots(Number(d.garageSlots) || 0);
      setMaxHeld(Number(d.maxCars) || 0);
      setPicked((p) => p.filter((id) => inside.some((c) => c.id === id)));
    } catch {
      /* ignore */
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function takeOut() {
    if (busy || picked.length === 0) return;
    setBusy(true);
    setMsg("");
    let done = 0;
    let failure = "";
    try {
      for (const id of picked) {
        const response = await fetch("/api/garage", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "retrieve", carId: id })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          failure = data.error || "That could not be completed.";
          break;
        }
        done++;
      }
    } catch {
      failure = "Unable to connect. Please try again.";
    }
    setMsg([done > 0 ? `${done} ${done === 1 ? "car" : "cars"} taken out.` : "", failure].filter(Boolean).join(" "));
    setPicked([]);
    await load();
    setBusy(false);
  }

  const off = busy || picked.length === 0;

  return (
    <div style={{ padding: 8 }}>
      <div style={{ textAlign: "center", fontWeight: 700, fontSize: 14, paddingBottom: 6, borderBottom: "1px solid #4a4a44" }}>
        Garage
      </div>
      <div style={{ marginTop: 6, fontSize: 10, color: "#b7ad93", textAlign: "center" }}>
        Cars here are always green and can never be found. Send them from the Cars tab. Buy more places in the Store.
      </div>

      <div style={{ display: "flex", gap: 4, marginTop: 8 }}>
        <button
          type="button"
          disabled={off}
          onClick={takeOut}
          style={{ ...toolBtn, opacity: off ? 0.45 : 1, cursor: off ? "default" : "pointer" }}
        >
          Take out{picked.length > 0 ? ` (${picked.length})` : ""}
        </button>
        <button
          type="button"
          onClick={() => setPicked(picked.length === cars.length ? [] : cars.map((c) => c.id))}
          style={{ ...toolBtn, flex: "none", padding: "5px 10px", background: "none", border: 0 }}
        >
          {picked.length === cars.length && cars.length > 0 ? "Clear" : "Select all"}
        </button>
      </div>
      {msg && <div style={{ marginTop: 5, fontSize: 11, color: "#ddc18d" }}>{msg}</div>}

      <div style={{ marginTop: 6, border: "1px solid #3a372f", background: "#111110", borderRadius: 3 }}>
        {!loaded ? (
          <div style={{ padding: 10, color: "#8f8873", fontSize: 11 }}>Loading…</div>
        ) : cars.length === 0 ? (
          <div style={{ padding: 10, color: "#8f8873", fontSize: 11, textAlign: "center" }}>Your garage is empty.</div>
        ) : (
          <div style={{ maxHeight: 320, overflowY: "auto" }}>
            {cars.map((c) => {
              const on = picked.includes(c.id);
              return (
                <label
                  key={c.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "5px 6px",
                    borderBottom: "1px solid #2a2a27",
                    background: on ? "#26302a" : "transparent",
                    cursor: "pointer"
                  }}
                >
                  <input
                    type="checkbox"
                    aria-label={`Select ${c.name}`}
                    checked={on}
                    onChange={() => setPicked(on ? picked.filter((id) => id !== c.id) : [...picked, c.id])}
                    style={{ width: 15, height: 15, margin: 0, flexShrink: 0 }}
                  />
                  <span style={{ flex: 1, minWidth: 0, fontSize: 11, fontWeight: 600, color: "#f1e8d3" }}>{c.name}</span>
                  <span style={{ fontSize: 10, color: "#8f8873" }}>{c.plate}</span>
                  <span style={{ fontSize: 10, color: "#6fcf6f" }}>Safe</span>
                </label>
              );
            })}
          </div>
        )}
      </div>

      <div style={{ marginTop: 6, textAlign: "right", fontSize: 11, color: "#b7ad93" }}>
        Garage {cars.length}/{slots} · {held}/{maxHeld} cars held outside
      </div>
    </div>
  );
}
