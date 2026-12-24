"use client";

import { useState } from "react";
import { useAppFit } from "@/lib/useAppFit";
import { useIsApp } from "@/lib/useIsApp";
import { RussianRouletteApp } from "@/components/RussianRouletteApp";
import { HeistVaultApp } from "@/components/HeistVaultApp";

// The Game Room: pick a game. Each game has its own list of events hosted by admins.

const CSS = `
.gm{position:relative;display:flex;flex-direction:column;gap:10px;box-sizing:border-box;overflow:hidden;font-family:Georgia,"Times New Roman",serif;color:#f1e8d3;max-width:520px;margin:0 auto;width:100%;transition:opacity .15s ease-out}
.gm button{font-family:inherit;-webkit-tap-highlight-color:transparent}
.gm-hd{position:relative;display:flex;align-items:center;justify-content:center;height:38px;flex:0 0 auto}
.gm-hd:after{content:"";position:absolute;left:0;right:0;bottom:0;height:1px;background:linear-gradient(90deg,transparent,#8a7038 25%,#c9a959 50%,#8a7038 75%,transparent)}
.gm-hd .t{font-size:14px;letter-spacing:3px;color:#e9dcb4;text-transform:uppercase}
.gm-hd .b{position:absolute;left:2px;top:50%;transform:translateY(-50%);background:none;border:0;padding:6px 2px;font-size:14px;color:#c9a959;cursor:pointer}
.gm-sc{flex:1 1 0px;height:0;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:12px;padding-bottom:6px}
.gm-card{border:1.5px solid #a08340;border-radius:18px;background:radial-gradient(ellipse at 100% 0,rgba(176,144,74,.2),transparent 60%),#0c130f;padding:16px;cursor:pointer;text-align:left;color:inherit;width:100%;display:block;box-sizing:border-box;flex:0 0 auto}
.gm-card .ic{font-size:30px;display:block}
.gm-card .ti{font-size:22px;color:#f3e6bd;margin:8px 0 3px}
.gm-card .sub{font:12.5px Arial;color:#9a9580;line-height:1.5}
.gm-card .go{display:block;margin-top:12px;padding:12px;border-radius:12px;background:linear-gradient(180deg,#cfae5c,#a98a3e);color:#1a1405;font:700 12px Arial;letter-spacing:1.6px;text-transform:uppercase;text-align:center}
`;

export function GameRoomApp({ onBack }: { onBack: () => void }) {
  const isApp = useIsApp();
  const { ref, h } = useAppFit();
  const [game, setGame] = useState<"" | "roulette" | "heist">("");

  if (game === "roulette") return <RussianRouletteApp onBack={() => setGame("")} />;
  if (game === "heist") return <HeistVaultApp onBack={() => setGame("")} />;

  return (
    <div ref={ref} className="gm" style={{ height: isApp ? h ?? undefined : 700, opacity: isApp ? (h ? 1 : 0) : 1 }}>
      <style>{CSS}</style>
      <div className="gm-hd">
        <button type="button" className="b" onClick={onBack}>
          ‹ Back
        </button>
        <span className="t">Game Room</span>
      </div>
      <div className="gm-sc">
        <button type="button" className="gm-card" onClick={() => setGame("heist")}>
          <span className="ic">🔐</span>
          <div className="ti">The Heist Vault</div>
          <div className="sub">Nine safes. Everyone picks one in secret. Pick one nobody else picks, or the police catch you. Clear every round and share the vault.</div>
          <span className="go">Enter</span>
        </button>
        <button type="button" className="gm-card" onClick={() => setGame("roulette")}>
          <span className="ic">🎲</span>
          <div className="ti">Russian Roulette</div>
          <div className="sub">Six players, one gun, one pull a minute. Whoever is hit dies for real. The last one alive wins the prize.</div>
          <span className="go">Enter</span>
        </button>
      </div>
    </div>
  );
}
