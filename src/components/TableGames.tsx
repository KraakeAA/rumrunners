"use client";

import RouletteGame from "@/components/RouletteGame";
import PokerGame from "@/components/PokerGame";
import BlackjackTable from "@/components/BlackjackTable";
import CasinoInfoBox from "@/components/CasinoInfoBox";
import FeltPicker, { useFelt } from "@/components/FeltPicker";

type Props = {
  game: "Blackjack" | "Roulette" | "Poker";
  cash: number;
  onCash: (cash: number) => void;
  ownerName?: string | null;
  ownerCrewColor?: string | null;
  wealth?: string | null;
  maxBet?: number;
  onPlayed?: (info: { takeover: boolean; previousOwner: string | null; payout: number; win?: number }) => void;
};

type Played = { takeover?: boolean; previousOwner?: string | null; payout?: number; fullPayout?: number; money?: number };

// Every table game fills the width of the screen: no panel and no title bar.
export default function TableGames({ game, cash, onCash, ownerName, wealth, maxBet, onPlayed }: Props) {
  const limit = maxBet ?? 1_000_000_000_000_000;
  const [bjFelt, setBjFelt] = useFelt("blackjack");
  const [pkFelt, setPkFelt] = useFelt("poker");

  function report(d: Played) {
    if (typeof d.money === "number") onCash(d.money);
    onPlayed?.({ takeover: Boolean(d.takeover), previousOwner: d.previousOwner ?? null, payout: d.payout ?? 0, win: d.fullPayout ?? d.payout ?? 0 });
  }

  return (
    <section style={{ width: "100%" }}>
      {game === "Blackjack" && (
        <div style={{ padding: "0 0 12px" }}>
          <FeltPicker felt={bjFelt} onPick={setBjFelt} />
          <BlackjackTable limit={limit} felt={bjFelt} onCash={onCash} onFinished={report} />
          <CasinoInfoBox game="Blackjack" ownerName={ownerName} limit={limit} wealth={wealth} />
        </div>
      )}

      {game === "Roulette" && <RouletteGame ownerName={ownerName} wealth={wealth} limit={limit} cash={cash} onCash={onCash} onPlayed={onPlayed} />}

      {game === "Poker" && (
        <>
          <FeltPicker felt={pkFelt} onPick={setPkFelt} />
          <PokerGame ownerName={ownerName} wealth={wealth} limit={limit} cash={cash} felt={pkFelt} onCash={onCash} onPlayed={onPlayed} />
        </>
      )}
    </section>
  );
}
