"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import KenoGame from "@/components/KenoGame";
import { GameImage } from "@/components/GameImage";
import RaceApp from "@/components/RaceApp";
import RaceGame from "@/components/RaceGame";
import TableGames from "@/components/TableGames";
import SlotsMachine from "@/components/SlotsMachine";
import { betText, FACTORY, isHouseOnly, PLINKO_MAX_BET, SLOT_MAX_BETS, snapSlotMaxBet, UNLIMITED_BET, type CasinoGameKey, type CasinoView, type FactoryView, type VenueData } from "@/lib/venues";
import { commas } from "@/lib/commas";
import { RaidBannerView, raidClock, useRaid } from "@/components/RaidBanner";
import { useIsApp } from "@/lib/useIsApp";
import { AppCityCard, CityCarousel, type AppTile } from "@/components/CityApp";
import CasinoManageApp from "@/components/CasinoManageApp";
import CasinoBuyApp from "@/components/CasinoBuyApp";
import { FreeChipsBanner, FreeChipsOwnerPanel, useFreeChips } from "@/components/FreeChips";
import PlayingNow from "@/components/PlayingNow";
import { useCasinoHere } from "@/lib/useCasinoHere";

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;

const panel: CSSProperties = {
  background: "#1f2a25",
  border: "1px solid #6b5d3a",
  marginBottom: 8,
  color: "#f1e8d3",
  fontSize: 12,
};
const barStyle: CSSProperties = {
  padding: "6px 8px",
  textAlign: "center",
  fontWeight: 400,
  fontFamily: "Georgia, serif",
  fontSize: 15,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  borderBottom: "1px solid #b0904a",
};
const btn: CSSProperties = {
  padding: "6px 12px",
  border: "1px solid #b0904a",
  borderRadius: 8,
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  color: "#f7efdb",
  fontSize: 13,
  cursor: "pointer",
};
const input: CSSProperties = {
  padding: "6px 8px",
  border: "1px solid #5b4d3a",
  borderRadius: 8,
  background: "#0e1411",
  color: "#f7efdb",
  fontSize: 14,
  width: 130,
  boxSizing: "border-box",
};
const GREEN = "#6fcf6f";
const RED = "#e0584f";

function Bar({ children }: { children: ReactNode }) {
  return <div style={barStyle}>{children}</div>;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        gap: 8,
        padding: "5px 8px",
        borderBottom: "1px solid #6b5d3a",
      }}
    >
      <span style={{ color: "#c9bfa6" }}>{label}</span>
      <span style={{ textAlign: "right" }}>{children}</span>
    </div>
  );
}

const mgmtCellL: CSSProperties = {
  padding: "6px 8px",
  fontSize: 13,
  color: "#f1e8d3",
  background: "rgba(0,0,0,.22)",
  borderBottom: "1px solid rgba(185,163,106,.35)",
  borderRight: "1px solid rgba(185,163,106,.35)",
  display: "flex",
  alignItems: "center",
};
const mgmtCellR: CSSProperties = {
  padding: "6px 8px",
  fontSize: 13,
  color: "#f1e8d3",
  background: "rgba(0,0,0,.12)",
  borderBottom: "1px solid rgba(185,163,106,.35)",
  minWidth: 0,
};

// One row of the casino owner's management table (label on the left, value on the right).
function MRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "42% 1fr" }}>
      <div style={mgmtCellL}>{label}</div>
      <div style={mgmtCellR}>{children}</div>
    </div>
  );
}

function useVenues() {
  const [data, setData] = useState<VenueData | null>(null);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    try {
      const response = await fetch("/api/venues", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) {
        setError(body.error || "Unavailable right now.");
        return;
      }
      setError("");
      setData(body as VenueData);
    } catch {
      setError("Unable to connect. Please try again.");
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  return { data, error, reload };
}

async function post(url: string, payload: Record<string, unknown>) {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = await response.json();
    return { ok: response.ok, body };
  } catch {
    return { ok: false, body: { error: "Unable to connect. Please try again." } };
  }
}

/* ------------------------ Casino takeover intro ------------------------ */

const TAKEOVER_MS = 6500;

// Black screen that fades in with the casino picture and the details, then fades away to leave the game clear.
// Drop art into public/images/casino/takeover-london.webp (also .png / .jpg), one per city, transparent background.
function TakeoverIntro({
  city,
  label,
    win,
  previousOwner,
  onClose
}: {
  city: string;
  label: string;
  win: number;
  previousOwner: string | null;
  onClose: () => void;
}) {
  const [shown, setShown] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const closeRef = useRef(onClose);
  const leaving = useRef(false);
  useEffect(() => {
    closeRef.current = onClose;
  });
  const leave = () => {
    if (leaving.current) return;
    leaving.current = true;
    setShown(false);
    window.setTimeout(() => closeRef.current(), 700);
  };
  useEffect(() => {
    const raf = window.requestAnimationFrame(() => setShown(true));
    const end = window.setTimeout(leave, TAKEOVER_MS);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(end);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const slug = city.toLowerCase().replace(/[^a-z]+/g, "-");
  const files = [`takeover-${slug}.webp`, `takeover-${slug}.png`, `takeover-${slug}.jpg`];
  const shadow = "0 2px 6px #000, 0 0 14px #000";
  return (
    <div
      onClick={leave}
      role="dialog"
      aria-label="Casino taken over"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 300,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: 12,
        background: "#000",
        textAlign: "center",
        color: "#fff",
        textShadow: shadow,
        opacity: shown ? 1 : 0,
        transition: "opacity 0.7s ease"
      }}
    >
      {attempt < files.length && (
        <div style={{ width: "100%", maxWidth: 520 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/images/casino/${files[attempt]}`}
            alt={`${label} casino, ${city}`}
            onError={() => setAttempt((a) => a + 1)}
            style={{ display: "block", width: "100%", maxHeight: "52vh", objectFit: "contain", textShadow: "none" }}
          />
        </div>
      )}
      <div style={{ marginTop: 8, fontSize: 12, letterSpacing: 4, textTransform: "uppercase", color: "#b0904a", fontFamily: "Georgia, serif" }}>
        {city}
      </div>
      <div style={{ margin: "4px 0", fontSize: 28, lineHeight: 1.1, fontWeight: 800, color: "#f7efdb", fontFamily: "Georgia, serif" }}>
                {label}
      </div>
      <div style={{ fontSize: 12, letterSpacing: 2, textTransform: "uppercase", color: "#b7ad93", marginTop: 8 }}>You won</div>
      <div style={{ fontSize: 30, fontWeight: 800, color: "#7fe08f", fontFamily: "Georgia, serif", lineHeight: 1.15 }}>{gbp(win)}</div>
      <div style={{ marginTop: 6, fontSize: 13, color: "#d9cfb4" }}>
        Taken from {previousOwner ? <strong style={{ color: "#ffe08a" }}>{previousOwner}</strong> : <strong>the house</strong>}
      </div>
      <div style={{ marginTop: 18, fontSize: 11, color: "#7d765f" }}>Tap to continue</div>
    </div>
  );
}

/* ---------------------------- Casino page ---------------------------- */

export function CasinoSection({
  game,
  cash,
  onCash,
}: {
  game: CasinoGameKey;
  cash: number;
  onCash: (cash: number) => void;
}) {
  const { data, error, reload } = useVenues();
  const [msg, setMsg] = useState("");
  const [maxBetInput, setMaxBetInput] = useState("");
  const [noLimit, setNoLimit] = useState(false);
  const [chipInput, setChipInput] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [confirmDrop, setConfirmDrop] = useState(false);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ text: string; good: boolean } | null>(null);
  const [takenOver, setTakenOver] = useState<{ previousOwner: string | null; payout: number; win: number } | null>(null);
  const [intro, setIntro] = useState(false);

  const casino: CasinoView | undefined = data?.casinos.find(
    (c) => c.city === data.currentCity && c.game === game
  );
  const isApp = useIsApp();

  // Free chips the owner offers at this casino. They are bet before cash, so the games are shown cash plus free chips.
  const freeOn = Boolean(casino && casino.ownerId && !casino.isMine && !isHouseOnly(casino.game));
  const { info: free, refresh: refreshFree } = useFreeChips(casino?.city ?? "", casino?.game ?? "", freeOn);
  const spendable = cash + (freeOn ? free?.balance ?? 0 : 0);
  const gameOnCash = (c: number) => {
    onCash(c);
    refreshFree();
  };

  // How many players are at this casino right now. A player looking at the game counts; the owner looking at the panel does not.
  const hereMap = useCasinoHere(casino && !casino.isMine && (casino.ownerId || isHouseOnly(casino.game)) ? { city: casino.city, game: casino.game } : null);
  const hereNow = casino ? hereMap[`${casino.city}|${casino.game}`] ?? 0 : 0;

  // Counts down the opening window of a newly owned casino.
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  // The owner's figures (chips, profit, plays) update the moment someone plays, through a live line to the server.
  // A slow reload every 30 seconds backs it up in case the line drops.
  useEffect(() => {
    if (!casino?.isMine) return;
    let wait: number | undefined;
    const soon = () => {
      // Many plays at once reload just once.
      if (wait !== undefined) return;
      wait = window.setTimeout(() => {
        wait = undefined;
        reload();
      }, 300);
    };
    const line = new EventSource(`/api/venues/casino/live?city=${encodeURIComponent(casino.city)}&game=${encodeURIComponent(casino.game)}`);
    line.onmessage = soon;
    const slow = window.setInterval(() => {
      if (document.visibilityState === "visible") reload();
    }, 30000);
    return () => {
      line.close();
      window.clearInterval(slow);
      if (wait !== undefined) window.clearTimeout(wait);
    };
  }, [casino?.isMine, casino?.city, casino?.game, reload]);

  useEffect(() => {
    if (casino?.isMine) {
      const unlimited = casino.maxBet >= UNLIMITED_BET;
      setNoLimit(unlimited);
      setMaxBetInput(unlimited ? "" : String(casino.game === "Slots" ? snapSlotMaxBet(casino.maxBet) : casino.maxBet));
    }
  }, [casino?.isMine, casino?.maxBet]);

  async function act(payload: Record<string, unknown>) {
    setBusy(true);
    setMsg("");
    const { ok, body } = await post("/api/venues/casino", payload);
    setMsg(body.error || body.message || "");
    setBusy(false);
        if (ok) {
      reload();
      // Cash changed when buying: refresh from the venue data.
      try {
        const r = await fetch("/api/venues", { cache: "no-store" });
        const d = (await r.json()) as VenueData;
        if (typeof d.me?.money === "number") onCash(d.me.money);
      } catch {
        /* ignore */
      }
    }
  }

  if (error && !data) return <p className="flavour">{error}</p>;
  if (!data || !casino) return <p className="flavour">Loading the casino...</p>;

  // Owner view: control panel instead of the game.
  const openLeft = casino.openAt ? Math.max(0, Math.ceil((new Date(casino.openAt).getTime() - now) / 1000)) : 0;

  // After the black intro closes, the game and its winning result stay on screen with one line above the casino.
  const takeoverPopup = takenOver ? (
    <>
      {intro && casino && (
        <TakeoverIntro
          city={casino.city}
          label={casino.label}
          win={takenOver.win}
          previousOwner={takenOver.previousOwner}
          onClose={() => setIntro(false)}
        />
      )}
      <div
        role="status"
        style={{
          marginBottom: 8,
          padding: "8px 10px",
          textAlign: "center",
          background: "#000",
          border: "1px solid #6b5d3a",
          color: "#fff",
          fontFamily: "Georgia, serif",
          fontSize: 14,
          lineHeight: 1.4
        }}
      >
        The owner <strong>didn&apos;t have enough chips</strong>. <strong style={{ color: "#f1d58a" }}>You now own this casino.</strong>
      </div>
    </>
  ) : null;

  if (casino.isMine && isApp) {
    return (
      <>
        {takeoverPopup}
        <CasinoManageApp casino={casino} game={game} cash={cash} here={hereNow} busy={busy} msg={msg} openLeft={openLeft} act={act} onCash={onCash} />
      </>
    );
  }

  if (casino.isMine) {
    const profit = casino.profit ?? 0;
    const since = casino.ownedSince ? new Date(casino.ownedSince) : null;
    const days = since ? Math.floor((Date.now() - since.getTime()) / 86_400_000) : 0;
    const sinceText = since
      ? `${since.toISOString().slice(0, 10)} (${days < 1 ? "< 1 day" : `${days} day${days === 1 ? "" : "s"}`})`
      : "-";
    const mgmtBar: CSSProperties = {
      padding: "8px 8px",
      textAlign: "center",
      fontFamily: "system-ui, -apple-system, Arial, sans-serif",
      fontSize: 14,
      fontWeight: 500,
      color: "#f7efdb",
      background: "linear-gradient(180deg, #2a6b47, #123a25)",
      borderBottom: "2px solid #b9a36a",
      textShadow: "0 1px 2px #000",
    };
    const subBar: CSSProperties = {
      padding: "4px 8px",
      textAlign: "center",
      fontSize: 13,
      color: "#f1e8d3",
      background: "rgba(0,0,0,.35)",
      borderTop: "1px solid rgba(185,163,106,.55)",
      borderBottom: "1px solid rgba(185,163,106,.55)",
    };
    const mInput: CSSProperties = {
      width: "100%",
      boxSizing: "border-box",
      height: 30,
      padding: "0 8px",
      border: 0,
      borderRadius: 8,
      background: "#f1e8d3",
            color: "#1b1b18",
      fontSize: 16,
    };
    const mBtn: CSSProperties = {
      padding: "3px 10px",
      border: "2px solid #9a9a94",
      borderRadius: 0,
      background: "#e4e4e0",
      color: "#111",
      fontSize: 13,
      cursor: "pointer",
    };
    return (
      <div>
        {takeoverPopup}
        <div
          style={{
            border: "2px solid #b9a36a",
            borderRadius: 6,
            overflow: "hidden",
            background: "radial-gradient(ellipse at 50% 30%, #1f5a3a 0%, #123a25 70%, #0c2a1a 100%)",
            boxShadow: "0 2px 12px rgba(0,0,0,.65)",
            color: "#f1e8d3",
            marginBottom: 8,
          }}
        >
          <div style={mgmtBar}>Casino Management</div>
          <div style={subBar}>
            {casino.label} - {casino.city}
          </div>
          {openLeft > 0 && (
                      <div style={{ padding: "6px 8px", textAlign: "center", color: "#ddc18d", fontSize: 13, background: "rgba(0,0,0,.3)" }}>
              Closed to players for {Math.floor(openLeft / 60)}m {String(openLeft % 60).padStart(2, "0")}s. Stock it with chips.
            </div>
          )}
          <MRow label="Owned since:">{sinceText}</MRow>
          <MRow label="Maximum bet:">{betText(casino.maxBet)}</MRow>
          <MRow label="Chip supply:">{gbp(casino.chips ?? 0)}</MRow>
          <div style={subBar}>Info</div>
          <MRow label="Profit all:">
            <strong style={{ color: profit >= 0 ? GREEN : RED }}>
              {profit >= 0 ? "+" : "-"}
              {gbp(Math.abs(profit))} {profit >= 0 ? "▲" : "▼"}
            </strong>
          </MRow>
          <MRow label="Games played:">{(casino.plays ?? 0).toLocaleString("en-GB")}</MRow>
          <MRow label="Total wagered:">{gbp(casino.wagered ?? 0)}</MRow>
                    <MRow label="Wealth:">{casino.ownerWealth ?? "Bankrupt"}</MRow>
          {casino.jackpots && (
            <>
              <div style={subBar}>Jackpots</div>
              <MRow label="Mini pot:">{gbp(casino.jackpots.double)}</MRow>
              <MRow label="Maximum pot:">{gbp(casino.jackpots.triple)}</MRow>
              <MRow label="Paid into pots:">{gbp(casino.jackpots.fed)}</MRow>
            </>
          )}
          <div style={subBar}>Free chips</div>
          <div style={{ padding: 8 }}>
            <FreeChipsOwnerPanel city={casino.city} game={game} cash={cash} onCash={onCash} />
          </div>
          <MRow label="Update chip supply:">
            <div style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: 6 }}>
              <span>£</span>
              <input
                style={mInput}
                inputMode="numeric"
                value={commas(chipInput)}
                onChange={(e) => setChipInput(e.target.value.replace(/[^0-9]/g, ""))}
              />
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <button
                                type="button"
                style={mBtn}
                disabled={busy}
                onClick={async () => {
                                    await act({ action: "deposit", city: casino.city, game, amount: Number(chipInput) });
                  setChipInput("");
                }}
              >
                Deposit!
              </button>
              <button
                type="button"
                style={mBtn}
                disabled={busy}
                onClick={async () => {
                  await act({ action: "withdraw", city: casino.city, game, amount: Number(chipInput) });
                  setChipInput("");
                }}
              >
                Withdraw!
              </button>
            </div>
          </MRow>
          <MRow label="Update maximum bet:">
            <div style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: 6 }}>
              <span>£</span>
              {casino.game === "Slots" ? (
                <select
                  style={mInput}
                  value={noLimit ? "" : maxBetInput || "2500"}
                  disabled={noLimit}
                  onChange={(e) => setMaxBetInput(e.target.value)}
                >
                  {noLimit && <option value="">No limit</option>}
                  {SLOT_MAX_BETS.map((v) => (
                    <option key={v} value={String(v)}>
                      {v.toLocaleString("en-GB")}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  style={mInput}
                  inputMode="numeric"
                  value={noLimit ? "" : commas(maxBetInput)}
                  placeholder={noLimit ? "No limit" : "Min 2,500"}
                  disabled={noLimit}
                  onChange={(e) => setMaxBetInput(e.target.value.replace(/[^0-9]/g, ""))}
                />
              )}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <button
                type="button"
                style={mBtn}
                disabled={busy}
                onClick={() =>
                  act({ action: "setMaxBet", city: casino.city, game, maxBet: Number(maxBetInput) || (game === "Slots" ? 2500 : 0), unlimited: noLimit })
                }
              >
                Update!
              </button>
              <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12 }}>
                <input type="checkbox" checked={noLimit} onChange={(e) => setNoLimit(e.target.checked)} />
                No limit
              </label>
            </div>
          </MRow>
          <div style={{ padding: "8px 10px", fontSize: 11, lineHeight: 1.5, color: "#cfe3d4", background: "rgba(0,0,0,.22)" }}>
            Players bet with their own cash, against your chips. If a player wins more than the chips you hold, they only
            get what is left. Top prize here is {casino.topMultiplier.toLocaleString("en-GB")}x the bet, so keep enough
            chips in the casino.
            {casino.game === "Slots"
              ? " Slot jackpots are paid from their own shared pots, never from your chips, so they cannot bust you. In return, about 12.5% of every bet (counting up to £100,000 of it) moves from your chips into those pots as it is played."
              : ""}{" "}
            When the casino is sold, its chips are returned to you as cash.
          </div>
                    {msg && <div style={{ padding: "6px 10px", color: "#ddc18d", fontSize: 13, textAlign: "center" }}>{msg}</div>}
          <div style={{ padding: "8px 10px", textAlign: "center", borderTop: "1px solid rgba(185,163,106,.35)" }}>
            <button
              type="button"
              style={{ ...mBtn, background: "#e8b4ac", borderColor: "#b3584c", color: "#3a0f0a" }}
              disabled={busy}
              onClick={() => setConfirmDrop(true)}
            >
              Drop casino
            </button>
          </div>
        </div>

        {confirmDrop && (
          <div
            role="dialog"
            aria-modal="true"
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 100,
              display: "grid",
              placeItems: "center",
              padding: 16,
              background: "rgba(0, 0, 0, 0.7)"
            }}
          >
            <div style={{ ...panel, width: "100%", maxWidth: 320, marginBottom: 0 }}>
              <Bar>Are you sure?</Bar>
              <div style={{ padding: 12, textAlign: "center", lineHeight: 1.5 }}>
                <p style={{ margin: "0 0 10px" }}>
                  Drop the {casino.city} {casino.label} casino? You will lose ownership and
                  anyone can buy it.
                </p>
                <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
                  <button
                    type="button"
                    style={{ ...btn, background: "linear-gradient(180deg, #7a2a22, #4a1814)", borderColor: "#b3584c" }}
                    disabled={busy}
                    onClick={async () => {
                      await act({ action: "drop", city: casino.city, game });
                      setConfirmDrop(false);
                    }}
                  >
                    Yes
                  </button>
                  <button type="button" style={btn} disabled={busy} onClick={() => setConfirmDrop(false)}>
                    No
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }
    // Everyone else: the game, with the owner and max bet shown.
  const gameKey = `${casino.id}-${casino.ownerId ?? "house"}`;
  const onPlayed = (info: { takeover: boolean; previousOwner: string | null; payout: number; win?: number }) => {
    if (info.takeover) {
      // Stay on the game and show a notice; the owner view appears on the next refresh.
      setTakenOver({ previousOwner: info.previousOwner, payout: info.payout, win: info.win ?? info.payout });
      setIntro(true);
      setBanner(null);
      return;
    }
    setBanner(null);
    reload();
  };
  const inEscrow = Boolean(casino.ownerId && casino.inEscrow);
  const closed = Boolean(casino.ownerId && (openLeft > 0 || inEscrow));
  // Nobody owns it: only the buy screen, no game.
    if (!casino.ownerId && !isHouseOnly(casino.game)) {
    if (isApp) {
      return (
        <>
          {takeoverPopup}
          <CasinoBuyApp
            label={casino.label}
            city={casino.city}
            priceText={gbp(casino.price)}
            price={casino.price}
            cash={cash}
            busy={busy}
            msg={msg}
            onBuy={() => act({ action: "buy", city: casino.city, game })}
          />
        </>
      );
    }
    return (
      <div>
        {takeoverPopup}
        <div style={panel}>
          <Bar>
            {casino.label} - {casino.city}
          </Bar>
          <div style={{ padding: 12, textAlign: "center", lineHeight: 1.5 }}>
            <p style={{ margin: "0 0 10px" }}>
              No one owns the {casino.city} {casino.label} casino, so it is shut. Buy it for{" "}
              <strong>{gbp(casino.price)}</strong> to open it and run it yourself.
            </p>
            <p style={{ margin: "0 0 10px", fontSize: 12, color: "#c9bfa6" }}>
              Your cash on hand: {gbp(cash)}
            </p>
            <button type="button" style={btn} disabled={busy} onClick={() => act({ action: "buy", city: casino.city, game })}>
              Buy this casino
            </button>
            {msg && <p style={{ color: "#ddc18d", margin: "8px 0 0" }}>{msg}</p>}
          </div>
        </div>
      </div>
    );
      }

  // App: the Racetrack is a full-screen screen of its own. A shut casino still shows the page below.
  if (isApp && game === "Racetrack" && !closed) {
    return (
      <>
        {takeoverPopup}
        <RaceApp
          key={gameKey}
          cash={spendable}
          onCash={gameOnCash}
          ownerName={casino.ownerName}
          ownerCrewColor={casino.ownerCrewColor}
          wealth={casino.ownerName ? casino.ownerWealth ?? "Bankrupt" : null}
          maxBet={casino.maxBet}
          onPlayed={onPlayed}
        />
      </>
    );
  }

  return (
    <div>
      {takeoverPopup}
      {banner && (
        <div
          style={{
            ...panel,
            padding: 10,
            textAlign: "center",
            fontWeight: 700,
            color: banner.good ? GREEN : RED,
          }}
        >
          {banner.text}
        </div>
      )}

      <FreeChipsBanner city={casino.city} game={game} info={free} refresh={refreshFree} onCash={onCash} />

      <div style={{ display: "flex", justifyContent: "flex-end", margin: "0 0 6px" }}>
        <PlayingNow n={hereNow} />
      </div>

      {/* A casino that has just changed hands still shows, with a red bar across it until it opens. */}
      <div style={{ position: "relative" }}>
        <div style={closed ? { pointerEvents: "none", filter: "brightness(0.5)" } : undefined} aria-hidden={closed}>
          {game === "Slots" ? (
        <SlotsMachine
          key={gameKey}
          cash={spendable}
          onCash={gameOnCash}
          ownerName={casino.ownerName}
          ownerCrewColor={casino.ownerCrewColor}
          wealth={casino.ownerName ? casino.ownerWealth ?? "Bankrupt" : null}
          maxBet={casino.maxBet}
                    onPlayed={onPlayed}
        />
      ) : game === "Keno" ? (
        <KenoGame
          key={gameKey}
          cash={spendable}
          onCash={gameOnCash}
          ownerName={casino.ownerName}
          ownerCrewColor={casino.ownerCrewColor}
          wealth={casino.ownerName ? casino.ownerWealth ?? "Bankrupt" : null}
          maxBet={casino.maxBet}
          onPlayed={onPlayed}
        />
      ) : game === "Racetrack" ? (
        <RaceGame
          key={gameKey}
          cash={spendable}
          onCash={gameOnCash}
          ownerName={casino.ownerName}
          ownerCrewColor={casino.ownerCrewColor}
          wealth={casino.ownerName ? casino.ownerWealth ?? "Bankrupt" : null}
          maxBet={casino.maxBet}
          onPlayed={onPlayed}
        />
            ) : (
        <TableGames
          key={gameKey}
          game={game}
          cash={spendable}
          onCash={gameOnCash}
          ownerName={casino.ownerName}
          ownerCrewColor={casino.ownerCrewColor}
          wealth={casino.ownerName ? casino.ownerWealth ?? "Bankrupt" : null}
          maxBet={casino.maxBet}
          onPlayed={onPlayed}
        />
          )}
        </div>
        {closed && (
          <div role="alert" style={{ position: "absolute", left: 0, right: 0, top: 90, zIndex: 5, padding: "0 8px" }}>
            <div
              style={{
                maxWidth: 560,
                margin: "0 auto",
                padding: "14px 12px",
                fontSize: 14,
                lineHeight: 1.4,
                textAlign: "center",
                border: "1px solid #6b3a33",
                background: "rgba(46, 29, 26, 0.97)",
                color: "#f09a8c",
                boxShadow: "0 0 24px rgba(0, 0, 0, 0.6)"
              }}
            >
              {inEscrow ? "This casino is being sold through Escrow and is closed until the trade ends." : "This casino has recently changed owners. Please wait."}
              {!inEscrow && (
                <div style={{ marginTop: 4, fontSize: 12, color: "#d9a79c" }}>
                  Opens in {Math.floor(openLeft / 60)}m {String(openLeft % 60).padStart(2, "0")}s
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ----------------------------- Cities page ---------------------------- */

const cityRegions: Record<string, string> = {
  London: "Greater London",
  Birmingham: "West Midlands",
  Manchester: "Greater Manchester",
  Liverpool: "Merseyside",
  Glasgow: "Scotland"
};

function OwnerLine({
  owner,
  figure,
  figureNote,
  wealth,
  best = false
}: {
  owner: string | null;
  figure: string;
  figureNote?: string;
  wealth: string | null;
  best?: boolean;
}) {
  if (!owner) {
    return (
      <div style={{ lineHeight: 1.25 }}>
        <div style={{ color: "#8a8470", fontStyle: "italic", fontSize: 10 }}>No owner</div>
        <div style={{ color: GREEN, fontSize: 10 }}>{figure}</div>
      </div>
    );
  }
  return (
    <div style={{ lineHeight: 1.25 }}>
      <div style={{ fontSize: 11 }}>
        {owner === "Rumrunners" ? (
          <span style={{ color: "#f7efdb" }}>{owner}</span>
        ) : (
          <Link
            href={`/profile/${encodeURIComponent(owner)}`}
            style={{ color: "#f7efdb", textDecoration: "underline", textDecorationColor: "#6b5d3a", textUnderlineOffset: 3 }}
          >
            {owner}
          </Link>
        )}
      </div>
      <div style={best ? { fontSize: 10, color: "#a6f09c" } : { fontSize: 10, color: "#b7ad93" }}>
                {figure}
        {figureNote ? <em> {figureNote}</em> : null}
      </div>
      {wealth && <div style={{ fontSize: 9, color: "#8f8a76" }}>{wealth}</div>}
    </div>
  );
}

function CityRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "36% 1fr", borderTop: "1px solid #6b5d3a" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "flex-end",
          padding: "2px 6px",
          textAlign: "right",
          background: "#17201c",
          borderRight: "1px solid #6b5d3a",
          color: "#e3d9bf",
          fontSize: 10,
          lineHeight: 1.2
        }}
      >
                {label}:
      </div>
      <div style={{ padding: "2px 6px", minWidth: 0, background: "#1f2a25" }}>{children}</div>
    </div>
  );
}

// A title banner in the casino grid: just the holder's name, centred, on a gold (Nation Don) or silver (City Don) band.
function TitleRow({ label, name, tone }: { label: string; name: string | null; tone: "gold" | "silver" }) {
  // Built like the game's own gold bars (same two-tone gradient, same thin edge, same soft shadow on the text),
  // so the gold band is the house gold and the silver band is the same finish in grey.
  const t =
    tone === "gold"
      ? { bg: "linear-gradient(180deg, #8a7038, #4d3d1c)", line: "#b0904a", text: "#f7efdb", empty: "#d8c48a" }
      : { bg: "linear-gradient(180deg, #7d7f7a, #43453f)", line: "#a3a59c", text: "#f1f1ec", empty: "#c3c5bc" };
  return (
    <div
      style={{
        padding: "1px 6px",
        textAlign: "center",
        background: t.bg,
        borderTop: `1px solid ${t.line}`,
        borderBottom: `1px solid ${t.line}`,
        fontFamily: "Georgia, serif",
        fontSize: 12,
        lineHeight: 1.25,
        textShadow: "0 1px 2px rgba(0,0,0,0.75)"
      }}
    >
      {name ? (
        <Link href={`/profile/${encodeURIComponent(name)}`} style={{ color: t.text, fontWeight: 700, letterSpacing: 0.5, textDecoration: "none" }}>
          {name}
        </Link>
      ) : (
        <span style={{ color: t.empty, fontStyle: "italic" }}>No {label}</span>
      )}
    </div>
  );
}

export function CitiesSection() {
  const { data, error } = useVenues();
  const isApp = useIsApp();
  const hereAll = useCasinoHere();
  const [adminOpen, setAdminOpen] = useState(false);
  // A police raid flashes its city's card red for the 15 minutes it lasts.
  const raidState = useRaid();
  const raid = raidState.raid;

  if (error && !data) return <p className="flavour">{error}</p>;
  if (!data) return <p className="flavour">Loading cities...</p>;

  const cities = Array.from(new Set(data.casinos.map((c) => c.city)));

  // The highest maximum bet for each type of casino, across every city (owned casinos only).
  // Anyone sharing the top figure is lit lime green.
  // Anything at or above the "No limit" figure counts as the same bet, so equal limits are all green.
  const effBet = (n: number) => Math.min(n, UNLIMITED_BET);
  const topBet: Record<string, number> = {};
  for (const c of data.casinos) {
    if (!c.ownerId) continue;
    if (effBet(c.maxBet) > (topBet[c.game] ?? 0)) topBet[c.game] = effBet(c.maxBet);
  }

  const cards = cities.map((city, idx) => {
          const rows = data.casinos.filter((c) => c.city === city);
          const factory = data.factories.find((f) => f.city === city);
          const raided = raid?.city === city;

          return (
            <div
              key={city}
              style={{
                border: "1px solid #6b5d3a",
                borderTop: idx === 0 ? 0 : "1px solid #6b5d3a",
                background: "#1f2a25",
                borderRadius: idx === 0 ? "0 0 14px 14px" : 14,
                overflow: "hidden"
              }}
            >
              <div
                style={{
                  padding: "8px 8px 6px",
                  textAlign: "center",
                  background: "#2a3630",
                  borderBottom: "1px solid #6b5d3a"
                }}
              >
                {raided && (
                  // A police raid here: a small dark badge with two little siren lamps, red and blue, taking turns.
                  <div
                                        style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      marginBottom: 4,
                      padding: "2px 8px",
                      borderRadius: 8,
                      border: "1px solid #6b5d3a",
                      background: "#141210",
                      color: "#f1e8d3",
                      fontSize: 11,
                      fontWeight: 700,
                      letterSpacing: 1,
                      fontVariantNumeric: "tabular-nums"
                    }}
                  >
                    <span aria-hidden="true" className="rr-siren-red" style={{ width: 7, height: 7, borderRadius: "50%", background: "#e0453a", animation: "rrSirenRed 1.4s ease-in-out infinite" }} />
                    POLICE RAID · {raidClock(raidState.left)}
                    <span aria-hidden="true" className="rr-siren-blue" style={{ width: 7, height: 7, borderRadius: "50%", background: "#4a8fe0", animation: "rrSirenBlue 1.4s ease-in-out infinite" }} />
                  </div>
                )}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/images/cities/${city.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.webp`}
                  alt=""
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = "none";
                  }}
                  style={{ display: "block", margin: "0 auto 4px", height: 96, width: "auto", maxWidth: "70%", objectFit: "contain" }}
                />
                <div style={{ fontFamily: "Georgia, serif", fontSize: 15, fontWeight: 700, lineHeight: 1.2, color: "#f7efdb", textShadow: "0 1px 2px #000" }}>
                  {city}
                </div>
                <div style={{ fontSize: 11, lineHeight: 1.2, color: "#b7ad93" }}>{cityRegions[city] ?? "Britain"}</div>
              </div>
              <TitleRow label="City Don" name={data.guvnors[city] ?? null} tone="silver" />
              {(() => {
                const casinoRow = (game: string) => {
                  const c = rows.find((r) => r.game === game);
                  if (!c) return null;
                  return (
                                        <CityRow key={c.id} label={`${c.game === "Poker" ? "Jacks" : c.label} Owner`}>
                      <OwnerLine
                        owner={c.ownerName}
                        figure={c.ownerId ? betText(c.maxBet) : `Buy ${gbp(c.price)}`}
                                                figureNote={undefined}
                        wealth={c.ownerWealth}
                        best={!!c.ownerId && effBet(c.maxBet) === topBet[c.game]}
                      />
                    </CityRow>
                  );
                };
                return (
                  <>
                                        {casinoRow("Slots")}
                    {casinoRow("Roulette")}
                    {factory && (
                      <CityRow label="Bullet Factory Owner">
                        <OwnerLine
                          owner={factory.ownerName}
                          figure={factory.ownerId ? `${gbp(factory.pricePerBullet)} each` : `Buy ${gbp(factory.price)}`}
                          figureNote={factory.ownerId ? `(${factory.stock.toLocaleString("en-GB")})` : undefined}
                          wealth={null}
                        />
                      </CityRow>
                    )}
                    {casinoRow("Racetrack")}
                    {casinoRow("Blackjack")}
                    {casinoRow("Keno")}
                    {casinoRow("Poker")}
                    <CityRow label="Plinko Owner">
                      <OwnerLine owner="Rumrunners" figure={betText(data.plinkoMaxBet ?? PLINKO_MAX_BET)} wealth={null} />
                    </CityRow>
                  </>
                );
              })()}

            </div>
          );
  });

  // App only: the same facts as the table above, built as tiles.
  const appCards = isApp
    ? cities.map((city) => {
        const rows = data.casinos.filter((c) => c.city === city);
        const factory = data.factories.find((f) => f.city === city);
        const tiles: AppTile[] = [];
        const casinoTile = (game: string, key: string) => {
          const c = rows.find((r) => r.game === game);
          if (!c) return;
          tiles.push({
            key,
            label: c.game === "Poker" ? "Jacks or Better" : c.label,
            owner: c.ownerId ? c.ownerName : null,
            figure: c.ownerId ? betText(c.maxBet) : `Buy ${gbp(c.price)}`,
            wealth: c.ownerId ? c.ownerWealth : null,
            best: !!c.ownerId && effBet(c.maxBet) === topBet[c.game],
            playing: c.ownerId || isHouseOnly(c.game) ? hereAll[`${c.city}|${c.game}`] ?? 0 : undefined
          });
        };
        casinoTile("Slots", "Slots");
        casinoTile("Roulette", "Roulette");
        if (factory) {
          tiles.push({
            key: "Factory",
            label: "Bullet Factory",
            owner: factory.ownerId ? factory.ownerName : null,
            figure: factory.ownerId ? `${gbp(factory.pricePerBullet)} each` : `Buy ${gbp(factory.price)}`,
            note: factory.ownerId ? `${factory.stock.toLocaleString("en-GB")} in stock` : undefined,
            wealth: null
          });
        }
        casinoTile("Racetrack", "Racetrack");
        casinoTile("Blackjack", "Blackjack");
        casinoTile("Keno", "Keno");
        casinoTile("Poker", "Poker");
        tiles.push({ key: "Plinko", label: "Plinko", owner: "Rumrunners", figure: betText(data.plinkoMaxBet ?? PLINKO_MAX_BET), wealth: null });
        return (
          <AppCityCard
            key={city}
            city={city}
            region={cityRegions[city] ?? "Britain"}
            don={data.guvnors[city] ?? null}
            raided={raid?.city === city}
            raidLeft={raidClock(raidState.left)}
            tiles={tiles}
          />
        );
      })
    : [];

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      {isApp ? (
        // App only: the same style of title as the Slots page, with the Nation Don underneath.
        <div style={{ position: "relative", textAlign: "center", margin: "4px 0 6px" }}>
          <div style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontSize: 22, lineHeight: 1.05, letterSpacing: 8, textIndent: 8, color: "#f0dca0", fontWeight: 700 }}>CITIES</div>
          <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 6, marginTop: 6, fontFamily: "system-ui, sans-serif", fontSize: 9.5, letterSpacing: 2.3, color: "#b9ad85" }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#e4c04d" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z" />
            </svg>
            <span>NATION DON ·</span>
            {data.boss ? (
              <Link href={`/profile/${encodeURIComponent(data.boss)}`} style={{ color: "#f0dca0", textDecoration: "none", textTransform: "uppercase" }}>
                {data.boss}
              </Link>
            ) : (
              <span style={{ fontStyle: "italic" }}>NOBODY YET</span>
            )}
          </div>
          {raidState.staff && (
            <button
              type="button"
              aria-label="Head admin: police raids"
              onClick={() => setAdminOpen((o) => !o)}
              style={{
                position: "absolute",
                right: 0,
                top: 0,
                width: 30,
                height: 30,
                padding: 0,
                borderRadius: "50%",
                border: adminOpen ? "1px solid #e4c04d" : "1px solid #3a3a2a",
                background: adminOpen ? "#2a2410" : "#1c2420",
                color: adminOpen ? "#e4c04d" : "#b7ad93",
                fontSize: 13,
                fontWeight: 700,
                cursor: "pointer",
                WebkitTapHighlightColor: "transparent"
              }}
            >
              !
            </button>
          )}
        </div>
      ) : (
        <>
          <div style={{ ...barStyle, padding: "3px 8px", fontSize: 13, borderBottom: 0, border: "1px solid #b0904a", borderRadius: "10px 10px 0 0" }}>Cities</div>

          <div style={{ marginTop: 0, border: "1px solid #6b5d3a", borderTop: 0, background: "#1f2a25", borderRadius: 0, overflow: "hidden" }}>
            <TitleRow label="Nation Don" name={data.boss} tone="gold" />
          </div>
        </>
      )}

      {isApp && raidState.staff ? (
        <div style={{ display: adminOpen ? "block" : "none", marginBottom: 8, padding: "2px 8px", borderRadius: 14, border: "1px solid #3a3a2a", background: "#161e1a" }}>
          <RaidBannerView state={raidState} noBanner />
        </div>
      ) : (
        <RaidBannerView state={raidState} noBanner />
      )}

      {isApp ? (
        <CityCarousel names={cities} cards={appCards} jumpTo={raid?.city ?? null} raidCity={raid?.city ?? null} />
      ) : (
        <div style={{ display: "grid", gap: 10, marginTop: 0 }}>{cards}</div>
      )}

    </div>
  );
}
/* --------------------------- Bullet factory --------------------------- */

function countdown(iso: string | null, now: number): string {
  if (!iso) return "";
  const s = Math.max(0, Math.round((new Date(iso).getTime() - now) / 1000));
  const m = Math.floor(s / 60);
  return `${m}m ${String(s % 60).padStart(2, "0")}s`;
}

export function BulletFactorySection({
  onCash,
  onBullets,
}: {
  onCash: (cash: number) => void;
  onBullets: (bullets: number) => void;
}) {
  const { data, error, reload } = useVenues();
  const [msg, setMsg] = useState("");
  const [qty, setQty] = useState("100");
  const [priceInput, setPriceInput] = useState("");
  const [busy, setBusy] = useState(false);
      const [confirmDrop, setConfirmDrop] = useState(false);
  const [tab, setTab] = useState<"buy" | "melt">("buy");
  const [now, setNow] = useState(() => Date.now());
  // Where this player stands in the 30 second buying window: bullets still allowed, and when it resets.
  const [win, setWin] = useState<{ limit: number; left: number; resetAt: number; windowMs: number } | null>(null);
  const noteWindow = useCallback((w: { limit?: number; left?: number; resetsIn?: number; windowMs?: number } | undefined) => {
        if (!w || typeof w.left !== "number") return;
    const t = Date.now();
    setNow(t);
    setWin({ limit: w.limit ?? 100, left: w.left, resetAt: t + (w.resetsIn ?? 0), windowMs: w.windowMs ?? 30000 });
  }, []);
  useEffect(() => {
    fetch("/api/venues/bullets", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => noteWindow(d ?? undefined))
      .catch(() => {});
  }, [noteWindow]);
  const [garage, setGarage] = useState<
    { id: string; name: string; scrap: number }[]
  >([]);

  const loadGarage = useCallback(async () => {
    try {
      const r = await fetch("/api/garage", { cache: "no-store" });
      if (!r.ok) return;
      const d = await r.json();
      // Starred cars, cars in the garage and cars still on a train never show here.
      setGarage(Array.isArray(d.cars) ? d.cars.filter((c: { favourite?: boolean; garaged?: boolean; shipArrivesAt?: string | null }) => !c.favourite && !c.garaged && !c.shipArrivesAt) : []);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    loadGarage();
  }, [loadGarage]);

  async function melt(carId: string) {
    setBusy(true);
    setMsg("");
    const { ok, body } = await post("/api/venues/scrap", { carId });
    setMsg(body.error || body.message || "");
    setBusy(false);
    if (ok) {
      if (typeof body.bullets === "number") onBullets(body.bullets);
      if (typeof body.money === "number") onCash(body.money);
      loadGarage();
      reload();
    }
  }

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const factory: FactoryView | undefined = data?.factories.find(
    (f) => f.city === data.currentCity
  );
  const mine = factory?.isMine ?? false;
  const myPrice = factory?.pricePerBullet;

  useEffect(() => {
    if (mine && myPrice !== undefined) setPriceInput(String(myPrice));
  }, [mine, myPrice]);
    // When the timer runs out, reload so the new batch shows up.
  const nextRunAt = factory?.nextRunAt ?? null;
  useEffect(() => {
    if (nextRunAt && new Date(nextRunAt).getTime() <= now - 1500) {
      reload();
    }
  }, [now, nextRunAt, reload]);

  async function refreshCash() {
    try {
      const r = await fetch("/api/venues", { cache: "no-store" });
      const d = (await r.json()) as VenueData;
      if (typeof d.me?.money === "number") onCash(d.me.money);
      if (typeof d.me?.bullets === "number") onBullets(d.me.bullets);
    } catch {
      /* ignore */
    }
  }

  async function ownerAct(payload: Record<string, unknown>) {
    setBusy(true);
    setMsg("");
    const { ok, body } = await post("/api/venues/factory", payload);
    setMsg(body.error || body.message || "");
    setBusy(false);
    if (ok) {
      reload();
      refreshCash();
    }
  }

  async function buyBullets() {
    if (!factory) return;
    setBusy(true);
    setMsg("");
    const { ok, body } = await post("/api/venues/bullets", {
      city: factory.city,
      quantity: Number(qty),
    });
    if (ok) {
      onCash(body.money);
      onBullets(body.bullets);
      setMsg(`You bought ${body.quantity.toLocaleString("en-GB")} bullets for ${gbp(body.cost)}.`);
      noteWindow(body.window);
      reload();
    } else {
      setMsg(body.error || "That could not be completed.");
      noteWindow(body.window);
    }
    setBusy(false);
  }

  if (error && !data) return <p className="flavour">{error}</p>;
  if (!data || !factory) return <p className="flavour">Loading the factory...</p>;

  const title = `${factory.city} Bullet Factory`;

  const card: CSSProperties = {
    marginTop: 6,
    padding: 8,
    borderRadius: 10,
    border: "1px solid #3d4a41",
    background: "linear-gradient(180deg, #1d2823, #151d19)",
    boxShadow: "0 2px 6px rgba(0,0,0,0.35)",
    color: "#f1e8d3",
    fontSize: 12,
  };
  const pill: CSSProperties = {
    height: 26,
    padding: "0 12px",
    borderRadius: 999,
    border: "1px solid #b0904a",
    background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
    color: "#f7efdb",
    fontFamily: "Georgia, serif",
    fontSize: 12,
    cursor: "pointer",
  };
  const pillOff: CSSProperties = {
    ...pill,
    border: "1px solid #3d4a41",
    background: "#1a221e",
    color: "#7d7663",
    cursor: "default",
  };
  const small: CSSProperties = { ...input, height: 26, padding: "0 8px", fontSize: 12, width: 110, borderRadius: 8 };
  const line = (label: string, value: ReactNode) => (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "2px 0" }}>
      <span style={{ color: "#c9bfa6" }}>{label}</span>
      <span>{value}</span>
    </div>
  );
  const tabStyle = (on: boolean): CSSProperties => ({
    flex: 1,
    height: 28,
    borderRadius: 999,
    border: on ? "1px solid #e4c04d" : "1px solid #3d4a41",
    background: on ? "linear-gradient(180deg, #8a7038, #4d3d1c)" : "#1a221e",
    color: on ? "#f7efdb" : "#a89f86",
    fontFamily: "Georgia, serif",
    fontSize: 12,
    cursor: "pointer",
  });

  const hasOwner = !!factory.ownerId;
  const canMelt = hasOwner && !mine;
  const canBuy = hasOwner && !mine && factory.stock > 0;
  const qtyNum = Number(qty) || 0;
  // Allowance used up: the Buy button counts down until the 30 second window resets.
  const waitMs = win && win.left <= 0 ? Math.max(0, win.resetAt - now) : 0;
  const waitSecs = Math.ceil(waitMs / 1000);

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0, color: "#f1e8d3" }}>
            <div
              style={{
          padding: "3px 8px",
          textAlign: "center",
          fontFamily: "Georgia, serif",
          fontWeight: 400,
          fontSize: 13,
          textShadow: "0 1px 2px #000",
          color: "#f7efdb",
          background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
          borderRadius: "10px 10px 0 0",
          border: "1px solid #b0904a",
          borderBottom: "none",
        }}
      >
        {title}
      </div>
      <div
        style={{
          borderRadius: "0 0 10px 10px",
          overflow: "hidden",
          border: "1px solid #3d4a41",
          borderTop: "none",
          boxShadow: "0 2px 6px rgba(0,0,0,0.45)",
        }}
      >
        <div style={{ margin: "0 -1px -1px" }}>
                    <GameImage slot="banners/bullet-factory" width="calc(100% + 2px)" ratio={1150 / 300} bare />
        </div>
      </div>

      <div style={card}>
        {line("Owner", hasOwner ? <strong>{mine ? `${factory.ownerName} (you)` : factory.ownerName}</strong> : <em style={{ color: "#c9bfa6" }}>No one owns it</em>)}
        {line("Bullets in stock", factory.stock.toLocaleString("en-GB"))}
        {line("Price per bullet", gbp(factory.pricePerBullet))}
        {hasOwner &&
          line(
            "Next batch",
            <>
              {factory.batchSize.toLocaleString("en-GB")} in <strong>{countdown(factory.nextRunAt, now)}</strong>
            </>
          )}
      </div>

      {!hasOwner && (
        <div style={{ ...card, textAlign: "center" }}>
          <div style={{ marginBottom: 8, lineHeight: 1.5 }}>
            Buy this factory for <strong>{gbp(factory.price)}</strong>. It makes {factory.batchSize.toLocaleString("en-GB")} bullets
            every 30 minutes. Each batch costs {gbp(factory.steelCost)} of steel from your cash on hand. If you can&apos;t pay for
            the steel, you lose the factory.
          </div>
          <button type="button" style={busy ? pillOff : pill} disabled={busy} onClick={() => ownerAct({ action: "buy", city: factory.city })}>
            Buy this factory
          </button>
        </div>
      )}

      {hasOwner && (
        <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
          <button type="button" style={tabStyle(tab === "buy")} onClick={() => { setMsg(""); setTab("buy"); }}>
            {mine ? "Your factory" : "Buy bullets"}
          </button>
          <button type="button" style={tabStyle(tab === "melt")} onClick={() => { setMsg(""); setTab("melt"); }}>
            Melt cars
          </button>
        </div>
      )}

      {hasOwner && tab === "buy" && mine && (
        <>
          <div style={card}>
            {line("Cash on hand (pays for steel)", <strong>{gbp(factory.ownerCash ?? 0)}</strong>)}
            {line("Steel cost per batch", gbp(factory.steelCost))}
            {line("Total bullets made", (factory.totalProduced ?? 0).toLocaleString("en-GB"))}
            {line("Sales revenue", <strong style={{ color: GREEN }}>{gbp(factory.revenue ?? 0)}</strong>)}
            {line(`Melt cut earned (${FACTORY.meltOwnerPercent}%)`, <strong style={{ color: GREEN }}>{gbp(factory.meltEarned ?? 0)}</strong>)}
          </div>
          <div style={card}>
            <div style={{ marginBottom: 6, color: "#c9bfa6" }}>Price per bullet</div>
            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <input style={small} inputMode="numeric" value={commas(priceInput)} onChange={(e) => setPriceInput(e.target.value.replace(/[^0-9]/g, ""))} />
              <button
                type="button"
                style={busy ? pillOff : pill}
                disabled={busy}
                onClick={() => ownerAct({ action: "setPrice", city: factory.city, pricePerBullet: Number(priceInput) })}
              >
                Save
              </button>
            </div>
            <div style={{ marginTop: 6, color: "#7d7663", lineHeight: 1.4 }}>
              Keep at least {gbp(factory.steelCost)} in cash on hand for every batch, or the factory is lost.
            </div>
          </div>
          <div style={{ ...card, textAlign: "center" }}>
            <button
              type="button"
              style={{ ...pill, background: "#e8b4ac", borderColor: "#b3584c", color: "#3a0f0a" }}
              disabled={busy}
              onClick={() => setConfirmDrop(true)}
            >
              Drop factory
            </button>
                      </div>
        </>
      )}

      {hasOwner && tab === "buy" && !mine && (
        <div style={card}>
          {canBuy ? (
            <>
                            <div style={{ marginBottom: 6, color: "#c9bfa6" }}>You carry {data.me.bullets.toLocaleString("en-GB")} bullets</div>
              <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                <input style={small} inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/[^0-9]/g, ""))} />
                <button type="button" style={busy || waitSecs > 0 ? pillOff : pill} disabled={busy || waitSecs > 0} onClick={buyBullets}>
                  {waitSecs > 0 ? `Wait 0:${String(waitSecs).padStart(2, "0")}` : "Buy"}
                </button>
                <span style={{ color: "#c9bfa6" }}>Cost {gbp(qtyNum * factory.pricePerBullet)}</span>
              </div>
            </>
          ) : (
            <div style={{ color: "#c9bfa6", textAlign: "center" }}>No bullets in stock. Wait for the next batch, or melt a car.</div>
          )}
        </div>
      )}

      {hasOwner && tab === "melt" && (
        <div style={card}>
          {msg && (
            <div
              role="status"
              style={{
                margin: "0 0 8px",
                padding: "8px 10px",
                textAlign: "center",
                fontSize: 13,
                lineHeight: 1.35,
                color: "#f7efdb",
                background: "#2a3a2c",
                border: "1px solid #6b8f55",
              }}
            >
              {msg}
            </div>
          )}
          {canMelt && (
            <div style={{ margin: "0 0 8px", color: "#c9bfa6", textAlign: "center", lineHeight: 1.4 }}>
              Melting costs {gbp(FACTORY.meltFeePerBullet)} in cash for every bullet you get. You carry {gbp(data.me.money)}.
            </div>
          )}
          {!canMelt ? (
            <div style={{ color: "#c9bfa6", textAlign: "center" }}>You can&apos;t melt cars at your own factory.</div>
          ) : garage.length === 0 ? (
            <div style={{ color: "#c9bfa6", textAlign: "center" }}>You have no cars to melt down. Steal one through Auto Theft.</div>
          ) : (
            garage.map((c, i) => (
              <div
                key={c.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 8,
                  padding: "6px 0",
                  borderTop: i === 0 ? "none" : "1px solid #2a352e",
                }}
              >
                <span>
                  {c.name}
                                    <div style={{ fontSize: 11, color: "#c9bfa6" }}>{c.scrap.toLocaleString("en-GB")} bullets for {gbp(c.scrap * FACTORY.meltFeePerBullet)}</div>
                </span>
                <button type="button" style={busy ? pillOff : pill} disabled={busy} onClick={() => melt(c.id)}>
                  Melt down
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {mine && confirmDrop && (
        <div
          role="dialog"
          aria-modal="true"
          style={{ position: "fixed", inset: 0, zIndex: 100, display: "grid", placeItems: "center", padding: 16, background: "rgba(0, 0, 0, 0.7)" }}
        >
          <div style={{ ...card, width: "100%", maxWidth: 320, marginTop: 0, textAlign: "center" }}>
            <div style={{ fontFamily: "Georgia, serif", fontSize: 15, marginBottom: 6 }}>Are you sure?</div>
            <p style={{ margin: "0 0 10px", lineHeight: 1.5 }}>
              Drop the {factory.city} bullet factory? You will lose ownership, and any bullets in stock, and anyone can buy it.
            </p>
            <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
              <button
                type="button"
                style={{ ...pill, background: "linear-gradient(180deg, #7a2a22, #4a1814)", borderColor: "#b3584c" }}
                disabled={busy}
                onClick={async () => {
                  await ownerAct({ action: "drop", city: factory.city });
                  setConfirmDrop(false);
                }}
              >
                Yes
              </button>
              <button type="button" style={pill} disabled={busy} onClick={() => setConfirmDrop(false)}>
                No
              </button>
            </div>
          </div>
        </div>
      )}

      {msg && tab !== "melt" && <p style={{ color: "#ddc18d", textAlign: "center", fontSize: 12 }}>{msg}</p>}
    </div>
  );
}
