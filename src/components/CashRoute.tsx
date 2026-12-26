"use client";

import BootleggingSection from "@/components/Bootlegging";
import HitlistApp from "@/components/HitlistApp";
import HitlistSection from "@/components/HitlistSection";
import HospitalApp from "@/components/HospitalApp";
import HospitalSection from "@/components/HospitalSection";
import RacketsApp from "@/components/RacketsApp";
import RacketsSection from "@/components/RacketsSection";
import SearchSection from "@/components/SearchSection";
import StoreApp from "@/components/StoreApp";
import StoreSection from "@/components/Store";
import SmuggleSection from "@/components/Smuggling";
import SmugglingApp from "@/components/SmugglingApp";
import CarsPage from "@/components/CarsPage";
import { useGame } from "@/components/GameContext";
import { useIsApp } from "@/lib/useIsApp";

export type CashPage =
  | "Bootlegging"
  | "Cars"
  | "Hitlist"
  | "Hospital"
  | "Rackets"
  | "Search"
  | "Store"
  | "Smuggling";

// A page that only needs to update your cash, for example /hospital.
export default function CashRoute({ page }: { page: CashPage }) {
  const { setMoney, go } = useGame();
  const isApp = useIsApp();
  if (page === "Bootlegging") return <BootleggingSection onCash={setMoney} />;
  if (page === "Cars") return <CarsPage onCash={setMoney} />;
  if (page === "Hitlist") return isApp ? <HitlistApp onCash={setMoney} onBack={() => go("Home")} /> : <HitlistSection onCash={setMoney} />;
  if (page === "Hospital") return isApp ? <HospitalApp onCash={setMoney} /> : <HospitalSection onCash={setMoney} />;
  if (page === "Rackets") return isApp ? <RacketsApp onCash={setMoney} onBack={() => go("Home")} /> : <RacketsSection onCash={setMoney} />;
  if (page === "Search") return <SearchSection onCash={setMoney} />;
  if (page === "Smuggling") return isApp ? <SmugglingApp onCash={setMoney} onBack={() => go("Home")} /> : <SmuggleSection onCash={setMoney} />;
  return isApp ? <StoreApp onCash={setMoney} /> : <StoreSection onCash={setMoney} />;
}
