"use client";

import { CashIcon } from "@/components/CurrencyIcons";
import { useAppFit } from "@/lib/useAppFit";

// App only. The screen for a casino nobody owns: a locked door, the price and one Buy button. It does not show the
// player's cash; the button just greys out when they cannot afford it. A message (for example after dropping the
// casino) only shows when there is one.

const CSS = `
.cb{display:flex;flex-direction:column;gap:8px;box-sizing:border-box;font-family:Georgia,'Times New Roman',serif;color:#e8e0d4;min-height:0}
.cb *{box-sizing:border-box}
.cb-hd{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:6px 12px 7px;border:1.5px solid #a08340;border-radius:14px;background:linear-gradient(180deg,#34291a,#14110a);box-shadow:0 0 12px rgba(176,144,74,.25);flex:0 0 auto;min-height:44px}
.cb-hd:after{content:"";position:absolute;left:16px;right:16px;bottom:0;height:1px;background:linear-gradient(90deg,transparent,#d9b95f 20%,#f3e0a0 50%,#d9b95f 80%,transparent)}
.cb-hd .t{font-size:16px;letter-spacing:5px;color:#f3e6bd;text-transform:uppercase;text-shadow:0 1px 3px #000;line-height:1.1}
.cb-hd .s{font-size:10px;letter-spacing:1px;color:#b0904a;margin-top:2px}
.cb-door{flex:1 1 0;min-height:0;position:relative;border:1.5px solid #a08340;border-radius:22px;overflow:hidden;background:radial-gradient(90% 55% at 50% 30%,#3a2d10 0%,#14110a 60%,#0a0e0b 100%);display:flex;flex-direction:column;align-items:center;padding:16px 18px 14px;text-align:center}
.cb-door:before{content:"";position:absolute;inset:0;background:repeating-linear-gradient(90deg,rgba(228,192,77,.05) 0 1px,transparent 1px 26px);pointer-events:none}
.cb-door>*{position:relative}
.cb-ring{flex:0 0 auto;width:120px;height:120px;border-radius:50%;border:2px solid #6b5a30;background:radial-gradient(circle at 50% 35%,#2a2110,#0c100d);display:flex;align-items:center;justify-content:center;box-shadow:0 0 40px rgba(228,192,77,.18),inset 0 0 20px rgba(0,0,0,.7)}
.cb-stamp{flex:0 0 auto;margin-top:-14px;font:700 12px Arial,sans-serif;letter-spacing:5px;color:#ff7a6e;border:2px solid #e0584f;border-radius:8px;padding:4px 16px;background:#1a0d0b;transform:rotate(-4deg)}
.cb-pr{flex:0 0 auto;margin-top:12px;font:400 11px Georgia,serif;letter-spacing:2px;color:#b0904a;text-transform:uppercase}
.cb-pr2{flex:0 0 auto;display:flex;align-items:center;gap:10px;margin-top:4px;font-size:32px;color:#ffe08a;text-shadow:0 0 16px rgba(228,192,77,.35)}
.cb-perks{flex:0 0 auto;margin-top:12px;width:100%;display:grid;gap:7px}
.cb-perks div{display:flex;align-items:center;gap:10px;padding:9px 12px;border:1px solid #2c3a31;border-radius:13px;background:rgba(11,17,13,.8);font-size:12.5px;color:#d4cab2;text-align:left}
.cb-perks s{text-decoration:none;color:#e4c04d;font-size:15px}
.cb-msg{flex:0 0 auto;margin-top:10px;font-size:12px;color:#ddc18d;line-height:1.4}
.cb-buy{margin-top:auto;flex:0 0 auto;width:100%;padding:15px;border-radius:16px;border:1.5px solid #f3d37a;background:linear-gradient(180deg,#f0d17a,#c9a24a 48%,#8f6f2c 52%,#6f5624);color:#1a1405;font:700 17px Georgia,serif;letter-spacing:1px;box-shadow:0 5px 0 #3d2f0f,0 8px 18px rgba(0,0,0,.5);cursor:pointer}
.cb-buy:active{transform:translateY(3px);box-shadow:0 2px 0 #3d2f0f}
.cb-buy:disabled{opacity:.5;cursor:default;filter:grayscale(.4)}
`;

export default function CasinoBuyApp({
  label,
  city,
  priceText,
  price,
  cash,
  busy,
  msg,
  onBuy
}: {
  label: string;
  city: string;
  priceText: string;
  price: number;
  cash: number;
  busy: boolean;
  msg: string;
  onBuy: () => void;
}) {
  const { ref, h } = useAppFit();
  const broke = cash < price;
  return (
    <div className="cb" ref={ref} style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
      <style>{CSS}</style>
      <div className="cb-hd">
        <span className="t">{label}</span>
        <span className="s">{city}</span>
      </div>
      <div className="cb-door">
        <div className="cb-ring">
          <svg width="66" height="76" viewBox="0 0 74 84" aria-hidden="true">
            <defs>
              <linearGradient id="cbLock" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#f3d37a" />
                <stop offset="1" stopColor="#8f6f2c" />
              </linearGradient>
            </defs>
            <path d="M17 38V26a20 20 0 0 1 40 0v12" fill="none" stroke="#c9a24a" strokeWidth="7" strokeLinecap="round" />
            <rect x="6" y="36" width="62" height="44" rx="9" fill="url(#cbLock)" stroke="#ffe39a" strokeWidth="1.5" />
            <circle cx="37" cy="54" r="6" fill="#1a1405" />
            <rect x="34.5" y="56" width="5" height="13" rx="2" fill="#1a1405" />
          </svg>
        </div>
        <div className="cb-stamp">SHUT</div>
        <div className="cb-pr">Price</div>
        <div className="cb-pr2">
          <CashIcon width={32} />
          {priceText}
        </div>
        <div className="cb-perks">
          <div>
            <s>♛</s>Buy it to open it and run it yourself
          </div>
          <div>
            <s>↺</s>Drop it any time to put it back on sale
          </div>
        </div>
        {msg && <div className="cb-msg">{msg}</div>}
        <button type="button" className="cb-buy" disabled={busy || broke} onClick={onBuy}>
          {broke ? "Not enough cash" : "Buy this casino"}
        </button>
      </div>
    </div>
  );
}
