"use client";

import {
  Fragment,
  useCallback,
  useRef,
  useEffect,
  useState,
  type CSSProperties,
  type ReactNode
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { GameContext } from "@/components/GameContext";
import JailSection from "@/components/Jail";
import JailApp from "@/components/JailApp";
import { useActionStatus, clock } from "@/components/EnergyBar";
import Christmas from "@/christmas/Christmas";
import OpeningScene from "@/components/OpeningScene";
import MissionCatchUp from "@/components/MissionCatchUp";
import CharacterSelect from "@/components/CharacterSelect";
import { storeOpen } from "@/christmas/config";
import CharacterPanel from "@/components/CharacterPanel";
import { CashIcon, GoldIcon } from "@/components/CurrencyIcons";
import CrimePopup from "@/components/CrimePopup";
import FoundItemPop, { type FoundItem } from "@/components/FoundItemPop";
import CasinoManage, { type OwnedCasino } from "@/components/CasinoManage";
import PromotionPopup from "@/components/PromotionPopup";
import RankFilm from "@/components/RankFilm";
import RacketPassAd from "@/components/RacketPassAd";
import DailyRewards from "@/components/DailyRewards";
import Tutorial from "@/components/Tutorial";
import Trailer from "@/components/Trailer";
import BreakoutPopup from "@/components/BreakoutPopup";
import { Banner, slugify } from "@/components/GameImage";
import { wealthStatus } from "@/lib/wealth";
import { isBalanceHeld } from "@/lib/balance-hold";
import MenuTimers from "@/components/MenuTimers";
import MenuApp from "@/components/MenuApp";
import { useIsApp } from "@/lib/useIsApp";
import HomeApp, { type HomeCard } from "@/components/HomeApp";
import ChaosBanner from "@/components/ChaosBanner";
import { rankForLevel, TOP_RANK_LEVEL } from "@/lib/ranks";
import { characterSrcs } from "@/lib/character";
import {
  ENERGY_TICK_MS,
  MAX_STREAK,
  streakFromLogs,
  xpForLevel
} from "@/lib/game";

type Player = {
  username: string;
  rank: string;
  rankLevel: number;
  money: number;
  bank: number;
  gold: number;
  bullets: number;
  health: number;
  protection: number;
  energy: number;
  maxEnergy: number;
  experience: number;
  lastCrimeAt: string | null;
  currentCity: string;
  gender?: string | null;
};

type CrimeLog = {
  crimeType: string;
  success: boolean;
  cashChange: number;
  createdAt: string;
};

type CrimeResult = {
  crimeName: string;
  displayName?: string;
  label: string;
  tier: string;
  sceneTitle: string;
  setup: string;
  result: string;
  success: boolean;
  cashChange: number;
  xpGained: number;
  streak: number;
  streakBonus: number;
  leveledUp: boolean;
  rank: string;
  jailSeconds: number;
};

const TIER_COLOURS: Record<string, string> = {
  perfect: "#e4c04d",
  clean: "#7fe08f",
  messy: "#d9a441",
  backed_off: "#b7ad93",
  got_away: "#e0a07f",
  caught: "#e06b5e"
};

type CrimeTypeStat = {
  crimeType: string;
  attempts: number;
  successes: number;
  cashEarned: number;
};

type CasinoGameStat = {
  game: string;
  plays: number;
  wagered: number;
  returned: number;
  biggestPayout: number;
};

type PlayerStats = {
  crimeByType: CrimeTypeStat[];
  casinoByGame: CasinoGameStat[];
  forumTopics: number;
  forumPosts: number;
  theftWins: number;
  theftFails: number;
  boozeBought: number;
  boozeSold: number;
  boozeSpent: number;
  boozeEarned: number;
  ocsDone: number;
  ocsLed: number;
  ocEarned: number;
  kills: number;
  joinedAt: string | null;
};

const EMPTY_STATS: PlayerStats = {
  crimeByType: [],
  casinoByGame: [],
  forumTopics: 0,
  forumPosts: 0,
  theftWins: 0,
  theftFails: 0,
  boozeBought: 0,
  boozeSold: 0,
  boozeSpent: 0,
  boozeEarned: 0,
  ocsDone: 0,
  ocsLed: 0,
  ocEarned: 0,
  kills: 0,
  joinedAt: null
};

const STAT_CATEGORIES = [
  "Current",
  "Criminal Activity",
  "Economy",
  "Casino",
  "Social"
];

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;

const titleBarStyle: CSSProperties = {
  padding: "3px 8px",
  textAlign: "center",
  fontSize: 13,
  lineHeight: 1.25,
  fontWeight: 400,
  fontFamily: "Georgia, serif",
  letterSpacing: 0.3,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038 0%, #4d3d1c 100%)",
  borderTop: "1px solid #b0904a",
  borderBottom: "1px solid #b0904a",
  textShadow: "0 1px 2px #000"
};

function TitleBar({ children }: { children: ReactNode }) {
  return <div style={titleBarStyle}>{children}</div>;
}

function StatGroup({ title }: { title: string }) {
  return (
    <div
      style={{
        padding: "3px 8px",
        textAlign: "center",
        fontSize: 12,
        lineHeight: 1.25,
        fontFamily: "Georgia, serif",
        letterSpacing: 0.3,
        color: "#f7efdb",
        textShadow: "0 1px 2px #000",
        background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
        borderTop: "1px solid #b0904a",
        borderBottom: "1px solid #b0904a"
      }}
    >
      {title}
          </div>
  );
}

function StatRow({
  label,
  value,
  tone
}: {
  label: string;
  value: ReactNode;
  tone?: "good" | "bad";
}) {
  return (
    <div
      className="stat-row"
      style={{
        display: "grid",
        gridTemplateColumns: "56% 1fr",
        alignItems: "center",
        fontSize: 11,
        lineHeight: 1.25,
        borderBottom: "1px solid #6b5d3a"
      }}
    >
      <span
        style={{
          color: "#d4cab2",
          minWidth: 0,
          overflowWrap: "anywhere",
          padding: "3px 6px",
                    borderRight: "1px solid #6b5d3a"
        }}
      >
        {label}
      </span>
      <span
        style={{
          color:
            tone === "good"
              ? "#7fe08f"
              : tone === "bad"
                ? "#e08f7f"
                : "#f1e8d3",
          fontWeight: 400,
          textAlign: "left",
          padding: "3px 6px",
          minWidth: 0,
          overflowWrap: "anywhere"
        }}
      >
        {value}
      </span>
    </div>
  );
}

function StatTable({
  columns,
  rows
}: {
  columns: string[];
  rows: string[][];
}) {
  const template = `minmax(0, 1.5fr) repeat(${columns.length - 1}, minmax(0, 1fr))`;
  const cell = (i: number): CSSProperties => ({
    textAlign: i === 0 ? "left" : "right",
    minWidth: 0,
    overflowWrap: "anywhere"
  });

  return (
    <div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: template,
          gap: 8,
          padding: "3px 6px",
          fontSize: 10,
          color: "#d9b45f",
          background: "#161d19",
          borderBottom: "1px solid #6b5d3a"
                  }}
      >
        {columns.map((c, i) => (
          <span key={c} style={cell(i)}>
            {c}
          </span>
        ))}
      </div>

      {rows.map((row, r) => (
        <div
          key={r}
          style={{
            display: "grid",
            gridTemplateColumns: template,
            gap: 8,
            padding: "3px 6px",
            fontSize: 11,
            lineHeight: 1.25,
            color: "#f1e8d3",
            background: "#17201c",
            borderBottom: "1px solid #6b5d3a"
          }}
        >
          {row.map((value, i) => (
            <span
              key={i}
              style={{
                ...cell(i),
                color: i === 0 ? "#d4cab2" : "#f1e8d3",
                fontWeight: 400
              }}
            >
              {value}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

// Anything that acts on the game world is shut while you are in jail.
// Pages that get a wide picture across the top. The picture file is
// public/images/banners/<page-name>.jpg, for example banners/local-bank.jpg
const BANNER_PAGES = new Set([
  "Marketplace", "Escrow",
  "Hospital", "Store",
  "Find Player"
]);

const JAIL_BLOCKED = new Set([
  "Crimes", "Auto Theft", "Bootlegging", "Smuggling", "Whack", "Hitlist", "Organised Crime",
  "Rackets", "Search", "Gymnasium", "Travel", "Bullet Factory", "Store",
  "Blackjack", "Keno", "Racetrack", "Roulette", "Slot Machines", "Jacks or Better", "Plinko", "Sportsbook"
]);

const menuGroups = [
  {
    title: "Main",
    items: [
      "Home", "Daily Rewards", "Profile", "Statistics",
      "Cities", "Users Online", "Find Player", "Updates",
      "Daily Herald", "Guide", "Suggestion Box", "Help Desk",
      "Terms of Service", "Full Site", "Logout"
    ]
  },
  {
    title: "Messaging",
    items: [
      "Forums", "Game Room", "Crew", "Game", "Classifieds",
      "Off Topic", "Chat", "Polls", "Mailbox", "Saved Mail", "Send Letter", "Discord"
    ]
  },
  {
    title: "Campaign",
    items: [
      "Missions", "Assignments", "Crimes", "Auto Theft",
      "Bootlegging", "Smuggling", "Organised Crime", "Rackets",
      "Crew", "Gymnasium", "Whack", "Hitlist", "Search"
    ]
  },
  {
    title: "Resources",
    items: [
      "Local Bank", "Store", "Bullet Factory", "Gold", "Racket Pass",
      "Marketplace", "Auction House", "Escrow", "Stock Market"
    ]
  },
  {
    title: "Casino",
    items: [
      "Blackjack", "Roulette", "Slot Machines", "Poker Rooms",
      "Jacks or Better", "Keno", "Racetrack", "Plinko", "Sportsbook"
    ]
  },
  {
    title: "Services",
    items: [
      "Travel", "Cars", "Hospital", "Jail",
      "Safe House", "Brothel", "Speakeasy", "Graveyard"
    ]
  }
];
// A page's web address is its name in lower case with no spaces or hyphens:
// "Organised Crime" is /organisedcrime. Slot Machines is just /slots.
const slugOf = (name: string) => {
  const plain = name.toLowerCase().replace(/[^a-z0-9]+/g, "");
  // Jacks or Better still lives at its old /videopoker address.
  return plain === "slotmachines" ? "slots" : plain === "jacksorbetter" ? "videopoker" : plain;
};

// Finds the page that matches a name or a web address. Anything unknown opens Home.
const OWN_ROUTE = /^\/(?:(?:profile|profile-edit)(?:\/|$)|crew\/.)/;

const GOLD_SUBPAGE = /^\/gold\/./;

function sectionFromAddress(groups: { items: string[] }[], value: string) {
  if (GOLD_SUBPAGE.test(value)) return "Gold";
  if (OWN_ROUTE.test(value)) return "Profile";
  const wanted = slugOf(value);
  if (wanted === "crewforum") return "Crew Forum";
  for (const g of groups) {
    for (const item of g.items) {
      if (slugOf(item) === wanted) return item;
    }
  }
  return "Home";
}

// The header sky follows UK time: night, dawn, day, dusk, and back round.
// Each point is [minute of the day, top, middle, bottom, how lit the windows are].
const SKY_POINTS: [number, string, string, string, number][] = [
  [0, "#070a14", "#0e1424", "#1a2236", 1],
  [300, "#070a14", "#0e1424", "#1a2236", 1],
  [390, "#2a2440", "#8a5a5a", "#e0a070", 0.4],
  [510, "#44546a", "#6c7c8c", "#a9b3b7", 0],
  [960, "#44546a", "#6c7c8c", "#a9b3b7", 0],
  [1080, "#1a1620", "#4a2f30", "#9a6240", 0.6],
  [1200, "#0b0f1c", "#141a2c", "#222a3e", 1],
  [1440, "#070a14", "#0e1424", "#1a2236", 1]
];

function mixHex(a: string, b: string, t: number) {
  const n = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  const c = (i: number) => Math.round(n(a, i) + (n(b, i) - n(a, i)) * t);
  return `rgb(${c(0)}, ${c(1)}, ${c(2)})`;
}

function skyFor(clockText: string) {
  const m = /^(\d{1,2}):(\d{2})/.exec(clockText);
  const mins = m ? Number(m[1]) * 60 + Number(m[2]) : 1080;
  let i = 0;
  while (i < SKY_POINTS.length - 2 && mins >= SKY_POINTS[i + 1][0]) i++;
  const [t0, a1, a2, a3, l0] = SKY_POINTS[i];
  const [t1, b1, b2, b3, l1] = SKY_POINTS[i + 1];
  const t = t1 > t0 ? Math.min(1, Math.max(0, (mins - t0) / (t1 - t0))) : 0;
    return {
    background: `linear-gradient(180deg, ${mixHex(a1, b1, t)} 0%, ${mixHex(a2, b2, t)} 55%, ${mixHex(a3, b3, t)} 100%)`,
    lights: l0 + (l1 - l0) * t
  };
}

// A dense, thin-building skyline made once: the outline, plus a few windows.
const SKYLINE = (() => {
  let seed = 7;
  const rnd = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  let x = 0;
  let d = "M0 20";
  const windows: [number, number][] = [];
  while (x < 400) {
    const w = 2 + Math.floor(rnd() * 4);
    const h = 4 + Math.floor(rnd() * 11);
    const top = 20 - h;
    d += ` V${top} H${Math.min(400, x + w)}`;
        if (w >= 3 && rnd() < 0.4) windows.push([x + 1, top + 2 + Math.floor(rnd() * 2)]);
    x += w;
  }
  d += " V20 Z";
  return { d, windows };
})();

type AuctionNew = {
  id: string;
  currency?: string;
  kind: string;
  name: string;
  key: string;
  price: number;
  seller: string;
  startsAt: number | null;
  endsAt: number | null;
  now: number;
  skew?: number;
};

// A Game Room game that has just gone live (Russian roulette or Heist Vault).
type GameLiveNew = { id: string; kind: "roulette" | "heist"; title: string; prize: string; host: string; players: number; startedAt: number };

// The timer on the new-lot banner: waiting its turn, about to open, bidding, or finished.
function auctionTimer(l: AuctionNew, clock: number): string {
  if (l.startsAt === null || l.endsAt === null) return "In the queue";
  const t = clock + (l.skew ?? 0);
  if (t < l.startsAt) return `Opens in ${Math.max(0, Math.ceil((l.startsAt - t) / 1000))}s`;
  if (t < l.endsAt) {
    const s = Math.max(0, Math.ceil((l.endsAt - t) / 1000));
    return `Bidding ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }
  return "Hammer down";
}

// The picture in the new-lot banner: the car, or the gun or protection.
function AuctionBannerArt({ lot }: { lot: AuctionNew }) {
  const [bad, setBad] = useState(false);
  if (lot.kind === "car") {
    if (bad || !lot.key) return null;
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={`/images/cars/${lot.key}.webp`} alt="" onError={() => setBad(true)} style={{ width: 58, height: 38, objectFit: "contain", flexShrink: 0, filter: "drop-shadow(0 2px 3px rgba(0,0,0,0.7))" }} />
    );
  }
  return <span style={{ fontSize: 28, lineHeight: 1, flexShrink: 0 }}>{lot.key === "casino" ? (/roulette/i.test(lot.name) ? "🎡" : /blackjack|jacks/i.test(lot.name) ? "🃏" : /keno/i.test(lot.name) ? "🎱" : /race/i.test(lot.name) ? "🏇" : "🎰") : lot.key === "factory" ? "🏭" : "📜"}</span>;
}
// A top-bar icon picture (public/images/icons/<name>.webp). It glows while "lit" (new mail, or
// someone in jail). If the picture is missing, the old drawn icon is shown instead.
function TopIcon({ src, lit, size, fallback, tint = false, own = false }: { src: string; lit: boolean; size: number; fallback: ReactNode; tint?: boolean; own?: boolean }) {
  const [bad, setBad] = useState(false);
  if (bad) return <>{fallback}</>;
  return (
    <>
      <style>{`
        @keyframes rrIconGlow {
          0%, 100% { filter: drop-shadow(0 0 3px #e4b822) drop-shadow(0 0 1px #ffd86b); }
          50% { filter: drop-shadow(0 0 8px #f2cf5a) drop-shadow(0 0 3px #ffe9a0); }
        }
      `}</style>
      <img
        src={src}
        alt=""
        width={size}
        height={size}
        onError={() => setBad(true)}
        style={{
          display: "block",
          width: size,
          height: size,
          objectFit: "contain",
          opacity: lit ? 1 : 0.7,
          // tint: the icon simply turns yellow when lit, with no glow.
          // own: dull grey until lit, then it lights up in its own colours.
          filter: own
            ? lit
              ? "brightness(1.12) saturate(1.25)"
              : "grayscale(1) brightness(0.6)"
            : tint
            ? lit
              ? "sepia(1) saturate(6) hue-rotate(6deg) brightness(1.4)"
              : "drop-shadow(0 1px 2px #000)"
            : lit
              ? undefined
              : "drop-shadow(0 1px 2px #000)",
          animation: lit && !tint && !own ? "rrIconGlow 1.8s ease-in-out infinite" : undefined
        }}
      />
    </>
  );
}

// The little face in the top-left box: a close crop of the character picture.
// If you want it framed differently, change these three numbers.
const FACE_ZOOM = 7.4; // bigger = closer in (the character pictures are full-length, so it has to zoom right in)
const FACE_X = 50; // % across the picture where the face is
const FACE_Y = 6.5; // % down the picture where the face is
function FaceIcon({ bottom = 10, gender }: { bottom?: number; gender?: string | null }) {
  // A woman's face falls back to the man's until her picture is uploaded.
  const srcs = characterSrcs(gender, "unarmed-plain");
  const [tried, setTried] = useState(0);
  const bad = tried >= srcs.length;
  const FACE_SRC = srcs[Math.min(tried, srcs.length - 1)];
  if (bad) {
    return (
      <svg viewBox="0 0 40 44" width="24" height="27" aria-hidden="true" style={{ display: "block", margin: "2px auto 0" }}>
        <ellipse cx="20" cy="8" rx="12" ry="2.5" fill="#cbb98a" />
        <rect x="13" y="1" width="14" height="8" rx="2" fill="#e8d7b6" />
                        <circle cx="20" cy="16" r="6" fill="#c9b48a" />
        <path d="M6 42 Q8 26 20 24 Q32 26 34 42 Z" fill="#8a7a58" />
      </svg>
    );
  }
  return (
    <>
      <img key={FACE_SRC} src={FACE_SRC} alt="" onError={() => setTried((t) => t + 1)} style={{ display: "none" }} />
      <span
        aria-hidden="true"
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 0,
          bottom,
          backgroundImage: `url(${FACE_SRC})`,
          backgroundRepeat: "no-repeat",
          backgroundSize: `${FACE_ZOOM * 100}% auto`,
          backgroundPosition: `${FACE_X}% ${FACE_Y}%`
        }}
      />
    </>
  );
}

// Desktop view on a small screen: ask the browser for a 1200px wide page, so the
// phone shows the whole desktop layout zoomed out. Mobile view puts it back.
function setViewport(v: "mobile" | "desktop") {
  let m = document.querySelector('meta[name="viewport"]');
  if (!m) {
    m = document.createElement("meta");
    m.setAttribute("name", "viewport");
    document.head.appendChild(m);
  }
  m.setAttribute(
    "content",
    v === "desktop" ? "width=1200" : "width=device-width, initial-scale=1"
  );
}

export default function GameShell({
  player,
  isAdmin = false,
  staffLevel = 0,
  playerId,
  recentCrimes = [],
  stats = EMPTY_STATS,
  training,
  children
}: {
  player: Player;
  isAdmin?: boolean;
  staffLevel?: number;
  playerId: string;
  recentCrimes?: CrimeLog[];
  stats?: PlayerStats;
  training?: { strength: number; stamina: number; agility: number };
  children?: ReactNode;
}) {
  // Guv'nor / Boss of Britain: the Office page shows only to a title holder or someone with an offer.
  const [office, setOffice] = useState<{ on: boolean; offer: string | null }>({ on: false, offer: null });
  const extra = [...(staffLevel >= 2 ? ["Admin"] : []), ...(office.on ? ["Office"] : [])];
  const baseGroups = extra.length > 0
    ? menuGroups.map((g) => (g.title === "Main" ? { ...g, items: [...g.items.filter((i) => i !== "Logout"), ...extra, "Logout"] } : g))
    : menuGroups;
  // Every December there is a Christmas folder in the menu, for the Ornament Store (only while ornaments are switched on).
  const groups = storeOpen() ? [...baseGroups, { title: "Christmas", items: ["Ornament Store"] }] : baseGroups;
  const router = useRouter();
  const pathname = usePathname() ?? "/";
  const search = useSearchParams();
    // /?to=Name opens a letter to that player; /?go=Forums opens a page by name.
  const composeTo = pathname === "/" ? (search?.get("to") ?? "").slice(0, 40) : "";
  const startSection = pathname === "/" ? (search?.get("go") ?? "").slice(0, 40) : pathname;
  const [section, setSection] = useState(composeTo ? "Send Letter" : sectionFromAddress(groups, startSection));
  const [letterTo, setLetterTo] = useState(composeTo);
  const [letterQuote, setLetterQuote] = useState<{ from: string; at: string; body: string } | null>(null);
  const [selectedGroup, setSelectedGroup] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [characterOpen, setCharacterOpen] = useState(false);
  const [menuGroup, setMenuGroup] = useState("");
  const isApp = useIsApp();
  // Tapping a header icon for the page you are already on reloads that page.
  const [reloadKey, setReloadKey] = useState(0);

  // Whenever the web address changes (a real page opened, or the back button),
  // show the page that matches it.
  useEffect(() => {
    if (composeTo) {
      setSection("Send Letter");
      setLetterTo(composeTo);
      router.replace("/sendletter");
      return;
    }
    const next = sectionFromAddress(groups, startSection);
    setSection(next);
    setMenuOpen(false);
    // An old /?go=Name link opens that page at its own address.
    if (pathname === "/" && next !== "Home") {
      router.replace("/" + slugOf(next));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  const [notice, setNotice] = useState("");
  const status = useActionStatus({
    energy: player.energy,
    maxEnergy: player.maxEnergy
  });
  const energy = status.energy;
  const setEnergy = status.setEnergy;
  const [money, setMoney] = useState(player.money);
  const [bullets, setBullets] = useState(player.bullets);
  const [bank, setBank] = useState(player.bank);
  const [gold, setGold] = useState(player.gold);
  // Mobile or desktop view, remembered on this device.
  const [view, setView] = useState<"mobile" | "desktop">("mobile");
  useEffect(() => {
    // A phone is always mobile, even turned sideways. (Desktop view forces a 1200px page width, which would
    // otherwise make a phone turned back upright still look wide.) Judge by the device's short side instead.
        const wide = () =>
      Math.min(window.screen.width, window.screen.height) < 600 ? "mobile" : window.innerWidth >= 900 ? "desktop" : "mobile";
    const saved = () => {
      try {
        return localStorage.getItem("rr-view");
      } catch {
        return null;
      }
    };
    // Automatic: follow the screen. A choice made from the Menu overrides it.
    const apply = () => {
      // The app has no desktop view, so it is always mobile (even if desktop was chosen before the switch was removed).
      const inApp = document.documentElement.getAttribute("data-app") === "1";
      const v = inApp ? "mobile" : saved() === "desktop" || saved() === "mobile" ? (saved() as "mobile" | "desktop") : wide();
      setView(v);
      document.documentElement.setAttribute("data-view", v);
      setViewport(v);
    };
    apply();
    window.addEventListener("resize", apply);
    return () => window.removeEventListener("resize", apply);
  }, []);
  function toggleView() {
    const next = view === "desktop" ? "mobile" : "desktop";
    setView(next);
    document.documentElement.setAttribute("data-view", next);
    setViewport(next);
    try {
      localStorage.setItem("rr-view", next);
    } catch {
      /* storage unavailable */
    }
  }
    // Opening another page can make the browser forget the zoomed-out desktop width,
  // so keep putting it back while desktop view is on.
  useEffect(() => {
    if (view !== "desktop") return;
    const want = "width=1200";
    const keep = () => {
      const m = document.querySelector('meta[name="viewport"]');
      if (!m) setViewport("desktop");
      else if (m.getAttribute("content") !== want) m.setAttribute("content", want);
    };
    keep();
        const t = window.setTimeout(keep, 200);
    const mo = new MutationObserver(keep);
    mo.observe(document.head, { childList: true, subtree: true, attributes: true, attributeFilter: ["content"] });
    return () => {
      window.clearTimeout(t);
      mo.disconnect();
    };
  }, [view, pathname]);
  // Right-hand column (desktop): the gun and protection worn, and the casinos owned.
  const [side, setSide] = useState<{ gun: string | null; vest: string | null; casinos: OwnedCasino[] }>({
    gun: null,
    vest: null,
    casinos: []
  });
  const [manage, setManage] = useState<OwnedCasino | null>(null);
  const [sideTick, setSideTick] = useState(0);
  useEffect(() => {
    // Desktop keeps it up to date in the right column; on a phone it is only needed while the Menu is open.
    if (view !== "desktop" && !menuOpen) return;
    let alive = true;
    const load = () =>
      fetch("/api/sidebar", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (alive && d) {
            const list: OwnedCasino[] = Array.isArray(d.casinos) ? d.casinos : [];
            setSide({ gun: d.gun ?? null, vest: d.vest ?? null, casinos: list });
            setManage((m) => (m ? list.find((c) => c.city === m.city && c.gameKey === m.gameKey) ?? null : m));
            if (typeof d.money === "number" && !isBalanceHeld()) setMoney(d.money);
          }
        })
        .catch(() => {});
    load();
    const t = window.setInterval(load, 30000);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [view, section, menuOpen, sideTick]);
  // "Updates" in the menu turns yellow until the newest update has been opened.
  const [latestUpdate, setLatestUpdate] = useState("");
  const [seenUpdate, setSeenUpdate] = useState("");
  useEffect(() => {
    try {
      setSeenUpdate(localStorage.getItem("rr-updates-seen") ?? "");
    } catch {}
  }, []);
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/updates", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (alive && d?.updates?.[0]) setLatestUpdate(String(d.updates[0].createdAt));
        })
        .catch(() => {});
    load();
    const t = window.setInterval(load, 120000);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [section]);
  useEffect(() => {
    if (section === "Updates" && latestUpdate) {
      try {
        localStorage.setItem("rr-updates-seen", latestUpdate);
      } catch {}
      setSeenUpdate(latestUpdate);
    }
  }, [section, latestUpdate]);
  const hasNewUpdate = latestUpdate !== "" && latestUpdate !== seenUpdate;
  // Open polls this player has not voted on yet: a banner once per poll, and "Polls" in the menu turns yellow.
  const [pollsOpen, setPollsOpen] = useState<{ id: string; question: string }[]>([]);
  const [pollsDismissed, setPollsDismissed] = useState<string[]>([]);
  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem("rr-polls-seen") ?? "[]");
      if (Array.isArray(raw)) setPollsDismissed(raw.map(String).slice(-100));
    } catch {}
  }, []);
  useEffect(() => {
    let alive = true;
    const load = () => {
      if (document.hidden) return;
      fetch("/api/polls", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!alive || !d || !Array.isArray(d.polls)) return;
          setPollsOpen(
            d.polls
              .filter((p: { closed: boolean; myVote: string | null }) => !p.closed && !p.myVote)
              .map((p: { id: string; question: string }) => ({ id: String(p.id), question: String(p.question) }))
          );
        })
        .catch(() => {});
    };
    load();
    const t = window.setInterval(load, 60000);
    document.addEventListener("visibilitychange", load);
    return () => {
      alive = false;
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", load);
    };
  }, [section]);
  useEffect(() => {
    let alive = true;
    const load = () => {
      if (document.hidden) return;
      fetch("/api/titles", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!alive || !d) return;
          setOffice({ on: Boolean(d.offer || d.held), offer: d.offer ? String(d.offer.title) : null });
        })
        .catch(() => {});
    };
    load();
    const t = window.setInterval(load, 60000);
    document.addEventListener("visibilitychange", load);
    return () => {
      alive = false;
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", load);
    };
  }, [section]);
  const pollBanner = pollsOpen.find((p) => !pollsDismissed.includes(p.id)) ?? null;
  function dismissPoll(id: string) {
    const next = [...pollsDismissed, id].slice(-100);
    setPollsDismissed(next);
    try {
      localStorage.setItem("rr-polls-seen", JSON.stringify(next));
    } catch {}
  }
  const itemLabel = (item: string) =>
    item === "Full Site" ? (
      view === "desktop" ? "Mobile view" : "Desktop view"
    ) : item === "Polls" && pollsOpen.length > 0 && section !== "Polls" ? (
      <span style={{ color: "#f2cf5a", fontWeight: 700 }}>Polls</span>
    ) : item === "Updates" && hasNewUpdate && section !== "Updates" ? (
      <span style={{ color: "#f2cf5a", fontWeight: 700 }}>Updates</span>
    ) : (
      item
    );
  const [staminaLevel, setStaminaLevel] = useState(training?.stamina ?? 0);
  const onTrainingLevels = useCallback(
    (l: { strength: number; stamina: number; agility: number }) => setStaminaLevel(l.stamina),
    []
  );
  // Other people's actions change your cash (a gambler at your casino, a gold
  // sale), so check the balance every few seconds while the page is showing.
  const [liveUnread, setLiveUnread] = useState<number | null>(null);
  const [latestMailId, setLatestMailId] = useState("");
  const [jailCount, setJailCount] = useState(0);
  // Hands your own jail time to the status, so a bust-out by someone else frees you at once.
  const syncJailRef = useRef<(secs: number) => void>(() => {});
  syncJailRef.current = status.syncJail;
  // Lots on the block or queued in the Auction House, so its icon can light up.
  const [auctionLots, setAuctionLots] = useState(0);
  const [auctionLive, setAuctionLive] = useState(false);
  // A banner for a lot somebody has just put up. The first check only notes what is already there.
  const [auctionNew, setAuctionNew] = useState<AuctionNew | null>(null);
  const auctionSeenRef = useRef<string | undefined>(undefined);
  const auctionShownAtRef = useRef(0);
  const [auctionClock, setAuctionClock] = useState(() => Date.now());
  useEffect(() => {
    if (!auctionNew) return;
    const i = window.setInterval(() => setAuctionClock(Date.now()), 500);
    return () => window.clearInterval(i);
  }, [auctionNew]);
  // Goes by the lot's id, not the object: the timer refresh swaps the object every few seconds, which kept restarting the 12 seconds.
  const auctionNewId = auctionNew ? auctionNew.id : "";
  useEffect(() => {
    if (!auctionNewId) return;
    const t = window.setTimeout(() => setAuctionNew(null), 12000);
    return () => window.clearTimeout(t);
  }, [auctionNewId]);
  // A pop-up when a Game Room game goes live, like the auction one. Each game is announced once, for 12 seconds.
  const [gameLive, setGameLive] = useState<GameLiveNew | null>(null);
  const gameSeenRef = useRef("");
  const gameLiveId = gameLive ? gameLive.id : "";
  useEffect(() => {
    if (!gameLiveId) return;
    const t = window.setTimeout(() => setGameLive(null), 12000);
    return () => window.clearTimeout(t);
  }, [gameLiveId]);
  // When each current sentence ends, so the jail glow can go out the second the last one finishes.
  const jailEndsRef = useRef<number[]>([]);
  useEffect(() => {
    const t = window.setInterval(() => {
      const nowMs = Date.now();
      setJailCount(jailEndsRef.current.filter((e) => e > nowMs).length);
    }, 500);
    return () => window.clearInterval(t);
  }, []);
    // Who is in jail, checked every second or so so the glow follows arrests and bust-outs almost at once.
  useEffect(() => {
    let alive = true;
    let asked = 0;
    let shown = 0;
        async function look() {
      if (document.hidden) return;
      // Answers can arrive out of order. An older answer must never replace a newer one, or the glow flickers.
      const mine = ++asked;
      try {
        let r = await fetch("/api/game/jail-state", { cache: "no-store" });
        // If that check is not available, the balance check carries the same list of release times.
        if (!r.ok) r = await fetch("/api/balance", { cache: "no-store" });
        if (!r.ok || !alive || mine < shown) return;
        const d = await r.json();
        if (mine < shown) return;
        shown = mine;
        if (typeof d.jail === "number") syncJailRef.current(d.jail);
        const left: unknown = Array.isArray(d.inmatesLeft) ? d.inmatesLeft : d.jailLeft;
        if (Array.isArray(left)) {
          const at = Date.now();
          jailEndsRef.current = left.map((ms: number) => at + Number(ms));
          setJailCount(jailEndsRef.current.filter((e) => e > Date.now()).length);
                  }
      } catch {
        /* try again next time */
      }
    }
    // The Jail page already has the full list, so it hands it over the moment it loads. Then the icon can never disagree with the page.
    function fromPage(e: Event) {
      const left = (e as CustomEvent<number[]>).detail;
      if (!Array.isArray(left)) return;
      const at = Date.now();
      jailEndsRef.current = left.map((secs) => at + Number(secs) * 1000);
      setJailCount(jailEndsRef.current.filter((x) => x > Date.now()).length);
    }
    window.addEventListener("rr-jail", fromPage);
    window.addEventListener("focus", look);
    document.addEventListener("visibilitychange", look);
    look();
    const t = window.setInterval(look, 1000);
    return () => {
      alive = false;
      window.clearInterval(t);
      window.removeEventListener("rr-jail", fromPage);
      window.removeEventListener("focus", look);
      document.removeEventListener("visibilitychange", look);
    };
  }, []);
  const [rank, setRank] = useState(player.rank);
  const [rankLevel, setRankLevel] = useState(player.rankLevel);
  const [promotion, setPromotion] = useState<string | null>(null);
  // The story film for the new rank plays first (if there is one), then the promotion star.
  const [promoFilmDone, setPromoFilmDone] = useState(false);
  const [brokeOut, setBrokeOut] = useState(false);
  const [experience, setExperience] = useState(player.experience);
  // The highest rank level seen so far, so any rise, from any source, shows the promotion box once.
  const rankSeenRef = useRef(player.rankLevel);
  function noteRank(name: string, level: number) {
    if (level > rankSeenRef.current) {
      rankSeenRef.current = level;
      setPromotion(name);
    }
    setRank(name);
    setRankLevel(level);
  }
  const noteRankRef = useRef(noteRank);
  noteRankRef.current = noteRank;
  const checkBalanceRef = useRef<() => void>(() => {});
  useEffect(() => {
    let alive = true;
    let inFlight = false;
    async function check() {
            if (inFlight || document.hidden) return;
      inFlight = true;
      try {
        const r = await fetch("/api/balance", { cache: "no-store" });
        if (!r.ok || !alive) return;
        const d = await r.json();
        if (typeof d.money === "number" && !isBalanceHeld()) setMoney(d.money);
        if (typeof d.bank === "number") setBank(d.bank);
        if (typeof d.gold === "number") setGold(d.gold);
        if (typeof d.bullets === "number") setBullets(d.bullets);
        if (typeof d.rank === "string" && typeof d.rankLevel === "number") noteRankRef.current(d.rank, d.rankLevel);
        if (typeof d.experience === "number") setExperience(d.experience);
        if (typeof d.unreadMail === "number") setLiveUnread(d.unreadMail);
        if (typeof d.latestMailId === "string") setLatestMailId(d.latestMailId);
        if (typeof d.auctionLots === "number") setAuctionLots(d.auctionLots);
        if (typeof d.auctionLive === "boolean") setAuctionLive(d.auctionLive);
        if ("auctionNew" in d) {
          const raw = d.auctionNew as AuctionNew | null;
          const n = raw ? { ...raw, skew: raw.now - Date.now() } : null;
          // A banner already showing keeps its timer up to date.
          if (n) setAuctionNew((cur) => (cur && cur.id === n.id ? n : cur));
          if (auctionSeenRef.current === undefined) auctionSeenRef.current = n?.id ?? "";
          else if (n && n.id !== auctionSeenRef.current) {
            auctionSeenRef.current = n.id;
            // At most one banner every two minutes, however busy the auction is.
            if (Date.now() - auctionShownAtRef.current > 120000) {
              auctionShownAtRef.current = Date.now();
              setAuctionNew(n);
            }
          }
        }
        if ("gameNew" in d) {
          const g = d.gameNew as GameLiveNew | null;
          if (g && g.id !== gameSeenRef.current) {
            gameSeenRef.current = g.id;
            setGameLive(g);
          }
        }
        // The jail glow is driven only by the faster jail check above, so the two can't fight and make it flicker.
      } catch {
        /* try again next time */
      } finally {
        inFlight = false;
      }
    }
    checkBalanceRef.current = check;
    check();
    const t = window.setInterval(check, 4000);
    document.addEventListener("visibilitychange", check);
    return () => {
      alive = false;
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  const [busy, setBusy] = useState(false);
  const [currentCity, setCurrentCity] = useState(player.currentCity || "London");
  const [ukClock, setUkClock] = useState("--:--:--");
  const [ukDate, setUkDate] = useState("Loading UK time");
  // The player's own local time (from their phone or computer). Tapping the clock swaps between game time and local time.
  const [localClock, setLocalClock] = useState("--:--:--");
  const [localDate, setLocalDate] = useState("");
  const [showLocal, setShowLocal] = useState(false);
  useEffect(() => {
    try {
      setShowLocal(localStorage.getItem("rr-clock") === "local");
    } catch {}
  }, []);
  function toggleClock() {
    setShowLocal((v) => {
      try {
        localStorage.setItem("rr-clock", v ? "uk" : "local");
      } catch {}
      return !v;
    });
  }
  const shownClock = showLocal ? localClock : ukClock;
  const shownDate = showLocal ? localDate : ukDate;
  const [bankAmount, setBankAmount] = useState("100");
  const [localCrimes, setLocalCrimes] = useState(recentCrimes);
  const [crimeByType, setCrimeByType] = useState(stats.crimeByType);
  const [outcome, setOutcome] = useState<CrimeResult | null>(null);
  // The item a crime just turned up, shown spinning for a few seconds.
  const [foundItem, setFoundItem] = useState<FoundItem | null>(null);
  const clearFound = useCallback(() => setFoundItem(null), []);
  const [streak, setStreak] = useState(() => streakFromLogs(recentCrimes));
  const [statsCategory, setStatsCategory] = useState("Current");

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();

      setUkClock(
        new Intl.DateTimeFormat("en-GB", {
          timeZone: "Europe/London",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false
        }).format(now)
      );

      setUkDate(
        new Intl.DateTimeFormat("en-GB", {
          timeZone: "Europe/London",
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric"
        }).format(now)
      );

      setLocalClock(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).format(now));
      setLocalDate(new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(now));
    };

    updateClock();
    const clockTimer = window.setInterval(updateClock, 1000);
        return () => window.clearInterval(clockTimer);
  }, []);

  useEffect(() => {
    let active = true;

    async function loadLocation() {
      try {
        const response = await fetch("/api/travel", {
          cache: "no-store"
        });

        if (!response.ok) return;

        const data = await response.json();
        if (active && typeof data.currentCity === "string") {
          setCurrentCity(data.currentCity);
        }
      } catch {
        // Keep the current city if the request fails.
            }
    }

    loadLocation();

    return () => {
      active = false;
    };
  }, []);

  const xpCurrent = experience;
  const xpNext = xpForLevel(rankLevel + 1);
  const xpPrev = xpForLevel(rankLevel);

  const xpProgress =
    xpNext > xpPrev
      ? Math.min(
          100,
          Math.max(
            0,
            Math.floor(
              ((xpCurrent - xpPrev) / (xpNext - xpPrev)) * 100
            )
          )
        )
      : 100;

  async function commitCrime(crimeId: string) {
    setBusy(true);
        setNotice("");
        try {
      const response = await fetch("/api/game/crime", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ crimeId })
      });

      const data = await response.json();

      if (!response.ok) {
        if (data.error === "COOLDOWN") {
          setNotice(
            `You can't pull that job again yet. Wait ${data.remaining ?? "a few"} seconds.`
          );
          status.refresh();
        } else if (data.error === "JAILED") {
          setNotice("You're locked up. Wait out your sentence or try to break out.");
          status.refresh();
        } else if (data.error === "NO_ENERGY") {
          setNotice("You're exhausted. Wait for your energy to recover.");
        } else if (data.error === "RANK_TOO_LOW") {
          setNotice("You need a higher rank for that job.");
        } else {
          setNotice(data.error || "The job failed.");
        }

        return;
      }

      setEnergy(data.energy);
      setMoney(data.money);
      setExperience(data.experience);
      noteRank(data.rank, data.rankLevel);
      status.refresh();

      setLocalCrimes((prev) =>
        [
          {
            crimeType: data.crimeName,
            success: data.success,
            cashChange: data.cashChange,
            createdAt: new Date().toISOString()
          },
          ...prev
        ].slice(0, 8)
      );

      setCrimeByType((prev) => {
        const wonCash = data.success ? data.cashChange : 0;
        const won = data.success ? 1 : 0;

        if (!prev.some((c) => c.crimeType === data.crimeName)) {
          return [
            ...prev,
            {
              crimeType: data.crimeName,
              attempts: 1,
              successes: won,
              cashEarned: wonCash
            }
          ];
        }

        return prev.map((c) =>
          c.crimeType === data.crimeName
            ? {
                ...c,
                attempts: c.attempts + 1,
                successes: c.successes + won,
                cashEarned: c.cashEarned + wonCash
              }
            : c
        );
      });

      setStreak(typeof data.streak === "number" ? data.streak : 0);
      if (data.found && typeof data.found === "object" && typeof data.found.image === "string") setFoundItem({ ...data.found, id: Date.now() });

      setOutcome({
        crimeName: data.crimeName,
        displayName: data.displayName ?? data.crimeName,
        label: data.label ?? (data.success ? "Job done" : "Job failed"),
        tier: data.tier ?? (data.success ? "clean" : "got_away"),
        sceneTitle: data.sceneTitle ?? data.crimeName,
        setup: data.setup ?? "",
        result: data.result ?? "",
        success: Boolean(data.success),
        cashChange: data.cashChange,
        xpGained: data.xpGained,
        streak: typeof data.streak === "number" ? data.streak : 0,
        streakBonus: data.streakBonus ?? 0,
        leveledUp: Boolean(data.leveledUp),
        rank: data.rank,
        jailSeconds: data.jailSeconds ?? 0
      });

      setNotice("");
    } catch {
      setNotice("Unable to connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }
    async function bankAction(action: "deposit" | "withdraw") {
    const amount = Number(bankAmount);

    if (!Number.isSafeInteger(amount) || amount < 1) {
      setNotice("Enter a whole number amount.");
      return;
    }

    setBusy(true);
    setNotice("");

    try {
      const response = await fetch("/api/game/bank", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ action, amount })
      });

      const data = await response.json();

      if (!response.ok) {
        setNotice(data.error || "Bank transaction failed.");
        return;
      }

      setMoney(data.money);
      setBank(data.bank);

      setNotice(
        action === "deposit"
          ? `Deposited £${amount.toLocaleString("en-GB")}.`
          : `Withdrew £${amount.toLocaleString("en-GB")}.`
      );
    } catch {
      setNotice("Unable to reach the bank.");
    } finally {
      setBusy(false);
    }
  }

  function openLetter(name: string, quote?: { from: string; at: string; body: string }) {
    navigate("Send Letter");
    setLetterTo(name);
    setLetterQuote(quote ?? null);
  }

  function navigate(item: string) {
    // The reply box lives inside the mailbox page, so tapping the envelope there has to close it.
    if (item === "Mailbox") window.dispatchEvent(new Event("rr-mailbox-home"));
    setLetterTo("");
    setNotice("");
    setOutcome(null);
    setMenuOpen(false);
    setSelectedGroup("");
    setMenuGroup("");

    if (item === "Full Site") {
      toggleView();
      return;
    }

    if (item === "Logout") {
      window.location.href = "/logout";
      return;
    }

    if (item === "Profile") {
      window.location.href = "/profile-edit";
      return;
    }

    if (item === "Users Online") {
      window.location.href = "/users-online";
      return;
    }

    if (item === section && !menuOpen) {
      setReloadKey((k) => k + 1);
      try {
        window.scrollTo({ top: 0 });
      } catch {
        /* no scrolling here */
      }
      router.refresh();
      return;
    }
    setSection(item);
    router.push("/" + slugOf(item));
  }
    // The gavel and the new-lot banner go straight to the Live Auction tab.
  function openLiveAuction() {
    try {
      sessionStorage.setItem("rr-auction-live", "1");
    } catch {
      /* storage unavailable */
    }
    window.dispatchEvent(new Event("rr-auction-live"));
    // Already in the auction house: the event above has switched the tab, so don't reload the page over it.
    if (section === "Auction House") {
      setMenuOpen(false);
      return;
    }
    navigate("Auction House");
  }

  function toggleMenu() {
    setNotice("");
    setMenuGroup("");
    setMenuOpen((open) => !open);
      }

  function renderStatistics() {
    const attempts = crimeByType.reduce((n, c) => n + c.attempts, 0);
    const succeeded = crimeByType.reduce((n, c) => n + c.successes, 0);
    const failed = attempts - succeeded;
    const cashEarned = crimeByType.reduce((n, c) => n + c.cashEarned, 0);
    const pct = (won: number, total: number) =>
      total > 0 ? `${Math.round((won / total) * 1000) / 10}%` : "0%";

    const theftTotal = stats.theftWins + stats.theftFails;
    const boozeProfit = stats.boozeEarned - stats.boozeSpent;
    const signed = (n: number) => `${n < 0 ? "-" : n > 0 ? "+" : ""}${gbp(Math.abs(n))}`;
        const casinoPlays = stats.casinoByGame.reduce((n, g) => n + g.plays, 0);
    const casinoWagered = stats.casinoByGame.reduce((n, g) => n + g.wagered, 0);
    const casinoReturned = stats.casinoByGame.reduce((n, g) => n + g.returned, 0);
    const casinoNet = casinoReturned - casinoWagered;
    const casinoBiggest = stats.casinoByGame.reduce(
      (n, g) => Math.max(n, g.biggestPayout),
      0
          );

    const sortedCrimes = [...crimeByType].sort((a, b) =>
            a.crimeType.localeCompare(b.crimeType)
    );

    return (
      <div style={{ width: "100%", minWidth: 0 }}>
        <style>{`
          .stat-scroll .stat-row:nth-of-type(odd) { background: #1c2621; }
          .stat-scroll .stat-row:nth-of-type(even) { background: #151d19; }
        `}</style>
        <div style={{ borderRadius: 9, overflow: "hidden" }}>
        <TitleBar>Welcome to Rumrunners</TitleBar>
        <TitleBar>Statistics</TitleBar>

        <div style={{ padding: "3px 4px", background: "#101612" }}>
          <select
            aria-label="Statistics category"
            value={statsCategory}
            onChange={(e) => setStatsCategory(e.target.value)}
            style={{
              display: "block",
              width: "100%",
              height: 30,
              padding: "0 8px",
              border: "1px solid #a08340",
              borderRadius: 14,
              background: "#161d19",
              color: "#f1e8d3",
              fontSize: 16
            }}
          >
            {STAT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div
          className="stat-scroll"
          style={{
            border: "1px solid #6b5d3a",
            maxHeight: "calc(100dvh - 190px)",
            minHeight: 240,
            overflowY: "auto",
            overscrollBehavior: "contain",
            WebkitOverflowScrolling: "touch"
          }}
        >
          {statsCategory === "Current" && (
            <>
              <StatGroup title="Crimes" />
              <StatRow label="Crimes succeeded" value={succeeded.toLocaleString("en-GB")} />
              <StatRow label="Success percentage" value={pct(succeeded, attempts)} />
              <StatRow label="Crimes failed" value={failed.toLocaleString("en-GB")} />
              <StatRow label="Total crimes" value={attempts.toLocaleString("en-GB")} />
              <StatRow label="Cash earned" value={gbp(cashEarned)} />

              <StatGroup title="Auto theft" />
              <StatRow label="Cars stolen" value={stats.theftWins.toLocaleString("en-GB")} />
              <StatRow label="Thefts failed" value={stats.theftFails.toLocaleString("en-GB")} />
              <StatRow label="Success percentage" value={pct(stats.theftWins, theftTotal)} />

              <StatGroup title="Bootlegging" />
              <StatRow label="Crates bought" value={stats.boozeBought.toLocaleString("en-GB")} />
              <StatRow label="Crates sold" value={stats.boozeSold.toLocaleString("en-GB")} />
              <StatRow label="Booze profit" value={signed(boozeProfit)} tone={boozeProfit > 0 ? "good" : boozeProfit < 0 ? "bad" : undefined} />

              <StatGroup title="Organised crime" />
              <StatRow label="Jobs completed" value={stats.ocsDone.toLocaleString("en-GB")} />
              <StatRow label="Jobs led" value={stats.ocsLed.toLocaleString("en-GB")} />
              <StatRow label="Earned from jobs" value={gbp(stats.ocEarned)} />
            </>
          )}

          {statsCategory === "Criminal Activity" && (
            <>
              <StatGroup title="Jobs by type" />
              {sortedCrimes.length === 0 ? (
                <StatRow label="No jobs recorded yet" value="—" />
              ) : (
                <StatTable
                  columns={["Job", "Tries", "Won", "Earned"]}
                  rows={sortedCrimes.map((c) => [
                    c.crimeType,
                    c.attempts.toLocaleString("en-GB"),
                    `${c.successes.toLocaleString("en-GB")} (${pct(c.successes, c.attempts)})`,
                    gbp(c.cashEarned)
                  ])}
                />
              )}

              <StatGroup title="Totals" />
              <StatRow label="Total crimes" value={attempts.toLocaleString("en-GB")} />
              <StatRow label="Success percentage" value={pct(succeeded, attempts)} />
              <StatRow
                label="Average per successful job"
                value={gbp(succeeded > 0 ? Math.round(cashEarned / succeeded) : 0)}
              />

              <StatGroup title="Auto theft" />
              <StatRow label="Cars stolen" value={stats.theftWins.toLocaleString("en-GB")} />
              <StatRow label="Thefts failed" value={stats.theftFails.toLocaleString("en-GB")} />
              <StatRow label="Total attempts" value={theftTotal.toLocaleString("en-GB")} />
              <StatRow label="Success percentage" value={pct(stats.theftWins, theftTotal)} />

              <StatGroup title="Bootlegging" />
              <StatRow label="Crates bought" value={stats.boozeBought.toLocaleString("en-GB")} />
              <StatRow label="Crates sold" value={stats.boozeSold.toLocaleString("en-GB")} />
              <StatRow label="Total spent" value={gbp(stats.boozeSpent)} />
              <StatRow label="Total earned" value={gbp(stats.boozeEarned)} />
              <StatRow label="Profit" value={signed(boozeProfit)} tone={boozeProfit > 0 ? "good" : boozeProfit < 0 ? "bad" : undefined} />

              <StatGroup title="Organised crime" />
              <StatRow label="Jobs completed" value={stats.ocsDone.toLocaleString("en-GB")} />
              <StatRow label="Jobs led" value={stats.ocsLed.toLocaleString("en-GB")} />
              <StatRow label="Earned from jobs" value={gbp(stats.ocEarned)} />

              <StatGroup title="Recent jobs" />
              {localCrimes.length === 0 ? (
                <StatRow label="No jobs logged yet" value="—" />
              ) : (
                localCrimes.map((c, i) => (
                  <StatRow
                    key={i}
                    label={`${new Date(c.createdAt).toLocaleTimeString("en-GB", {
                      timeZone: "Europe/London",
                      hour: "2-digit",
                      minute: "2-digit"
                    })} · ${c.crimeType}`}
                    value={c.success ? `+${gbp(c.cashChange)}` : "Failed"}
                    tone={c.success ? "good" : "bad"}
                  />
                ))
              )}
            </>
          )}

          {statsCategory === "Economy" && (
            <>
              <StatGroup title="Money" />
              <StatRow label="Cash on hand" value={gbp(money)} />
              <StatRow label="In bank" value={gbp(bank)} />
              <StatRow label="Cash and bank total" value={gbp(money + bank)} />
              <StatRow label="Wealth status" value={wealthStatus(money, bank)} />
              <StatRow label="Gold" value={gold.toLocaleString("en-GB")} />

              <StatGroup title="Earnings" />
              <StatRow label="Cash earned from crimes" value={gbp(cashEarned)} />
              <StatRow label="Earned from selling booze" value={gbp(stats.boozeEarned)} />
              <StatRow label="Earned from organised crime" value={gbp(stats.ocEarned)} />
            </>
          )}

          {statsCategory === "Casino" && (
            <>
              <StatGroup title="Totals" />
              <StatRow label="Games played" value={casinoPlays.toLocaleString("en-GB")} />
              <StatRow label="Total wagered" value={gbp(casinoWagered)} />
              <StatRow label="Total returned" value={gbp(casinoReturned)} />
              <StatRow
                label="Net result"
                value={`${casinoNet < 0 ? "-" : casinoNet > 0 ? "+" : ""}${gbp(Math.abs(casinoNet))}`}
                tone={casinoNet > 0 ? "good" : casinoNet < 0 ? "bad" : undefined}
              />
              <StatRow label="Biggest single payout" value={gbp(casinoBiggest)} />

              <StatGroup title="By game" />
              {stats.casinoByGame.length === 0 ? (
                <StatRow label="No casino games played yet" value="—" />
              ) : (
                <StatTable
                  columns={["Game", "Plays", "Wagered", "Returned"]}
                  rows={stats.casinoByGame.map((g) => [
                    g.game,
                    g.plays.toLocaleString("en-GB"),
                    gbp(g.wagered),
                    gbp(g.returned)
                                      ])}
                />
              )}
            </>
          )}

          {statsCategory === "Social" && (
            <>
              <StatGroup title="Forums" />
              <StatRow label="Topics started" value={stats.forumTopics.toLocaleString("en-GB")} />
              <StatRow label="Posts written" value={stats.forumPosts.toLocaleString("en-GB")} />

              <StatGroup title="Account" />
              <StatRow label="Username" value={player.username} />
              <StatRow
                label="Member since"
                value={
                  stats.joinedAt
                    ? new Date(stats.joinedAt).toLocaleDateString("en-GB", {
                        timeZone: "Europe/London",
                        day: "numeric",
                        month: "long",
                        year: "numeric"
                      })
                    : "—"
                }
              />
            </>
          )}
        </div>
        </div>
      </div>
    );
  }
  // The four headline numbers for each tab on the app Home screen.
  function homeCards(): Record<"Current" | "Crime" | "Economy" | "Casino" | "Social", HomeCard[]> {
    const n = (v: number) => v.toLocaleString("en-GB");
    const attempts = crimeByType.reduce((t, c) => t + c.attempts, 0);
    const succeeded = crimeByType.reduce((t, c) => t + c.successes, 0);
    const cashEarned = crimeByType.reduce((t, c) => t + c.cashEarned, 0);
    const pct = (won: number, total: number) => (total > 0 ? `${Math.round((won / total) * 1000) / 10}%` : "0%");
    const boozeProfit = stats.boozeEarned - stats.boozeSpent;
        const signed = (v: number) => `${v < 0 ? "-" : v > 0 ? "+" : ""}${gbp(Math.abs(v))}`;
    const tone = (v: number): "good" | "bad" | undefined => (v > 0 ? "good" : v < 0 ? "bad" : undefined);
    const casinoPlays = stats.casinoByGame.reduce((t, g) => t + g.plays, 0);
    const casinoWagered = stats.casinoByGame.reduce((t, g) => t + g.wagered, 0);
    const casinoReturned = stats.casinoByGame.reduce((t, g) => t + g.returned, 0);
    const casinoNet = casinoReturned - casinoWagered;
    const casinoBiggest = stats.casinoByGame.reduce((t, g) => Math.max(t, g.biggestPayout), 0);
    return {
      Current: [
        { label: "Crimes succeeded", value: n(succeeded) },
        { label: "Success rate", value: pct(succeeded, attempts) },
        { label: "Cars stolen", value: n(stats.theftWins) },
        { label: "Booze profit", value: signed(boozeProfit), tone: tone(boozeProfit) }
      ],
      Crime: [
        { label: "Total crimes", value: n(attempts) },
        { label: "Cash from crimes", value: gbp(cashEarned) },
        { label: "Thefts failed", value: n(stats.theftFails) },
        { label: "Jobs completed", value: n(stats.ocsDone) }
      ],
            Economy: [
        { label: "Cash and bank", value: gbp(money + bank) },
        { label: "Wealth status", value: wealthStatus(money, bank) },
        { label: "Booze sales", value: gbp(stats.boozeEarned) },
        { label: "Earned from jobs", value: gbp(stats.ocEarned) }
      ],
      Casino: [
        { label: "Games played", value: n(casinoPlays) },
        { label: "Total wagered", value: gbp(casinoWagered) },
        { label: "Net result", value: signed(casinoNet), tone: tone(casinoNet) },
        { label: "Biggest payout", value: gbp(casinoBiggest) }
      ],
      Social: [
        { label: "Topics started", value: n(stats.forumTopics) },
        { label: "Posts written", value: n(stats.forumPosts) },
        {
          label: "Member since",
          value: stats.joinedAt
            ? new Date(stats.joinedAt).toLocaleDateString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", year: "numeric" })
            : "-"
        },
        { label: "Rank", value: rankForLevel(rankLevel) }
      ]
    };
  }
    const sky = skyFor(ukClock);
  // On the website each tab lists its pages A to Z, with Logout last. (The app does its own sorting in MenuApp.)
  const menuSortKey = (item: string) => (item === "Full Site" ? (view === "desktop" ? "Mobile view" : "Desktop view") : item);
  const shownGroups = groups.map((g) => ({
    ...g,
    items: [...g.items].sort((a, b) =>
      a === "Logout" ? 1 : b === "Logout" ? -1 : menuSortKey(a).localeCompare(menuSortKey(b), "en-GB")
    )
  }));
  // Shown under the energy bar only while it is not full: the lump of points coming next, and when (once a minute).
  const energyGain = Math.min(status.nextLump, status.maxEnergy - energy);
  const energyWait = status.nextEnergyIn;

  return (
    <GameContext.Provider
      value={{
        money,
        setMoney,
        gold,
        setGold,
        bank,
        setBank,
        bullets,
        setBullets,
        energy,
        setEnergy,
        rankLevel,
        setExperience,
        noteRank,
        staminaLevel,
        onTrainingLevels,
        currentCity,
        setCurrentCity,
        isAdmin,
        jailLeft: status.jailLeft,
        theftLeft: status.theftLeft,
        refresh: status.refresh,
        showBreakout: () => setBrokeOut(true),
        playerId,
                staffLevel,
        latestMailId,
        mailChanged: () => {
          status.refresh();
          checkBalanceRef.current();
        },
        letterTo,
        letterQuote,
        openLetter,
        go: navigate,
        busy,
        notice,
        commitCrime,
        crimeLeft: status.crimeLeft,
        gender: player.gender
      }}
    >
    <div className="game" style={{ background: "#0b0f0d" }}>
      {/* TOP BAR */}
      <header
        className="topbar"
        style={{
          position: "relative",
          overflow: "hidden",
          minHeight: 0,
          height: "auto",
          padding: "4px 4px 8px",
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: 6,
          flexWrap: "nowrap",
          background: sky.background,
          borderBottom: 0
        }}
      >
        {/* City skyline behind the bar, the same colour as the page below it */}
        <svg
          aria-hidden="true"
          viewBox="0 0 400 20"
          preserveAspectRatio="none"
          style={{ position: "absolute", left: 0, right: 0, bottom: 0, width: "100%", height: 20, pointerEvents: "none" }}
        >
          <path d={SKYLINE.d} fill="#0b0f0d" />
          {SKYLINE.windows.map(([wx, wy]) => (
            <rect key={`${wx}-${wy}`} x={wx} y={wy} width="1.2" height="1.4" fill="#f2c96a" opacity={sky.lights * 0.85} />
          ))}
        </svg>
                {/* CHARACTER, CASH, GOLD AND ENERGY — TOP LEFT */}
        <div className="top-char" style={{ position: "relative", display: "flex", alignItems: "flex-start", gap: 5, minWidth: 0, flex: 1 }}>
          <button
            type="button"
            aria-label="Character"
            title="Character"
            onClick={() => setCharacterOpen(true)}
            style={{
              position: "relative",
              width: 38,
              height: 44,
              flexShrink: 0,
              padding: 0,
              overflow: "hidden",
              border: "1px solid #7d7a70",
              borderRadius: 8,
              background: "linear-gradient(180deg, #393126, #211c16)",
              cursor: "pointer"
            }}
          >
            <FaceIcon gender={player.gender} />
            <span
              aria-label={`Health ${player.health}%`}
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                bottom: 0,
                height: 10,
                background: "#1a1410"
              }}
            >
              <span
                style={{
                  position: "absolute",
                  left: 0,
                  top: 0,
                  bottom: 0,
                  width: `${Math.max(0, Math.min(100, player.health))}%`,
                  background:
                    player.health > 50 ? "#3f9a46" : player.health > 25 ? "#c9923a" : "#b3342a"
                }}
              />
              <span
                style={{
                  position: "relative",
                  display: "block",
                  textAlign: "center",
                  fontSize: 8,
                  lineHeight: "10px",
                  fontWeight: 700,
                  color: "#fff",
                  textShadow: "0 1px 1px #000"
                }}
              >
                {player.health}%
              </span>
            </span>
          </button>

          <div style={{ position: "relative", minWidth: 0, flex: 1, maxWidth: 150 }}>
            <div
              aria-label="Player money"
              style={{
                display: "grid",
                gap: 1,
                padding: "1px 6px",
                background: "rgba(0, 0, 0, 0.55)",
                borderRadius: 8,
                color: "#f1e8d3"
              }}
            >
              <span
                role="button"
                onClick={() => navigate("Local Bank")}
                aria-label={`Cash £${money.toLocaleString("en-GB")}`}
                style={{ display: "flex", alignItems: "center", gap: 6, whiteSpace: "nowrap", minWidth: 0, cursor: "pointer" }}
              >
                <CashIcon width={14} />
                <strong
                  style={{
                    fontSize: 10,
                    lineHeight: 1.15,
                    fontWeight: 400,
                    color: "#f7efdb",
                    overflow: "hidden",
                    textOverflow: "ellipsis"
                  }}
                >
                  £{money.toLocaleString("en-GB")}
                </strong>
              </span>

              <span
                role="button"
                onClick={() => navigate("Gold")}
                style={{ display: "flex", alignItems: "center", gap: 6, whiteSpace: "nowrap", fontSize: 10, lineHeight: 1.15, cursor: "pointer" }}
              >
                <GoldIcon size={11} />
                <strong style={{ fontWeight: 400, color: "#f7efdb" }}>{gold.toLocaleString("en-GB")}</strong>
              </span>
            </div>

            <div
              role="button"
              onClick={() => navigate("Crimes")}
                            aria-label={`Energy ${energy} of ${status.maxEnergy}`}
              title={status.nextEnergyIn > 0 ? `Energy: +${Math.round((status.regenRate * 60_000) / ENERGY_TICK_MS)} per minute` : "Energy is full"}
              style={{
                cursor: "pointer",
                position: "relative",
                height: 13,
                marginTop: 3,
                background: "rgba(0, 0, 0, 0.55)",
                border: "1px solid #6b5d3a",
                borderRadius: 7,
                overflow: "hidden"
              }}
            >
              <div
                className="energy-fill"
                style={{
                  position: "absolute",
                  left: 0,
                  top: 0,
                  bottom: 0,
                  width: `${Math.max(0, Math.min(100, (energy / Math.max(1, status.maxEnergy)) * 100))}%`,
                  transition: "width 0.4s"
                                  }}
              />
              <div
                style={{
                  position: "relative",
                  textAlign: "center",
                  fontSize: 9,
                  lineHeight: "11px",
                  fontWeight: 600,
                  color: "#fff",
                  textShadow: "0 0 2px #000, 0 1px 2px #000, 0 1px 3px #000"
                }}
              >
                {energy} / {status.maxEnergy}
              </div>
            </div>
            {energy < status.maxEnergy && (
              <div
                style={{
                  position: "absolute",
                  top: "100%",
                  left: 0,
                  right: 0,
                  marginTop: 1,
                  textAlign: "center",
                  fontSize: 8,
                  lineHeight: "9px",
                  color: "#fff",
                  fontWeight: 600,
                  textShadow: "0 1px 2px #000, 0 0 3px #000",
                  pointerEvents: "none"
                }}
              >
                +{energyGain} IN {clock(energyWait)}
              </div>
            )}
          </div>
        </div>

        {/* MESSAGES, JAIL AND MENU — TOP RIGHT */}
        <nav
          className="top-nav"
          aria-label="Game shortcuts"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "flex-end",
            gap: 2,
            flexShrink: 0,
            marginLeft: "auto",
            position: "relative"
          }}
        >
          <button
            type="button"
            aria-label={auctionLots > 0 ? `Auction House, ${auctionLots} lots` : "Auction House"}
            title={auctionLive ? "A lot is on the block" : "Auction House"}
            onClick={openLiveAuction}
            style={{
              position: "relative",
              width: 34,
              height: 38,
              display: "grid",
              placeItems: "center",
              padding: 0,
              border: 0,
              background: "transparent",
              color: auctionLots > 0 ? "#ffd86b" : "#8f866f",
              fontSize: 19,
              textShadow: auctionLots > 0 ? "0 0 6px #e4b822, 0 1px 3px #000" : "0 1px 3px #000",
              opacity: auctionLots > 0 ? 1 : 0.7,
              cursor: "pointer"
            }}
          >
            <TopIcon src="/images/icons/auction.webp" size={32} lit={auctionLive} own fallback={<>🔨</>} />
            {auctionLots > 0 && (
              <span
                style={{
                  position: "absolute",
                  top: 1,
                  right: 0,
                  minWidth: 15,
                  height: 15,
                  padding: "0 3px",
                  borderRadius: 8,
                  background: auctionLive ? "#c0392b" : "#8a7038",
                  color: "#fff",
                  fontSize: 9,
                  fontWeight: 700,
                  lineHeight: "15px",
                  textAlign: "center",
                  textShadow: "none"
                }}
              >
                {auctionLots > 99 ? "99+" : auctionLots}
              </span>
            )}
          </button>

          <button
            type="button"
            className="top-mail"
            aria-label="Messages"
            title="Messages"
            onClick={() => navigate("Mailbox")}
            style={{
              position: "relative",
              width: 34,
              height: 38,
              display: "grid",
              placeItems: "center",
              padding: 0,
              border: 0,
              background: "transparent",
              color: "#e8d7b6",
              fontSize: 22,
              textShadow: "0 1px 3px #000",
                            cursor: "pointer"
            }}
          >
            <TopIcon
              src="/images/icons/mail.webp"
              size={28}
              lit={(liveUnread ?? status.unreadMail) > 0}
              own
              fallback={
            <svg
              aria-hidden="true"
              width="18"
              height="32"
              viewBox="0 0 18 32"
              style={{
                filter:
                  (liveUnread ?? status.unreadMail) > 0
                    ? "drop-shadow(0 0 4px #e4b822) drop-shadow(0 0 2px #ffd86b)"
                    : "drop-shadow(0 1px 2px #000)",
                opacity: (liveUnread ?? status.unreadMail) > 0 ? 1 : 0.75
              }}
            >
              {/* A message in a bottle: cork, green glass, a sealed letter inside */}
              <rect x="6.5" y="1" width="5" height="4" rx="1" fill="#b98a4e" stroke="#3a2610" strokeWidth="0.6" />
              <path
                d="M7 5 h4 v6 c0 2 4 3 4 7 v11 c0 1.2 -0.8 2 -2 2 h-8 c-1.2 0 -2 -0.8 -2 -2 v-11 c0 -4 4 -5 4 -7 z"
                fill={(liveUnread ?? status.unreadMail) > 0 ? "#5f9a5a" : "#3f5a3c"}
                stroke="#1e2a1a"
                                strokeWidth="1"
              />
              <rect x="4.2" y="16.5" width="9.6" height="9" rx="1" fill="#efe2bd" stroke="#3a2610" strokeWidth="0.6" />
              <path d="M5.8 19 h6.4 M5.8 21 h6.4 M5.8 23 h3.4" stroke="#8a6d3a" strokeWidth="0.7" fill="none" />
              <circle cx="11.3" cy="23.4" r="1.5" fill="#8b1e1e" stroke="#3a0d0d" strokeWidth="0.4" />
              <path d="M5.5 13 q0.5 -1.5 2 -2" stroke="#ffffff" strokeOpacity="0.45" strokeWidth="1" fill="none" />
            </svg>
              }
            />
            {(liveUnread ?? status.unreadMail) > 0 && (
              <span
                aria-hidden="true"
                style={{
                  position: "absolute",
                  top: -2,
                  right: -2,
                  minWidth: 15,
                  height: 15,
                  padding: "0 3px",
                  boxSizing: "border-box",
                  borderRadius: 9,
                  background: "#c0392b",
                  color: "#fff",
                  fontSize: 9,
                  lineHeight: "15px",
                  fontWeight: 700,
                  textAlign: "center",
                  textShadow: "none"
                }}
              >
                {(liveUnread ?? status.unreadMail) > 99 ? "99+" : (liveUnread ?? status.unreadMail)}
              </span>
            )}
          </button>

          <button
            type="button"
            aria-label={jailCount > 0 ? `Jail, ${jailCount} inmates` : "Jail"}
            title="Jail"
            onClick={() => navigate("Jail")}
            style={{
              position: "relative",
              width: 34,
              height: 38,
              display: "grid",
              placeItems: "center",
              padding: 0,
              border: 0,
              background: "transparent",
              color: jailCount > 0 ? "#ffd86b" : "#8f866f",
              fontSize: 20,
              textShadow: jailCount > 0 ? "0 0 6px #e4b822, 0 1px 3px #000" : "0 1px 3px #000",
              opacity: jailCount > 0 ? 1 : 0.7,
              cursor: "pointer"
            }}
          >
            <TopIcon src="/images/icons/jail.webp" size={26} lit={jailCount > 0} tint fallback={<>▥</>} />
            {jailCount > 0 && (
              <span
                style={{
                  position: "absolute",
                  top: 1,
                  right: 0,
                                    minWidth: 15,
                  height: 15,
                  padding: "0 3px",
                  borderRadius: 8,
                  background: "#c0392b",
                  color: "#fff",
                  fontSize: 9,
                  fontWeight: 700,
                  lineHeight: "15px",
                  textAlign: "center",
                  textShadow: "none"
                }}
              >
                {jailCount > 99 ? "99+" : jailCount}
              </span>
            )}
          </button>

          <button
            type="button"
            className="mobile-menu-toggle"
            aria-label="Menu"
            aria-pressed={menuOpen}
            onClick={toggleMenu}
            style={{
              minWidth: 42,
              height: 38,
              padding: "0 6px",
                            border: "1px solid #b9b6ad",
              borderRadius: 8,
              background: "rgba(0, 0, 0, 0.6)",
              color: "#f7efdb",
                            fontSize: 12,
              cursor: "pointer"
            }}
          >
            <span style={hasNewUpdate ? { color: "#f2cf5a", fontWeight: 700, textShadow: "0 0 6px #e4b822" } : undefined}>Menu</span>
          </button>
        </nav>
      </header>
            {characterOpen && <CharacterPanel onClose={() => setCharacterOpen(false)} />}
            {/* Shown over whatever page you are on, so a failed job that sends you to
          jail still tells you what happened, and never turns up late. */}
      {outcome && <CrimePopup outcome={outcome} onClose={() => setOutcome(null)} />}
      {foundItem && <FoundItemPop key={foundItem.id} item={foundItem} onDone={clearFound} />}
      {manage && <CasinoManage casino={manage} cash={money} onClose={() => setManage(null)} onChanged={() => setSideTick((n) => n + 1)} />}
      {!outcome && !promotion && auctionNew && section !== "Auction House" && (
        <div style={{ position: "fixed", left: 8, right: 8, top: 8, zIndex: 60, margin: "0 auto", maxWidth: 420 }}>
          <button
            type="button"
            onClick={() => {
              setAuctionNew(null);
              openLiveAuction();
            }}
            style={{
              display: "block",
              width: "100%",
              boxSizing: "border-box",
              padding: "6px 30px 6px 10px",
              borderRadius: 10,
              border: "1px solid #b0904a",
              background: "rgba(20,15,8,0.95)",
              boxShadow: "0 4px 14px rgba(0,0,0,0.6)",
              color: "#f1e3b8",
              fontFamily: "Georgia, serif",
              fontSize: 12,
              lineHeight: 1.35,
              textAlign: "left",
              cursor: "pointer"
            }}
          >
            <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <AuctionBannerArt lot={auctionNew} />
              <span style={{ minWidth: 0 }}>
                <span style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 8, letterSpacing: 1.5, textTransform: "uppercase", color: "#b0904a" }}>
                  <span>New at the Auction House</span>
                  <span style={{ color: "#ffd48a", fontWeight: 700 }}>{auctionTimer(auctionNew, auctionClock)}</span>
                </span>
                {auctionNew.name} · opening {auctionNew.currency === "gold" ? `${auctionNew.price.toLocaleString("en-GB")} gold` : `£${auctionNew.price.toLocaleString("en-GB")}`} · {auctionNew.seller}. Tap to view.
              </span>
            </span>
          </button>
          <button
            type="button"
            aria-label="Close"
            onClick={() => setAuctionNew(null)}
            style={{
              position: "absolute",
              top: 3,
              right: 4,
              width: 22,
              height: 22,
              padding: 0,
              border: 0,
              borderRadius: "50%",
              background: "transparent",
              color: "#d9c48f",
              fontSize: 12,
              lineHeight: "22px",
              textAlign: "center",
              cursor: "pointer"
            }}
          >
            ✕
          </button>
        </div>
      )}
      {!outcome && !promotion && gameLive && section !== "Game Room" && (
        <div style={{ position: "fixed", left: 8, right: 8, top: auctionNew && section !== "Auction House" ? 62 : 8, zIndex: 61, margin: "0 auto", maxWidth: 420 }}>
          <button
            type="button"
            onClick={() => {
              const g = gameLive;
              setGameLive(null);
              // Straight to that game: the address carries the game and its id (src/lib/gameurl.ts).
              setNotice("");
              setOutcome(null);
              setMenuOpen(false);
              setSelectedGroup("");
              setMenuGroup("");
              setSection("Game Room");
              router.push(`/gameroom?game=${g.kind}&id=${encodeURIComponent(g.id)}`);
            }}
            style={{
              display: "block",
              width: "100%",
              boxSizing: "border-box",
              padding: "6px 30px 6px 10px",
              borderRadius: 10,
              border: "1px solid #b0904a",
              background: "rgba(20,15,8,0.95)",
              boxShadow: "0 4px 14px rgba(0,0,0,0.6)",
              color: "#f1e3b8",
              fontFamily: "Georgia, serif",
              fontSize: 12,
              lineHeight: 1.35,
              textAlign: "left",
              cursor: "pointer"
            }}
          >
            <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 28, lineHeight: 1, flexShrink: 0 }}>{gameLive.kind === "heist" ? "🔐" : "🎯"}</span>
              <span style={{ minWidth: 0 }}>
                <span style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 8, letterSpacing: 1.5, textTransform: "uppercase", color: "#b0904a" }}>
                  <span>Live now in the Game Room</span>
                  <span style={{ color: "#ff9a8a", fontWeight: 700 }}>● LIVE</span>
                </span>
                {gameLive.kind === "heist" ? "The Heist Vault" : "Russian Roulette"} has started · {gameLive.title} · prize {gameLive.prize} · {gameLive.players} players · hosted by {gameLive.host}. Tap to watch.
              </span>
            </span>
          </button>
          <button
            type="button"
            aria-label="Close"
            onClick={() => setGameLive(null)}
            style={{
              position: "absolute",
              top: 3,
              right: 4,
              width: 22,
              height: 22,
              padding: 0,
              border: 0,
              borderRadius: "50%",
              background: "transparent",
              color: "#d9c48f",
              fontSize: 12,
              lineHeight: "22px",
              textAlign: "center",
              cursor: "pointer"
            }}
          >
            ✕
          </button>
        </div>
      )}
      {!outcome && !promotion && !auctionNew && office.offer && section !== "Office" && (
        <div style={{ position: "fixed", left: 8, right: 8, top: pollBanner && section !== "Polls" ? 62 : 8, zIndex: 60, margin: "0 auto", maxWidth: 420 }}>
          <button
            type="button"
            onClick={() => navigate("Office")}
            style={{
              display: "block",
              width: "100%",
              boxSizing: "border-box",
              padding: "6px 10px",
              borderRadius: 10,
              border: "1px solid #d9b84a",
              background: "rgba(40,28,6,0.95)",
              boxShadow: "0 4px 14px rgba(0,0,0,0.6)",
              color: "#fff1b8",
              fontFamily: "Georgia, serif",
              fontSize: 12,
              lineHeight: 1.35,
              textAlign: "left",
              cursor: "pointer"
            }}
          >
            <span style={{ display: "block", fontSize: 8, letterSpacing: 1.5, textTransform: "uppercase", color: "#d9b84a" }}>An offer</span>
            You are invited to become {office.offer}. Tap to answer.
          </button>
        </div>
      )}
      {!outcome && !promotion && !auctionNew && pollBanner && section !== "Polls" && (
        <div style={{ position: "fixed", left: 8, right: 8, top: 8, zIndex: 60, margin: "0 auto", maxWidth: 420 }}>
          <button
            type="button"
            onClick={() => {
              dismissPoll(pollBanner.id);
              navigate("Polls");
            }}
            style={{
              display: "block",
              width: "100%",
              boxSizing: "border-box",
              padding: "6px 30px 6px 10px",
              borderRadius: 10,
              border: "1px solid #b0904a",
              background: "rgba(20,15,8,0.95)",
              boxShadow: "0 4px 14px rgba(0,0,0,0.6)",
              color: "#f1e3b8",
              fontFamily: "Georgia, serif",
              fontSize: 12,
              lineHeight: 1.35,
              textAlign: "left",
              cursor: "pointer"
            }}
          >
            <span style={{ display: "block", fontSize: 8, letterSpacing: 1.5, textTransform: "uppercase", color: "#b0904a" }}>
              New poll
            </span>
            A new poll has been created. Head on over to vote. Tap to open.
          </button>
          <button
            type="button"
            aria-label="Close"
            onClick={() => dismissPoll(pollBanner.id)}
            style={{
              position: "absolute",
              top: 3,
              right: 4,
              width: 22,
              height: 22,
              padding: 0,
              border: 0,
              borderRadius: "50%",
                            background: "transparent",
              color: "#d9c48f",
              fontSize: 12,
              lineHeight: "22px",
              textAlign: "center",
              cursor: "pointer"
            }}
          >
            ✕
          </button>
        </div>
      )}
      {!outcome && promotion && !promoFilmDone && (
        <RankFilm key={promotion} level={rankLevel} gender={player.gender} onDone={() => setPromoFilmDone(true)} />
      )}
      {!outcome && promotion && promoFilmDone && (
        <PromotionPopup
          rank={promotion}
          onClose={() => {
            setPromotion(null);
            setPromoFilmDone(false);
          }}
        />
      )}
      {!outcome && !promotion && brokeOut && <BreakoutPopup onClose={() => setBrokeOut(false)} />}

      {/* LOCATION AND TIME — ONLY WHILE THE MENU IS OPEN */}
      {menuOpen && (
        <>
        <div
          className="city-strip"
          style={{
            minHeight: 40,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "nowrap",
            gap: 8,
            padding: "4px 10px",
            background: "transparent",
            borderBottom: 0
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              minWidth: 0
            }}
          >
            <div
              className="city-location"
                            style={{ flexShrink: 0 }}
            >
                            <strong>{currentCity}</strong>
              <span>
                {currentCity === "London"
                  ? "Greater London"
                  : "Britain"}
              </span>
            </div>

            <div
                              className="city-weather"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 4,
                whiteSpace: "nowrap",
                fontSize: 12
              }}
            >
              <span aria-hidden="true">☁</span>
              <span>Overcast</span>
            </div>
          </div>

          <div
            className="city-era"
            role="button"
            title={showLocal ? "Tap for game time" : "Tap for your local time"}
            onClick={toggleClock}
            style={{
              width: "auto",
              marginLeft: "auto",
              flexShrink: 0,
              textAlign: "right",
              lineHeight: 1.25,
              cursor: "pointer"
            }}
          >
            <strong style={{ fontSize: 15 }}>
              {shownClock}
            </strong>
            <span style={{ fontSize: 10 }}>
              {shownDate} · {showLocal ? "YOUR TIME" : "UK TIME"}
            </span>
          </div>
        </div>
        </>
      )}
                  <div className="game-layout">
        <main className="main-content">
          <ChaosBanner />
          {/* MENU SCREEN */}
          {menuOpen && isApp && (
            <MenuApp
              groups={groups}
              group={menuGroup}
              onGroup={setMenuGroup}
              onGo={(item, from) => navigate(from === "Messaging" && item === "Crew" ? "Crew Forum" : item)}
              section={section}
              mail={liveUnread ?? status.unreadMail}
              viewLabel={view === "desktop" ? "Mobile view" : "Desktop view"}
              glowUpdates={hasNewUpdate && section !== "Updates"}
              glowPolls={pollsOpen.length > 0 && section !== "Polls"}
              timers={<MenuTimers onGo={navigate} app />}
              casinos={side.casinos}
              onManage={setManage}
            />
          )}
          {menuOpen && !isApp && (
            <div className="menu-screen">
              {menuGroup === "" ? (
                <>
                  <p className="side-heading">MENU</p>

                  <div className="category-grid">
                    {groups.map((group) => (
                      <button
                        key={group.title}
                        type="button"
                        className="nav-category"
                        onClick={() => setMenuGroup(group.title)}
                      >
                        {group.title}
                      </button>
                    ))}
                  </div>

                  <MenuTimers onGo={navigate} />

                  {/* The casinos this player owns, with the profit on each */}
                  <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "14px 4px 4px" }}>
                    <span style={{ fontFamily: "Georgia, serif", fontSize: 15, color: "#f7efdb" }}>Casinos</span>
                    <span style={{ flex: 1, height: 1, background: "rgba(247,239,219,0.55)" }} />
                  </div>
                  {side.casinos.length === 0 ? (
                    <p style={{ margin: "4px 0 0", textAlign: "center", fontSize: 13, fontStyle: "italic", color: "#b7ad93" }}>
                      You do not own any casinos
                    </p>
                  ) : (
                    <div style={{ display: "grid", gap: 4 }}>
                      {side.casinos.map((c) => (
                        <div key={`${c.city}-${c.game}`} style={{ padding: "2px 4px" }}>
                          <div style={{ fontFamily: "Georgia, serif", fontSize: 15, color: "#f7efdb" }}>
                            <span aria-hidden="true" style={{ color: "#4aa8ff", marginRight: 6, textShadow: "0 0 6px rgba(74,168,255,0.7)" }}>◆</span>
                            {c.city} {c.game}
                          </div>
                          <button
                            type="button"
                            onClick={() => setManage(c)}
                            style={{ background: "none", border: 0, padding: 0, marginLeft: 20, fontSize: 14, fontStyle: "italic", textDecoration: "underline", cursor: "pointer", color: c.profit < 0 ? "#e0584f" : "#6fcf6f" }}
                          >
                            {c.profit < 0 ? "-" : "+"}£{Math.abs(Math.round(c.profit)).toLocaleString("en-GB")}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="category-content">
                  <button
                    type="button"
                    className="category-back"
                    onClick={() => setMenuGroup("")}
                  >
                    « {menuGroup}
                  </button>

                  <div className="nav-buttons">
                    {shownGroups
                                            .find((g) => g.title === menuGroup)
                      ?.items.map((item) => (
                        <button
                          key={item}
                          type="button"
                          className={
                            item === "Logout"
                              ? "nav-item logout-menu-item"
                              : section === item
                                ? "nav-item active"
                                : "nav-item"
                          }
                          onClick={() => navigate(menuGroup === "Messaging" && item === "Crew" ? "Crew Forum" : item)}
                        >
                          {itemLabel(item)}
                        </button>
                      ))}
                  </div>
                </div>
              )}

            </div>
          )}

          {!menuOpen && (
          <>
          {!isAdmin && status.jailLeft > 0 && JAIL_BLOCKED.has(section) ? (
            isApp ? (
              <JailApp onChanged={status.refresh} onBrokeOut={() => setBrokeOut(true)} />
            ) : (
              <JailSection onChanged={status.refresh} onBrokeOut={() => setBrokeOut(true)} />
            )
          ) : (
          <>
            {BANNER_PAGES.has(section) && section !== "Escrow" && !(isApp && (section === "Hospital" || section === "Store" || section === "Marketplace")) && (
            <Banner slot={`banners/${slugify(section)}`} />
          )}
          {section === "Home" &&
            (isApp ? (
              <HomeApp
                name={player.username}
                gender={player.gender ?? ""}
                rank={rankForLevel(rankLevel)}
                nextRank={rankLevel >= TOP_RANK_LEVEL ? "" : rankForLevel(rankLevel + 1)}
                xpPct={xpProgress}
                rankLevel={rankLevel}
                money={money}
                bank={bank}
                gold={gold}
                worth={money + bank}
                wealth={wealthStatus(money, bank)}
                newUpdate={hasNewUpdate}
                onGo={navigate}
                cards={homeCards()}
                full={renderStatistics()}
              />
            ) : (
              renderStatistics()
            ))}

          {section !== "Home" &&
            (OWN_ROUTE.test(pathname) || GOLD_SUBPAGE.test(pathname) || slugOf(pathname) === slugOf(section) ? <Fragment key={reloadKey}>{children}</Fragment> : <p className="flavour">Loading...</p>)}
                      {section !== "Home" &&
            section !== "Crimes" &&
            section !== "Local Bank" &&
            notice && (
              <p className="notice">{notice}</p>
            )}
          </>
          )}
          </>
          )}
        </main>

        {/* MENU */}
        <aside
          className="sidebar"
        >
          {view === "desktop" ? (
            <div className="desk-menu">
                            {shownGroups.map((group) => (
                <div key={group.title} className="desk-group">
                  <p className="desk-title">{group.title}</p>
                  {group.items.map((item) => (
                    <button
                      key={item}
                      type="button"
                      className={
                        item === "Logout"
                          ? "desk-item logout-menu-item"
                          : section === item
                            ? "desk-item active"
                            : "desk-item"
                      }
                      onClick={() => navigate(group.title === "Messaging" && item === "Crew" ? "Crew Forum" : item)}
                    >
                      {itemLabel(item)}
                    </button>
                  ))}
                </div>
                            ))}
            </div>
          ) : selectedGroup === "" ? (
            <>
              <p className="side-heading">MENU</p>

              <div className="category-grid">
                {groups.map((group) => (
                  <button
                    key={group.title}
                    className="nav-category"
                    onClick={() => setSelectedGroup(group.title)}
                  >
                    {group.title}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="category-content">
              <button
                className="category-back"
                onClick={() => setSelectedGroup("")}
              >
                « {selectedGroup}
              </button>

              <div className="nav-buttons">
                {shownGroups
                  .find((g) => g.title === selectedGroup)
                  ?.items.map((item) => (
                    <button
                      key={item}
                      className={
                        item === "Logout"
                          ? "nav-item logout-menu-item"
                          : section === item
                            ? "nav-item active"
                            : "nav-item"
                      }
                      onClick={() => navigate(selectedGroup === "Messaging" && item === "Crew" ? "Crew Forum" : item)}
                    >
                      {itemLabel(item)}
                    </button>
                  ))}
              </div>
            </div>
          )}
        </aside>

                {/* INFORMATION COLUMN — DESKTOP VIEW ONLY */}
        <aside className="rightcol">
          <div className="rc-box">
            <p className="rc-head">Information</p>
            <div className="rc-center">
              <span role="button" title={showLocal ? "Tap for game time" : "Tap for your local time"} onClick={toggleClock} style={{ cursor: "pointer" }}>
                {shownDate.split(" ")[0]} {shownClock.slice(0, 5)}
              </span>
              <small role="button" onClick={toggleClock} style={{ cursor: "pointer" }}>{showLocal ? "Your time" : "UK Time"}</small>
              <span style={{ marginTop: 6 }}>{currentCity}</span>
              <small>{currentCity === "London" ? "Greater London" : "Britain"}</small>
              <small style={{ marginTop: 4 }}>Overcast</small>
            </div>
             <div className="rc-icons">
                             <button type="button" className="rc-ico" title="Auction House" onClick={openLiveAuction}>
                <span style={{ display: "flex", alignItems: "center", justifyContent: "center", height: 24 }}><TopIcon src="/images/icons/auction.webp" size={20} lit={auctionLive} own fallback={<>🔨</>} /></span>{auctionLots > 0 && <b>{auctionLots > 99 ? "99+" : auctionLots}</b>}
              </button>
              <button type="button" className="rc-ico" title="Messages" onClick={() => navigate("Mailbox")}>
                <span style={{ display: "flex", alignItems: "center", justifyContent: "center", height: 24 }}><TopIcon src="/images/icons/mail.webp" size={20} lit={(liveUnread ?? status.unreadMail) > 0} own fallback={<>✉</>} /></span>{(liveUnread ?? status.unreadMail) > 0 && <b>{(liveUnread ?? status.unreadMail) > 99 ? "99+" : (liveUnread ?? status.unreadMail)}</b>}
              </button>
              <button type="button" className="rc-ico" title="Jail" onClick={() => navigate("Jail")}>
                <span style={{ display: "flex", alignItems: "center", justifyContent: "center", height: 24 }}><TopIcon src="/images/icons/jail.webp" size={20} lit={jailCount > 0} tint fallback={<>⛓</>} /></span>{jailCount > 0 && <b>{jailCount > 99 ? "99+" : jailCount}</b>}
              </button>
            </div>
          </div>
          <div className="rc-box">
            <p className="rc-head">Character</p>
            <button type="button" className="rc-face" onClick={() => setCharacterOpen(true)} aria-label="Character">
              <span className="rc-faceimg"><FaceIcon bottom={0} gender={player.gender} /></span>
              <small>{rank}</small>
            </button>
            <div className="info-bar" title="Health">
              <span style={{ width: `${Math.max(0, Math.min(100, player.health))}%`, background: player.health > 50 ? "#3f9a46" : player.health > 25 ? "#c9923a" : "#b3342a" }} />
              <em>{player.health}%</em>
            </div>
            <div className="rc-line"><CashIcon width={14} />£{money.toLocaleString("en-GB")}</div>
            <div className="rc-line"><GoldIcon size={11} />{gold.toLocaleString("en-GB")}</div>
            <div className="info-bar" title="Energy">
              <span className="energy-fill" style={{ width: `${Math.max(0, Math.min(100, (energy / Math.max(1, status.maxEnergy)) * 100))}%` }} />
              <em>{energy} / {status.maxEnergy}</em>
            </div>
          </div>
          <MenuTimers onGo={navigate} desktop active={view === "desktop"} />
          <div className="rc-box">
            <p className="rc-head">Organization</p>
            <button type="button" className="rc-link" onClick={() => navigate("Crew")}>Crew</button>
          </div>
          <div className="rc-box">
            <p className="rc-head">Gun</p>
            <div className="rc-line">{side.gun ?? "None"}</div>
          </div>
          <div className="rc-box">
            <p className="rc-head">Bullets</p>
            <div className="rc-line">{bullets.toLocaleString("en-GB")}</div>
          </div>
          <div className="rc-box">
            <p className="rc-head">Vest</p>
            <div className="rc-line">{side.vest ?? (player.protection > 0 ? `Protection ${player.protection}` : "None")}</div>
          </div>
          <div className="rc-box">
            <p className="rc-head">Casinos</p>
            {side.casinos.length === 0 ? (
              <div className="rc-line">None</div>
            ) : (
              side.casinos.map((c) => (
                <div key={`${c.city}-${c.game}`} style={{ padding: "2px 8px 3px", fontSize: 11 }}>
                  <div style={{ color: "#f1e8d3" }}>
                    <span aria-hidden="true" style={{ color: "#4aa8ff", marginRight: 5 }}>◆</span>
                    {c.city} {c.game.toLowerCase()}
                  </div>
                  <button
                    type="button"
                    onClick={() => setManage(c)}
                    style={{
                      display: "inline-block",
                      cursor: "pointer",
                      font: "inherit",
                      marginTop: 2,
                      padding: "0 8px",
                      fontWeight: 700,
                      borderRadius: 8,
                      color: c.profit < 0 ? "#f3b3a6" : "#a9e8b0",
                      background: c.profit < 0 ? "rgba(168,48,47,0.28)" : "rgba(47,138,66,0.28)",
                      border: `1px solid ${c.profit < 0 ? "rgba(224,115,95,0.55)" : "rgba(95,191,106,0.55)"}`
                    }}
                  >
                    {c.profit < 0 ? "−" : "+"}£{Math.abs(Math.round(c.profit)).toLocaleString("en-GB")}
                </button>
                </div>
              ))
            )}
          </div>
        </aside>
      </div>

      <Christmas />
      <OpeningScene />
      <MissionCatchUp gender={player.gender} />
      <CharacterSelect />
      <DailyRewards mode="popup" />
      <Trailer variant="auto" />
      <RacketPassAd />
      <Tutorial />
      <footer className="footer">
        RUMRUNNERS · A CITY WITH ITS OWN RULES
      </footer>
    </div>
    </GameContext.Provider>
  );
}
