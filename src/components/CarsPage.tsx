"use client";

import { useEffect, useState, type CSSProperties } from "react";
import CarsPanel from "@/components/CarsPanel";
import GaragePanel from "@/components/GaragePanel";
import CarsApp from "@/components/CarsApp";
import { useIsApp } from "@/lib/useIsApp";

type Counts = { out: number; garaged: number; slots: number; max: number };

// The Cars page: your cars on the street, and the garage where they are kept safe.
// In the app it is the showroom screen in CarsApp.tsx; the website keeps this page.
export default function CarsPage({ onCash }: { onCash?: (cash: number) => void }) {
  const isApp = useIsApp();
  return isApp ? <CarsApp onCash={onCash} /> : <WebCars onCash={onCash} />;
}

function WebCars({ onCash }: { onCash?: (cash: number) => void }) {
  const [tab, setTab] = useState<"cars" | "garage">("cars");
  const [counts, setCounts] = useState<Counts>({ out: 0, garaged: 0, slots: 0, max: 0 });

  // The first look at the numbers, so both tabs show their count before either is opened.
  useEffect(() => {
    let alive = true;
    fetch("/api/garage", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!alive || !d || !Array.isArray(d.cars)) return;
        const garaged = d.cars.filter((c: { garaged?: boolean }) => c.garaged).length;
        setCounts({ out: d.cars.length - garaged, garaged, slots: Number(d.garageSlots) || 0, max: Number(d.maxCars) || 0 });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const tabStyle = (on: boolean): CSSProperties => ({
    flex: 1,
    height: 28,
    borderRadius: 999,
    border: on ? "1px solid #e4c04d" : "1px solid #3d4a41",
    background: on ? "linear-gradient(180deg, #8a7038, #4d3d1c)" : "#1a221e",
    color: on ? "#f7efdb" : "#a89f86",
    fontFamily: "Georgia, serif",
    fontSize: 12,
    cursor: "pointer"
  });

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0, color: "#f1e8d3" }}>
      <div
        style={{
          // The banner picture sits inside the title bar and changes with the tab. If the file is missing, the gold bar shows instead.
          height: 104,
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "center",
          padding: "0 8px 4px",
          textAlign: "center",
          fontFamily: "Georgia, serif",
          fontWeight: 400,
          fontSize: 15,
          letterSpacing: 1,
          textShadow: "0 1px 3px #000, 0 0 8px #000",
          color: "#f7efdb",
          background:
            `linear-gradient(180deg, rgba(0,0,0,0), rgba(0,0,0,0.6)), url(/images/banners/${tab === "garage" ? "garage" : "cars"}.webp) center 60% / cover no-repeat, linear-gradient(180deg, #8a7038, #4d3d1c)`,
          borderRadius: "10px 10px 0 0",
          border: "1px solid #b0904a",
          borderBottom: "none"
        }}
      >
        {tab === "garage" ? "Garage" : "Cars"}
      </div>
      <div
        style={{
          padding: 8,
          borderRadius: "0 0 10px 10px",
          border: "1px solid #3d4a41",
          borderTop: "none",
          background: "linear-gradient(180deg, #1d2823, #151d19)",
          boxShadow: "0 2px 6px rgba(0,0,0,0.45)",
          fontSize: 12
        }}
      >
        <div style={{ display: "flex", gap: 6 }}>
          <button type="button" style={tabStyle(tab === "cars")} onClick={() => setTab("cars")}>
            Cars {counts.out}
            {counts.max > 0 ? `/${counts.max}` : ""}
          </button>
          <button type="button" style={tabStyle(tab === "garage")} onClick={() => setTab("garage")}>
            Garage {counts.garaged}/{counts.slots}
          </button>
        </div>
        {tab === "cars" ? <CarsPanel page onCash={onCash} onCounts={setCounts} /> : <GaragePanel page onCounts={setCounts} />}
      </div>
    </div>
  );
}
