"use client";

import { Fragment, useCallback, useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import UsersOnlineApp from "@/components/UsersOnlineApp";
import { useGame } from "@/components/GameContext";
import { useIsApp } from "@/lib/useIsApp";

type OnlinePlayer = {
  username: string;
  rank: string;
  rankLevel: number;
  updatedAt: string;
  idle?: boolean; // not on right now, but still on the list
  isAdmin?: boolean;
  staffRole?: string;
  isNpc?: boolean;
  incognito?: boolean;
  friend?: boolean;
  glow?: boolean; // Racket Pass tier 40: the name glows gold
};

// Name colours: admins red, moderators green, help desk operators yellow, everyone else white.
function roleOf(p: OnlinePlayer): "admin" | "mod" | "helper" | "npc" | "user" {
  if (p.isAdmin) return "admin";
  if (p.staffRole === "MODERATOR") return "mod";
  if (p.staffRole === "HELPER") return "helper";
  if (p.isNpc) return "npc";
  return "user";
}
// NPCs are only flagged for admins; the server never sends the flag to anyone else.
const FRIEND_COLOUR = "#f0903a";
// Racket Pass tier 40 (Gold): a gold name with a warm glow. Staff keep their own colour and get no glow,
// so an admin or moderator is never mistaken for anyone else.
const GLOW_COLOUR = "#ffdd7a";
const GLOW_SHADOW = "0 0 6px rgba(255, 196, 60, 0.85), 0 0 12px rgba(255, 160, 0, 0.5)";
const ROLE_COLOUR = { admin: "#e0584f", mod: "#6fcf6f", helper: "#e4c04d", npc: "#7fb3d5", user: "#f1e8d3" };
const ROLE_TITLE = { admin: "Admin", mod: "Moderator", helper: "Help desk", npc: "NPC", user: "" };

// Same slim gold bar as the mailbox and forum.
const bar: CSSProperties = {
  padding: "3px 8px",
  textAlign: "center",
  fontFamily: "Arial, Helvetica, sans-serif",
  fontSize: 13,
  fontWeight: 400,
  color: "#ffffff",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  border: "1px solid #6b5d3a",
  borderBottom: "1px solid #b0904a",
  borderRadius: "9px 9px 0 0",
  textShadow: "0 1px 2px #000"
};
const box: CSSProperties = {
  border: "1px solid #6b5d3a",
  borderTop: 0,
  background: "#1f2a25",
  padding: "8px 10px",
  fontSize: 13,
  lineHeight: 1.5
};

export default function UsersOnlineRoute() {
  const { go } = useGame();
  const isApp = useIsApp();
  return isApp ? <UsersOnlineApp onBack={() => go("Home")} /> : <UsersOnlinePage />;
}

function UsersOnlinePage() {
  const [players, setPlayers] = useState<OnlinePlayer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showNpc, setShowNpc] = useState(false);

  const refreshPlayers = useCallback(async () => {
    try {
      await fetch("/api/presence", {
        method: "POST",
        cache: "no-store",
      });

      const response = await fetch("/api/presence", {
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("Unable to retrieve online players.");
      }

      const data = await response.json();
      setPlayers(data.players ?? []);
      setShowNpc(Boolean(data.showNpc));
      setError("");
    } catch {
      setError("Unable to load the online player list.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshPlayers();

    const interval = window.setInterval(refreshPlayers, 5 * 60 * 1000);

    return () => window.clearInterval(interval);
  }, [refreshPlayers]);
    return (
    <div style={{ fontSize: 13 }}>
      <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
        <div style={bar}>Users Online</div>

        <div style={{ ...box, minHeight: 60 }}>
          {loading ? (
            <p style={{ margin: 0 }}>Loading players...</p>
          ) : error ? (
            <p style={{ margin: 0, color: "#f09a8c" }}>{error}</p>
          ) : players.length === 0 ? (
            <p style={{ margin: 0, textAlign: "center", color: "#b7ad93" }}>
              Nobody is currently online.
            </p>
          ) : (
            <div style={{ overflowWrap: "anywhere" }}>
              {players.map((player, index) => (
                <Fragment key={player.username}>
                  {index > 0 && <span style={{ color: "#8a8470" }}> - </span>}
                  <Link
                    href={`/profile/${encodeURIComponent(player.username)}`}
                    title={`${roleOf(player) !== "user" ? ROLE_TITLE[roleOf(player)] : `${player.rank} (${player.rankLevel})`}${player.idle ? " (idle)" : ""}`}
                    style={{
                      opacity: player.idle ? 0.55 : 1,
                      color: player.friend && roleOf(player) === "user" ? FRIEND_COLOUR : player.glow && roleOf(player) === "user" ? GLOW_COLOUR : ROLE_COLOUR[roleOf(player)],
                      fontWeight: (roleOf(player) !== "user" && roleOf(player) !== "npc") || player.friend || (player.glow && roleOf(player) === "user") ? 700 : 400,
                      textShadow: player.glow && roleOf(player) === "user" ? GLOW_SHADOW : undefined,
                      fontStyle: roleOf(player) === "npc" ? "italic" : "normal",
                      textDecoration: "none"
                    }}
                  >
                    {player.username}
                  </Link>
                  {player.incognito && <span style={{ color: "#8a8470", fontSize: 11, fontStyle: "italic" }}> (incognito)</span>}
                </Fragment>
              ))}
            </div>
          )}
        </div>

        <div style={{ ...box, textAlign: "center", padding: "5px 10px" }}>
          <strong>Total:</strong> {players.length}{players.some((p) => p.idle) ? ` (${players.filter((p) => p.idle).length} idle)` : ""}
        </div>

        <div
          style={{
            ...box,
            display: "flex",
            justifyContent: "center",
            flexWrap: "wrap",
            gap: "2px 14px",
            padding: "5px 10px",
            fontSize: 11,
            borderRadius: "0 0 9px 9px"
          }}
        >
          <span style={{ color: "#b7ad93" }}>Key:</span>
          <span style={{ color: ROLE_COLOUR.admin, fontWeight: 700 }}>Admin</span>
          <span style={{ color: ROLE_COLOUR.mod, fontWeight: 700 }}>Moderator</span>
          <span style={{ color: ROLE_COLOUR.helper, fontWeight: 700 }}>Help desk</span>
          <span style={{ color: FRIEND_COLOUR, fontWeight: 700 }}>Friend</span>
          <span style={{ color: GLOW_COLOUR, fontWeight: 700, textShadow: GLOW_SHADOW }}>Racket Pass</span>
          <span style={{ color: ROLE_COLOUR.user }}>Player</span>
          <span style={{ color: ROLE_COLOUR.user, opacity: 0.55 }}>Idle</span>
          {showNpc && <span style={{ color: ROLE_COLOUR.npc, fontStyle: "italic" }}>NPC</span>}
        </div>

        <p style={{ color: "#8a8470", fontSize: 11, textAlign: "center", margin: "8px 0 0" }}>
          The list refreshes automatically every 5 minutes.
        </p>
      </div>
    </div>
  );
}
