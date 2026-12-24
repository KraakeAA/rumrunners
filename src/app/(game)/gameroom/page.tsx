"use client";

import { useGame } from "@/components/GameContext";
import { GameRoomApp } from "@/components/GameRoomApp";

// The Game Room: games hosted by an admin (the Heist Vault and Russian roulette).
export default function Page() {
  const g = useGame();
  return <GameRoomApp onBack={() => g.go("Forums")} />;
}
