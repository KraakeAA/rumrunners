"use client";

import PlinkoGame from "@/components/PlinkoGame";
import { useGame } from "@/components/GameContext";
import { PLINKO_MAX_BET } from "@/lib/venues";

// Plinko is run by Rumrunners itself, so it has no owner and no buy screen.
export default function Page() {
  const { money, setMoney } = useGame();
  return <PlinkoGame cash={money} onCash={setMoney} maxBet={PLINKO_MAX_BET} />;
}
