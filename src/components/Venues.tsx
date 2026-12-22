"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import KenoGame from "@/components/KenoGame";
import { GameImage } from "@/components/GameImage";
import RaceGame from "@/components/RaceGame";
import TableGames from "@/components/TableGames";
import SlotsMachine from "@/components/SlotsMachine";
import { betText, FACTORY, isHouseOnly, PLINKO_MAX_BET, SLOT_MAX_BETS, snapSlotMaxBet, UNLIMITED_BET, type CasinoGameKey, type CasinoView, type FactoryView, type VenueData } from "@/lib/venues";
import { commas } from "@/lib/commas";
import { RaidBannerView, raidClock, useRaid } from "@/components/RaidBanner";
import { useIsApp } from "@/lib/useIsApp";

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

      {/* A casino that has just changed hands still shows, with a red bar across it until it opens. */}
      <div style={{ position: "relative" }}>
        <div style={closed ? { pointerEvents: "none", filter: "brightness(0.5)" } : undefined} aria-hidden={closed}>
          {game === "Slots" ? (
        <SlotsMachine
          key={gameKey}
          cash={cash}
          onCash={onCash}
          ownerName={casino.ownerName}
          ownerCrewColor={casino.ownerCrewColor}
          wealth={casino.ownerName ? casino.ownerWealth ?? "Bankrupt" : null}
          maxBet={casino.maxBet}
          onPlayed={onPlayed}
        />
      ) : game === "Keno" ? (
        <KenoGame
          key={gameKey}
          cash={cash}
          onCash={onCash}
          ownerName={casino.ownerName}
          ownerCrewColor={casino.ownerCrewColor}
          wealth={casino.ownerName ? casino.ownerWealth ?? "Bankrupt" : null}
          maxBet={casino.maxBet}
          onPlayed={onPlayed}
        />
      ) : game === "Racetrack" ? (
        <RaceGame
          key={gameKey}
          cash={cash}
          onCash={onCash}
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
          cash={cash}
          onCash={onCash}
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

// App only: the look of one venue tile on a city card.
type AppTile = {
  key: string;
  label: string;
  owner: string | null;
  figure: string;
  note?: string;
  wealth: string | null;
  best?: boolean;
};

function VenueIcon({ k }: { k: string }) {
  const p = { width: 17, height: 17, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  switch (k) {
    case "Slots":
      return (
        <svg {...p}>
          <rect x="3" y="6" width="18" height="12" rx="2.5" />
          <path d="M9 6v12M15 6v12" />
        </svg>
      );
    case "Roulette":
      return (
        <svg {...p}>
          <circle cx="12" cy="12" r="8.5" />
          <circle cx="12" cy="12" r="2.5" />
          <path d="M12 3.5v6M12 14.5v6M3.5 12h6M14.5 12h6" />
        </svg>
      );
    case "Factory":
      return (
        <svg {...p}>
          <path d="M10 21V9.5C10 6.5 11 4.5 12 3c1 1.5 2 3.5 2 6.5V21zM8.5 21h7" />
        </svg>
      );
    case "Racetrack":
      return (
        <svg {...p}>
          <path d="M5 21V4M5 4h13l-2.5 4L18 12H5" />
        </svg>
      );
    case "Blackjack":
      return (
        <svg {...p}>
          <rect x="6" y="3.5" width="12" height="17" rx="2.5" />
          <path d="M12 9c-2 2-3 3-3 4.2a1.6 1.6 0 0 0 3 .8 1.6 1.6 0 0 0 3-.8C15 12 14 11 12 9zM12 14v3" />
        </svg>
      );
    case "Keno":
      return (
        <svg {...p}>
          <circle cx="6" cy="6" r="1.4" />
          <circle cx="12" cy="6" r="1.4" />
          <circle cx="18" cy="6" r="1.4" />
          <circle cx="6" cy="12" r="1.4" />
          <circle cx="12" cy="12" r="1.4" />
          <circle cx="18" cy="12" r="1.4" />
          <circle cx="6" cy="18" r="1.4" />
          <circle cx="12" cy="18" r="1.4" />
          <circle cx="18" cy="18" r="1.4" />
        </svg>
      );
    case "Poker":
      return (
        <svg {...p}>
          <path d="M12 3.5l6 8.5-6 8.5-6-8.5z" />
        </svg>
      );
    default:
      return (
        <svg {...p}>
          <circle cx="12" cy="5" r="1.4" />
          <circle cx="8.5" cy="11" r="1.4" />
          <circle cx="15.5" cy="11" r="1.4" />
          <circle cx="5" cy="17" r="1.4" />
          <circle cx="12" cy="17" r="1.4" />
          <circle cx="19" cy="17" r="1.4" />
        </svg>
      );
  }
}

function AppCityCard({
  city,
  region,
  don,
  raided,
  raidLeft,
  tiles
}: {
  city: string;
  region: string;
  don: string | null;
  raided: boolean;
  raidLeft: string;
  tiles: AppTile[];
}) {
  const [noImg, setNoImg] = useState(false);
  return (
    <div style={{ padding: "0 2px" }}>
      <div
        style={{
          borderRadius: 18,
                    padding: 12,
          border: raided ? "1px solid #e0453a" : "1px solid #5a4d28",
          background: "linear-gradient(180deg, #2a352f 0%, #1a221e 100%)",
          boxShadow: "0 6px 18px rgba(0,0,0,0.35)"
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {!noImg && (
            <div
              style={{
                flex: "0 0 auto",
                width: 62,
                height: 62,
                borderRadius: 16,
                background: "#222c27",
                border: "1px solid #3a3a28",
                display: "flex",
                alignItems: "center",
                justifyContent: "center"
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/images/cities/${city.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.webp`}
                alt=""
                onError={() => setNoImg(true)}
                style={{ display: "block", height: 46, width: 46, objectFit: "contain" }}
              />
            </div>
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontFamily: "Georgia, serif", fontSize: 22, fontWeight: 700, lineHeight: 1.15, color: "#f7efdb" }}>{city}</div>
            <div style={{ fontSize: 12, color: "#b7ad93", lineHeight: 1.3 }}>{region}</div>
          </div>
          {raided ? (
            <div
              style={{
                flex: "0 0 auto",
                display: "flex",
                alignItems: "center",
                gap: 6,
                padding: "5px 10px",
                borderRadius: 999,
                background: "#3a1511",
                border: "1px solid #e0453a",
                color: "#ffd9d2",
                fontSize: 11,
                fontWeight: 700,
                fontVariantNumeric: "tabular-nums"
              }}
            >
              <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: "50%", background: "#e0453a", animation: "rrSirenRed 1.4s ease-in-out infinite" }} />
              Raid {raidLeft}
              <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: "50%", background: "#4a8fe0", animation: "rrSirenBlue 1.4s ease-in-out infinite" }} />
            </div>
          ) : (
            <div style={{ flex: "0 0 auto", padding: "5px 10px", borderRadius: 999, background: "#1d3828", color: "#8fd18f", fontSize: 11, fontWeight: 700 }}>Calm</div>
          )}
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            marginTop: 10,
            padding: "7px 10px",
            borderRadius: 12,
            background: "#1c2420",
            border: "1px solid #33392f",
            fontSize: 12
          }}
        >
          <span style={{ color: "#c9c9c0", fontWeight: 700, letterSpacing: 0.4 }}>City Don</span>
          <span style={{ marginLeft: "auto", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {don ? (
              <Link href={`/profile/${encodeURIComponent(don)}`} style={{ color: "#f7efdb", fontWeight: 700, textDecoration: "none" }}>
                {don}
              </Link>
            ) : (
              <span style={{ color: "#8a8470", fontStyle: "italic" }}>Nobody yet</span>
            )}
          </span>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8, marginTop: 8 }}>
        {tiles.map((t) => (
          <div
            key={t.key}
            style={{
              minWidth: 0,
              borderRadius: 14,
              padding: "9px 10px 10px",
              background: "#1c2420",
              border: t.best ? "1px solid #4f8a47" : t.owner ? "1px solid #33392f" : "1px dashed #4a4630"
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 6, color: "#e4c04d" }}>
              <VenueIcon k={t.key} />
              <span style={{ fontSize: 11, color: "#b7ad93", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{t.label}</span>
            </div>
            <div style={{ marginTop: 6, fontSize: 14, fontWeight: 700, lineHeight: 1.25, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {t.owner ? (
                t.owner === "Rumrunners" ? (
                  <span style={{ color: "#f7efdb" }}>{t.owner}</span>
                ) : (
                  <Link href={`/profile/${encodeURIComponent(t.owner)}`} style={{ color: "#f7efdb", textDecoration: "none" }}>
                    {t.owner}
                  </Link>
                )
              ) : (
                <span style={{ color: "#8a8470", fontStyle: "italic", fontWeight: 400 }}>For sale</span>
              )}
            </div>
            <div style={{ fontSize: 12, lineHeight: 1.3, color: t.best || !t.owner ? "#a6f09c" : "#b7ad93" }}>
              {t.figure}
              {t.note ? <em style={{ color: "#8f8a76" }}> {t.note}</em> : null}
            </div>
            {t.wealth && <div style={{ fontSize: 10, color: "#8f8a76", lineHeight: 1.3 }}>{t.wealth}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}

// App only: one city at a time. A row of city chips on top, swipe sideways (each swipe lands on exactly one city),
// or tap a chip or a dot. A little red dot on a chip means that city is being raided.
function CityCarousel({ names, cards, jumpTo, raidCity }: { names: string[]; cards: ReactNode[]; jumpTo: string | null; raidCity: string | null }) {
  const scroller = useRef<HTMLDivElement>(null);
  const chips = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const last = names.length - 1;

  const go = useCallback(
    (i: number, smooth = true) => {
      const el = scroller.current;
      if (!el) return;
      const n = Math.max(0, Math.min(last, i));
      el.scrollTo({ left: n * el.clientWidth, behavior: smooth ? "smooth" : "auto" });
    },
    [last]
  );

  // Open on the city you were last looking at.
  useEffect(() => {
    try {
      const saved = Number(sessionStorage.getItem("rr-city-at"));
      if (saved > 0 && saved <= last) {
        go(saved, false);
        setAt(saved);
      }
    } catch {}
  }, [go, last]);

  // A police raid starts somewhere: take the player straight to that city.
  useEffect(() => {
    if (!jumpTo) return;
    const i = names.indexOf(jumpTo);
    if (i >= 0) go(i);
  }, [jumpTo, names, go]);

  // Keep the chosen chip in view in the chip row.
  useEffect(() => {
    const row = chips.current;
    const chip = row?.children[at] as HTMLElement | undefined;
    if (!row || !chip) return;
    row.scrollTo({ left: chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2, behavior: "smooth" });
  }, [at]);

  function onScroll() {
    const el = scroller.current;
    if (!el || !el.clientWidth) return;
    const i = Math.max(0, Math.min(last, Math.round(el.scrollLeft / el.clientWidth)));
    if (i !== at) {
      setAt(i);
      try {
        sessionStorage.setItem("rr-city-at", String(i));
      } catch {}
    }
  }

  return (
    <div style={{ marginTop: 6 }}>
      <div ref={chips} className="rr-city-scroll" style={{ display: "flex", gap: 6, overflowX: "auto", scrollbarWidth: "none", padding: "2px 2px 8px" }}>
        {names.map((n, i) => (
          <button
            key={n}
            type="button"
            onClick={() => go(i)}
            style={{
              flex: "0 0 auto",
              display: "flex",
              alignItems: "center",
              gap: 6,
              padding: "6px 13px",
              borderRadius: 999,
              border: i === at ? "1px solid #e4c04d" : "1px solid #3a3a2a",
              background: i === at ? "#e4c04d" : "#1c2420",
              color: i === at ? "#1a1608" : "#b7ad93",
              fontSize: 12,
              fontWeight: i === at ? 700 : 400,
              cursor: "pointer",
              WebkitTapHighlightColor: "transparent",
              transition: "background 0.2s ease, color 0.2s ease"
            }}
          >
            {n}
            {raidCity === n && <span aria-label="Police raid" style={{ width: 7, height: 7, borderRadius: "50%", background: "#e0453a" }} />}
          </button>
        ))}
      </div>
      <div
        ref={scroller}
        onScroll={onScroll}
        className="rr-city-scroll"
        style={{
          display: "flex",
          overflowX: "auto",
          scrollSnapType: "x mandatory",
          overscrollBehaviorX: "contain",
          scrollbarWidth: "none",
          WebkitOverflowScrolling: "touch"
        }}
      >
        {cards.map((card, i) => (
          <div
            key={names[i]}
            aria-hidden={i !== at}
            style={{
              flex: "0 0 100%",
              minWidth: 0,
              scrollSnapAlign: "start",
              scrollSnapStop: "always",
              boxSizing: "border-box",
              opacity: i === at ? 1 : 0.5,
              transform: i === at ? "none" : "scale(0.96)",
              transition: "opacity 0.25s ease, transform 0.25s ease"
            }}
          >
                        {card}
          </div>
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", marginTop: 2, paddingBottom: 6 }}>
        {names.map((n, i) => (
          <button
            key={n}
            type="button"
            aria-label={`Go to ${n}`}
            onClick={() => go(i)}
            style={{ padding: "8px 4px", border: 0, background: "transparent", cursor: "pointer", WebkitTapHighlightColor: "transparent" }}
          >
            <span
              style={{
                display: "block",
                height: 6,
                width: i === at ? 18 : 6,
                borderRadius: 3,
                background: i === at ? "#e4c04d" : "#4a4f49",
                transition: "width 0.25s ease, background 0.25s ease"
              }}
            />
          </button>
        ))}
      </div>
    </div>
  );
}

export function CitiesSection() {
  const { data, error } = useVenues();
  const isApp = useIsApp();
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

  const cards = cities.map((city) => {
          const rows = data.casinos.filter((c) => c.city === city);
          const factory = data.factories.find((f) => f.city === city);
          const raided = raid?.city === city;

          return (
            <div
              key={city}
              style={{
                border: "1px solid #6b5d3a",
                background: "#1f2a25"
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
            best: !!c.ownerId && effBet(c.maxBet) === topBet[c.game]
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
            note: factory.ownerId ? `(${factory.stock.toLocaleString("en-GB")})` : undefined,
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
      <div style={{ ...barStyle, padding: "3px 8px", fontSize: 13, borderBottom: 0, border: "1px solid #b0904a" }}>Cities</div>

      <div style={{ marginTop: 3, border: "1px solid #6b5d3a", borderTop: 0, background: "#1f2a25" }}>
        <TitleRow label="Nation Don" name={data.boss} tone="gold" />
      </div>

      {isApp && raidState.staff ? (
        <details style={{ margin: "6px 0" }}>
          <summary style={{ cursor: "pointer", fontSize: 12, color: "#b7ad93", padding: "4px 2px" }}>Head admin: police raids</summary>
          <RaidBannerView state={raidState} noBanner />
        </details>
      ) : (
        <RaidBannerView state={raidState} noBanner />
      )}

      {isApp ? (
        <CityCarousel names={cities} cards={appCards} jumpTo={raid?.city ?? null} raidCity={raid?.city ?? null} />
      ) : (
        <div style={{ display: "grid", gap: 3, marginTop: 3 }}>{cards}</div>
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
