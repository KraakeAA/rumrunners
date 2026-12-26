"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAppFit } from "@/lib/useAppFit";

// App only. The Users Online list as an app screen: the same names in the same colours, in a panel that scrolls,
// with the total in the header and the key along the bottom. Same /api/presence as the website page.

type OnlinePlayer = {
  username: string;
  rank: string;
  rankLevel: number;
  updatedAt: string;
  idle?: boolean;
  isAdmin?: boolean;
  staffRole?: string;
  isNpc?: boolean;
  incognito?: boolean;
  friend?: boolean;
  glow?: boolean;
};

function roleOf(p: OnlinePlayer): "admin" | "mod" | "helper" | "npc" | "user" {
  if (p.isAdmin) return "admin";
  if (p.staffRole === "MODERATOR") return "mod";
  if (p.staffRole === "HELPER") return "helper";
  if (p.isNpc) return "npc";
  return "user";
}
const FRIEND_COLOUR = "#f0903a";
const GLOW_COLOUR = "#ffdd7a";
const GLOW_SHADOW = "0 0 6px rgba(255, 196, 60, 0.85), 0 0 12px rgba(255, 160, 0, 0.5)";
const ROLE_COLOUR = { admin: "#e0584f", mod: "#6fcf6f", helper: "#e4c04d", npc: "#7fb3d5", user: "#f1e8d3" };
const ROLE_TITLE = { admin: "Admin", mod: "Moderator", helper: "Help desk", npc: "NPC", user: "" };

const CSS = `
.uo{display:flex;flex-direction:column;gap:8px;box-sizing:border-box;font-family:Georgia,'Times New Roman',serif;color:#e8e0d4;min-height:0}
.uo *{box-sizing:border-box}
.uo-hd{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:6px 12px 7px;border:1.5px solid #a08340;border-radius:14px;background:linear-gradient(180deg,#34291a,#14110a);box-shadow:0 0 12px rgba(176,144,74,.25);flex:0 0 auto;min-height:44px}
.uo-hd:after{content:"";position:absolute;left:16px;right:16px;bottom:0;height:1px;background:linear-gradient(90deg,transparent,#d9b95f 20%,#f3e0a0 50%,#d9b95f 80%,transparent)}
.uo-hd .t{font-size:16px;letter-spacing:5px;color:#f3e6bd;text-transform:uppercase;text-shadow:0 1px 3px #000;line-height:1.1}
.uo-hd .s{font-size:10px;letter-spacing:1px;color:#b0904a;margin-top:2px}
.uo-hd .b{position:absolute;left:12px;top:50%;transform:translateY(-50%);background:none;border:0;padding:4px 2px;font-size:14px;color:#e4c482;cursor:pointer;font-family:inherit}
.uo-list{flex:1 1 0;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:12px 14px;border:1px solid #2c3a31;border-radius:16px;background:linear-gradient(180deg,#17231c,#0f1813);font-size:15px;line-height:1.75;overflow-wrap:anywhere}
.uo-msg{padding:20px 6px;text-align:center;font-size:13px;color:#b7ad93}
.uo-key{flex:0 0 auto;display:flex;justify-content:center;flex-wrap:wrap;gap:3px 14px;padding:8px 10px;border:1px solid #2c3a31;border-radius:14px;background:#0f1813;font-size:11px}
.uo-note{flex:0 0 auto;text-align:center;font:11px Arial,sans-serif;color:#8a8470}
`;

export default function UsersOnlineApp({ onBack }: { onBack?: () => void }) {
  const { ref, h } = useAppFit();
  const [players, setPlayers] = useState<OnlinePlayer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showNpc, setShowNpc] = useState(false);

  const refreshPlayers = useCallback(async () => {
    try {
      await fetch("/api/presence", { method: "POST", cache: "no-store" });
      const response = await fetch("/api/presence", { cache: "no-store" });
      if (!response.ok) throw new Error("Unable to retrieve online players.");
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
    void refreshPlayers();
    const interval = window.setInterval(() => void refreshPlayers(), 5 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, [refreshPlayers]);

  const idle = players.filter((p) => p.idle).length;

  return (
    <div className="uo" ref={ref} style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
      <style>{CSS}</style>

      <div className="uo-hd">
        {onBack && (
          <button type="button" className="b" onClick={onBack}>
            ‹ Home
          </button>
        )}
        <span className="t">Users Online</span>
        <span className="s">
          Total: {players.length}
          {idle > 0 ? ` (${idle} idle)` : ""}
        </span>
      </div>

      <div className="uo-list">
        {loading ? (
          <div className="uo-msg">Loading players…</div>
        ) : error ? (
          <div className="uo-msg" style={{ color: "#f09a8c" }}>
            {error}
          </div>
        ) : players.length === 0 ? (
          <div className="uo-msg">Nobody is currently online.</div>
        ) : (
          players.map((player, index) => (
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
          ))
        )}
      </div>

      <div className="uo-key">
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

      <div className="uo-note">The list refreshes automatically every 5 minutes.</div>
    </div>
  );
}
