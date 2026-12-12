"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import CarShowroom from "@/components/CarShowroom";

type StoredCar = {
  id: string;
  key: string;
  name: string;
  plate: string;
  city: string;
  speed: number;
  boot: number;
  damage: number;
  sell: number;
  garaged: boolean;
  originCity: string;
};

const CITY_CODES: Record<string, string> = { London: "LON", Birmingham: "BIR", Manchester: "MAN", Liverpool: "LIV", Glasgow: "GLA" };
const short = (city: string) => CITY_CODES[city] ?? city.slice(0, 3).toUpperCase();

const toolBtn: CSSProperties = {
  flex: 1,
  minWidth: 0,
  height: 26,
  padding: "0 2px",
  border: "1px solid #b0904a",
  borderRadius: 999,
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  color: "#f7efdb",
  fontSize: 12,
  fontFamily: "Georgia, serif",
  cursor: "pointer"
};

// The garage: cars kept here are always green, can't be found by the police and can't be used.
// Send a car here from the Cars tab; take it out again here.
export default function GaragePanel({
  page = false,
  onCounts
}: {
  page?: boolean;
  onCounts?: (c: { out: number; garaged: number; slots: number; max: number }) => void;
}) {
  const [cars, setCars] = useState<StoredCar[]>([]);
  const [slots, setSlots] = useState(0);
  const [held, setHeld] = useState(0);
  const [maxHeld, setMaxHeld] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [showroom, setShowroom] = useState(true);
  const [showId, setShowId] = useState("");

  useEffect(() => {
    try {
      if (localStorage.getItem("rr-showroom") === "off") setShowroom(false);
    } catch {
      /* storage unavailable */
    }
  }, []);

  function toggleShowroom() {
    const next = !showroom;
    setShowroom(next);
    try {
      localStorage.setItem("rr-showroom", next ? "on" : "off");
    } catch {
      /* storage unavailable */
    }
  }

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
      onCounts?.({ out: all.length - inside.length, garaged: inside.length, slots: Number(d.garageSlots) || 0, max: Number(d.maxCars) || 0 });
      setPicked((p) => p.filter((id) => inside.some((c) => c.id === id)));
    } catch {
      /* ignore */
    } finally {
      setLoaded(true);
    }
  }, [onCounts]);

  useEffect(() => {
    load();
  }, [load]);

  async function takeOut(ids?: string[]) {
    const want = ids ?? picked;
    if (busy || want.length === 0) return;
    const space = maxHeld - held;
    if (space <= 0) {
      setMsg(`You have no more space on your car list (${maxHeld} cars). Sell, drop or garage a car to make room first.`);
      return;
    }
    const going = want.slice(0, space);
    setBusy(true);
    setMsg("");
    let done = 0;
    let failure = "";
    try {
      for (const id of going) {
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
    setMsg(
      [
        done > 0 ? `${done} ${done === 1 ? "car" : "cars"} taken out.` : "",
        want.length > going.length ? "Your car list is now full, so the rest stayed in the garage." : "",
        failure
      ]
        .filter(Boolean)
        .join(" ")
    );
    setPicked([]);
    await load();
    setBusy(false);
  }

  const off = busy || picked.length === 0;
  // With the showroom on, the car on the platform has its own Take out button.
  const bulk = !(page && showroom);
  const showCar = cars.find((c) => c.id === showId) ?? cars[0];
  const showIndex = showCar ? cars.indexOf(showCar) : 0;
  const stepShow = (d: number) => {
    if (cars.length < 2) return;
    setShowId(cars[(showIndex + d + cars.length) % cars.length].id);
  };

  return (
    <div style={{ padding: 8 }}>
      {!page && (
        <div style={{ textAlign: "center", fontWeight: 700, fontSize: 14, paddingBottom: 6, borderBottom: "1px solid #3d4a41" }}>
          Garage
        </div>
      )}
      <div style={{ marginTop: page ? 0 : 6, fontSize: 11, color: "#c9bfa6", textAlign: "center", lineHeight: 1.4 }}>
        Cars here are always green and can never be found, but you can't use them. Send a shipped car here from the Cars tab. Garage {cars.length}/{slots}. Buy more places in the Store.
        <br />
        The garage is the same everywhere. A car you take out comes back in the city it was in when you stored it.
      </div>

      {page && loaded && cars.length > 0 && (
        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 8 }}>
          <button
            type="button"
            onClick={toggleShowroom}
            aria-pressed={showroom}
            style={{
              width: 92,
              height: 26,
              borderRadius: 999,
              border: showroom ? "1px solid #e4c04d" : "1px solid #3d4a41",
              background: showroom ? "linear-gradient(180deg, #8a7038, #4d3d1c)" : "#1a221e",
              color: showroom ? "#f7efdb" : "#a89f86",
              fontFamily: "Georgia, serif",
              fontSize: 12,
              cursor: "pointer"
            }}
          >
            Showroom {showroom ? "on" : "off"}
          </button>
        </div>
      )}

      {page && showroom && loaded && showCar && (
        <CarShowroom
          carId={showCar.id}
          backdrop="/images/cars/garage.webp"
          modelKey={showCar.key}
          name={showCar.name}
          index={showIndex}
          count={cars.length}
          plateNode={
            <span style={{ padding: "0 6px", background: "#141414", color: "#e8e4d4", border: "1px solid #c9c5b4", borderRadius: 2, fontFamily: "Georgia, serif", fontWeight: 700, fontSize: 10, letterSpacing: 1, lineHeight: "14px", whiteSpace: "nowrap" }}>
              {showCar.plate}
            </span>
          }
          heatNode={<span style={{ fontSize: 10, color: "#6fcf6f" }}>Safe</span>}
          route={`Origin ${short(showCar.originCity)} · Now in ${short(showCar.city)}`}
          routeColour="#c9bfa6"
          badges={[{ text: "SAFE IN GARAGE", colour: "#6fcf6f" }]}
          stats={`${showCar.speed} mph · Boot ${showCar.boot} · Damage ${showCar.damage}% · Worth £${showCar.sell.toLocaleString("en-GB")}`}
          actions={[{ key: "out", label: "Take out", tone: "gold", onClick: () => takeOut([showCar.id]) }]}
          onPrev={() => stepShow(-1)}
          onNext={() => stepShow(1)}
        />
      )}

      {bulk && (
      <div style={{ display: "flex", gap: 4, marginTop: 8 }}>
        <button
          type="button"
          disabled={off}
          onClick={() => takeOut()}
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
      )}
      {msg && <div style={{ marginTop: 5, fontSize: 11, color: "#ddc18d" }}>{msg}</div>}

      <div style={{ marginTop: 6, border: "1px solid #3d4a41", background: "linear-gradient(180deg, #1d2823, #151d19)", borderRadius: 10, boxShadow: "0 2px 6px rgba(0,0,0,0.35)", overflow: "hidden" }}>
        {!loaded ? (
          <div style={{ padding: 10, color: "#8f8873", fontSize: 11 }}>Loading…</div>
        ) : cars.length === 0 ? (
          <div style={{ padding: 10, color: "#8f8873", fontSize: 11, textAlign: "center" }}>Your garage is empty.</div>
        ) : (
          <div style={page ? undefined : { maxHeight: 360, overflowY: "auto" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "3px 6px", borderBottom: "1px solid #2a352e", fontSize: 8, letterSpacing: 0.3, textTransform: "uppercase", color: "#b8944a" }}>
              {bulk && <span style={{ width: 15, flexShrink: 0 }} />}
              <span style={{ fontSize: 8, flexShrink: 0, width: 50, textAlign: "center" }}>Plate</span>
              <span style={{ width: 36, textAlign: "center", flexShrink: 0 }}>Origin</span>
              <span style={{ flex: 1, minWidth: 0 }}>Car</span>
              <span style={{ width: 26, flexShrink: 0 }} />
              <span style={{ width: 46, textAlign: "center", flexShrink: 0 }}>Location</span>
            </div>
            {cars.map((c) => {
              const on = picked.includes(c.id);
              return (
                <label
                  key={c.id}
                  onClick={() => setShowId(c.id)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "5px 6px",
                    borderBottom: "1px solid #2a352e",
                    background: on ? "#26302a" : "transparent",
                    boxShadow: page && showroom && showCar?.id === c.id ? "inset 3px 0 0 #e4c04d" : undefined,
                    cursor: "pointer"
                  }}
                >
                  {bulk && (
                    <input
                      type="checkbox"
                      aria-label={`Select ${c.name}`}
                      checked={on}
                      onChange={() => setPicked(on ? picked.filter((id) => id !== c.id) : [...picked, c.id])}
                      style={{ width: 15, height: 15, margin: 0, flexShrink: 0 }}
                    />
                  )}
                  <span style={{ fontSize: 10, color: "#8f8873", flexShrink: 0, width: 50, textAlign: "center" }}>{c.plate}</span>
                  <span style={{ fontSize: 10, color: "#c9bfa6", width: 36, textAlign: "center", flexShrink: 0 }}>{short(c.originCity)}</span>
                  <span style={{ flex: 1, minWidth: 0, fontSize: 11, fontWeight: 600, color: "#f1e8d3", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.name}</span>
                  <span style={{ fontSize: 10, color: "#6fcf6f", flexShrink: 0, width: 26, textAlign: "right" }}>Safe</span>
                  <span style={{ fontSize: 10, color: "#c9bfa6", width: 46, textAlign: "center", flexShrink: 0 }}>{short(c.city)}</span>
                </label>
              );
            })}
          </div>
        )}
      </div>

      <div style={{ marginTop: 6, textAlign: "right", fontSize: 11, color: "#b7ad93" }}>
        Garage {cars.length}/{slots} · {held}/{maxHeld} cars on your list
      </div>
    </div>
  );
}
