"use client";

import SportsbookApp from "@/components/SportsbookApp";
import SportsbookGame from "@/components/SportsbookGame";
import { useGame } from "@/components/GameContext";
import { useIsApp } from "@/lib/useIsApp";

// The Sportsbook page: the app screen inside the app, the website page everywhere else.
export default function SportsbookRoute() {
  const { go } = useGame();
  const isApp = useIsApp();
  return isApp ? <SportsbookApp onBack={() => go("Home")} /> : <SportsbookGame />;
}
