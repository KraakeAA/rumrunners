"use client";

import SafeHouse from "@/components/SafeHouse";
import SafeHouseApp from "@/components/SafeHouseApp";
import { useGame } from "@/components/GameContext";
import { useIsApp } from "@/lib/useIsApp";

// The Safe House page: the app screen inside the app, the website page everywhere else.
export default function SafeHouseRoute() {
  const { go, refresh } = useGame();
  const isApp = useIsApp();
  return isApp ? <SafeHouseApp onBack={() => go("Home")} onChanged={refresh} /> : <SafeHouse />;
}
