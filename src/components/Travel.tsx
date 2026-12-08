"use client";

import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { CITY_STORIES, RAIL_MINUTES, SHIP_CITIES, heatZone } from "@/lib/era";
import { CITY_LIST } from "@/lib/venues";
import { GameImage, slugify } from "@/components/GameImage";
import { GoldIcon } from "@/components/CurrencyIcons";
import { GOLD_SHOP, goldCost } from "@/lib/goldshop";
import { FREE_OC_RESET, FREE_TRAVEL_RESET } from "@/lib/testing";
import { borderHeatNow } from "@/lib/borderheat";

type GarageCar = {
  id: string;
  key: string;
  name: string;
  year: string;
  speed: number;
  boot: number;
  price: number;
  scrap: number;
  tier: number;
  note: string;
  originCity: string;
  city: string;
  heat: number;
  plate: string;
  plateOrigin: string;
  plateChanged: boolean;
  damage: number;
  repairCost: number;
  shipCost: number;
};

type GarageData = {
  money: number;
  currentCity: string;
  cars: GarageCar[];
  maxCars: number;
  plateCost: number;
};

type DriveCar = {
  id: string;
  name: string;
  plate: string;
  city: string;
  speed: number;
  boot: number;
  damage: number;
  heat: number;
  // Miles and journey time to each other city, for this car as it is now.
  trips: Record<string, { miles: number; minutes: number }>;
  fuel: number;
  here: boolean;
  inTransit: boolean;
};

type TravelData = {
  cities: string[];
  currentCity: string;
  canTravel: boolean;
  cooldownUntil: string | null;
  cooldownTotalMs?: number;
  crates?: number;
  car?: DriveCar | null;
  // The car has its own wait; cooldownUntil above is the train's.
  driveCooldown?: { canTravel: boolean; cooldownUntil: string | null; cooldownTotalMs?: number };
  borderHeatRaw?: number;
  borderHeatAt?: string | null;
};

type Arrival = {
  welcome: string;
  history: string;
  vehicle: string;
  minutes: number;
};

const panel: CSSProperties = {
  background: "#1f2a25",
  border: "1px solid #6b5d3a",
  marginBottom: 8,
  color: "#f1e8d3",
  fontSize: 13,
};
const barStyle: CSSProperties = {
  padding: "4px 8px",
  textAlign: "center",
  fontWeight: 700,
  fontSize: 13,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  borderBottom: "1px solid #b0904a",
};
function Bar({ children }: { children: ReactNode }) {
  return <div style={barStyle}>{children}</div>;
}

export function HeatBar({ heat }: { heat: number }) {
  // Three zones: green (low heat), amber (medium), red (high: police are looking for it).
  const zone = heatZone(heat);
  const colour = zone === "red" ? "#e0584f" : zone === "amber" ? "#e0a24f" : "#6fcf6f";
  const label = zone === "red" ? "High" : zone === "amber" ? "Medium" : "Low";
  const h = Math.max(0, Math.min(100, heat));
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 3 }}>
      <span style={{ fontSize: 11, color: "#c9bfa6", width: 32 }}>Heat</span>
      <div style={{ flex: 1, position: "relative", height: 7, background: "#0e1411", border: "1px solid #5b4d3a" }}>
        <div style={{ width: `${h}%`, height: "100%", background: colour }} />
        <div style={{ position: "absolute", left: "33.5%", top: 0, bottom: 0, width: 1, background: "#0e1411" }} />
        <div style={{ position: "absolute", left: "66.5%", top: 0, bottom: 0, width: 1, background: "#0e1411" }} />
      </div>
      <span style={{ fontSize: 11, color: colour, width: 38, textAlign: "right" }}>{label}</span>
    </div>
  );
}

export function DamageBar({ damage }: { damage: number }) {
  // 0% is perfect, 50% is badly damaged.
  const colour = damage >= 35 ? "#e0584f" : damage >= 15 ? "#e0a24f" : "#6fcf6f";
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 3 }}>
      <span style={{ fontSize: 11, color: "#c9bfa6", width: 32 }}>Dmg</span>
      <div style={{ flex: 1, height: 7, background: "#0e1411", border: "1px solid #5b4d3a" }}>
        <div style={{ width: `${Math.min(100, damage * 2)}%`, height: "100%", background: colour }} />
      </div>
      <span style={{ fontSize: 11, color: colour, width: 30, textAlign: "right" }}>{damage}%</span>
    </div>
  );
}

async function getJson(url: string) {
  const response = await fetch(url, { cache: "no-store" });
  const body = await response.json();
  return { ok: response.ok, body };
}

async function postJson(url: string, payload: Record<string, unknown>) {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return { ok: response.ok, body: await response.json() };
  } catch {
    return { ok: false, body: { error: "Unable to connect. Please try again." } };
  }
}

/* ------------------------------- Travel ------------------------------- */

const labelStyle: CSSProperties = { fontSize: 9, letterSpacing: 1.2, textTransform: "uppercase", color: "#b8944a" };
const cardStyle: CSSProperties = {
  marginTop: 6,
  padding: 8,
  borderRadius: 10,
  border: "1px solid #3d4a41",
  background: "linear-gradient(180deg, #1d2823, #151d19)",
  boxShadow: "0 2px 6px rgba(0,0,0,0.45)",
  fontSize: 13,
  color: "#f1e8d3",
};
const goBtn: CSSProperties = {
  height: 26,
  padding: "0 14px",
  borderRadius: 999,
  border: "1px solid #b0904a",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  color: "#f7efdb",
  fontFamily: "Georgia, serif",
  fontSize: 12,
  cursor: "pointer",
  whiteSpace: "nowrap",
};
const waitBtn: CSSProperties = { ...goBtn, border: "1px solid #3d4a41", background: "#1a221e", color: "#7d7663", cursor: "not-allowed" };

function trainClock(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  return `${m}:${String(total % 60).padStart(2, "0")}`;
}

function ResetButton({
  label,
  confirmLabel,
  confirm,
  cost,
  busy,
  onClick,
}: {
  label: string;
  confirmLabel: string;
  confirm: boolean;
  cost: number;
  busy: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={busy}
      onClick={onClick}
      style={{
        padding: "4px 14px",
        border: "1px solid #b9b9b0",
        borderRadius: 4,
        background: "linear-gradient(180deg, #9a9a94, #5e5e58)",
        boxShadow: "inset 0 1px 0 rgba(255,255,255,0.3), 0 1px 3px rgba(0,0,0,0.5)",
        color: "#fff",
        textShadow: "0 1px 1px rgba(0,0,0,0.6)",
        fontSize: 12,
        cursor: busy ? "default" : "pointer",
        opacity: busy ? 0.55 : 1,
      }}
    >
      <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
        {confirm ? confirmLabel : label}
        <GoldIcon size={12} />
        {cost}
      </span>
    </button>
  );
}

export function TravelSection({
  onArrive,
  isAdmin = false,
  onChanged,
}: {
  onArrive: (city: string) => void;
  isAdmin?: boolean;
  onChanged?: () => void;
}) {
  const [data, setData] = useState<TravelData | null>(null);
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [arrival, setArrival] = useState<Arrival | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [note, setNote] = useState("");
  // The first tap on Reset asks to confirm, so gold is never spent by accident. It clears itself after a few seconds.
  const [confirmReset, setConfirmReset] = useState<"travel" | "travelheat" | null>(null);
  const [tab, setTab] = useState<"rail" | "drive">("rail");

  const load = useCallback(async () => {
    try {
      const t = await getJson("/api/travel");
      if (!t.ok) {
        setError(t.body.error || "Unable to load travel information.");
        return;
      }
      setData(t.body as TravelData);
    } catch {
      setError("Unable to connect. Please try again.");
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [load]);

  // A first tap on Travel asks to confirm; it clears itself after a few seconds.
  useEffect(() => {
    if (!confirm) return;
    const t = setTimeout(() => setConfirm(""), 4000);
    return () => clearTimeout(t);
  }, [confirm]);

  useEffect(() => {
    if (!confirmReset) return;
    const t = setTimeout(() => setConfirmReset(null), 4000);
    return () => clearTimeout(t);
  }, [confirmReset]);

  if (!data) return <p className="flavour">{error || "Checking the timetables..."}</p>;

  const car = data.car ?? null;
  const driving = tab === "drive";
  // The car and the train each have their own wait.
  const modeWait = driving ? data.driveCooldown : data;
  const waitMs = modeWait?.cooldownTotalMs && modeWait.cooldownTotalMs > 0 ? modeWait.cooldownTotalMs : RAIL_MINUTES * 60_000;
  const remaining = modeWait?.cooldownUntil ? Math.max(0, new Date(modeWait.cooldownUntil).getTime() - now) : 0;
  const heat = borderHeatNow(data.borderHeatRaw ?? 0, data.borderHeatAt, now);
  const heatLeftMin = Math.ceil((heat / 15) * 10);
  const canTravel = isAdmin || remaining === 0;
  const story = CITY_STORIES[data.currentCity];
  const region = CITY_LIST.find((c) => c.name === data.currentCity)?.region ?? "";
  const pct = remaining > 0 ? Math.max(0, Math.min(100, 100 - (remaining / waitMs) * 100)) : 100;

  // Pay gold to clear the railway wait (the price comes from the Gold Shop list).
  const resetItem = GOLD_SHOP.find((i) => i.key === "travel");
  const resetCost = resetItem ? goldCost(resetItem, FREE_OC_RESET, FREE_TRAVEL_RESET) : 10;
  const heatItem = GOLD_SHOP.find((i) => i.key === "travelheat");
  const heatCost = heatItem ? goldCost(heatItem, FREE_OC_RESET, FREE_TRAVEL_RESET) : 20;

  async function resetTimer(item: "travel" | "travelheat") {
    if (busy) return;
    const cost = item === "travel" ? resetCost : heatCost;
    if (cost > 0 && confirmReset !== item) {
      setConfirmReset(item);
      return;
    }
    setConfirmReset(null);
    setBusy(true);
    setError("");
    setNote("");
    try {
      const { ok, body } = await postJson("/api/gold", { item });
      if (ok) {
        setNote(body.message || "Your travel wait is cleared.");
        await load();
        onChanged?.();
      } else {
        setError(body.error || "That could not be completed.");
      }
    } catch {
      setError("Unable to connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function go(destination: string) {
    if (busy || !data) return;
    setBusy(true);
    setError("");
    setConfirm("");
    const { ok, body } = await postJson("/api/travel", { action: driving ? "drive" : "travel", destination });
    setBusy(false);

    if (!ok) {
      setError(body.error || "Your journey could not be completed.");
      if (body.cooldownUntil) {
        if (body.mode === "drive") setData({ ...data, driveCooldown: { canTravel: false, cooldownUntil: body.cooldownUntil } });
        else setData({ ...data, cooldownUntil: body.cooldownUntil });
      }
      return;
    }

    setArrival({ welcome: body.welcome, history: body.history, vehicle: body.vehicle, minutes: body.minutes });
    if (body.message && (body.crashed || body.seized || body.borderHeat > 0)) setNote(body.message);
    else setNote("");
    setData({ ...data, currentCity: body.currentCity });
    onArrive(body.currentCity);
    load();
  }

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <div style={{ ...barStyle, padding: "3px 8px", fontFamily: "Georgia, serif", fontWeight: 400, textShadow: "0 1px 2px #000", borderRadius: "10px 10px 0 0", border: "1px solid #b0904a", borderBottom: "none" }}>Travel</div>
      <div style={{ borderRadius: "0 0 10px 10px", overflow: "hidden", border: "1px solid #3d4a41", borderTop: "none", boxShadow: "0 2px 6px rgba(0,0,0,0.45)" }}>
        <div style={{ margin: "0 -1px -1px" }}>
          <GameImage slot="banners/railway" width="calc(100% + 2px)" ratio={1150 / 300} bare />
        </div>
      </div>

      <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
        {(["rail", "drive"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => {
              setTab(t);
              setConfirm("");
              setError("");
            }}
            style={{
              flex: 1,
              height: 28,
              borderRadius: 6,
              border: "1px solid " + (tab === t ? "#b0904a" : "#3d4a41"),
              background: tab === t ? "linear-gradient(180deg, #8a7038, #4d3d1c)" : "#1a221e",
              color: tab === t ? "#f7efdb" : "#9a917b",
              fontFamily: "Georgia, serif",
              fontSize: 13,
              cursor: "pointer",
            }}
          >
            {t === "rail" ? "Railway" : "Drive"}
          </button>
        ))}
      </div>

      {arrival && (
        <div style={{ ...cardStyle, borderLeft: "3px solid #b8944a" }}>
          <strong style={{ color: "#f7efdb", fontFamily: "Georgia, serif", fontSize: 14 }}>{arrival.welcome}</strong>
          <div style={{ marginTop: 4, fontSize: 12, lineHeight: 1.45, color: "#c9bfa6" }}>{arrival.history}</div>
          <div style={{ marginTop: 4, fontSize: 11, color: "#7d7663" }}>
            You travelled by {arrival.vehicle}. You can travel again in {arrival.minutes} minutes.
          </div>
        </div>
      )}

      <div style={heat > 0 ? { ...cardStyle, border: "1px solid #a8453c", background: "linear-gradient(180deg, #34201d, #1f1311)" } : cardStyle}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ fontSize: 26, lineHeight: 1 }}>{driving ? "🚗" : "🚂"}</div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={labelStyle}>You are in</div>
            <div style={{ fontFamily: "Georgia, serif", fontSize: 17, color: "#f7efdb" }}>
              {data.currentCity}
              {region && <span style={{ fontSize: 11, color: "#9a917b" }}> · {region}</span>}
            </div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={labelStyle}>{canTravel ? "Travel" : "Travel again in"}</div>
            <div style={{ fontSize: 15, color: canTravel ? "#6fcf6f" : "#ddc18d" }}>
              {canTravel ? "Ready" : trainClock(remaining)}
            </div>
          </div>
        </div>
        <div style={{ height: 5, marginTop: 8, borderRadius: 3, background: "#0b100d", border: "1px solid #3d4a41", overflow: "hidden" }}>
          <div
            style={{
              width: `${canTravel ? 100 : pct}%`,
              height: "100%",
              background: canTravel ? "linear-gradient(90deg, #3f8f3f, #6fcf6f)" : "linear-gradient(90deg, #8a7038, #e4c04d)",
              transition: "width 1s linear",
            }}
          />
        </div>
        {heat > 0 && (
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 8 }}>
            <span style={{ fontSize: 11, color: "#e8b3ac", whiteSpace: "nowrap" }}>Border heat</span>
            <div style={{ flex: 1, height: 7, background: "#0e1411", border: "1px solid #5b3a36" }}>
              <div style={{ width: `${Math.min(100, heat)}%`, height: "100%", background: heat >= 60 ? "#e0584f" : heat >= 30 ? "#e0a24f" : "#6fcf6f" }} />
            </div>
            <span style={{ fontSize: 11, color: "#e8b3ac", textAlign: "right", whiteSpace: "nowrap" }}>{heat}% · {heatLeftMin} min</span>
          </div>
        )}
        {story && !arrival && (
          <div style={{ marginTop: 8, fontSize: 11, lineHeight: 1.45, color: "#b7ad93", fontStyle: "italic" }}>{story.history}</div>
        )}
      </div>

      {driving && (
        <div style={cardStyle}>
          {!car ? (
            <div style={{ fontSize: 12, color: "#c9bfa6", lineHeight: 1.45 }}>
              You have no car equipped. Open Character, then Cars, tick a car and press Equip.
            </div>
          ) : (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 6 }}>
                <strong style={{ color: "#f7efdb", fontFamily: "Georgia, serif", fontSize: 14 }}>{car.name}</strong>
                <span style={{ fontSize: 11, color: "#c9bfa6", letterSpacing: 1 }}>{car.plate}</span>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "2px 10px", marginTop: 6, fontSize: 12 }}>
                <span style={{ color: "#9a917b" }}>Speed</span><span>{car.speed} mph</span>
                <span style={{ color: "#9a917b" }}>Boot</span><span>{car.boot} crates</span>
                <span style={{ color: "#9a917b" }}>Fuel per journey</span><span>£{car.fuel.toLocaleString("en-GB")}</span>
                <span style={{ color: "#9a917b" }}>Damage</span><span style={{ color: car.damage >= 35 ? "#e0584f" : car.damage > 0 ? "#e0a24f" : "#6fcf6f" }}>{car.damage}%</span>
                <span style={{ color: "#9a917b" }}>In</span><span>{car.inTransit ? "On a freight train" : car.city}</span>
              </div>
              {!car.here && (
                <div style={{ marginTop: 6, fontSize: 11, color: "#e0a24f" }}>
                  {car.inTransit
                    ? "Your car is still on the freight train. It can't be driven until it arrives."
                    : `Your car is in ${car.city}. Go there (or ship it here) to drive it.`}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {(remaining > 0 || heat > 0) && (
        <div style={{ display: "flex", gap: 6, justifyContent: "center", flexWrap: "wrap", marginTop: 6 }}>
          {remaining > 0 && (
            <ResetButton label="Reset travel timer" confirmLabel="Tap again to spend" confirm={confirmReset === "travel"} cost={resetCost} busy={busy} onClick={() => resetTimer("travel")} />
          )}
          {heat > 0 && (
            <ResetButton label="Reset timer and heat" confirmLabel="Tap again to spend" confirm={confirmReset === "travelheat"} cost={heatCost} busy={busy} onClick={() => resetTimer("travelheat")} />
          )}
        </div>
      )}

      {note && <p style={{ color: "#ddc18d", margin: "8px 2px 0", fontSize: 12 }}>{note}</p>}
      {error && <p style={{ color: "#f09a8c", margin: "8px 2px 0", fontSize: 12 }}>{error}</p>}

      <div style={{ ...labelStyle, margin: "10px 2px 0" }}>{driving ? "Drive to" : "Destinations"}</div>
      {data.cities
        .filter((c) => c !== data.currentCity)
        .map((c) => {
          const s = CITY_STORIES[c];
          const r = CITY_LIST.find((x) => x.name === c)?.region ?? "";
          const asking = confirm === c;
          return (
            <div key={c} style={{ ...cardStyle, display: "flex", gap: 8 }}>
              <div style={{ width: 54, flexShrink: 0, borderRadius: 8, overflow: "hidden", alignSelf: "flex-start" }}>
                <GameImage slot={`cities/${slugify(c)}`} width="100%" ratio={1} bare />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 6 }}>
                  <strong style={{ color: "#f7efdb", fontFamily: "Georgia, serif", fontSize: 14 }}>{c}</strong>
                  <span style={{ fontSize: 10, color: "#9a917b" }}>{r}</span>
                </div>
                {s && <div style={{ fontSize: 11, color: "#b7ad93", fontStyle: "italic", marginTop: 2, lineHeight: 1.35 }}>{s.history}</div>}
                {driving && car?.trips?.[c] && (
                  <div style={{ fontSize: 11, color: "#ddc18d", marginTop: 3 }}>
                    {car.trips[c].miles} miles · {car.trips[c].minutes} min in the {car.name}
                  </div>
                )}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", marginTop: 6 }}>
                  <button
                    type="button"
                    disabled={!canTravel || busy || (driving && !(car && car.here))}
                    onClick={() => (asking ? go(c) : setConfirm(c))}
                    style={!canTravel || busy || (driving && !(car && car.here)) ? waitBtn : asking ? { ...goBtn, border: "1px solid #e4c04d", color: "#fff6d8" } : goBtn}
                  >
                    {!canTravel ? trainClock(remaining) : asking ? "Confirm" : driving ? `Drive${car ? ` (£${car.fuel})` : ""}` : "Travel"}
                  </button>
                </div>
              </div>
            </div>
          );
        })}

      <div style={{ marginTop: 8, fontSize: 10, color: "#7d7663", textAlign: "center", lineHeight: 1.4 }}>
        {driving
          ? "Your equipped car takes you there, and your booze goes in its boot. You can't take cigarettes or cigars in a car. The longer the road and the slower the car, the longer the wait. Fuel costs money and the road can damage the car. Crossing a border with booze puts the police on your tail for an hour."
          : "The train is the same for everyone and has its own wait, separate from the car. Unequip your car first (Character, Cars). Booze can't go on the train, so drive to take booze. Cigarettes and cigars only go by train, and if you are hot from a recent border crossing the police may seize them."}
      </div>
    </div>
  );
}

const sub: CSSProperties = { fontSize: 12, color: "#c9bfa6" };
/* ------------------------------- Garage ------------------------------- */

export function GarageSection({ onCash }: { onCash?: (money: number) => void }) {
  const [data, setData] = useState<GarageData | null>(null);
  const [msg, setMsg] = useState("");
  const [shipTo, setShipTo] = useState<Record<string, string>>({});
  const [shipping, setShipping] = useState(false);

  async function ship(carId: string) {
    const destination = shipTo[carId];
    if (!destination || shipping) return;
    setShipping(true);
    setMsg("");
    try {
      const { ok, body } = await postJson("/api/garage", { action: "ship", carId, destination });
      setMsg(body.error || body.message || "");
      if (ok) {
        if (typeof body.money === "number") onCash?.(body.money);
        setShipTo({ ...shipTo, [carId]: "" });
        load();
      }
    } catch {
      setMsg("Unable to connect. Please try again.");
    } finally {
      setShipping(false);
    }
  }

  const load = useCallback(async () => {
    try {
      const g = await getJson("/api/garage");
      if (!g.ok) {
        setMsg(g.body.error || "The garage is unavailable right now.");
        return;
      }
      setData(g.body as GarageData);
      if (Array.isArray(g.body.notices) && g.body.notices.length > 0) setMsg(g.body.notices.join(" "));
    } catch {
      setMsg("Unable to connect. Please try again.");
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [load]);

  if (!data) return <p className="flavour">{msg || "Opening the garage..."}</p>;

  return (
    <div>
      <div style={panel}>
        <Bar>
          Your Garage ({data.cars.length}/{data.maxCars})
        </Bar>
        {data.cars.length === 0 && (
          <div style={{ padding: 8, color: "#c9bfa6" }}>
            No cars yet. Steal one through Auto Theft.
          </div>
        )}
        {data.cars.map((c) => (
          <div key={c.id} style={{ padding: "7px 8px", borderBottom: "1px solid #6b5d3a" }}>
            <strong>{c.name}</strong> <span style={sub}>({c.year})</span>
            <div style={{ fontWeight: 700, letterSpacing: 1 }}>Plate: {c.plate}</div>
            <div style={sub}>
              {c.plateChanged ? "False plate" : `${c.originCity} plate`} · stolen in {c.originCity} · now in {c.city} · melts down for{" "}
              {c.scrap.toLocaleString("en-GB")} bullets
            </div>
            <HeatBar heat={c.heat} />
            <DamageBar damage={c.damage} />
            <div style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 6 }}>
              <select
                value={shipTo[c.id] ?? ""}
                onChange={(e) => setShipTo({ ...shipTo, [c.id]: e.target.value })}
                style={{
                  flex: 1,
                  minWidth: 0,
                  padding: "5px 6px",
                  border: "1px solid #a08340",
                  borderRadius: 0,
                  background: "#0e1411",
                  color: "#f7efdb",
                  fontSize: 16
                }}
              >
                <option value="">Ship to…</option>
                {SHIP_CITIES.filter((s) => s !== c.city).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="button"
                disabled={!shipTo[c.id] || shipping}
                onClick={() => ship(c.id)}
                style={{ padding: "6px 10px", fontSize: 12, flexShrink: 0, opacity: !shipTo[c.id] || shipping ? 0.55 : 1 }}
              >
                Ship (£{c.shipCost.toLocaleString("en-GB")})
              </button>
            </div>
          </div>
        ))}
        {msg && <div style={{ padding: "6px 8px", color: "#ddc18d" }}>{msg}</div>}
        <div style={{ padding: 8, fontSize: 12, color: "#c9bfa6" }}>
          Equip a car in Character, Cars to drive it from the Travel page, smuggle booze in its boot and take it on
          Organised Crime jobs. You can also ship cars by rail freight, then travel there to change the plate and repair
          them, sell them, or melt them down for bullets at the Bullet Factory. Need more room? Buy a bigger garage in the Store.
        </div>
      </div>
    </div>
  );
}
