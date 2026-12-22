"use client";

import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { heatZone, needsShipping, PLATE_COST, SHIP_CITIES, SHIP_MINUTES } from "@/lib/era";
import { clock } from "@/components/EnergyBar";
import { commas } from "@/lib/commas";
import CarShowroom, { type ShowAction, type ShowBadge } from "@/components/CarShowroom";

type WorkshopCar = {
  id: string;
  key: string;
  name: string;
  tier: number;
  plate: string;
  plateChanged: boolean;
  exposedUntil: string | null;
  shipArrivesAt: string | null;
  canWork: boolean;
  originCity: string;
  city: string;
  heat: number;
  damage: number;
  repairCost: number;
  shipCost: number;
  speed: number;
  boot: number;
  equipped: boolean;
  loaded: number;
  garaged: boolean;
  favourite: boolean;
  listed: "market" | "auction" | null;
  listing: { price: number; currency: string } | null;
  hasShipped: boolean;
  sell: number;
};

type Pane = "plate" | "repair" | "ship" | "drop" | "sell" | "store";

const digitsOnly = (v: string) => v.replace(/\D/g, "");

const CITY_CODES: Record<string, string> = {
  London: "LON",
  Birmingham: "BIR",
  Manchester: "MAN",
  Liverpool: "LIV",
  Glasgow: "GLA"
};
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

const pickStyle: CSSProperties = {
  flex: 1,
  minWidth: 0,
  padding: "3px 8px",
  border: "1px solid #3d4a41",
  borderRadius: 12,
  background: "#e8e8e4",
  color: "#1b1b19",
  fontSize: 16,
  fontFamily: "inherit"
};

function PlateBadge({ plate }: { plate: string }) {
  return (
    <span
      style={{
        display: "inline-block",
        flexShrink: 0,
        width: 50,
        boxSizing: "border-box",
        textAlign: "center",
        padding: "0 1px",
        background: "#141414",
        color: "#e8e4d4",
        border: "1px solid #c9c5b4",
        borderRadius: 8,
        fontFamily: "Georgia, serif",
        fontWeight: 700,
        fontSize: 9,
        letterSpacing: 0.5,
        lineHeight: "13px",
        whiteSpace: "nowrap"
      }}
    >
      {plate}
    </span>
  );
}

// Three equal bars. The more are lit, the hotter the car, and they take the colour of the zone.
function HeatBars({ heat }: { heat: number }) {
  const zone = heatZone(heat);
  const lit = zone === "red" ? 3 : zone === "amber" ? 2 : 1;
  const colour = zone === "red" ? "#e0584f" : zone === "amber" ? "#e0a24f" : "#6fcf6f";
  return (
    <span
      title={`Heat: ${zone === "red" ? "high" : zone === "amber" ? "medium" : "low"}`}
      aria-label={`Heat: ${zone === "red" ? "high" : zone === "amber" ? "medium" : "low"}`}
      style={{ display: "inline-flex", alignItems: "center", gap: 2, height: 13, flexShrink: 0 }}
    >
      {[0, 1, 2].map((i) => (
        <span key={i} style={{ width: 5, height: 11, borderRadius: 1, background: i < lit ? colour : "#2d3731" }} />
      ))}
    </span>
  );
}

// The garage, shown as the Cars tab of the Character panel.
export default function CarsPanel({
  onCash,
  page = false,
  onCounts
}: {
  onCash?: (cash: number) => void;
  page?: boolean;
  onCounts?: (c: { out: number; garaged: number; slots: number; max: number }) => void;
}) {
  const [cars, setCars] = useState<WorkshopCar[]>([]);
  const [maxCars, setMaxCars] = useState(0);
  const [garageSlots, setGarageSlots] = useState(0);
  const [garagedCount, setGaragedCount] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [msg, setMsg] = useState("");
  const [notices, setNotices] = useState<string[]>([]);
  const [shipDest, setShipDest] = useState("");
  const [dropArm, setDropArm] = useState("");
  const [sellArm, setSellArm] = useState("");
  const [busy, setBusy] = useState(false);
  const [marketOpen, setMarketOpen] = useState(false);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [cur, setCur] = useState<"cash" | "gold">("cash");
  const [now, setNow] = useState(() => Date.now());
  const [here, setHere] = useState("");
  const [view, setView] = useState<"here" | "all">("here");
  const [showroom, setShowroom] = useState(true);
  // Lets the tick boxes, Select all and the Plate / Repair / Ship buttons show even with the showroom on.
  const [bulkMode, setBulkMode] = useState(false);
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

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const loadCars = useCallback(async () => {
    try {
      const r = await fetch("/api/garage", { cache: "no-store" });
      if (!r.ok) return;
      const d = await r.json();
      const all: WorkshopCar[] = Array.isArray(d.cars) ? d.cars : [];
      // Cars in the garage have their own tab.
      const list = all.filter((c) => !c.garaged);
      setCars(list);
      setGaragedCount(all.length - list.length);
      setGarageSlots(Number(d.garageSlots) || 0);
      setMaxCars(Number(d.maxCars) || 0);
      onCounts?.({ out: list.length, garaged: all.length - list.length, slots: Number(d.garageSlots) || 0, max: Number(d.maxCars) || 0 });
      if (typeof d.currentCity === "string") setHere(d.currentCity);
      setPicked((p) => p.filter((id) => list.some((c) => c.id === id)));
      if (Array.isArray(d.notices) && d.notices.length > 0) setNotices(d.notices);
    } catch {
      /* ignore */
    } finally {
      setLoaded(true);
    }
  }, [onCounts]);

  useEffect(() => {
    loadCars();
    const t = setInterval(loadCars, 30_000);
    return () => clearInterval(t);
  }, [loadCars]);

  const costOf = (action: Pane, c: WorkshopCar) =>
    action === "plate" ? PLATE_COST : action === "repair" ? c.repairCost : action === "ship" ? c.shipCost : action === "sell" ? c.sell : 0;

  function canDo(action: Pane, c: WorkshopCar) {
    if (c.listed) return false;
    const moving = !!c.shipArrivesAt && new Date(c.shipArrivesAt).getTime() > now;
    if (action === "drop") return !c.favourite;
    if (action === "sell") return !moving && !c.favourite && !needsShipping(c);
    if (action === "store") return !moving && !c.equipped && c.loaded === 0 && c.hasShipped && !needsShipping(c);
    if (action === "repair") return c.damage > 0 && c.canWork && !moving;
    if (action === "ship") return !moving && c.city !== shipDest;
    return c.canWork && !moving && (!c.plateChanged || heatZone(c.heat) !== "green");
  }

  // Plain words for why a car can't have a job done right now (empty when it can).
  function whyNot(action: Pane, c: WorkshopCar): string {
    const moving = !!c.shipArrivesAt && new Date(c.shipArrivesAt).getTime() > now;
    const tag = `${c.name} [${c.plate}]`;
    if (c.listed) return `${tag} is ${c.listed === "market" ? "listed on the market" : "up at the auction"}. Take it off first.`;
    if (action === "ship") {
      if (moving) return `${tag} is already on the train.`;
      if (!shipDest) return "Choose a city in the Ship to box first.";
      if (c.city === shipDest) return `${tag} is already in ${shipDest}.`;
      return "";
    }
    if (action === "sell") {
      if (moving) return `${tag} is on the train. Wait for it to arrive.`;
      if (c.favourite) return `${tag} is starred. Take the star off first.`;
      if (needsShipping(c)) return `${tag} needs shipping first. You can only sell a car once it has been shipped.`;
      return "";
    }
    if (action === "store") {
      if (garageSlots <= 0) return "You don't have a garage yet. Buy garage space in the Store.";
      if (garagedCount >= garageSlots) return "You have no more space in your garage.";
      if (moving) return `${tag} is on the train. Wait for it to arrive.`;
      if (needsShipping(c) || !c.hasShipped) return `${tag} is still in ${c.originCity}. You need to ship it to another city first.`;
      if (c.equipped) return `${tag} is equipped. Unequip it first.`;
      if (c.loaded > 0) return `${tag} has booze in the boot. Sell the crates first.`;
      return "";
    }
    if (action === "plate" || action === "repair") {
      if (moving) return `${tag} is on the train to ${c.city}. Wait for it to arrive.`;
      if (needsShipping(c)) return `${tag} is still in ${c.originCity}. You need to ship it to another city first.`;
      if (here && c.city !== here) return `${tag} is in ${c.city} and you are in ${here}. Travel to ${c.city} to ${action === "plate" ? "change its plate" : "repair it"}.`;
      if (action === "repair" && c.damage <= 0) return `${tag} is not damaged.`;
      if (action === "plate" && c.plateChanged && heatZone(c.heat) === "green") return `${tag} already has a false plate and is green.`;
            return "";
    }
    return "";
  }
    // Does the same job for every ticked car it applies to, one after another.
  async function runBatch(action: Pane, ids?: string[]) {
    if (busy) return;
    const want = ids ?? picked;
    if (want.length === 0) {
      setMsg("Tick a car first.");
      return;
    }
    let targets = cars.filter((c) => want.includes(c.id) && canDo(action, c));
    let note = "";
    // Ticked cars that this job doesn't apply to (a plate or repair only works on a car in the city you are in) are left alone.
    const skipped = cars.filter((c) => want.includes(c.id)).length - targets.length;
    if (action === "store" && targets.length > 0) {
      const space = garageSlots - garagedCount;
      if (space <= 0) {
        setMsg(garageSlots <= 0 ? "You don't have a garage yet. Buy garage space in the Store." : "You have no more space in your garage.");
        return;
      }
      if (targets.length > space) {
        targets = targets.slice(0, space);
        note = `Your garage is now full, so the rest stayed out.`;
      }
    }
    if (targets.length === 0) {
      const first = cars.find((c) => want.includes(c.id));
      if (first) setMsg(whyNot(action, first) || "That can't be done right now.");
      return;
    }
    if (action === "ship" && !shipDest) {
      setMsg("Choose a city in the Ship to box first.");
      return;
    }
    setBusy(true);
    setMsg("");
    // Selling or dropping takes the cars off the list straight away. If one fails, the reload at the end puts it back.
    if (action === "sell" || action === "drop" || action === "store") {
      const gone = new Set(targets.map((t) => t.id));
      setCars((prev) => prev.filter((x) => !gone.has(x.id)));
      setPicked([]);
    }
    let done = 0;
    let spent = 0;
    let failure = "";
    let lastMoney: number | null = null;
    try {
      for (const c of targets) {
        const response = await fetch("/api/garage", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, carId: c.id, destination: action === "ship" ? shipDest : undefined })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          failure = data.error || "That could not be completed.";
          break;
        }
        done++;
        spent += costOf(action, c);
        if (typeof data.money === "number") lastMoney = data.money;
        if (data.caught) {
          failure = data.message || "";
          break;
        }
      }
    } catch {
      failure = "Unable to connect. Please try again.";
    }
    const verb =
      action === "plate"
        ? "fitted with false plates"
        : action === "repair"
          ? "repaired"
          : action === "drop"
            ? "dropped"
            : action === "sell"
              ? "sold"
              : action === "store"
                ? "sent to the garage"
                : `sent to ${shipDest} (arrives in ${SHIP_MINUTES} minutes)`;
    const parts: string[] = [];
    if (done > 0) {
      parts.push(
        action === "drop"
          ? `${done} ${done === 1 ? "car" : "cars"} dropped.`
          : action === "sell"
            ? `${done} ${done === 1 ? "car" : "cars"} sold for £${spent.toLocaleString("en-GB")}.`
            : action === "store"
              ? `${done} ${done === 1 ? "car" : "cars"} sent to the garage.`
              : `${done} ${done === 1 ? "car" : "cars"} ${verb} for £${spent.toLocaleString("en-GB")}.`
      );
    }
    if (note && done > 0) parts.push(note);
    if (skipped > 0 && done > 0) {
      parts.push(
        action === "plate" || action === "repair"
          ? `${skipped} ticked ${skipped === 1 ? "car was" : "cars were"} left alone: not in ${here || "this city"} or nothing to do.`
          : `${skipped} ticked ${skipped === 1 ? "car was" : "cars were"} left alone: it can't be done to ${skipped === 1 ? "it" : "them"} right now.`
      );
    }
    if (failure) parts.push(failure);
    setMsg(parts.join(" "));
    if (lastMoney !== null) onCash?.(lastMoney);
    setPicked([]);
    await loadCars();
    setBusy(false);
  }

  // Puts each ticked car up at the Auction House at the price typed for it.
  async function listPicked() {
    if (busy) return;
    const targets = cars.filter((c) => picked.includes(c.id));
    if (targets.length === 0) return;
    if (targets.some((c) => !(Number(prices[c.id]) >= 1))) {
      setMsg("Enter a price for every car you are listing.");
      return;
    }
    setBusy(true);
    setMsg("");
    let done = 0;
    let failure = "";
    let lastMoney: number | null = null;
    try {
      for (const c of targets) {
        const response = await fetch("/api/marketplace/cars", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "list", carId: c.id, price: Number(prices[c.id]), currency: cur })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          failure = data.error || "That could not be completed.";
          break;
        }
        done++;
        if (typeof data.money === "number") lastMoney = data.money;
      }
    } catch {
      failure = "Unable to connect. Please try again.";
    }
    const parts: string[] = [];
    if (done > 0) parts.push(`${done} ${done === 1 ? "car" : "cars"} put up at the Auction House.${cur === "cash" ? " 10% of the sale is taken as tax." : " Gold sales carry no tax."}`);
    if (typeof lastMoney === "number") onCash?.(lastMoney);
    if (failure) parts.push(failure);
    setMsg(parts.join(" "));
    if (done > 0) {
      setPicked([]);
      setMarketOpen(false);
    }
    await loadCars();
    setBusy(false);
  }

  // Puts the star on a car, or takes it off. The change shows at once.
  async function toggleStar(c: WorkshopCar) {
    setCars((prev) => prev.map((x) => (x.id === c.id ? { ...x, favourite: !x.favourite } : x)));
    try {
      const response = await fetch("/api/garage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "favourite", carId: c.id })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) setMsg(data.error || "That could not be completed.");
    } catch {
      setMsg("Unable to connect. Please try again.");
    }
    await loadCars();
  }

  // Equips a car (or puts it away if it is already equipped).
  async function equipCar(c: WorkshopCar) {
    if (busy) return;
    const moving = !!c.shipArrivesAt && new Date(c.shipArrivesAt).getTime() > now;
    if (c.listed) {
      setMsg(`${c.name} [${c.plate}] is ${c.listed === "market" ? "listed on the market" : "up at the auction"}. Take it off first.`);
      return;
    }
    if (moving) {
      setMsg(`${c.name} [${c.plate}] is on the train to ${c.city}. Wait for it to arrive.`);
      return;
    }
    setBusy(true);
    setMsg("");
    try {
      const response = await fetch("/api/garage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(c.equipped ? { action: "unequip", carId: c.id } : { action: "equip", carId: c.id })
      });
      const data = await response.json().catch(() => ({}));
      setMsg(data.error || data.message || "");
      if (response.ok) setPicked([]);
    } catch {
      setMsg("Unable to connect. Please try again.");
    }
    await loadCars();
    setBusy(false);
  }

  function equipPicked() {
    if (picked.length !== 1) {
      setMsg("Tick one car to equip.");
      return;
    }
    const c = cars.find((x) => x.id === picked[0]);
    if (c) equipCar(c);
  }

  const listedText = (c: WorkshopCar) =>
    c.listed === "market"
      ? c.listing
        ? `LISTED ${c.listing.currency === "gold" ? `${c.listing.price.toLocaleString("en-GB")} gold` : `£${c.listing.price.toLocaleString("en-GB")}`}`
        : "LISTED"
      : "AT AUCTION";

  // Opens the market box for one car, after checking it can be listed.
  function listOne(c: WorkshopCar) {
    if (c.listed) {
      setMsg(`${c.name} [${c.plate}] is already ${c.listed === "market" ? "listed" : "up at the auction"}.`);
      return;
    }
    if (heatZone(c.heat) !== "green") {
      setMsg(
        needsShipping(c)
          ? `${c.name} [${c.plate}] must have green heat to be listed. It needs shipping first, then a plate change.`
          : `${c.name} [${c.plate}] must have green heat to be listed. It needs a plate change.`
      );
      return;
    }
    setPicked([c.id]);
    setMarketOpen(true);
    setMsg("Set a price in the market box below, then tap List on the market.");
  }

  const shownCars = view === "here" && here ? cars.filter((c) => c.city === here) : cars;
  const chosen = cars.filter((c) => picked.includes(c.id));
  const n = (a: Pane) => chosen.filter((c) => canDo(a, c)).length;
  const total = (a: Pane) => chosen.filter((c) => canDo(a, c)).reduce((s, c) => s + costOf(a, c), 0);
  // A job button stays tappable while cars are ticked, so that tapping it can say why it can't be done.
  const off = (a: Pane) => busy && a !== "store";
  const faded = (disabled: boolean): CSSProperties => ({
    ...toolBtn,
    opacity: disabled ? 0.45 : 1,
    cursor: disabled ? "default" : "pointer"
  });
  const dropKey = picked.join(",");
    const armed = dropArm !== "" && dropArm === dropKey;
  const sellArmed = sellArm !== "" && sellArm === dropKey;
  const onlyPicked = picked.length === 1 ? cars.find((x) => x.id === picked[0]) : undefined;

  // The car on the platform.
  const showCar = shownCars.find((c) => c.id === showId) ?? shownCars[0];
  const showIndex = showCar ? shownCars.indexOf(showCar) : 0;
  const stepShow = (d: number) => {
    if (shownCars.length < 2) return;
    setShowId(shownCars[(showIndex + d + shownCars.length) % shownCars.length].id);
  };
  // With the showroom on, each car has its own buttons on the platform, so the tick-box buttons are hidden.
  const bulk = !(page && showroom) || bulkMode;
  const showShipBox =
    page && showroom && loaded && !!showCar && !showCar.listed && !(showCar.shipArrivesAt && new Date(showCar.shipArrivesAt).getTime() > now);
    function showroomOf(c: WorkshopCar) {
    const secs = c.shipArrivesAt ? Math.max(0, Math.ceil((new Date(c.shipArrivesAt).getTime() - now) / 1000)) : 0;
    const badges: ShowBadge[] = [];
    if (c.listed) badges.push({ text: listedText(c), colour: "#9fc4e4" });
    else if (secs > 0) badges.push({ text: `SHIPPING ${clock(secs)}`, colour: "#9fc4e4" });
    else if (needsShipping(c)) badges.push({ text: "NEEDS SHIPPING", colour: "#e0584f" });
    else if (!c.plateChanged || heatZone(c.heat) !== "green")
      badges.push({ text: here && c.city !== here ? `NEEDS PLATE · IN ${short(c.city).toUpperCase()}` : "NEEDS PLATE", colour: "#e0a24f" });
    else badges.push({ text: "READY", colour: "#6fcf6f" });
    if (c.equipped) badges.push({ text: "EQUIPPED", colour: "#e4c04d" });
    if (c.loaded > 0) badges.push({ text: `BOOZE ${c.loaded}`, colour: "#e0a24f" });

    const sellKey = `one:${c.id}`;
    const actions: ShowAction[] = [{ key: "equip", label: c.equipped ? "Unequip" : "Equip", tone: "gold", onClick: () => equipCar(c) }];
    if (!c.listed && secs === 0) {
      if (needsShipping(c)) actions.push({ key: "ship", label: `Ship £${c.shipCost.toLocaleString("en-GB")}`, onClick: () => runBatch("ship", [c.id]) });
      else if (!c.plateChanged || heatZone(c.heat) !== "green") actions.push({ key: "plate", label: `Plate £${PLATE_COST}`, onClick: () => runBatch("plate", [c.id]) });
      if (c.damage > 0) actions.push({ key: "repair", label: `Repair £${c.repairCost.toLocaleString("en-GB")}`, onClick: () => runBatch("repair", [c.id]) });
      // A car can be shipped again as often as you like, not only the first time.
      if (!needsShipping(c)) actions.push({ key: "ship", label: `Ship £${c.shipCost.toLocaleString("en-GB")}`, onClick: () => runBatch("ship", [c.id]) });
    }
    actions.push({
      key: "sell",
      label: sellArm === sellKey ? "Sure?" : `Sell £${c.sell.toLocaleString("en-GB")}`,
      tone: "green",
      onClick: () => {
        if (!canDo("sell", c)) {
          setMsg(whyNot("sell", c) || "That can't be sold right now.");
          return;
        }
        if (sellArm === sellKey) {
          setSellArm("");
          runBatch("sell", [c.id]);
        } else {
          setSellArm(sellKey);
        }
      }
    });
    actions.push({ key: "list", label: "List", onClick: () => listOne(c) });
    actions.push({ key: "garage", label: "Garage", onClick: () => runBatch("store", [c.id]) });
    const dropKey1 = `drop:${c.id}`;
    actions.push({
      key: "drop",
      label: dropArm === dropKey1 ? "Sure?" : "Drop",
      tone: "red",
      onClick: () => {
        if (c.listed) {
          setMsg(whyNot("drop", c));
          return;
        }
        if (c.favourite) {
          setMsg(`${c.name} [${c.plate}] is starred. Take the star off first.`);
          return;
        }
        if (dropArm === dropKey1) {
          setDropArm("");
          runBatch("drop", [c.id]);
        } else {
          setDropArm(dropKey1);
        }
      }
    });
    return { badges, actions };
  }
  return (
    <div style={{ padding: 8 }}>
      {!page && (
        <div style={{ textAlign: "center", fontWeight: 700, fontSize: 14, paddingBottom: 6, borderBottom: "1px solid #3d4a41" }}>
          Cars
        </div>
      )}
      {here && (
        <div style={{ textAlign: "center", fontSize: 11, color: "#c9bfa6", paddingTop: 2, lineHeight: 1.4 }}>
          You are in <strong style={{ color: "#e4c04d" }}>{here}</strong>. A stolen car must be shipped out of its home city before you can plate, repair or sell it.
        </div>
      )}
      {loaded && cars.length > 0 && (
        <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
          {([
            ["here", `In ${here || "this city"} (${cars.filter((c) => c.city === here).length})`],
            ["all", `All cars (${cars.length})`]
          ] as const).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setView(k);
                setPicked([]);
              }}
              style={{
                flex: 1,
                height: 26,
                borderRadius: 999,
                border: view === k ? "1px solid #e4c04d" : "1px solid #3d4a41",
                background: view === k ? "linear-gradient(180deg, #8a7038, #4d3d1c)" : "#1a221e",
                color: view === k ? "#f7efdb" : "#a89f86",
                fontFamily: "Georgia, serif",
                fontSize: 12,
                cursor: "pointer"
              }}
            >
              {label}
            </button>
          ))}
          {page && (
            <button
              type="button"
              onClick={toggleShowroom}
              aria-pressed={showroom}
              style={{
                flex: "none",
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
          )}
          {page && showroom && (
            <button
              type="button"
              onClick={() => setBulkMode(!bulkMode)}
              aria-pressed={bulkMode}
              style={{
                flex: "none",
                width: 58,
                height: 26,
                borderRadius: 999,
                border: bulkMode ? "1px solid #e4c04d" : "1px solid #3d4a41",
                background: bulkMode ? "linear-gradient(180deg, #8a7038, #4d3d1c)" : "#1a221e",
                color: bulkMode ? "#f7efdb" : "#a89f86",
                fontFamily: "Georgia, serif",
                fontSize: 12,
                cursor: "pointer"
              }}
            >
              Select
            </button>
          )}
        </div>
      )}

      {page && showroom && loaded && showCar && (() => {
        const sc = showCar;
        const secs = sc.shipArrivesAt ? Math.max(0, Math.ceil((new Date(sc.shipArrivesAt).getTime() - now) / 1000)) : 0;
        const { badges, actions } = showroomOf(sc);
        return (
          <CarShowroom
            carId={sc.id}
            modelKey={sc.key}
            name={sc.name}
            index={showIndex}
            count={shownCars.length}
            plateNode={<PlateBadge plate={sc.plate} />}
            heatNode={<HeatBars heat={sc.heat} />}
            route={secs > 0 ? `Origin ${short(sc.originCity)} · Shipping to ${short(sc.city)} ${clock(secs)}` : `Origin ${short(sc.originCity)} · Now in ${short(sc.city)}`}
            routeColour={secs > 0 ? "#9fc4e4" : sc.city === here ? "#8fcf8f" : "#c9bfa6"}
            badges={badges}
            stats={`${sc.speed} mph · Boot ${sc.equipped || sc.loaded > 0 ? `${sc.loaded}/${sc.boot}` : sc.boot} · Damage ${sc.damage}% · Worth £${sc.sell.toLocaleString("en-GB")}`}
            actions={actions}
            onPrev={() => {
              setSellArm("");
              setDropArm("");
              stepShow(-1);
            }}
            onNext={() => {
              setSellArm("");
              setDropArm("");
              stepShow(1);
            }}
          >
            {!sc.listed && secs === 0 && (
              <div style={{ marginTop: 6, textAlign: "left" }}>
                <select aria-label="Ship to" value={shipDest} onChange={(e) => setShipDest(e.target.value)} style={{ ...pickStyle, width: "100%", flex: "none" }}>
                  <option value="">Ship to…</option>
                  {SHIP_CITIES.filter((x) => x !== sc.city).map((x) => (
                    <option key={x} value={x}>
                      {x}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </CarShowroom>
        );
      })()}

      {notices.length > 0 && (
        <div style={{ margin: "6px 0 0", padding: "6px 8px", border: "1px solid #a0443c", background: "#2a1715", color: "#e8a89a", fontSize: 11 }}>
          {notices.map((t, i) => (
            <div key={i}>{t}</div>
          ))}
          <button
            type="button"
            onClick={() => setNotices([])}
            style={{ ...toolBtn, flex: "none", marginTop: 4, padding: "1px 10px", fontSize: 11 }}
          >
            OK
          </button>
        </div>
      )}

      {bulk && (
        <>
      <div style={{ display: "flex", gap: 4, marginTop: 8 }}>
        <button type="button" disabled={off("plate")} onClick={() => runBatch("plate")} style={faded(off("plate"))}>
          Plate{n("plate") > 0 ? ` (${n("plate")})` : ""}
        </button>
        <button type="button" disabled={off("repair")} onClick={() => runBatch("repair")} style={faded(off("repair"))}>
          Repair{n("repair") > 0 ? ` (${n("repair")})` : ""}
        </button>
        <button type="button" disabled={off("ship")} onClick={() => runBatch("ship")} style={faded(off("ship"))}>
          Ship{n("ship") > 0 ? ` (${n("ship")})` : ""}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (picked.length === 0) {
              setMsg("Tick a car first.");
              return;
            }
            if (armed) {
              setDropArm("");
              runBatch("drop");
            } else {
              setDropArm(dropKey);
            }
                      }}
          style={{
            ...faded(busy),
            border: "1px solid #a0443c",
            background: armed ? "linear-gradient(180deg, #a0443c, #5a1f1b)" : "linear-gradient(180deg, #4a2a26, #2a1513)"
          }}
        >
          {armed ? "Sure?" : `Drop${picked.length > 0 ? ` (${picked.length})` : ""}`}
        </button>
      </div>

      <div style={{ display: "flex", gap: 4, marginTop: 4 }}>
        <button
          type="button"
          disabled={busy}
          onClick={equipPicked}
          style={faded(busy)}
        >
          {onlyPicked?.equipped ? "Unequip" : "Equip"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (picked.length === 0) {
              setMsg("Tick a car first.");
              return;
            }
            if (n("sell") === 0) {
              const first = chosen.find((c) => !canDo("sell", c));
              setMsg((first && whyNot("sell", first)) || "That can't be sold right now.");
              return;
            }
            if (sellArmed) {
              setSellArm("");
              runBatch("sell");
            } else {
              setSellArm(dropKey);
            }
          }}
          style={{
            ...faded(busy),
            border: "1px solid #5f8f4a",
            background: sellArmed ? "linear-gradient(180deg, #4f8a3c, #2a4f1f)" : "linear-gradient(180deg, #34502c, #1d2e19)"
          }}
        >
          {sellArmed ? "Sure?" : `Sell${n("sell") > 0 ? ` £${total("sell").toLocaleString("en-GB")}` : ""}`}
        </button>
        <button type="button" disabled={off("store")} onClick={() => runBatch("store")} style={faded(off("store"))}>
          Garage{n("store") > 0 ? ` (${n("store")})` : ""}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (picked.length === 0) {
              setMsg("Tick a car first.");
              return;
            }
            const already = cars.find((c) => picked.includes(c.id) && c.listed);
            if (already) {
              setMsg(`${already.name} [${already.plate}] is already ${already.listed === "market" ? "listed" : "up at the auction"}.`);
              return;
            }
            const hot = cars.find((c) => picked.includes(c.id) && heatZone(c.heat) !== "green");
            if (hot) {
              setMsg(
                needsShipping(hot)
                  ? `${hot.name} [${hot.plate}] must have green heat to be listed. It needs shipping first, then a plate change.`
                  : `${hot.name} [${hot.plate}] must have green heat to be listed. It needs a plate change.`
              );
              return;
            }
            setMarketOpen(!marketOpen);
          }}
          style={faded(busy)}
        >
          Market{picked.length > 0 ? ` (${picked.length})` : ""}
        </button>
      </div>
        </>
      )}
            {marketOpen && chosen.length > 0 && (
        <div style={{ marginTop: 6, padding: 6, border: "1px solid #3d4a41", borderRadius: 10, background: "#151d19" }}>
          <div style={{ display: "flex", gap: 4, marginBottom: 4 }}>
            {(["cash", "gold"] as const).map((k) => (
              <button key={k} type="button" onClick={() => setCur(k)} style={{ height: 24, padding: "0 10px", borderRadius: 999, border: cur === k ? "1px solid #e4c04d" : "1px solid #5a5a54", background: cur === k ? "rgba(138,112,56,0.55)" : "#232320", color: cur === k ? "#f7efdb" : "#8f8873", fontSize: 11, cursor: "pointer" }}>
                {k === "cash" ? "£ Cash" : "Gold"}
              </button>
            ))}
          </div>
          <div style={{ fontSize: 10, color: "#b7ad93", marginBottom: 4 }}>
            Set a price for each car. Only green cars can be listed. A 1% listing fee (at least £50) is paid now. Pick cash or gold. Cash pays you 90% when it sells (10% sale tax); gold has no sale tax, so you get all of it; the car is held on the market until then, and the buyer gets it amber and must fit a new plate.
          </div>
          {chosen.map((c) => {
            const p = Number(prices[c.id]) || 0;
            return (
              <div key={c.id} style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 3 }}>
                <span style={{ flex: 1, minWidth: 0, fontSize: 11, color: "#f1e8d3", lineHeight: 1.15 }}>
                  {c.name} <span style={{ color: "#8f8873" }}>{c.plate}</span>
                </span>
                <input
                  aria-label={`Price for ${c.name}`}
                  inputMode="numeric"
                  placeholder={cur === "gold" ? "Gold" : `£ (worth ${c.sell.toLocaleString("en-GB")})`}
                  value={commas(prices[c.id] ?? "")}
                  onChange={(e) => setPrices({ ...prices, [c.id]: digitsOnly(e.target.value) })}
                  style={{ ...pickStyle, flex: "none", width: 118, fontSize: 16 }}
                />
                <span style={{ width: 62, flexShrink: 0, textAlign: "right", fontSize: 10, color: "#8fcf8f" }}>
                  {p > 0 ? (cur === "gold" ? `${p.toLocaleString("en-GB")} gold` : `£${(p - Math.floor(p * 0.1)).toLocaleString("en-GB")}`) : ""}
                </span>
              </div>
            );
          })}
          <button type="button" disabled={busy} onClick={listPicked} style={{ ...faded(busy), width: "100%", marginTop: 3, flex: "none" }}>
            List on the market
          </button>
        </div>
      )}

      {bulk && (
        <>
      <div style={{ display: "flex", gap: 6, marginTop: 6, alignItems: "center" }}>
        {showShipBox ? (
          <span style={{ flex: 1 }} />
        ) : (
          <select aria-label="Ship to" value={shipDest} onChange={(e) => setShipDest(e.target.value)} style={pickStyle}>
            <option value="">Ship to…</option>
            {SHIP_CITIES.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        )}
        <button
          type="button"
          onClick={() => {
            const free = shownCars.filter((c) => !c.listed).map((c) => c.id);
            setPicked(picked.length === free.length ? [] : free);
          }}
          style={{ background: "none", border: 0, color: "#f1e8d3", fontSize: 12, cursor: "pointer", fontFamily: "inherit", padding: "0 2px", flexShrink: 0 }}
        >
          {picked.length > 0 && picked.length === shownCars.filter((c) => !c.listed).length ? "Clear" : "Select all"}
        </button>
      </div>

      {picked.length > 0 && (
        <div style={{ marginTop: 5, fontSize: 10, color: "#b7ad93", textAlign: "center" }}>
          Plate £{total("plate").toLocaleString("en-GB")} · Repair £{total("repair").toLocaleString("en-GB")} · Ship £
          {total("ship").toLocaleString("en-GB")}
        </div>
      )}
        </>
      )}
      {msg && <div style={{ marginTop: 5, fontSize: 11, color: "#ddc18d" }}>{msg}</div>}

      <div style={{ marginTop: 6, border: "1px solid #3d4a41", background: "linear-gradient(180deg, #1d2823, #151d19)", borderRadius: 10, boxShadow: "0 2px 6px rgba(0,0,0,0.35)", overflow: "hidden" }}>
        {!loaded ? (
          <div style={{ padding: 10, color: "#8f8873", fontSize: 11 }}>Loading…</div>
        ) : cars.length === 0 ? (
          <div style={{ padding: 10, color: "#8f8873", fontSize: 11, textAlign: "center" }}>No cars out on the street. Steal one through Auto Theft.</div>
        ) : shownCars.length === 0 ? (
          <div style={{ padding: 10, color: "#8f8873", fontSize: 11, textAlign: "center" }}>No cars in {here}. Tap All cars to see the rest.</div>
        ) : (
          <>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 4,
                padding: "3px 6px",
                borderBottom: "1px solid #2a352e",
                fontSize: 8,
                letterSpacing: 0.3,
                textTransform: "uppercase",
                color: "#b8944a"
              }}
            >
              {bulk && <span style={{ width: 15, flexShrink: 0 }} />}
              <span style={{ width: 50, textAlign: "center", flexShrink: 0 }}>Plate</span>
              <span style={{ width: 36, textAlign: "center", flexShrink: 0 }}>Origin</span>
              <span style={{ flex: 1, minWidth: 0 }}>Car</span>
              <span style={{ width: 16, flexShrink: 0 }} />
              <span style={{ width: 24, textAlign: "right", flexShrink: 0 }}>Dmg</span>
              <span style={{ width: 46, textAlign: "center", flexShrink: 0 }}>Location</span>
              <span style={{ width: 19, textAlign: "center", flexShrink: 0 }}>Heat</span>
            </div>
            <div style={page ? undefined : { maxHeight: 360, overflowY: "auto" }}>
              {shownCars.map((c) => {
                const on = picked.includes(c.id);
                const left = c.exposedUntil ? Math.max(0, Math.ceil((new Date(c.exposedUntil).getTime() - now) / 1000)) : 0;
                const transit = c.shipArrivesAt ? Math.max(0, Math.ceil((new Date(c.shipArrivesAt).getTime() - now) / 1000)) : 0;
                const hint =
                  c.listed || transit > 0
                    ? ""
                    : needsShipping(c)
                      ? "Needs shipping first. You can't plate, repair or sell it until it has been shipped."
                      : here !== "" && c.city !== here
                        ? `Shipped. Travel to ${c.city} to plate or repair it.`
                        : !c.plateChanged || heatZone(c.heat) !== "green"
                          ? "Shipped. Needs a plate change to reach green heat (needed to list it on the market or auction)."
                          : "";
                const notes: ReactNode[] = [];
                if (c.listed)
                  notes.push(
                    <span key="l" style={{ color: "#9fc4e4", fontWeight: 700 }}>
                      {c.listed === "market"
                        ? c.listing
                          ? `LISTED ${c.listing.currency === "gold" ? `${c.listing.price.toLocaleString("en-GB")} gold` : `£${c.listing.price.toLocaleString("en-GB")}`}`
                          : "LISTED"
                        : "AT AUCTION"}
                    </span>
                  );
                if (c.equipped)
                  notes.push(
                    <span key="e" style={{ color: "#e4c04d", fontWeight: 700 }}>
                      EQUIPPED
                    </span>
                  );
                if (c.loaded > 0)
                  notes.push(
                    <span key="b" style={{ color: "#e0a24f", fontWeight: 700 }}>
                      BOOZE {c.loaded}
                    </span>
                  );
                if (hint)
                  notes.push(
                    <span key="h" style={{ color: "#e0a24f" }}>
                      {hint}
                    </span>
                  );
                if (c.exposedUntil)
                  notes.push(
                    <span key="x" style={{ color: left > 0 ? "#e0a24f" : "#e0584f" }}>
                      {left > 0 ? `Stolen plates! Police find it in ${clock(left)} unless you ship it out of ${c.city}.` : "Police are on to it. Refreshing..."}
                    </span>
                  );
                return (
                  <div key={c.id} style={{ borderBottom: "1px solid #2a352e", background: on ? "#26302a" : "transparent", opacity: c.listed ? 0.7 : 1, boxShadow: page && showroom && showCar?.id === c.id ? "inset 3px 0 0 #e4c04d" : undefined }}>
                    <label
                      onClick={() => setShowId(c.id)}
                      title={`${c.name}. Stolen in ${c.originCity}, now in ${c.city}.`}
                      style={{ display: "flex", alignItems: "center", gap: 4, padding: "4px 6px", cursor: "pointer" }}
                    >
                      {bulk && (
                        <input
                          type="checkbox"
                          aria-label={`Select ${c.name}`}
                                                    checked={on}
                          disabled={!!c.listed}
                          onChange={() => setPicked(on ? picked.filter((id) => id !== c.id) : [...picked, c.id])}
                          style={{ width: 15, height: 15, margin: 0, flexShrink: 0 }}
                        />
                      )}
                      <PlateBadge plate={c.plate} />
                      <span
                        title={`Stolen in ${c.originCity}`}
                        style={{ width: 36, flexShrink: 0, textAlign: "center", fontSize: 10, whiteSpace: "nowrap", color: "#c9bfa6" }}
                      >
                        {short(c.originCity)}
                      </span>
                      <span style={{ flex: 1, minWidth: 0, fontSize: 11, fontWeight: 600, color: "#f1e8d3", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {c.name}
                      </span>
                      <button
                        type="button"
                        aria-label={c.favourite ? `Take the star off ${c.name}` : `Star ${c.name}`}
                        title={c.favourite ? "Starred: can't be sold, dropped or melted" : "Star this car"}
                        onClick={(e) => {
                          e.preventDefault();
                          toggleStar(c);
                        }}
                        style={{ background: "none", border: 0, padding: 0, width: 16, flexShrink: 0, fontSize: 14, lineHeight: 1, cursor: "pointer", color: c.favourite ? "#e4c04d" : "#5a5a50" }}
                      >
                        {c.favourite ? "★" : "☆"}
                      </button>
                      <span
                        title={`${c.damage}% damage`}
                        style={{
                          width: 24,
                          flexShrink: 0,
                          textAlign: "right",
                          fontSize: 10,
                          color: c.damage >= 35 ? "#e0584f" : c.damage > 0 ? "#e0a24f" : "#6f7a70"
                        }}
                      >
                        {c.damage}%
                      </span>
                      {transit > 0 ? (
                        <span
                          title={`Shipping to ${c.city}`}
                          style={{
                            width: 46,
                            boxSizing: "border-box",
                            flexShrink: 0,
                            textAlign: "center",
                            border: "1px solid #5a7fa0",
                            borderRadius: 8,
                            background: "#1b2a38",
                            color: "#9fc4e4",
                            fontSize: 10,
                            lineHeight: "11px",
                            padding: "1px 0",
                            whiteSpace: "nowrap"
                          }}
                        >
                          <span style={{ display: "block", fontSize: 8, color: "#7fa2c2" }}>{`›${short(c.city)}`}</span>
                          {clock(transit)}
                        </span>
                      ) : (
                        <span
                          title={`Now in ${c.city}`}
                          style={{ width: 46, flexShrink: 0, textAlign: "center", fontSize: 10, whiteSpace: "nowrap", color: c.city === here ? "#8fcf8f" : "#c9bfa6" }}
                        >
                          {short(c.city)}
                        </span>
                      )}
                      <HeatBars heat={c.heat} />
                    </label>
                    {notes.length > 0 && (
                      <div style={{ padding: "0 6px 3px 27px", fontSize: 10, lineHeight: 1.35, color: "#b7ad93" }}>
                        {notes.map((n, i) => (
                          <span key={i}>
                            {i > 0 ? " · " : ""}
                            {n}
                          </span>
                        ))}
                      </div>
                    )}
                    {on && (
                      <div style={{ padding: "0 6px 4px 27px", fontSize: 10, color: "#8f8873" }}>
                        {c.name} · Stolen in <strong style={{ color: "#f1e8d3" }}>{c.originCity}</strong>, now in{" "}
                        <strong style={{ color: transit > 0 ? "#9fc4e4" : c.city === here ? "#8fcf8f" : "#f1e8d3" }}>{c.city}</strong> · {c.speed} mph · Boot{" "}
                        {c.equipped || c.loaded > 0 ? `${c.loaded}/${c.boot}` : c.boot} · Sells £{c.sell.toLocaleString("en-GB")}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      <div style={{ marginTop: 6, textAlign: "right", fontSize: 11, color: "#b7ad93" }}>
        {cars.length}
        {maxCars > 0 ? `/${maxCars}` : ""} cars held · Garage {garagedCount}/{garageSlots}
      </div>
    </div>
  );
}
