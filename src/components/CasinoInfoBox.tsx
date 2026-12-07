"use client";

import { InfoButton, type InfoGame } from "@/components/CasinoInfo";

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;

// The small box under every casino game: who owns it, the max bet, how rich it is, and the rules button.
export default function CasinoInfoBox({
  game,
  ownerName,
  limit,
  wealth,
  showMax = true
}: {
  game: InfoGame;
  ownerName?: string | null;
  limit: number;
  wealth?: string | null;
  showMax?: boolean;
}) {
  return (
    <div
      style={{
        position: "relative",
        margin: "28px auto 0",
        width: "68%",
        maxWidth: 240,
        boxSizing: "border-box",
        padding: "6px 10px",
        borderRadius: 8,
        background: "#2a2926",
        border: "1px solid #3d3a35",
        fontSize: 12,
        lineHeight: 1.5,
        color: "#e8e0d4",
        textAlign: "left"
      }}
    >
      <InfoButton game={game} />
      <div>
        <b>Owner:</b>{" "}
        {ownerName ? (
          <a href={`/profile/${encodeURIComponent(ownerName)}`} style={{ color: "#f7efdb", textDecoration: "underline" }}>
            {ownerName}
          </a>
        ) : (
          "Rumrunners"
        )}
      </div>
      {showMax ? (
        <div>
          <b>Max:</b> {limit >= 1_000_000_000_000_000 ? "No limit" : gbp(limit)}
        </div>
      ) : null}
      {wealth ? (
        <div>
          <b>Wealth:</b> {wealth}
        </div>
      ) : null}
    </div>
  );
}
