"use client";

import BrothelApp from "@/components/BrothelApp";
import BrothelSection from "@/components/BrothelSection";
import { useGame } from "@/components/GameContext";
import { useIsApp } from "@/lib/useIsApp";

// The Brothel page: the app screen inside the app, the website page everywhere else.
export default function BrothelRoute() {
  const { go } = useGame();
  const isApp = useIsApp();
  return isApp ? <BrothelApp onBack={() => go("Home")} /> : <BrothelSection />;
}
