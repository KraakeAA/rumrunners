"use client";

import { useEffect, useState } from "react";
import { useAppFit } from "@/lib/useAppFit";
import { useIsApp } from "@/lib/useIsApp";
import { RussianRouletteApp } from "@/components/RussianRouletteApp";
import { HeistVaultApp } from "@/components/HeistVaultApp";
import { readGameUrl, setGameUrl } from "@/lib/gameurl";

// The Game Room: pick a game. Each game has its own list of events hosted by admins.

const CSS = `
.gm{position:relative;display:flex;flex-direction:column;gap:10px;box-sizing:border-box;overflow:hidden;font-family:Georgia,"Times New Roman",serif;color:#f1e8d3;max-width:520px;margin:0 auto;width:100%;transition:opacity .15s ease-out}
.gm button{font-family:inherit;-webkit-tap-highlight-color:transparent}
.gm-hd{position:relative;display:flex;align-items:center;justify-content:center;height:38px;flex:0 0 auto}
.gm-hd:after{content:"";position:absolute;left:0;right:0;bottom:0;height:1px;background:linear-gradient(90deg,transparent,#8a7038 25%,#c9a959 50%,#8a7038 75%,transparent)}
.gm-hd .t{font-size:14px;letter-spacing:3px;color:#e9dcb4;text-transform:uppercase}
.gm-hd .b{position:absolute;left:2px;top:50%;transform:translateY(-50%);background:none;border:0;padding:6px 2px;font-size:14px;color:#c9a959;cursor:pointer}
.gm-sc{flex:1 1 0px;height:0;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:12px;padding-bottom:6px}
.gm.web{height:auto !important;overflow:visible}.gm.web .gm-sc{flex:none;height:auto;overflow:visible}
.gm-card{border:1.5px solid #a08340;border-radius:18px;background:radial-gradient(ellipse at 100% 0,rgba(176,144,74,.2),transparent 60%),#0c130f;padding:16px;text-align:left;color:inherit;width:100%;display:block;box-sizing:border-box;flex:0 0 auto}
.gm-card .ic{font-size:30px;display:block}
.gm-card .ti{font-size:22px;color:#f3e6bd;margin:8px 0 3px}
.gm-card .sub{font:12.5px Arial;color:#9a9580;line-height:1.5}
.gm-how{display:block;width:100%;box-sizing:border-box;margin-top:8px;padding:9px;border-radius:12px;border:1px solid rgba(176,144,74,.5);background:none;color:#d9c07a;font:12.5px Arial;text-align:center;cursor:pointer}
.gm-rules{margin-top:8px;border-top:1px solid rgba(255,255,255,.08);padding-top:8px;font:12.5px Arial;color:#b9b39c;line-height:1.5;overflow-wrap:anywhere}
.gm-rules b{display:block;font:700 10px Arial;letter-spacing:1.6px;color:#c9a959;text-transform:uppercase;margin:8px 0 2px}
.gm-rules b:first-child{margin-top:0}
.gm-card .go{display:block;margin-top:12px;padding:12px;border-radius:12px;background:linear-gradient(180deg,#cfae5c,#a98a3e);color:#1a1405;font:700 12px Arial;letter-spacing:1.6px;text-transform:uppercase;text-align:center}
`;

export function GameRoomApp({ onBack }: { onBack: () => void }) {
  const isApp = useIsApp();
  const { ref, h } = useAppFit();
  const [game, setGame] = useState<"" | "roulette" | "heist">("");
  const [how, setHow] = useState<"" | "roulette" | "heist">("");
  // A refresh or a shared link comes back to the same game (see src/lib/gameurl.ts).
  const [startId, setStartId] = useState("");
  useEffect(() => {
    const r = readGameUrl();
    if (r.game) {
      setStartId(r.id);
      setGame(r.game);
    }
  }, []);
  const enter = (g: "roulette" | "heist") => {
    setStartId("");
    setGameUrl(g);
    setGame(g);
  };
  const leave = () => {
    setGameUrl("");
    setGame("");
  };

  if (game === "roulette") return <RussianRouletteApp onBack={leave} initialId={startId} />;
  if (game === "heist") return <HeistVaultApp onBack={leave} initialId={startId} />;

  return (
    <div ref={ref} className={isApp ? "gm" : "gm web"} style={{ height: isApp ? h ?? undefined : 700, opacity: isApp ? (h ? 1 : 0) : 1 }}>
      <style>{CSS}</style>
      <div className="gm-hd">
        <button type="button" className="b" onClick={onBack}>
          ‹ Back
        </button>
        <span className="t">Game Room</span>
      </div>
      <div className="gm-sc">
        <div className="gm-card">
          <span className="ic">🔐</span>
          <div className="ti">The Heist Vault</div>
          <div className="sub">Nine safes. Everyone picks one in secret. Pick one nobody else picks, or the police catch you. Clear every round and share the vault.</div>
          <button type="button" className="go" style={{ width: "100%", border: 0, cursor: "pointer" }} onClick={() => enter("heist")}>
            Enter
          </button>
          <button type="button" className="gm-how" onClick={() => setHow(how === "heist" ? "" : "heist")}>
            {how === "heist" ? "Hide the rules" : "How to play"}
          </button>
          {how === "heist" ? (
            <div className="gm-rules">
              <b>Joining</b>
              An admin hosts the game and the host starts it. Seats are free. You need to be Thug rank or above, alive, and in only one game at a time. Hosts can&apos;t play.
              <b>Each round</b>
              Everyone secretly picks one of nine safes and locks it in. You have 30 seconds (45 in round 1). Once you lock in, you can&apos;t change it. Nobody sees your pick until the round is worked out.
              <b>Caught</b>
              If two or more players pick the same safe, the police catch all of them and they&apos;re out. Anyone who doesn&apos;t lock in before the time runs out is caught too. Nobody dies.
              <b>Winning</b>
              The game ends when one player is left clean, or after the last round. Whoever is left shares the prize. If everyone is caught, the round is played again. After three replays in a row, nobody wins.
              <b>Prize</b>
              Cash and bullets are split evenly. Gold and items are split in whole pieces, and any odd ones go to winners picked by chance. The prize is paid straight to you and you get a letter.
            </div>
          ) : null}
        </div>
        <div className="gm-card">
          <span className="ic">🎲</span>
          <div className="ti">Russian Roulette</div>
          <div className="sub">Up to six players, one gun, one pull a minute. Whoever is hit dies for real. The last one alive wins the prize.</div>
          <button type="button" className="go" style={{ width: "100%", border: 0, cursor: "pointer" }} onClick={() => enter("roulette")}>
            Enter
          </button>
          <button type="button" className="gm-how" onClick={() => setHow(how === "roulette" ? "" : "roulette")}>
            {how === "roulette" ? "Hide the rules" : "How to play"}
          </button>
          {how === "roulette" ? (
            <div className="gm-rules">
              <b>Joining</b>
              An admin hosts the game and the host starts it. Seats are free. You need to be Thug rank or above, alive, and in only one game at a time. Hosts can&apos;t play.
              <b>Each round</b>
              The gun has one bullet and nobody can see where it is. There are as many chambers as there are players left. One player pulls the trigger each minute, in turn.
              <b>Death is real</b>
              Whoever is hit dies on their account, the same as being shot. Every round ends with exactly one death, until one player is left.
              <b>Winning</b>
              The last player alive wins the prize, paid straight to them.
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
