"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import ItemIcon from "@/components/ItemIcon";
import CarsPanel from "@/components/CarsPanel";

type SlotItem = { type: string; name: string; kind: string; value: number };
type Slot = { key: string; label: string; side: "left" | "right"; item: SlotItem | null };
type Kit = {
  type: string;
  slot: string;
  name: string;
  note: string;
  kind: string;
  value: number;
  detail: string | null;
  strength?: number;
  canWield?: boolean;
  equipped: boolean;
};
type Data = {
  name: string;
  rank: string;
  health: number;
  money: number;
  gold: number;
  bullets: number;
  wealth: string;
  life: {
    crimes: number;
    thefts: number;
    theftFails: number;
    kills: number;
    busts: number;
    ocsDone: number;
    cratesSold: number;
    days: number;
  };
  strengthLevel: number;
  staminaLevel: number;
  agilityLevel: number;
  firepower: number;
  protection: number;
  slots: Slot[];
  kit: Kit[];
};

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;

const bar: CSSProperties = {
  padding: "6px 8px",
  fontFamily: "Georgia, serif",
  fontSize: 15,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038, #4a3820)",
  borderTop: "1px solid #b0904a",
  borderBottom: "1px solid #b0904a",
  textShadow: "0 1px 2px #000",
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center"
};

const SLOT_H = 52;

const slotBox = (filled: boolean, picked: boolean): CSSProperties => ({
  width: "100%",
  height: SLOT_H,
  boxSizing: "border-box",
  padding: 2,
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  textAlign: "center",
  gap: 1,
  overflow: "hidden",
  border: picked ? "1px solid #e4c04d" : "1px solid #4a3a28",
  borderRadius: 4,
  background: filled ? "linear-gradient(180deg, #34322c, #1d1c19)" : "linear-gradient(180deg, #232320, #120d09)",
  boxShadow: "inset 0 1px 3px rgba(0,0,0,0.7)",
  color: filled ? "#f1e8d3" : "#77746a",
  fontSize: 8,
  lineHeight: 1.15,
  textTransform: filled ? "none" : "uppercase",
  letterSpacing: filled ? 0 : 0.6,
  cursor: "pointer",
  fontFamily: "inherit"
});

const slotName: CSSProperties = {
  fontSize: 9,
  lineHeight: 1.1,
  display: "-webkit-box",
  WebkitLineClamp: 2,
  WebkitBoxOrient: "vertical",
  overflow: "hidden",
  wordBreak: "break-word"
};

const smallBtn: CSSProperties = {
  padding: "6px 14px",
  border: "1px solid #a08340",
  borderRadius: 3,
  background: "linear-gradient(180deg, #8a7038, #4a3820)",
  color: "#f7efdb",
  fontFamily: "Georgia, serif",
  fontSize: 13,
  cursor: "pointer"
};


// A simple line-art figure that shows whatever is equipped.
function Figure({ worn }: { worn: Record<string, string | undefined> }) {
  const hat = worn.hat;
  const body = worn.body;
  const guard = worn.guard;
  const home = worn.home;
  const motor = worn.motor;
  const primary = worn.primary;
  const side = worn.sidearm;

  return (
    <svg viewBox="0 0 100 150" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" style={{ maxHeight: 190 }} aria-hidden="true">
      {/* Behind the figure: the door and the car */}
      {home && (
        <g>
          <rect x="74" y="46" width="24" height="102" fill="#3a2f22" stroke="#6b5d3a" />
          <rect x="77" y="52" width="18" height="40" fill="#2a2118" stroke="#8a7a58" />
          <rect x="77" y="98" width="18" height="44" fill="#2a2118" stroke="#8a7a58" />
          <rect x="74" y="70" width="24" height="3" fill="#a08340" />
          <rect x="74" y="118" width="24" height="3" fill="#a08340" />
          <circle cx="79" cy="95" r="1.8" fill="#c9a74a" />
        </g>
      )}
      {motor && (
        <g>
          <path d="M2 140 L2 130 Q10 124 24 124 L40 116 L68 116 L82 126 L98 128 L98 140 Z" fill="#14181a" stroke="#6b5d3a" />
          <path d="M42 119 L66 119 L76 126 L38 126 Z" fill="#26323a" />
          <circle cx="22" cy="141" r="6" fill="#0b0d0e" stroke="#6b5d3a" />
          <circle cx="78" cy="141" r="6" fill="#0b0d0e" stroke="#6b5d3a" />
        </g>
      )}

      {/* Legs and torso */}
      <rect x="30" y="112" width="16" height="32" fill="#1d2420" />
      <rect x="54" y="112" width="16" height="32" fill="#1d2420" />
      <path d="M26 56 Q50 44 74 56 L78 112 L22 112 Z" fill={body === "protection:plated_jacket" ? "#3a4248" : "#2a1e14"} stroke="#55452e" />
      <path d="M44 48 L50 70 L56 48 Z" fill="#e8dfc8" />
      <rect x="47" y="52" width="6" height="20" fill="#7a2a22" />

      {/* Body armour */}
      {body === "protection:plated_jacket" && (
        <g fill="#a08340" stroke="#c9b48a" strokeWidth="0.6">
          <rect x="29" y="60" width="16" height="16" rx="1" />
          <rect x="55" y="60" width="16" height="16" rx="1" />
          <rect x="29" y="80" width="16" height="16" rx="1" />
          <rect x="55" y="80" width="16" height="16" rx="1" />
          <rect x="31" y="100" width="38" height="9" rx="1" />
        </g>
      )}
      {body === "protection:vest" && (
        <g>
          <path d="M30 58 L44 52 L44 108 L30 108 Z" fill="#4d4a3a" stroke="#8a7a58" />
          <path d="M70 58 L56 52 L56 108 L70 108 Z" fill="#4d4a3a" stroke="#8a7a58" />
          <rect x="30" y="76" width="40" height="3" fill="#8a7a58" />
          <rect x="30" y="92" width="40" height="3" fill="#8a7a58" />
        </g>
      )}

      {/* Head, hair and hat */}
      <circle cx="50" cy="34" r="11" fill="#c9b48a" />
      <path d="M39 31 Q50 18 61 31 Q50 25 39 31 Z" fill="#3a2f22" />
      {hat === "protection:steel_hat" && (
        <g>
          <ellipse cx="50" cy="26" rx="19" ry="4" fill="#59636a" stroke="#c9b48a" strokeWidth="0.6" />
          <path d="M36 26 Q36 8 50 8 Q64 8 64 26 Z" fill="#6c777e" stroke="#c9b48a" strokeWidth="0.6" />
          <rect x="36" y="21" width="28" height="3" fill="#17110c" />
        </g>
      )}

      {/* Guard: dog or hired heavy, on the left */}
      {guard === "protection:guard_dog" && (
        <g fill="#2b2118" stroke="#6b5d3a" strokeWidth="0.6">
          <ellipse cx="14" cy="128" rx="12" ry="6" />
          <circle cx="5" cy="121" r="5" />
          <path d="M2 116 L4 111 L7 116 Z" />
          <rect x="6" y="130" width="3" height="14" />
          <rect x="18" y="130" width="3" height="14" />
          <path d="M25 125 L32 118 L29 127 Z" />
        </g>
      )}
      {guard === "protection:bodyguard" && (
        <g fill="#1a1f1c" stroke="#55452e" strokeWidth="0.6">
          <circle cx="11" cy="64" r="7" fill="#b39d78" />
          <rect x="5" y="52" width="12" height="5" fill="#26302a" />
          <path d="M0 76 Q11 68 22 76 L22 112 L0 112 Z" fill="#2a1e14" />
          <rect x="2" y="112" width="8" height="34" />
          <rect x="12" y="112" width="8" height="34" />
        </g>
      )}

      {/* Primary gun, held across the body */}
      {primary === "gun:greener" && (
        <g>
          <line x1="30" y1="100" x2="88" y2="74" stroke="#17110c" strokeWidth="3" />
          <line x1="30" y1="100" x2="50" y2="91" stroke="#7a5230" strokeWidth="5" />
        </g>
      )}
      {primary === "gun:lee_enfield" && (
        <g>
          <line x1="26" y1="102" x2="94" y2="70" stroke="#17110c" strokeWidth="2.4" />
          <line x1="26" y1="102" x2="58" y2="87" stroke="#7a5230" strokeWidth="5" />
          <rect x="52" y="86" width="9" height="5" fill="#17110c" transform="rotate(-25 56 88)" />
        </g>
      )}
      {primary === "gun:thompson" && (
        <g>
          <line x1="28" y1="100" x2="84" y2="76" stroke="#7a5230" strokeWidth="5" />
          <line x1="52" y1="90" x2="90" y2="74" stroke="#17110c" strokeWidth="4" />
          <rect x="56" y="92" width="11" height="11" rx="5" fill="#2a2d2e" stroke="#c9b48a" strokeWidth="0.6" />
          <rect x="70" y="82" width="4" height="9" fill="#7a5230" />
        </g>
      )}

      {/* Sidearm, in the right hand */}
      {side && <line x1="72" y1="60" x2="84" y2="88" stroke="#2a1e14" strokeWidth="6" strokeLinecap="round" />}
      {side && <circle cx="85" cy="90" r="3.5" fill="#c9b48a" />}
      {(side === "gun:webley" || side === "gun:enfield") && (
        <g>
          <rect x="84" y="82" width={side === "gun:webley" ? 16 : 13} height="4" fill="#17110c" />
          <circle cx="86" cy="84" r="3.5" fill="#2a2d2e" stroke="#c9b48a" strokeWidth="0.6" />
          <rect x="82" y="86" width="4" height="9" fill="#5a3a22" />
        </g>
      )}
      {side === "gun:colt" && (
        <g>
          <rect x="83" y="81" width="15" height="5" fill="#17110c" />
          <rect x="82" y="86" width="5" height="10" fill="#222" />
        </g>
      )}
      {side === "gun:mauser" && (
        <g>
          <rect x="83" y="80" width="17" height="3.5" fill="#17110c" />
          <rect x="84" y="83" width="9" height="6" fill="#7a5230" />
          <rect x="82" y="88" width="4" height="8" fill="#222" />
        </g>
      )}
    </svg>
  );
}

// The full character picture for whatever guns are carried. Pictures live in
// public/images/characters/ (nested folders, or all the files loose in that folder).
const PRIMARY_ART: Record<string, { combo: string; solo: string }> = {
  "gun:greener": { combo: "shotgun", solo: "pump-shotgun" },
  "gun:lee_enfield": { combo: "lee-enfield", solo: "bolt-action-rifle" },
  "gun:thompson": { combo: "thompson-drum", solo: "thompson-smg" }
};
const SIDEARM_ART: Record<string, { combo: string; solo: string }> = {
  "gun:webley": { combo: "webley", solo: "webley-revolver" },
  "gun:enfield": { combo: "enfield", solo: "enfield-revolver" },
  "gun:colt": { combo: "colt", solo: "colt-m1911" },
  "gun:mauser": { combo: "mauser", solo: "mauser-c96" }
};

function artPaths(primary?: string, side?: string): string[] {
  const p = primary ? PRIMARY_ART[primary] : undefined;
  const s = side ? SIDEARM_ART[side] : undefined;
  let folder = "unarmed";
  let name = "character";
  if (p && s) {
    folder = "combinations";
    name = `${p.combo}__${s.combo}`;
  } else if (p) {
    folder = "primary";
    name = p.solo;
  } else if (s) {
    folder = "secondary";
    name = s.solo;
  }
  return [
    `/images/characters/${folder}/${name}.png`,
    `/images/characters/${name}.png`
  ];
}

const FADE =
  "linear-gradient(to right, transparent 0%, #000 22%, #000 78%, transparent 100%), linear-gradient(to bottom, transparent 0%, #000 6%, #000 90%, transparent 100%)";

function CharacterArt({ worn }: { worn: Record<string, string | undefined> }) {
  const paths = artPaths(worn.primary, worn.sidearm);
  const key = paths[0];
  const [state, setState] = useState({ key, attempt: 0 });
  const attempt = state.key === key ? state.attempt : 0;

  // No picture found: fall back to the drawn figure.
  if (attempt >= paths.length) return <Figure worn={worn} />;

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={paths[attempt]}
      alt=""
      onError={() => setState({ key, attempt: attempt + 1 })}
      style={{
        display: "block",
        height: 250,
        width: "auto",
        maxWidth: "100%",
        objectFit: "contain",
        // Fade the picture's edges into the panel so there is no visible box.
        WebkitMaskImage: FADE,
        WebkitMaskComposite: "source-in",
        maskImage: FADE,
        maskComposite: "intersect"
      }}
    />
  );
}

export default function CharacterPanel({
  onClose,
  onStats
}: {
  onClose: () => void;
  onStats?: (s: { protection: number; firepower: number }) => void;
}) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [picked, setPicked] = useState("");
  const [busy, setBusy] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  const [delPass, setDelPass] = useState("");
  const [delError, setDelError] = useState("");
  const [sound, setSound] = useState(true);

  useEffect(() => {
    try {
      setSound(localStorage.getItem("rr_sound") !== "off");
    } catch {}
  }, []);

  function toggleSound() {
    const next = !sound;
    setSound(next);
    try {
      localStorage.setItem("rr_sound", next ? "on" : "off");
    } catch {}
  }

  async function deleteAccount() {
    setBusy(true);
    setDelError("");
    try {
      const res = await fetch("/api/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: delPass })
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDelError(d.error ?? "Your account could not be deleted.");
      } else {
        window.location.href = "/login";
        return;
      }
    } catch {
      setDelError("Your account could not be deleted.");
    }
    setBusy(false);
  }
  const [tab, setTab] = useState<"character" | "kit" | "cars" | "stats" | "settings">("character");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/character", { cache: "no-store" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(d.error ?? "Your character could not be loaded.");
        return;
      }
      setData(d);
    } catch {
      setError("Your character could not be loaded.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function act(action: "equip" | "unequip", type: string) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/character", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, type })
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(d.error ?? "That could not be completed.");
      } else {
        setData(d);
        setMessage(d.message ?? "");
        onStats?.({ protection: d.protection, firepower: d.firepower });
        if (action === "unequip") setPicked("");
      }
    } catch {
      setError("That could not be completed.");
    }
    setBusy(false);
  }

  const kitItem = data?.kit.find((k) => k.type === picked) ?? null;
  const slotCol = (side: "left" | "right") =>
    (data?.slots ?? []).filter((s) => s.side === side);

  function tapSlot(s: Slot) {
    if (s.item) {
      setPicked(s.item.type);
      setTab("kit");
    } else setPicked("");
  }
    return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Character"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1000,
        background: "rgba(0,0,0,0.45)",
        display: "flex",
        justifyContent: "center",
        alignItems: "flex-start",
        padding: "52px 22px 12px",
        overflowY: "auto"
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 340,
          boxSizing: "border-box",
          border: "1px solid #6b5d3a",
          background: "#1b1b19",
          color: "#f1e8d3",
          fontSize: 12
        }}
      >
        <div
          style={{
            ...bar,
            padding: "4px 8px",
            justifyContent: "center",
            position: "relative",
            background: "linear-gradient(180deg, #2a2418, #0f0d09)",
            borderTop: "1px solid #6b5d3a",
            borderBottom: "1px solid #6b5d3a",
            fontFamily: "inherit",
            fontSize: 15
          }}
        >
          <strong style={{ letterSpacing: 2 }}>CHARACTER</strong>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            style={{ position: "absolute", right: 8, top: 4, background: "none", border: 0, color: "#f7efdb", fontSize: 20, cursor: "pointer", lineHeight: 1 }}
          >
            ×
          </button>
        </div>

        {!data && !error && <p style={{ padding: 12, margin: 0, color: "#b7ad93" }}>Loading…</p>}
        {error && (
          <p style={{ padding: "8px 10px", margin: 0, color: "#e08a7a" }} role="alert">
            {error}
          </p>
        )}

        {data && (
          <>
            {/* HEADER: WHO YOU ARE AND WHAT YOU'RE WORTH */}
            <div style={{ padding: "8px 10px", background: "linear-gradient(180deg, #26231b, #15130f)", borderBottom: "1px solid #3a372f" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                <span style={{ fontFamily: "Georgia, serif", fontSize: 16, color: "#e8dcc0", textShadow: "0 2px 4px #000", overflowWrap: "anywhere" }}>
                  {data.name}
                </span>
                <span style={{ fontSize: 11, color: "#c69a48", whiteSpace: "nowrap" }}>{data.wealth}</span>
              </div>
              <div style={{ fontSize: 11, color: "#b7ad93", marginBottom: 6 }}>{data.rank}</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 14px", alignItems: "center", fontSize: 12 }}>
                <span>{gbp(data.money)}</span>
                <span style={{ color: "#e4c04d" }}>{data.gold.toLocaleString("en-GB")} gold</span>
                <span style={{ color: "#b7ad93" }}>{data.bullets.toLocaleString("en-GB")} bullets</span>
                <span style={{ color: "#70c0f0" }}>{data.protection}% protection</span>
              </div>
            </div>

            <div style={{ display: "flex", background: "#0f0d09" }}>
              {([
                { key: "character", label: "Character" },
                { key: "kit", label: `Items (${data.kit.length})` },
                { key: "cars", label: "Cars" },
                { key: "stats", label: "Stats" },
                { key: "settings", label: "Settings" }
              ] as const).map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTab(t.key)}
                  style={{
                    flex: 1,
                    padding: "5px 0",
                    fontFamily: "Georgia, serif",
                    fontSize: 11,
                    cursor: "pointer",
                    color: tab === t.key ? "#f7efdb" : "#8f8873",
                    background: tab === t.key ? "linear-gradient(180deg, #8a7038, #4a3820)" : "#120d09",
                    border: "1px solid #6b5d3a",
                    borderTop: 0
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {tab === "character" && (
            <>
            {/* STAGE: SLOTS AROUND THE FIGURE */}
            <div
              style={{
                // One dark backdrop across the whole stage, deepest behind the figure, so the portrait blends in.
                background: "radial-gradient(ellipse 62% 56% at 50% 46%, #0b0b0a 0%, #121211 42%, #1b1b19 78%, #1f1f1d 100%)",
                borderBottom: "1px solid #3a372f"
              }}
            >
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "56px 1fr 56px",
                  gap: 6,
                  padding: "8px 8px 6px"
                }}
              >
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <button
                    type="button"
                    title="Protection"
                    onClick={() => {
                      setPicked("");
                      setTab("kit");
                    }}
                    style={slotBox(data.protection > 0, false)}
                  >
                    <span style={{ fontSize: 8, textTransform: "uppercase", letterSpacing: 0.6, color: "#77746a" }}>Protection</span>
                    <span style={{ color: "#70c0f0", fontSize: 14, fontWeight: 700 }}>{data.protection}%</span>
                    <span style={{ fontSize: 8, color: "#77746a" }}>{slotCol("left").filter((x) => x.item).length} worn</span>
                  </button>
                </div>

                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", minWidth: 0, minHeight: 0 }}>
                  <div style={{ flex: 1, minHeight: 0, width: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <CharacterArt worn={Object.fromEntries(data.slots.map((sl) => [sl.key, sl.item?.type]))} />
                  </div>
                  <div
                    aria-label={`Health ${data.health}%`}
                    style={{
                      position: "relative",
                      width: "100%",
                      height: 13,
                      background: "#1a1210",
                      border: "1px solid #55503f",
                      borderRadius: 7,
                      overflow: "hidden"
                    }}
                  >
                    <div
                      style={{
                        height: "100%",
                        width: `${Math.max(0, Math.min(100, data.health))}%`,
                        background:
                          data.health > 50
                            ? "linear-gradient(180deg, #6fd34a, #2f8a22)"
                            : data.health > 25
                              ? "linear-gradient(180deg, #e0b24a, #8a6416)"
                              : "linear-gradient(180deg, #d64a3a, #7a1c12)"
                      }}
                    />
                    <span style={{ position: "absolute", inset: 0, textAlign: "right", paddingRight: 6, fontSize: 9, lineHeight: "11px", fontWeight: 700, color: "#fff", textShadow: "0 1px 1px #000" }}>
                      {data.health}%
                    </span>
                  </div>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  {slotCol("right").map((s) => (
                    <button
                      key={s.key}
                      type="button"
                      title={s.item?.name ?? s.label}
                      onClick={() => tapSlot(s)}
                      style={slotBox(!!s.item, !!s.item && s.item.type === picked)}
                    >
                      {s.item ? (
                        <>
                          <ItemIcon
                            typeKey={s.item.type}
                            size={34}
                            fallback={<strong style={slotName}>{s.item.name}</strong>}
                          />
                          <span style={{ color: "#e4c04d", fontSize: 9 }}>Attack {s.item.value}</span>
                        </>
                      ) : (
                        s.label
                      )}
                    </button>
                  ))}
                </div>
              </div>

            </div>

            {/* ATTRIBUTES, FIREPOWER AND DEFENCE */}
            <div style={{ display: "flex", gap: 6, padding: 8, background: "#262624", borderBottom: "1px solid #3a372f" }}>
              <div
                aria-hidden="true"
                style={{
                  writingMode: "vertical-rl",
                  transform: "rotate(180deg)",
                  fontSize: 9,
                  letterSpacing: 2,
                  color: "#a8a59a",
                  textAlign: "center",
                  flexShrink: 0
                }}
              >
                ATTRIBUTES
              </div>
              <div style={{ flex: 1, minWidth: 0, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <div style={{ border: "1px solid #3d3b34", background: "#120d09", borderRadius: 3, padding: "6px 10px", lineHeight: 1.5, fontSize: 12 }}>
                  <div><span style={{ display: "inline-block", width: 18 }}>{data.strengthLevel}</span><span style={{ color: "#f0a030" }}>Strength</span></div>
                  <div><span style={{ display: "inline-block", width: 18 }}>{data.staminaLevel}</span><span style={{ color: "#f0a030" }}>Stamina</span></div>
                  <div><span style={{ display: "inline-block", width: 18 }}>{data.agilityLevel}</span><span style={{ color: "#f0a030" }}>Agility</span></div>
                </div>

                <div style={{ textAlign: "center", minWidth: 0 }}>
                  <div style={{ display: "flex", justifyContent: "space-around" }}>
                    <div>
                      <div style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.1, color: "#f0c040" }}>{data.firepower}</div>
                      <div style={{ fontSize: 11, color: "#d4d0c4" }}>Firepower</div>
                    </div>
                    <div>
                      <div style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.1, color: "#70c0f0" }}>{data.protection}%</div>
                      <div style={{ fontSize: 11, color: "#d4d0c4" }}>Defence</div>
                    </div>
                  </div>
                  <div style={{ position: "relative", height: 13, marginTop: 7, background: "#2a1210", border: "1px solid #55503f", borderRadius: 3, overflow: "hidden" }}>
                    <div style={{ width: `${Math.max(0, Math.min(100, data.health))}%`, height: "100%", background: "linear-gradient(180deg, #e04030, #801810)" }} />
                    <span style={{ position: "absolute", inset: 0, fontSize: 9, lineHeight: "12px", fontWeight: 700, color: "#fff", textShadow: "0 1px 1px #000" }}>
                      {data.health} / 100
                    </span>
                  </div>
                  <div style={{ position: "relative", height: 13, marginTop: 4, background: "#120d09", border: "1px solid #3d3b34", borderRadius: 3, overflow: "hidden" }}>
                    <div style={{ width: `${Math.max(0, Math.min(100, data.protection))}%`, height: "100%", background: "linear-gradient(180deg, #4c8ac0, #234a70)" }} />
                    <span style={{ position: "absolute", inset: 0, fontSize: 9, lineHeight: "12px", fontWeight: 700, color: "#fff", textShadow: "0 1px 1px #000" }}>
                      {data.protection} / 100
                    </span>
                  </div>
                </div>
              </div>
            </div>

            </>
            )}

            {tab === "cars" && <CarsPanel />}
                        {tab === "stats" && (
              <div style={{ padding: 8, display: "grid", gap: 4 }}>
                {([
                  ["Days in this life", data.life.days],
                  ["Crimes committed", data.life.crimes],
                  ["Cars stolen", data.life.thefts],
                  ["Thefts failed", data.life.theftFails],
                  ["Players killed", data.life.kills],
                  ["Prisoners broken out", data.life.busts],
                  ["Organised crimes done", data.life.ocsDone],
                  ["Crates of booze sold", data.life.cratesSold]
                ] as const).map(([label, value]) => (
                  <div
                    key={label}
                    style={{ display: "flex", justifyContent: "space-between", padding: "5px 8px", border: "1px solid #3d3b34", background: "#232321", fontSize: 12 }}
                  >
                    <span style={{ color: "#b7ad93" }}>{label}</span>
                    <strong style={{ color: "#e8dcc0" }}>{value.toLocaleString("en-GB")}</strong>
                  </div>
                ))}
              </div>
            )}

            {tab === "settings" && (
              <div style={{ padding: 8, display: "grid", gap: 6 }}>
                <button
                  type="button"
                  disabled
                  style={{ ...smallBtn, opacity: 0.45, cursor: "default", textAlign: "left", display: "flex", justifyContent: "space-between" }}
                >
                  <span>Buy gold</span>
                  <span style={{ fontSize: 11 }}>Coming with the app</span>
                </button>

                <button
                  type="button"
                  onClick={toggleSound}
                  style={{ ...smallBtn, textAlign: "left", display: "flex", justifyContent: "space-between" }}
                >
                  <span>Sound</span>
                  <span style={{ fontSize: 12 }}>{sound ? "On" : "Off"}</span>
                </button>

                <div style={{ ...smallBtn, opacity: 0.45, cursor: "default", display: "flex", justifyContent: "space-between" }}>
                  <span>Notifications</span>
                  <span style={{ fontSize: 11 }}>Coming soon</span>
                </div>

                <a href="/termsofservice" style={{ ...smallBtn, textDecoration: "none", display: "block" }}>
                  Terms of service
                </a>
                <a href="/helpdesk" style={{ ...smallBtn, textDecoration: "none", display: "block" }}>
                  Help desk and reports
                </a>
                <a href="/logout" style={{ ...smallBtn, textDecoration: "none", display: "block" }}>
                  Sign out
                </a>

                <div style={{ marginTop: 10, border: "1px solid #6a2a22", background: "#1d1210", padding: 8 }}>
                  <strong style={{ fontFamily: "Georgia, serif", color: "#e08a7a" }}>Delete my account</strong>
                  <p style={{ margin: "4px 0 8px", fontSize: 11, color: "#b7ad93" }}>
                    This permanently erases your account and everything in it. It cannot be undone.
                  </p>
                  {!delOpen ? (
                    <button
                      type="button"
                      onClick={() => setDelOpen(true)}
                      style={{ ...smallBtn, background: "linear-gradient(180deg, #8a2f24, #4a1812)", borderColor: "#a04a3c", fontSize: 12, padding: "5px 12px" }}
                    >
                      Delete my account
                    </button>
                  ) : (
                    <div style={{ display: "grid", gap: 6 }}>
                      <input
                        type="password"
                        value={delPass}
                        onChange={(e) => setDelPass(e.target.value)}
                        placeholder="Enter your password to confirm"
                        autoComplete="current-password"
                        style={{ padding: "6px 8px", background: "#0f0d09", border: "1px solid #6b5d3a", color: "#f1e8d3", fontSize: 16, borderRadius: 3 }}
                      />
                      {delError && <span style={{ color: "#e08a7a", fontSize: 12 }}>{delError}</span>}
                      <div style={{ display: "flex", gap: 6 }}>
                        <button
                          type="button"
                          disabled={busy || !delPass}
                          onClick={deleteAccount}
                          style={{ ...smallBtn, background: "linear-gradient(180deg, #8a2f24, #4a1812)", borderColor: "#a04a3c", fontSize: 12, padding: "5px 12px" }}
                        >
                          Erase everything
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDelOpen(false);
                            setDelPass("");
                            setDelError("");
                          }}
                          style={{ ...smallBtn, fontSize: 12, padding: "5px 12px" }}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}


            {tab === "kit" && (
            <>
            {/* SELECTED ITEM */}
            <div style={{ padding: "8px 8px 0" }}>
              {kitItem ? (
                <>
                  <div style={{ fontFamily: "Georgia, serif", fontSize: 14, color: "#e8dcc0", marginBottom: 6 }}>
                    {kitItem.name}
                    {kitItem.detail && <span style={{ color: "#b7ad93", fontSize: 12 }}> · {kitItem.detail}</span>}
                  </div>
                  <div style={{ border: "1px solid #3d3b34", background: "#232321", padding: "8px 10px", borderRadius: 3, fontSize: 12, lineHeight: 1.4 }}>
                    <div style={{ color: "#b7ad93" }}>{kitItem.note}</div>
                    <div style={{ marginTop: 6 }}>
                      {kitItem.kind === "gun" ? `Attack ${kitItem.value}` : `+${kitItem.value}% protection`}
                      {kitItem.kind === "gun" && (kitItem.strength ?? 0) > 0 && (
                        <span style={{ color: kitItem.canWield === false ? "#e4c04d" : "#b7ad93" }}>
                          {" "}· Needs Strength {kitItem.strength}
                        </span>
                      )}
                    </div>
                    {kitItem.equipped && <div style={{ marginTop: 4, color: "#9be39f" }}>Currently worn</div>}
                  </div>
                  <div style={{ marginTop: 8 }}>
                    {kitItem.equipped ? (
                      <button type="button" disabled={busy} onClick={() => act("unequip", kitItem.type)} style={smallBtn}>
                        Put away
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy || kitItem.canWield === false}
                        onClick={() => act("equip", kitItem.type)}
                        style={{ ...smallBtn, opacity: kitItem.canWield === false ? 0.45 : 1 }}
                      >
                        Equip
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <p style={{ margin: 0, textAlign: "center", color: "#6f6a58" }}>Select an item</p>
              )}
              {message && <p style={{ margin: "6px 0 0", color: "#9be39f", fontSize: 12 }}>{message}</p>}
            </div>

            {/* WHAT YOU OWN: SMALL BOXES */}
            <div style={{ padding: 8 }}>
              {data.kit.length === 0 ? (
                <p style={{ margin: 0, color: "#b7ad93", fontSize: 12 }}>Nothing yet. Buy guns and protection in the Store.</p>
              ) : (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, padding: 6, border: "1px solid #3d3b34", background: "#161614", borderRadius: 3 }}>
                  {data.kit.map((k) => (
                    <button
                      key={k.type}
                      type="button"
                      title={k.name}
                      onClick={() => setPicked(k.type)}
                      style={{
                        width: 46,
                        height: 46,
                        padding: 2,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        boxSizing: "border-box",
                        border: picked === k.type ? "2px solid #e4c04d" : "1px solid #4a3a28",
                        borderRadius: 3,
                        background: "linear-gradient(180deg, #34322c, #1d1c19)",
                        opacity: k.equipped ? 0.35 : 1,
                        filter: k.equipped ? "grayscale(1)" : "none",
                        cursor: "pointer",
                        overflow: "hidden"
                      }}
                    >
                      <ItemIcon
                        typeKey={k.type}
                        size={38}
                        fallback={<span style={{ fontSize: 8, color: "#f1e8d3", lineHeight: 1.1 }}>{k.name}</span>}
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
            </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
