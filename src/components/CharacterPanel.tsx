"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import ItemIcon from "@/components/ItemIcon";
import { commas } from "@/lib/commas";
import LootboxReveal, { type LootReveal } from "@/components/LootboxReveal";
import PresentReveal from "@/components/PresentReveal";
import { characterSrcs } from "@/lib/character";
import Link from "next/link";
import { hm } from "@/lib/safehouse";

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
  condition?: number | null;
  equipped: boolean;
};
// Items found on crimes (cigarettes, coffee, beer, a joint, a railway pass, a loot box): tap the tile, then the button.
type Supply = {
  type: string;
  key: string;
  name: string;
  note: string;
  effect: string;
  button: string;
  image: string;
  uses: number; // uses one find gives: 20 for a packet of cigarettes, otherwise 1
  quantity: number; // uses left
  waitLeft: number; // seconds left when the panel last loaded
  waitTotal?: number; // the full wait after a use, in seconds
  wait?: string; // items that share a wait share this name (the two cigarettes)
};
type Data = {
  name: string;
  gender?: string | null;
  rank: string;
  health: number;
  money: number;
  gold: number;
  bullets: number;
  wealth: string;
  retireInHours: number;
  shield?: { left: number; total: number } | null;
  ride?: { name: string; plate: string; city: string; boot: number; loaded: number } | null;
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
  protectionHealth: number;
  slots: Slot[];
  kit: Kit[];
  supplies?: Supply[];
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
  borderRadius: 8,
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

    </svg>
  );
}

// The full character picture for whatever guns are carried. Pictures live in
// public/images/characters/ (nested folders, or all the files loose in that folder).
const WEAPON_ART: Record<string, { folder: string; name: string }> = {
  "gun:webley": { folder: "secondary", name: "webley-revolver" },
  "gun:colt": { folder: "secondary", name: "colt-m1911" },
  "gun:greener": { folder: "primary", name: "pump-shotgun" },
  "gun:lee_enfield": { folder: "primary", name: "bolt-action-rifle" },
  "gun:thompson": { folder: "primary", name: "thompson-smg" },
  // No pictures yet for the Browning and the Hit Squad: the Tommy gun stands in until they are made.
  "gun:browning": { folder: "primary", name: "thompson-smg" },
  "gun:hit_squad": { folder: "primary", name: "thompson-smg" }
};

function artPaths(weapon?: string): string[] {
  const w = weapon ? WEAPON_ART[weapon] : undefined;
  const folder = w ? w.folder : "unarmed";
  const name = w ? w.name : "character";
  return [`/images/characters/${folder}/${name}.png`, `/images/characters/${name}.png`];
}

const FADE =
  "linear-gradient(to right, transparent 0%, #000 22%, #000 78%, transparent 100%), linear-gradient(to bottom, transparent 0%, #000 6%, #000 90%, transparent 100%)";
// A large slot beside the figure: a label, the item's picture, its name and its rating.
function SlotCard({
    label,
  item,
  rating,
  colour,
  onClick
}: {
  label: string;
  item: SlotItem | null;
  rating: string;
  colour: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={item?.name ?? label}
      onClick={onClick}
      style={{
        width: "100%",
        boxSizing: "border-box",
        padding: "5px 6px",
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        gap: 7,
        textAlign: "left",
        border: "1px solid #6b5d3a",
        borderRadius: 8,
        background: item ? "linear-gradient(180deg, #3a372f, #1d1c19)" : "linear-gradient(180deg, #232320, #120d09)",
        boxShadow: "inset 0 1px 3px rgba(0,0,0,0.7), 0 2px 6px rgba(0,0,0,0.5)",
        color: "#f1e8d3",
                cursor: "pointer",
        fontFamily: "inherit"
      }}
    >
      <span
        style={{
          width: 42,
          height: 42,
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          border: "1px solid #4a3a28",
          borderRadius: 4,
          background: "#0f0d09"
        }}
      >
        {item ? (
          <ItemIcon typeKey={item.type} size={38} fallback={<strong style={slotName}>{item.name}</strong>} />
        ) : (
          <span style={{ fontSize: 16, color: "#4a4638" }}>+</span>
        )}
      </span>
      <span style={{ display: "flex", flexDirection: "column", gap: 1, minWidth: 0 }}>
        <span style={{ fontSize: 8, letterSpacing: 1.6, textTransform: "uppercase", color: "#c69a48" }}>{label}</span>
        <span style={{ ...slotName, fontSize: 10, color: item ? "#e8dcc0" : "#77746a" }}>{item ? item.name : "Nothing"}</span>
        <span style={{ fontSize: 11, fontWeight: 700, color: item ? colour : "#4a4638" }}>{item ? rating : "—"}</span>
      </span>
    </button>
  );
}

// The drawn figure still shows a hat, jacket, dog and so on: work out which from the one protection worn.
const DRAWN_AS: Record<string, string> = {
  "protection:leather_coat": "body",
  "protection:plated_jacket": "body",
  "protection:vest": "body",
  "protection:guard_dog": "guard",
  "protection:bodyguard": "guard",
  "protection:iron_door": "home",
  "protection:limousine": "motor"
};
function wornFor(slots: Slot[]): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {};
  for (const sl of slots) {
    if (!sl.item) continue;
    out[sl.key === "protection" ? DRAWN_AS[sl.item.type] ?? "body" : sl.key] = sl.item.type;
  }
  return out;
}

// The picture stage is built in layers, every layer the same size so the man never moves:
// a soft glow on the dark panel, then the door or limousine behind him, then the man (his weapon and his
// protection decide which picture), then the dog, heavy or hit squad beside him.
const WEAPON_FOLDER: Record<string, string> = {
  "gun:webley": "webley",
  "gun:colt": "colt",
  "gun:greener": "greener",
  "gun:lee_enfield": "lee-enfield",
  "gun:thompson": "thompson",
  "gun:browning": "browning",
  "gun:hit_squad": "thompson"
};
const LOOK_FILE: Record<string, string> = {
  "protection:leather_coat": "leather-coat",
  "protection:plated_jacket": "plated-jacket",
  "protection:vest": "vest"
};
const BEHIND_FILE: Record<string, string> = {
  "protection:iron_door": "iron_door_soft",
  "protection:limousine": "limousine"
};
const SIDE_FILE: Record<string, string> = {
  "protection:guard_dog": "guard_dog",
  "protection:bodyguard": "bodyguard"
};

const layerStyle: CSSProperties = {
  position: "absolute",
  top: 0,
  left: 0,
  width: "100%",
  height: "100%",
  objectFit: "fill",
  display: "block",
  pointerEvents: "none"
};
function CharacterArt({
  worn,
  weapon,
  protection,
  gender
}: {
  worn: Record<string, string | undefined>;
  weapon?: string;
  protection?: string;
  gender?: string | null;
}) {
  const folder = (weapon && WEAPON_FOLDER[weapon]) || "unarmed";
  const look = (protection && LOOK_FILE[protection]) || "plain";
  // The man's picture, or the woman's (falling back to her plain picture, then the man's, until it is uploaded).
  const srcs = characterSrcs(gender, `${folder}-${look}`);
  const [failed, setFailed] = useState<string[]>([]);
  const found = srcs.find((s) => !failed.includes(s));
  const manSrc = found ?? srcs[srcs.length - 1];
  const behind = protection ? BEHIND_FILE[protection] : undefined;
  // The Hit Squad stands on both sides, so it takes the place of the dog or the heavy.
  const side = weapon === "gun:hit_squad" ? "hit_squad" : protection ? SIDE_FILE[protection] : undefined;
  // No picture at all: use the older single picture, or the drawn figure.
  if (!found) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: "10px 8px" }}>
        <LegacyArt worn={worn} />
      </div>
    );
  }

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        maxWidth: 620,
        margin: "0 auto",
        aspectRatio: "3 / 2",
        overflow: "hidden",
        // A soft glow behind the man, and the edges fade into the panel so there is no visible box.
        background: "radial-gradient(ellipse at 50% 62%, #34301f 0%, #1f1d17 45%, #141311 80%)",
        WebkitMaskImage: FADE,
        WebkitMaskComposite: "source-in",
        maskImage: FADE,
        maskComposite: "intersect"
      }}
    >
      {behind && <Layer src={`/images/scene/${behind}.webp`} />}
            {/* eslint-disable-next-line @next/next/no-img-element */}
      <img key={manSrc} src={manSrc} alt="" draggable={false} onError={() => setFailed((f) => [...f, manSrc])} style={layerStyle} />
      {side && <Layer src={`/images/scene/${side}.webp`} />}
      {/* The guard dog stands beside him even with the Hit Squad behind. */}
      {weapon === "gun:hit_squad" && protection === "protection:guard_dog" && <Layer src="/images/scene/guard_dog.webp" />}
      {/* The hired heavy stands in front on his right, smaller, when the Hit Squad is behind. */}
      {weapon === "gun:hit_squad" && protection === "protection:bodyguard" && <Layer src="/images/scene/bodyguard_small.webp" />}
    </div>
  );
}

function LegacyArt({ worn }: { worn: Record<string, string | undefined> }) {
  const paths = artPaths(worn.primary);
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
  const [found, setFound] = useState<{ kind: string; id: string; name: string; line: string; state: string }[]>([]);
  const [foundPick, setFoundPick] = useState("");
  const [supplyPick, setSupplyPick] = useState("");
  // The prizes from a loot box just opened, shown full screen.
  const [loot, setLoot] = useState<LootReveal[] | null>(null);
  // True when the prizes came out of the birthday present (it has its own unwrapping, not the crate).
  const [lootPresent, setLootPresent] = useState(false);
  // "Open all": the prizes of every box, played back to back. lootAt is the one on screen.
  const [lootAll, setLootAll] = useState<LootReveal[][] | null>(null);
  const [lootAt, setLootAt] = useState(0);
  const [sellPrice, setSellPrice] = useState("");
  const [sellCur, setSellCur] = useState<"cash" | "gold">("cash");
  const [busy, setBusy] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  const [delPass, setDelPass] = useState("");
  const [delError, setDelError] = useState("");
  const [sound, setSound] = useState(true);
  const [retireOpen, setRetireOpen] = useState(false);
  const [retireError, setRetireError] = useState("");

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

  async function retireNow() {
    setBusy(true);
    setRetireError("");
    try {
      const res = await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "suicide", confirm: true })
      });
      if (res.ok) {
        window.location.href = "/";
        return;
      }
      const d = await res.json().catch(() => ({}));
      setRetireError(String(d.error ?? "That did not work."));
    } catch {
      setRetireError("Could not reach the server.");
    }
    setBusy(false);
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
  const [tab, setTab] = useState<"character" | "kit" | "stats" | "settings">("character");
  // Item cool-downs count down live: the time each answer arrived, and a clock that ticks once a second.
  const [loadedAt, setLoadedAt] = useState(() => Date.now());
  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    setLoadedAt(Date.now());
    setNowTick(Date.now());
  }, [data]);
  const anyWaiting = (data?.supplies ?? []).some((x) => x.waitLeft > 0) || (data?.shield?.left ?? 0) > 0;
  useEffect(() => {
    if (!anyWaiting) return;
    const t = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [anyWaiting]);
  const shieldLeft = Math.max(0, (data?.shield?.left ?? 0) - Math.floor((nowTick - loadedAt) / 1000));
  // The Safe House line (Racket Pass): only shown to players who have one.
  const [safe, setSafe] = useState<{ owned: boolean; inside: boolean; leftMs: number; at: number } | null>(null);
  useEffect(() => {
    fetch("/api/safehouse", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setSafe({ owned: Boolean(d.owned), inside: Boolean(d.inside), leftMs: Number(d.leftMs) || 0, at: Date.now() }))
      .catch(() => {});
  }, []);
  const safeLeft = safe ? (safe.inside ? Math.max(0, safe.leftMs - (nowTick - safe.at)) : safe.leftMs) : 0;
  const leftOf = (x: Supply) => Math.max(0, x.waitLeft - Math.floor((nowTick - loadedAt) / 1000));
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

  // Found items (witness statements for now) you could sell. Guns and protection can't be traded.
  const loadFound = useCallback(async () => {
    try {
      const res = await fetch("/api/marketplace/items", { cache: "no-store" });
      const d = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(d.sellable)) setFound(d.sellable);
    } catch {}
  }, []);

  useEffect(() => {
    loadFound(); // on opening, and again whenever you change tab
  }, [tab, loadFound]);

  // Puts the picked found item up for sale: a fixed price on the market, or an opening price in the live auction.
  async function sell(where: "market" | "auction") {
    const price = Number(sellPrice);
    const item = found.find((f) => f.id === foundPick);
    if (!item || !Number.isSafeInteger(price) || price < 1) {
      setError("Pick an item and enter a price first.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const url = where === "market" ? "/api/marketplace/items" : "/api/auction";
      const body = where === "market" ? { action: "list", itemKind: item.kind, itemId: item.id, price, currency: sellCur } : { action: "list", kind: "item", itemKind: item.kind, itemId: item.id, price, currency: sellCur };
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(d.error ?? "That could not be completed.");
      } else {
        setMessage(d.message ?? "Done.");
        setSellPrice("");
        setFoundPick("");
        await loadFound();
        await load(); // the listing fee comes out of your cash
      }
    } catch {
      setError("That could not be completed.");
    }
    setBusy(false);
  }

  // Uses an item. If it gave energy, the energy bar at the top updates straight away.
  async function useSupply(type: string) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/character", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "use", type })
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage(d.error ?? "That could not be used.");
      } else {
        setData(d);
        setMessage(d.message ?? "");
        if (typeof d.energy === "number") window.dispatchEvent(new CustomEvent("rr:energy", { detail: d.energy }));
        if (Array.isArray(d.loot) && d.loot.length > 0) {
          setLootPresent(type === "supply:birthday");
          setLoot(d.loot);
        }
        if (!(d.supplies ?? []).some((x: Supply) => x.type === type)) setSupplyPick("");
      }
    } catch {
      setMessage("That could not be used.");
    }
    setBusy(false);
  }

  // Opens every loot box at once (one trip to the server each), then plays them one after another.
  async function openAllLootboxes(type: string, count: number) {
    setBusy(true);
    setError("");
    setMessage("");
    const all: LootReveal[][] = [];
    let last: typeof data = null;
    let failure = "";
    try {
      for (let i = 0; i < count; i++) {
        const res = await fetch("/api/character", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "use", type }) });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          failure = d.error ?? "That could not be used.";
          break;
        }
        last = d;
        if (Array.isArray(d.loot) && d.loot.length > 0) all.push(d.loot);
      }
    } catch {
      failure = "That could not be used.";
    }
    if (last) setData(last);
    if (all.length > 0) {
      setLootPresent(false);
      setLootAt(0);
      if (all.length === 1) {
        setLoot(all[0]);
      } else {
        setLootAll(all);
        setLoot(all[0]);
      }
      setMessage(failure ? `Opened ${all.length}. ${failure}` : `Opened ${all.length} loot boxes.`);
    } else if (failure) setMessage(failure);
    if (!(last?.supplies ?? []).some((x: Supply) => x.type === type)) setSupplyPick("");
    setBusy(false);
  }

  function nextLoot() {
    if (lootAll && lootAt + 1 < lootAll.length) {
      setLootAt(lootAt + 1);
      setLoot(lootAll[lootAt + 1]);
    } else {
      setLoot(null);
      setLootAll(null);
      setLootAt(0);
    }
  }

  const supplies = data?.supplies ?? [];
  const supplyItem = supplies.find((x) => x.type === supplyPick) ?? null;
  // The cool-down chips under the protection timer: one for each kind of item held that has a wait (both cigarettes share one).
  const coolGroups: { wait: string; label: string; sign: string; type: string; count: number; left: number; total: number }[] = [];
  for (const x of supplies) {
    if (!x.waitTotal || x.waitTotal <= 0) continue;
    const wait = x.wait ?? x.key;
    const g = coolGroups.find((o) => o.wait === wait);
    if (g) {
      g.count += x.quantity;
      continue;
          }
    coolGroups.push({ wait, label: WAIT_LABEL[wait] ?? x.name, sign: SUPPLY_SIGN[x.key] ?? "•", type: x.type, count: x.quantity, left: leftOf(x), total: x.waitTotal });
  }
  const kitItem = data?.kit.find((k) => k.type === picked) ?? null;
  const foundItem = found.find((f) => f.id === foundPick) ?? null;
  const slotCol = (side: "left" | "right") =>
    (data?.slots ?? []).filter((s) => s.side === side);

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
          borderRadius: 9,
          overflow: "hidden",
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
            <div style={{ padding: "10px 10px 8px", background: "linear-gradient(180deg, #221f17, #15130f)", borderBottom: "1px solid #3a372f" }}>
              <div style={{ textAlign: "center", fontFamily: "Georgia, serif", fontSize: 20, color: "#e8dcc0", textShadow: "0 2px 4px #000", overflowWrap: "anywhere", lineHeight: 1.1 }}>
                {data.name}
              </div>
              <div style={{ textAlign: "center", fontSize: 11, color: "#b7ad93", marginTop: 3, letterSpacing: 0.4 }}>
                {data.rank} <span style={{ color: "#6b5d3a" }}>·</span> <span style={{ color: "#c69a48" }}>{data.wealth}</span>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr 1fr", gap: 6, marginTop: 8 }}>
                                {([
                  ["Cash", gbp(data.money), "#e8dcc0"],
                  ["Gold", data.gold.toLocaleString("en-GB"), "#e4c04d"],
                  ["Bullets", data.bullets.toLocaleString("en-GB"), "#c9bfa6"]
                ] as const).map(([label, value, colour]) => (
                  <div
                    key={label}
                    style={{ border: "1px solid #3d3b34", background: "#0f0d09", borderRadius: 8, padding: "4px 6px", textAlign: "center", minWidth: 0 }}
                  >
                    <div style={{ fontSize: 9, letterSpacing: 1.2, textTransform: "uppercase", color: "#8f8873" }}>{label}</div>
                    <div style={{ fontSize: 13, color: colour, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{value}</div>
                  </div>
                ))}
              </div>
              {data.shield && shieldLeft > 0 && (
                <div
                  title="No one can shoot you while this lasts. It ends early if you go after another player or are worth £300,000,000 or more."
                  style={{ marginTop: 8, border: "1px solid #2f5a72", background: "linear-gradient(180deg, #10222c, #0a141a)", borderRadius: 3, padding: "5px 8px" }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                    <span style={{ fontSize: 10, letterSpacing: 1.2, textTransform: "uppercase", color: "#8ec9e8", whiteSpace: "nowrap" }}>🛡 New-player protection</span>
                    <span style={{ fontSize: 13, color: "#d6eefa", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{shieldText(shieldLeft)}</span>
                  </div>
                  <div style={{ marginTop: 4, height: 4, background: "#06090b", borderRadius: 2, overflow: "hidden" }}>
                    <div
                      style={{
                        width: `${Math.max(0, Math.min(100, (shieldLeft / data.shield.total) * 100))}%`,
                                                height: "100%",
                        background: "linear-gradient(90deg, #3a86bf, #8ad0f5)"
                      }}
                    />
                  </div>
                  <div style={{ fontSize: 10, color: "#7f9aa8", marginTop: 3 }}>No one can shoot you. Attacking another player ends it.</div>
                </div>
              )}
              {coolGroups.length > 0 && (
                <div style={{ marginTop: 8, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(72px, 1fr))", gap: 5 }}>
                  {coolGroups.map((g) => {
                    const cooling = g.left > 0;
                    const pct = cooling ? Math.max(0, Math.min(100, 100 - (g.left / g.total) * 100)) : 100;
                    const accent = cooling ? "#c69a48" : "#5fbf6a";
                    return (
                      <button
                        key={g.wait}
                        type="button"
                        title={`${g.label}: ${cooling ? `ready in ${coolText(g.left)}` : "ready"} (${g.count} left). Tap to open it.`}
                        onClick={() => {
                          setTab("kit");
                          setSupplyPick(g.type);
                          setPicked("");
                          setFoundPick("");
                          setMessage("");
                        }}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 5,
                          minWidth: 0,
                          padding: "3px 7px 3px 3px",
                          borderRadius: 999,
                          border: `1px solid ${cooling ? "#4a3a28" : "#2f6b44"}`,
                          background: cooling ? "linear-gradient(180deg, #1b160c, #100d07)" : "linear-gradient(180deg, #11261a, #09140d)",
                          boxShadow: cooling ? "none" : "0 0 8px rgba(95,191,106,0.22)",
                          cursor: "pointer",
                          font: "inherit",
                          color: "inherit",
                          textAlign: "left"
                        }}
                      >
                        <span
                          aria-hidden="true"
                          style={{ width: 24, height: 24, flexShrink: 0, borderRadius: "50%", background: `conic-gradient(${accent} ${pct}%, #2a271f 0)`, display: "grid", placeItems: "center" }}
                        >
                          <span style={{ width: 18, height: 18, borderRadius: "50%", background: "#0f0d09", display: "grid", placeItems: "center", fontSize: 10, lineHeight: 1 }}>{g.sign}</span>
                        </span>
                        <span style={{ display: "flex", flexDirection: "column", minWidth: 0, lineHeight: 1.15 }}>
                          <span style={{ fontSize: 8, letterSpacing: 1, textTransform: "uppercase", color: cooling ? "#8f8873" : "#7fbf8c", whiteSpace: "nowrap" }}>{g.label}</span>
                          <span style={{ fontSize: 12, fontVariantNumeric: "tabular-nums", color: cooling ? "#f1e8d3" : "#a9e8b0", whiteSpace: "nowrap" }}>{cooling ? coolText(g.left) : "Ready"}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
              {safe?.owned && (
                <Link
                  href="/safehouse"
                  onClick={onClose}
                  style={{
                    marginTop: 8,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    border: `1px solid ${safe.inside ? "#2f6b44" : "#6b5d3a"}`,
                    background: safe.inside ? "linear-gradient(180deg, #13281b, #0a130d)" : "linear-gradient(180deg, #221c0e, #120f08)",
                    borderRadius: 8,
                    padding: "5px 8px",
                    textDecoration: "none"
                  }}
                >
                  <span style={{ fontSize: 10, letterSpacing: 1.2, textTransform: "uppercase", color: safe.inside ? "#9fe0b0" : "#cfb27a", whiteSpace: "nowrap" }}>
                    🏠 {safe.inside ? "In safe house" : safeLeft >= 60_000 ? "Safe house ready" : "Safe house used up"}
                  </span>
                  <span style={{ fontSize: 12, color: "#f1e8d3", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                    {safe.inside ? `${hm(safeLeft)} left` : `${hm(safeLeft)} today`} ›
                  </span>
                </Link>
              )}
            </div>

            <div style={{ display: "flex", background: "#0f0d09" }}>
              {([
                { key: "character", label: "Character" },
                { key: "kit", label: `Items (${data.kit.length + found.length + (data.supplies ?? []).length})` },
                { key: "stats", label: "Stats" },
                { key: "settings", label: "Settings" }
              ] as const).map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => {
                    setTab(t.key);
                    if (t.key === "character") load(); // pick up a car you just equipped or put away
                  }}
                  style={{
                    flex: 1,
                    padding: "5px 0",
                    fontFamily: "Georgia, serif",
                    fontSize: 10,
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
            {/* STAGE: THE PICTURE, THEN THE TWO SLOTS IN A ROW UNDER IT */}
            <div style={{ background: "#0b0b0a", borderBottom: "1px solid #3a372f" }}>
              <CharacterArt
                gender={data.gender}
                worn={wornFor(data.slots)}
                weapon={slotCol("right")[0]?.item?.type}
                protection={slotCol("left")[0]?.item?.type}
              />
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 6,
                  padding: "6px 8px 8px"
                }}
              >
                <SlotCard
                  label="Protection"
                  item={slotCol("left")[0]?.item ?? null}
                  rating={data.protectionHealth <= 0 ? "Broken" : `Level ${data.protection}`}
                  colour="#8ad0f5"
                  onClick={() => {
                    setPicked(slotCol("left")[0]?.item?.type ?? "");
                    setTab("kit");
                  }}
                                  />

                <SlotCard
                  label="Weapon"
                  item={slotCol("right")[0]?.item ?? null}
                  rating={`Attack ${slotCol("right")[0]?.item?.value ?? 0}`}
                  colour="#e4c04d"
                  onClick={() => {
                    setPicked(slotCol("right")[0]?.item?.type ?? "");
                    setTab("kit");
                                      }}
                />
              </div>
            </div>

            {/* THE EQUIPPED CAR AND WHAT IS IN ITS BOOT */}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 8,
                padding: "5px 8px",
                background: "#1b1b19",
                borderBottom: "1px solid #3a372f",
                fontSize: 11,
                color: data.ride ? "#f1e8d3" : "#8f8873"
              }}
            >
              {data.ride ? (
                <>
                  <span>
                    {data.ride.name} · {data.ride.city}
                  </span>
                  <span style={{ color: data.ride.loaded > 0 ? "#e4c04d" : "#8f8873" }}>
                    Boot {data.ride.loaded}/{data.ride.boot}
                  </span>
                </>
              ) : (
                <span>No car equipped</span>
              )}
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
                <div style={{ border: "1px solid #3d3b34", background: "#120d09", borderRadius: 8, padding: "6px 10px", lineHeight: 1.5, fontSize: 12 }}>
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
                      <div style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.1, color: "#70c0f0" }}>{data.protection}</div>
                      <div style={{ fontSize: 11, color: "#d4d0c4" }}>Protection</div>
                    </div>
                  </div>
                  <div style={{ position: "relative", height: 13, marginTop: 7, background: "#121a10", border: "1px solid #55503f", borderRadius: 3, overflow: "hidden" }}>
                    <div style={{ width: `${Math.max(0, Math.min(100, data.health))}%`, height: "100%", background: "linear-gradient(180deg, #a6ea86, #4fa83a)" }} />
                    <span style={{ position: "absolute", inset: 0, fontSize: 9, lineHeight: "12px", fontWeight: 700, color: "#fff", textShadow: "0 1px 1px #000" }}>
                      {data.health} / 100
                    </span>
                  </div>
                  <div style={{ position: "relative", height: 13, marginTop: 4, background: "#120d09", border: "1px solid #3d3b34", borderRadius: 3, overflow: "hidden" }}>
                    <div style={{ width: `${slotCol("left")[0]?.item ? Math.max(0, Math.min(100, data.protectionHealth)) : 0}%`, height: "100%", background: "linear-gradient(180deg, #8ad0f5, #3a86bf)" }} />
                    <span style={{ position: "absolute", inset: 0, fontSize: 9, lineHeight: "12px", fontWeight: 700, color: "#fff", textShadow: "0 1px 1px #000" }}>
                      {slotCol("left")[0]?.item ? `${data.protectionHealth} / 100` : "No protection"}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            </>
            )}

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
                <a href="/privacy" style={{ ...smallBtn, textDecoration: "none", display: "block" }}>
                  Privacy policy
                </a>
                <a href="/helpdesk" style={{ ...smallBtn, textDecoration: "none", display: "block" }}>
                  Help desk and reports
                </a>
                <a href="/logout" style={{ ...smallBtn, textDecoration: "none", display: "block" }}>
                  Sign out
                </a>

                <div style={{ marginTop: 10, border: "1px solid #6a2a22", background: "#1d1210", padding: 8 }}>
                  <strong style={{ fontFamily: "Georgia, serif", color: "#e08a7a" }}>Retire character</strong>
                  <p style={{ margin: "4px 0 8px", fontSize: 11, color: "#b7ad93" }}>
                    Retire this character, then revive this username or choose a new name. Everything is lost except your gold.
                    {data.retireInHours > 0 && (
                      <span style={{ display: "block", marginTop: 4, color: "#f0c2b8" }}>
                        Your account must be 24 hours old first. {data.retireInHours} hour(s) to go.
                      </span>
                    )}
                  </p>
                  {!retireOpen ? (
                    <button
                      type="button"
                      disabled={data.retireInHours > 0}
                      onClick={() => setRetireOpen(true)}
                      style={{ ...smallBtn, background: "linear-gradient(180deg, #8a2f24, #4a1812)", borderColor: "#a04a3c", fontSize: 12, padding: "5px 12px", opacity: data.retireInHours > 0 ? 0.5 : 1 }}
                    >
                      Retire
                    </button>
                  ) : (
                    <div style={{ display: "grid", gap: 6 }}>
                      <span style={{ fontSize: 12 }}>Are you sure? This cannot be undone.</span>
                      {retireError && <span style={{ color: "#e08a7a", fontSize: 12 }}>{retireError}</span>}
                      <div style={{ display: "flex", gap: 6 }}>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={retireNow}
                          style={{ ...smallBtn, background: "linear-gradient(180deg, #8a2f24, #4a1812)", borderColor: "#a04a3c", fontSize: 12, padding: "5px 12px" }}
                        >
                          Yes, retire
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                                                        setRetireOpen(false);
                            setRetireError("");
                          }}
                          style={{ ...smallBtn, fontSize: 12, padding: "5px 12px" }}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div style={{ border: "1px solid #6a2a22", background: "#1d1210", padding: 8 }}>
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
                        style={{ padding: "6px 8px", background: "#0f0d09", border: "1px solid #6b5d3a", color: "#f1e8d3", fontSize: 16, borderRadius: 8 }}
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
                  <div style={{ border: "1px solid #3d3b34", background: "#232321", padding: "8px 10px", borderRadius: 8, fontSize: 12, lineHeight: 1.4 }}>
                    <div style={{ color: "#b7ad93" }}>{kitItem.note}</div>
                    <div style={{ marginTop: 6 }}>
                      {kitItem.kind === "gun" ? `Attack ${kitItem.value}` : `Protection level ${kitItem.value}`}
                      {kitItem.kind === "gun" && (kitItem.strength ?? 0) > 0 && (
                        <span style={{ color: kitItem.canWield === false ? "#e4c04d" : "#b7ad93" }}>
                          {" "}· Needs Strength {kitItem.strength}
                        </span>
                      )}
                    </div>
                    {kitItem.kind === "protection" && typeof kitItem.condition === "number" && (
                      <div style={{ marginTop: 4, color: kitItem.condition <= 0 ? "#e08a7a" : "#8ad0f5" }}>
                        Protection health {kitItem.condition}%{kitItem.condition <= 0 ? " · broken, repair it in the Store" : ""}
                      </div>
                    )}
                    {kitItem.equipped && (
                      <div style={{ marginTop: 6, fontSize: 9, letterSpacing: 1.6, textTransform: "uppercase", color: "#c69a48" }}>Equipped</div>
                    )}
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
                  {!kitItem.equipped && (
                    <div style={{ marginTop: 8 }}>
                      <div style={{ display: "flex", gap: 6, alignItems: "center", opacity: 0.4 }}>
                        <span style={{ width: 90, height: 28, boxSizing: "border-box", padding: "0 8px", border: "1px solid #4a3a28", borderRadius: 8, background: "#161614", color: "#6f6a58", fontSize: 13, lineHeight: "26px" }}>Price</span>
                        <button type="button" disabled style={{ ...smallBtn, padding: "5px 10px", fontSize: 12, cursor: "default" }}>Market</button>
                        <button type="button" disabled style={{ ...smallBtn, padding: "5px 10px", fontSize: 12, cursor: "default" }}>Auction</button>
                      </div>
                      <div style={{ marginTop: 4, fontSize: 11, color: "#8f8873" }}>
                        {kitItem.kind === "gun" ? "Guns" : "Protection"} come from the Store and can&apos;t be listed on the Auction House. Sell it back to the Store.
                      </div>
                    </div>
                  )}
                </>
              ) : foundItem ? (
                <>
                  <div style={{ fontFamily: "Georgia, serif", fontSize: 14, color: "#e8dcc0", marginBottom: 6 }}>{foundItem.name}</div>
                  <div style={{ border: "1px solid #3d3b34", background: "#232321", padding: "8px 10px", borderRadius: 8, fontSize: 12, lineHeight: 1.4 }}>
                    <div style={{ color: "#b7ad93" }}>{foundItem.line}</div>
                    <div style={{ marginTop: 6, color: foundItem.state === "Opened" ? "#e0a24f" : "#6fcf6f" }}>{foundItem.state}</div>
                    <div style={{ marginTop: 6, fontSize: 11, color: "#8f8873" }}>Open it under Whack, in the Witness Statements tab, or sell it here. Listing costs 1% of the price (at least £50, or 1 gold). Gold sales pay no sale tax.</div>
                  </div>
                  <div style={{ marginTop: 8, display: "flex", gap: 6, alignItems: "center" }}>
                    <input
                      inputMode="numeric"
                      placeholder={sellCur === "gold" ? "Gold" : "Price"}
                      aria-label="Price to sell for"
                      value={commas(sellPrice)}
                      onChange={(e) => setSellPrice(e.target.value.replace(/\D/g, ""))}
                      style={{ width: 90, height: 28, boxSizing: "border-box", padding: "0 8px", border: "1px solid #4a3a28", borderRadius: 8, background: "#161614", color: "#f1e8d3", fontSize: 16 }}
                    />
                    <button type="button" onClick={() => setSellCur(sellCur === "cash" ? "gold" : "cash")} style={{ ...smallBtn, padding: "5px 8px", fontSize: 12 }}>
                      {sellCur === "cash" ? "£ Cash" : "Gold"}
                    </button>
                    <button type="button" disabled={busy || !sellPrice} onClick={() => sell("market")} style={{ ...smallBtn, padding: "5px 10px", fontSize: 12, opacity: busy || !sellPrice ? 0.45 : 1 }}>
                      Market
                    </button>
                    <button type="button" disabled={busy || !sellPrice} onClick={() => sell("auction")} style={{ ...smallBtn, padding: "5px 10px", fontSize: 12, opacity: busy || !sellPrice ? 0.45 : 1 }}>
                      Auction
                    </button>
                  </div>
                </>
              ) : supplyItem ? (
                <>
                  <div style={{ fontFamily: "Georgia, serif", fontSize: 14, color: "#e8dcc0", marginBottom: 6 }}>
                    {supplyItem.name}
                    <span style={{ color: "#b7ad93", fontSize: 12 }}>
                      {" "}· {supplyItem.uses > 1 ? `${supplyItem.quantity} ${supplyItem.quantity === 1 ? "smoke" : "smokes"} left` : `${supplyItem.quantity} held`}
                    </span>
                  </div>
                                    <div style={{ border: "1px solid #3d3b34", background: "#232321", padding: "8px 10px", borderRadius: 8, fontSize: 12, lineHeight: 1.4 }}>
                    <div style={{ color: "#b7ad93" }}>{supplyItem.note}</div>
                    <div style={{ marginTop: 6, color: "#6fcf6f" }}>{supplyItem.effect}</div>
                    <div style={{ marginTop: 4, fontSize: 11, color: "#8f8873" }}>{supplyItem.key === "birthday" ? "A present from Lawyer." : "Found on crimes."}</div>
                  </div>
                  <div style={{ marginTop: 8, display: "flex", gap: 8, alignItems: "center" }}>
                    <button
                      type="button"
                      disabled={busy || leftOf(supplyItem) > 0}
                      onClick={() => useSupply(supplyItem.type)}
                      style={{ ...smallBtn, opacity: busy || leftOf(supplyItem) > 0 ? 0.45 : 1 }}
                    >
                      {leftOf(supplyItem) > 0 ? `Ready in ${coolText(leftOf(supplyItem))}` : supplyItem.button}
                    </button>
                    {supplyItem.key === "lootbox" && supplyItem.quantity > 1 && (
                      <button type="button" disabled={busy} onClick={() => openAllLootboxes(supplyItem.type, supplyItem.quantity)} style={{ ...smallBtn, opacity: busy ? 0.45 : 1 }}>
                        Open all ({supplyItem.quantity})
                      </button>
                    )}
                    {leftOf(supplyItem) > 0 && supplyItem.waitTotal ? (
                      <span style={{ flex: 1, height: 6, borderRadius: 3, background: "#2a2a26", overflow: "hidden" }}>
                        <span
                          style={{
                            display: "block",
                            height: "100%",
                            width: `${Math.max(0, Math.min(100, 100 - (leftOf(supplyItem) / supplyItem.waitTotal) * 100))}%`,
                            background: "linear-gradient(90deg, #8a7038, #e4c04d)",
                            transition: "width 1s linear"
                          }}
                        />
                      </span>
                    ) : null}
                  </div>
                </>
              ) : (
                <p style={{ margin: 0, textAlign: "center", color: "#6f6a58" }}>Select an item</p>
              )}
              {message && (
                <p style={{ margin: "8px 0 0", padding: "5px 8px", borderLeft: "2px solid #c69a48", background: "#232321", color: "#e8dcc0", fontSize: 11, lineHeight: 1.35 }}>
                  {message}
                </p>
              )}
            </div>

            {/* WHAT YOU OWN: SMALL BOXES */}
            <div style={{ padding: 8 }}>
              {data.kit.length === 0 && found.length === 0 && supplies.length === 0 ? (
                <p style={{ margin: 0, color: "#b7ad93", fontSize: 12 }}>Nothing yet. Buy guns and protection in the Store; things you come by show here too.</p>
              ) : (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, padding: 6, border: "1px solid #3d3b34", background: "#161614", borderRadius: 8 }}>
                  {data.kit.map((k) => (
                    <button
                      key={k.type}
                      type="button"
                      title={k.name}
                      onClick={() => {
                        setPicked(k.type);
                        setFoundPick("");
                        setSupplyPick("");
                      }}
                      style={{
                        width: 46,
                        height: 46,
                        padding: 2,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        boxSizing: "border-box",
                        border: picked === k.type ? "2px solid #e4c04d" : "1px solid #4a3a28",
                        borderRadius: 8,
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
                  {found.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      title={`${f.name}: ${f.line}`}
                      onClick={() => {
                        setFoundPick(f.id);
                        setPicked("");
                        setSupplyPick("");
                      }}
                      style={{
                        width: 46,
                        height: 46,
                        padding: 2,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        boxSizing: "border-box",
                        border: foundPick === f.id ? "2px solid #e4c04d" : "1px solid #4a3a28",
                        borderRadius: 8,
                        background: "linear-gradient(180deg, #34322c, #1d1c19)",
                        fontSize: 24,
                        cursor: "pointer"
                      }}
                    >
                      📜
                    </button>
                  ))}
                  {supplies.map((x) => (
                    <button
                      key={x.type}
                      type="button"
                      title={`${x.name} (${x.quantity})`}
                      onClick={() => {
                        setSupplyPick(x.type);
                        setPicked("");
                        setFoundPick("");
                        setMessage("");
                      }}
                      style={{
                        position: "relative",
                        width: 46,
                        height: 46,
                        padding: 0,
                        boxSizing: "border-box",
                        border: supplyPick === x.type ? "2px solid #e4c04d" : "1px solid #4a3a28",
                        borderRadius: 8,
                        background: "linear-gradient(135deg, #2f8f5f, #0f3d28)",
                        cursor: "pointer",
                        overflow: "hidden"
                      }}
                    >
                      <SupplyTile src={x.image} k={x.key} />
                                            {leftOf(x) > 0 && (
                        // Cooling down: the tile darkens, a clock-hand sweep shows how far through the wait it is, and the time left counts down.
                        <span
                          aria-label={`Ready in ${coolText(leftOf(x))}`}
                          style={{
                            position: "absolute",
                            inset: 0,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            background: x.waitTotal
                              ? `conic-gradient(rgba(0,0,0,0.25) ${Math.max(0, Math.min(100, 100 - (leftOf(x) / x.waitTotal) * 100))}%, rgba(0,0,0,0.72) 0)`
                              : "rgba(0,0,0,0.65)",
                            color: "#f7efdb",
                            fontSize: 10,
                            fontWeight: 700,
                                                        textShadow: "0 1px 2px #000",
                            letterSpacing: 0.2
                          }}
                        >
                          {coolText(leftOf(x))}
                        </span>
                      )}
                      {x.quantity > 1 && (
                        <span style={{ position: "absolute", right: 2, bottom: 1, fontSize: 10, fontWeight: 700, color: "#f7efdb", textShadow: "0 1px 2px #000" }}>
                          {x.quantity}
                        </span>
                      )}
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
      {loot &&
        (lootPresent ? <PresentReveal loot={loot} onClose={() => setLoot(null)} /> : (lootAll ? (
          <LootboxReveal key={lootAt} loot={loot} auto label={`Box ${lootAt + 1} of ${lootAll.length}`} onClose={nextLoot} onSkipAll={() => { const tally = new Map<string, number>(); for (const box of lootAll) for (const pz of box) tally.set(pz.label, (tally.get(pz.label) ?? 0) + 1); setMessage(`You won: ${Array.from(tally.entries()).map(([l, n]) => (n > 1 ? `${n}x ${l}` : l)).join(", ")}.`); setLoot(null); setLootAll(null); setLootAt(0); }} />
        ) : (
          <LootboxReveal loot={loot} onClose={() => setLoot(null)} />
        )))}
    </div>
  );
}
// The shield's time left: "6d 23:59:12", or "23:59:12" on the last day.
function shieldText(secs: number): string {
  const d = Math.floor(secs / 86400);
  const h = Math.floor((secs % 86400) / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  const clock = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return d > 0 ? `${d}d ${clock}` : clock;
}

// A cool-down as a short clock: "1:45" under an hour, "1h 05m" over.
function coolText(secs: number): string {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}:${String(s).padStart(2, "0")}`;
}

// The picture on an item tile, from public/images/items/supplies/. If the picture is missing, a simple sign shows.
const WAIT_LABEL: Record<string, string> = { smoke: "Smoke", coffee: "Coffee", beer: "Beer", joint: "Joint" };
const SUPPLY_SIGN: Record<string, string> = { cigarette: "🚬", cigarettes: "🚬", coffee: "☕", beer: "🍺", joint: "🌿", ticket: "🎫", lootbox: "📦", birthday: "🎁" };
function SupplyTile({ src, k }: { src: string; k: string }) {
    const [failed, setFailed] = useState(false);
  if (failed) {
    return <span style={{ display: "flex", width: "100%", height: "100%", alignItems: "center", justifyContent: "center", fontSize: 22 }}>{SUPPLY_SIGN[k] ?? "❔"}</span>;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      draggable={false}
      onError={() => setFailed(true)}
      style={{ display: "block", width: "100%", height: "100%", objectFit: "cover" }}
    />
  );
}

// One layer of the stage. If its picture is missing it simply is not drawn.
function Layer({ src }: { src: string }) {
  const [failed, setFailed] = useState("");
  if (failed === src) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" draggable={false} onError={() => setFailed(src)} style={layerStyle} />
  );
}
