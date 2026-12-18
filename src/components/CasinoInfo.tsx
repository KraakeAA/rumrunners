"use client";

import { useState, type ReactNode } from "react";

export type InfoGame = "Keno" | "Slots" | "Roulette" | "Blackjack" | "Poker" | "Racetrack";

const OWNED =
  "This casino is player-owned. Any money won or lost comes from or is added to the owner's chip supply. If the owner is unable to pay out a winning, the casino will be transferred to you and you will now own the casino.";

const RULES: Record<InfoGame, { title: string; intro: string[]; lines?: string[] }> = {
  Keno: {
    title: "Keno",
    intro: [
      "To play, select 10 numbers from a chart of 80. The game will draw 20 random numbers. The more numbers you match the more you win. You must match at least 5 numbers to win."
    ],
    lines: [
      "Matching 5 numbers (about 1 in 14) will pay out your bet x 5",
      "Matching 6 numbers (about 1 in 62) will pay out your bet x 24",
      "Matching 7 numbers (about 1 in 1,240) will pay out your bet x 142",
      "Matching 8 numbers (about 1 in 14,800) will pay out your bet x 1,000",
      "Matching 9 numbers (about 1 in 327,000) will pay out your bet x 4,500",
      "Matching 10 numbers (about 1 in 17,800,000) will pay out your bet x 10,000"
    ]
  },
  Slots: {
    title: "Slot Machines",
    intro: ["Place your bet and pull the lever. Three reels spin and your winnings depend on what lines up.", "Bet £100,000 or more for the full jackpot chance. A smaller bet has a smaller chance, in proportion to its size."],
    lines: [
      "Land the 777 symbol on all three reels to win the Maximum jackpot. The whole pot is yours. It grows with every Slots bet and starts at £250,000",
      "Three single 7s will pay out your bet x 500",
      "BAR BAR BAR will pay out your bet x 100",
      "Three oranges will pay out your bet x 50",
      "Three cherries will pay out your bet x 20",
      "Land the 77 symbol on all three reels to win the Mini jackpot. The whole pot is yours. It grows with every Slots bet and starts at £25,000",
      "A 7 on the first reel will pay out your bet x 5",
      "Two cherries, anywhere, will pay out your bet x 2"
    ]
  },
  Roulette: {
    title: "Roulette",
    intro: [
      "Pick a chip, tap the table to place it, then tap the wheel to spin. You can place chips on as many spots as you like, up to 25 chips on one spot."
    ],
    lines: [
      "A single number pays out your bet x 36",
      "A dozen (1st, 2nd or 3rd 12) pays out your bet x 3",
      "A column (2 to 1) pays out your bet x 3",
      "Red, Black, Odd, Even, 1-18 and 19-36 pay out your bet x 2",
      "Zero is green. It only wins if you bet on zero."
    ]
  },
  Blackjack: {
    title: "Blackjack",
    intro: ["Get closer to 21 than the dealer without going over. Hit to take a card, stand to keep your hand. The dealer stands on all 17s. Double down for one more card on a doubled bet, or split a pair into two hands (once). You can double on each hand after a split (not on split aces). If the dealer shows an ace you can take insurance for half your bet."],
    lines: ["Blackjack will pay out your bet x 2.5", "A winning hand will pay out your bet x 2", "A push returns your bet", "Insurance is offered when the dealer shows an Ace. It costs half your bet, on top of your bet, and pays 2 to 1 if the dealer has blackjack. You need enough cash to cover it", "A 21 after a split is not a blackjack"]
  },
  Racetrack: {
    title: "Racetrack",
    intro: [
      "Pick the colour you think will win the race and place your bet. One colour wins every race. If it is yours you are paid, and the longer the odds the more you win. You are paid your bet times the number shown, and that already includes your bet back."
    ],
    lines: [
      "Yellow is 2:1 and pays out your bet x 2",
      "Orange is 3:1 and pays out your bet x 3",
      "Blue is 4:1 and pays out your bet x 4",
      "Cyan is 5:1 and pays out your bet x 5",
      "White is 6:1 and pays out your bet x 6",
      "Red is 7:1 and pays out your bet x 7",
      "Black is 8:1 and pays out your bet x 8",
      "Pink is 9:1 and pays out your bet x 9",
      "Purple is 10:1 and pays out your bet x 10",
      "Green is 11:1 and pays out your bet x 11"
    ]
  },
  Poker: {
    title: "Jacks or Better",
    intro: [
      "Jacks or Better. Place your bet and you are dealt five cards. Tap the cards you want to keep, then draw: the others are replaced once. You are paid for the hand you finish with."
    ],
    lines: [
      "Royal Flush pays out your bet x 800",
      "Straight Flush pays out your bet x 50",
      "Four of a Kind pays out your bet x 25",
      "Full House pays out your bet x 9",
      "Flush pays out your bet x 6",
      "Straight pays out your bet x 4",
      "Three of a Kind pays out your bet x 3",
      "Two Pair pays out your bet x 2",
      "Jacks or Better (a pair of jacks or higher) returns your bet x 1"
    ]
  }
};

export function InfoButton({ game, bare, className }: { game: InfoGame; bare?: boolean; className?: string }) {
  const [open, setOpen] = useState(false);
  const r = RULES[game];

  return (
    <>
      <button
        type="button"
        aria-label={`How ${r.title} works`}
        onClick={() => setOpen(true)}
        className={className}
        style={bare ? undefined : {
          position: "absolute",
          right: 8,
          top: "50%",
          transform: "translateY(-50%)",
          width: 30,
          height: 30,
          padding: 0,
          border: 0,
          background: "transparent",
          color: "#f4dfb7",
          fontSize: 20,
          lineHeight: "30px",
          cursor: "pointer",
          textShadow: "0 1px 2px #000"
        }}
      >
        {bare ? "i" : "ⓘ"}
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${r.title} rules`}
          onClick={() => setOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 14,
            background: "rgba(0,0,0,0.78)",
            textAlign: "left"
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 420,
              maxHeight: "86vh",
              overflowY: "auto",
              boxSizing: "border-box",
              padding: "18px 18px 16px",
              background: "#1c1816",
              border: "2px solid #c69a48",
              borderRadius: 8,
              color: "#f1e8d3",
              fontFamily: "system-ui, sans-serif"
            }}
          >
            <h3 style={{ margin: "0 0 14px", fontSize: 22, color: "#ffffff" }}>{r.title}</h3>
            <p style={{ margin: "0 0 12px", fontSize: 15, lineHeight: 1.5 }}>{OWNED}</p>
            {r.intro.map((t) => (
              <p key={t} style={{ margin: "0 0 12px", fontSize: 15, lineHeight: 1.5 }}>
                {t}
              </p>
            ))}
            {r.lines && (
              <>
                <div style={{ margin: "4px 0 6px", fontSize: 16, fontWeight: 700, color: "#ffffff" }}>Payouts:</div>
                {r.lines.map((t) => (
                  <div key={t} style={{ fontSize: 14, lineHeight: 1.6, color: "#cfc6b0" }}>
                    {t}
                  </div>
                ))}
              </>
            )}
            <div style={{ textAlign: "right", marginTop: 16 }}>
              <button
                type="button"
                onClick={() => setOpen(false)}
                style={{
                  minWidth: 96,
                  padding: "8px 18px",
                  border: "1px solid #c69a48",
                  borderRadius: 999,
                  background: "#f1e8d3",
                  color: "#1c1816",
                  fontSize: 16,
                  cursor: "pointer"
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// The owner's name under a casino's title, plain on the green. The name links to their
// profile. A small square in their crew's colour shows only if they are in a crew.
export function OwnerBar({
  ownerName,
  crewColor,
  wealth
}: {
  ownerName?: string | null;
  crewColor?: string | null;
  wealth?: string | null;
}) {
  let name: ReactNode = <span style={{ color: "#f7efdb" }}>Rumrunners</span>;
  if (ownerName) {
    name = (
      <a href={`/profile/${encodeURIComponent(ownerName)}`} style={{ color: "#f7efdb", textDecoration: "underline" }}>
        {ownerName}
      </a>
    );
  }
  return (
    <div
      style={{
        margin: "3px 0 0",
        padding: "2px 8px",
        boxSizing: "border-box",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        fontSize: 11,
        lineHeight: 1.3
      }}
    >
      {ownerName && crewColor ? (
        <span aria-hidden="true" style={{ width: 9, height: 9, flexShrink: 0, background: crewColor }} />
      ) : null}
      {name}
      {wealth ? (
        <span style={{ color: "#b7ad93" }}>
          · Casino wealth: <span style={{ color: "#e8dcc0" }}>{wealth}</span>
        </span>
      ) : null}
    </div>
  );
}
