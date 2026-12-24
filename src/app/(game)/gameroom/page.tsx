"use client";

import { useGame } from "@/components/GameContext";
import { RussianRouletteApp } from "@/components/RussianRouletteApp";

// The Game Room: Russian roulette hosted by an admin.
export default function Page() {
  const g = useGame();
  return <RussianRouletteApp onBack={() => g.go("Forums")} />;
}
