"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import CasinoLobby from "@/components/CasinoLobby";

// App only. The phone menu drawn as picture cards and medallion tiles. GameShell.tsx still owns which group is open,
// where each page goes, the timers and the casinos: this only draws them.

export type MenuGroup = { title: string; items: string[] };
type CasinoRow = { city: string; game: string; profit: number };

const GOLD = "#a08340";

// Small line icons, one per page. Anything not listed gets a diamond.
const P = {
  home: <path d="M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10" />,
  chat: <path d="M4 5h16v11H9l-5 4z" />,
  target: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1" />
    </>
  ),
  coins: (
    <>
      <ellipse cx="12" cy="7" rx="7" ry="3" />
      <path d="M5 7v5c0 1.7 3 3 7 3s7-1.3 7-3V7M5 12v5c0 1.7 3 3 7 3s7-1.3 7-3v-5" />
    </>
  ),
  dice: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="M8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6" />
      <path d="M16 16l5 5" />
    </>
  ),
  shield: <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4" />,
  car: (
    <>
      <path d="M4 15l1.6-5A2 2 0 0 1 7.5 8.6h9a2 2 0 0 1 1.9 1.4L20 15" />
      <rect x="3" y="15" width="18" height="4" rx="1.5" />
      <path d="M7.5 17h.01M16.5 17h.01" />
    </>
  ),
  bottle: <path d="M10 3h4v4l2 3v10a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V10l2-3zM8 14h8" />,
  bank: <path d="M3 10l9-6 9 6M5 10v8M9 10v8M15 10v8M19 10v8M3 20h18" />,
  users: (
    <>
      <circle cx="9" cy="8" r="3" />
      <circle cx="17" cy="9" r="2.5" />
      <path d="M3 20c0-3.5 2.5-5.5 6-5.5s6 2 6 5.5M15.5 14.5c3 0 5.5 1.5 5.5 5" />
    </>
  ),
  dumbbell: <path d="M6 8v8M3 10v4M18 8v8M21 10v4M6 12h12" />,
  crosshair: (
    <>
      <circle cx="12" cy="12" r="7" />
      <path d="M12 2v6M12 16v6M2 12h6M16 12h6" />
    </>
  ),
  skull: <path d="M12 3a7 7 0 0 0-4 12.7V19h8v-3.7A7 7 0 0 0 12 3zM9.5 11.5h.01M14.5 11.5h.01M10.5 19v2M13.5 19v2" />,
  flag: <path d="M5 21V4M5 4h11l-2 4 2 4H5" />,
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 7l9 6 9-6" />
    </>
  ),
  doc: <path d="M7 3h8l4 4v14H7zM14 3v5h5M10 13h6M10 17h6" />,
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M5 20c0-4 3-6 7-6s7 2 7 6" />
    </>
  ),
  book: <path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5" />,
  bell: <path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4" />,
  chart: <path d="M4 20V10M10 20V4M16 20v-8M22 20H2" />,
  door: <path d="M6 3h9v18H6zM15 6l4 1v13h-4M12 12h.01" />,
  cart: <path d="M3 4h3l2 11h10l2-8H7M9 20h.01M17 20h.01" />,
  gift: <path d="M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7c-2-4-6-3-5 0M12 7c2-4 6-3 5 0" />,
  lock: (
    <>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  cross: <path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z" />,
  gavel: <path d="M14 4l6 6-3 3-6-6zM11 7l-7 7 3 3 7-7M3 21h9" />,
  ticket: <path d="M4 7h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4z" />,
  cards: <path d="M8 4h9a2 2 0 0 1 2 2v12M5 7h9a2 2 0 0 1 2 2v11H7a2 2 0 0 1-2-2z" />,
  train: <path d="M6 16V7a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v9zM6 16l-2 4M18 16l2 4M9 12h.01M15 12h.01" />,
  bullet: <path d="M8 20v-9a4 4 0 0 1 8 0v9zM8 15h8" />,
  tag: <path d="M3 12V4h8l10 10-8 8zM7.5 8h.01" />,
  pen: <path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3" />,
  box: <path d="M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10" />,
  city: <path d="M4 21V9l5-2v14M9 21V5l6-2v18M15 21V11l5 2v8" />,
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7M12 17h.01" />
    </>
  ),
  news: <path d="M5 4h13v16H7a2 2 0 0 1-2-2zM9 8h6M9 12h6M9 16h4" />,
  screen: (
    <>
      <rect x="3" y="5" width="18" height="12" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </>
  ),
  diamond: <path d="M12 3l9 9-9 9-9-9z" />
};
type IconName = keyof typeof P;

const ITEM_ICON: Record<string, IconName> = {
  Home: "home", Updates: "bell", "Suggestion Box": "box", "Daily Herald": "news", Guide: "book",
  "Terms of Service": "doc", "Find Player": "search", "Help Desk": "help", Profile: "user", Cities: "city",
  Statistics: "chart", "Users Online": "users", "Full Site": "screen", Logout: "door",
  Forums: "chat", "Game Room": "crosshair", Crew: "users", Game: "chat", Classifieds: "tag", "Off Topic": "chat", Chat: "chat",
  Polls: "chart", Mailbox: "mail", "Saved Mail": "mail", "Send Letter": "pen", Discord: "chat",
  "Auto Theft": "car", Bootlegging: "bottle", Crimes: "shield", Graveyard: "skull", Gymnasium: "dumbbell",
  Whack: "crosshair", Hitlist: "crosshair", "Organised Crime": "users", Rackets: "coins", Search: "search",
  Smuggling: "box", Missions: "flag", Assignments: "doc",
  "Daily Rewards": "gift", "Bullet Factory": "bullet", Store: "cart", Escrow: "lock", Gold: "coins",
  "Racket Pass": "ticket", Marketplace: "cart", "Auction House": "gavel", Hospital: "cross", Jail: "lock",
  "Safe House": "door", "Local Bank": "bank", "Stock Market": "chart", Travel: "train", Cars: "car",
  Brothel: "diamond", Speakeasy: "bottle",
  Blackjack: "cards", Keno: "dice", Racetrack: "flag", Roulette: "dice", "Slot Machines": "dice",
  "Jacks or Better": "cards", "Poker Rooms": "cards", Plinko: "dice", Sportsbook: "chart", "Ornament Store": "gift"
};

const GROUP_ICON: Record<string, IconName> = { Main: "home", Messaging: "chat", Campaign: "target", Resources: "coins", Casino: "dice", Services: "cross", Christmas: "gift" };
const GROUP_PIC: Record<string, string> = {
  Main: "/images/menu/main.webp",
  Messaging: "/images/menu/messaging.webp",
  Campaign: "/images/menu/campaign.webp",
  Resources: "/images/menu/resources.webp",
  Casino: "/images/menu/casino.webp",
  Services: "/images/menu/services.webp",
  Christmas: "/images/menu/christmas.webp"
};

// Start fetching the card pictures as soon as the game loads, so they are already there when the menu opens.
if (typeof window !== "undefined") {
  for (const src of Object.values(GROUP_PIC)) {
    const img = new Image();
    img.src = src;
  }
}

function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {P[name]}
    </svg>
  );
}

const iconOf = (item: string): IconName => ITEM_ICON[item] ?? "diamond";

function Medal({ name, size, icon, style }: { name: IconName; size: number; icon?: number; style?: CSSProperties }) {
  return (
    <span
      className="rr-mn-med"
            style={{ width: size, height: size, flex: `0 0 ${size}px`, ...style }}
    >
      <Icon name={name} size={icon ?? Math.round(size * 0.46)} />
    </span>
  );
}
const CSS = `
  .rr-mn { display: flex; flex-direction: column; box-sizing: border-box; overflow: hidden; padding: 2px 0 4px; font-family: Georgia, "Times New Roman", serif; color: #f1e8d3; }
  .rr-mn > * { flex-shrink: 0; }
  .rr-mn > .rr-mn-grow { flex: 1 1 0; min-height: 0; flex-shrink: 1; }
  .rr-mn-hd { position: relative; display: flex; align-items: center; justify-content: center; gap: 10px; padding: 6px 12px 8px; margin-bottom: 8px; border: 1px solid #b0904a; border-radius: 14px; background: linear-gradient(180deg, #2a2417, #15130c); }
  .rr-mn-hd::after { content: ""; position: absolute; left: 16px; right: 16px; bottom: 0; height: 1px; background: linear-gradient(90deg, transparent, #d9b95f 20%, #f3e0a0 50%, #d9b95f 80%, transparent); }
  .rr-mn-hd span.t { font-size: 16px; letter-spacing: 5px; color: #f3e6bd; text-transform: uppercase; text-shadow: 0 1px 3px #000; }
  .rr-mn-hd span.o { color: #b0904a; font-size: 10px; }
  .rr-mn-med { display: inline-flex; align-items: center; justify-content: center; border-radius: 50%; border: 2px solid ${GOLD}; background: radial-gradient(circle at 50% 30%, #4a3d1c, #14110a); color: #f0dca0; box-shadow: inset 0 0 0 2px #14110a; box-sizing: border-box; }
  .rr-mn-sec { display: flex; align-items: center; gap: 10px; margin: 9px 4px 6px; font-size: 14px; color: #f7efdb; }
  .rr-mn-sec::after { content: ""; flex: 1; height: 1px; background: rgba(247, 239, 219, 0.5); }
  .rr-mn-fav { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
  .rr-mn-fav button { background: none; border: 0; padding: 0; font-family: inherit; font-size: 11.5px; color: #d4cab2; text-align: center; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .rr-mn-fav .rr-mn-med { display: flex; margin: 0 auto 3px; }
  .rr-mn-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .rr-mn-fill { height: 100%; grid-auto-rows: minmax(40px, 1fr); }
  .rr-mn-scroll { overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; }
  .rr-mn-cat { position: relative; min-height: 0; border: 2px solid ${GOLD}; border-radius: 12px; overflow: hidden; background-color: #1b2822; background-size: cover; background-position: center; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.6); padding: 0; text-align: left; font-family: inherit; color: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .rr-mn-cat::before { content: ""; position: absolute; inset: 0; background: linear-gradient(180deg, rgba(8, 12, 10, 0.35), rgba(8, 12, 10, 0.92)); }
  .rr-mn-cat.wide { grid-column: span 2; }
  .rr-mn-cat .in { position: absolute; inset: 0; display: flex; flex-direction: column; justify-content: center; padding: 0 10px 0 52px; }
  .rr-mn-cat .n { font-size: 17px; color: #f7efdb; text-shadow: 0 1px 3px #000; line-height: 1.1; }
  .rr-mn-cat .s { font-size: 11px; font-style: italic; color: #d9c9a0; margin-top: 1px; }
  .rr-mn-cat .rr-mn-med { position: absolute; top: 50%; left: 10px; transform: translateY(-50%); z-index: 1; }
  .rr-mn-badge { position: absolute; top: 9px; right: 9px; z-index: 2; min-width: 20px; height: 20px; padding: 0 6px; box-sizing: border-box; border-radius: 10px; background: #c0392b; color: #fff; font: 700 12px/20px system-ui, sans-serif; text-align: center; box-shadow: 0 0 8px rgba(192, 57, 43, 0.7); }
  .rr-mn-back { display: flex; align-items: center; gap: 8px; width: 100%; margin: 0 0 8px; padding: 2px 6px; background: none; border: 0; font-family: inherit; font-size: 15px; color: #e4c76f; cursor: pointer; text-align: left; }
  .rr-mn-tile { position: relative; border: 2px solid ${GOLD}; border-radius: 11px; padding: 4px 4px; display: flex; flex-direction: column; align-items: center; justify-content: center; line-height: 1.15; overflow: hidden; text-align: center; font-family: inherit; font-size: 13.5px; color: #f7efdb; background: linear-gradient(180deg, rgba(255, 255, 255, 0.06), rgba(0, 0, 0, 0.3)), #25382e; text-shadow: 0 1px 2px #000; cursor: pointer; -webkit-tap-highlight-color: transparent; min-width: 0; }
  .rr-mn-tile .rr-mn-med { display: flex; margin: 0 auto 5px; }
  .rr-mn-tile.on { border-color: #e4c482; background: linear-gradient(180deg, rgba(255, 255, 255, 0.1), rgba(0, 0, 0, 0.2)), #35503f; }
  .rr-mn-tile.out { background: linear-gradient(180deg, rgba(255, 255, 255, 0.04), rgba(0, 0, 0, 0.3)), #2b1d1b; border-color: #8c4a42; }
  .rr-mn-tile:active, .rr-mn-cat:active { filter: brightness(1.2); }
  .rr-mn-favhd { display: flex; align-items: center; justify-content: space-between; }
  .rr-mn-edit { background: none; border: 1px solid ${GOLD}; border-radius: 999px; color: #e4c482; font: inherit; font-size: 11px; padding: 1px 10px; cursor: pointer; letter-spacing: 0; text-transform: none; }
  .rr-mn-fav .editing .rr-mn-med { border-style: dashed; border-color: #f2cf5a; }
  .rr-mn-pick { position: absolute; inset: 0; z-index: 5; display: flex; flex-direction: column; background: #101a15; padding: 4px; overflow: hidden; }
  .rr-mn-pickgrid { flex: 1; min-height: 0; overflow-y: auto; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); grid-auto-rows: 74px; gap: 7px; padding-bottom: 6px; }
  .rr-mn-gold { display: flex; justify-content: space-between; align-items: center; gap: 8px; background: linear-gradient(180deg, rgba(255, 255, 255, 0.05), rgba(0, 0, 0, 0.3)), #1b2822; border: 1px solid ${GOLD}; border-radius: 10px; padding: 6px 14px; font-size: 14px; color: #f7efdb; }
`;

export default function MenuApp<C extends CasinoRow>({
  groups,
  group,
  onGroup,
  onGo,
  section,
  mail,
  viewLabel,
  glowUpdates,
  glowPolls,
  timers,
  casinos,
  onManage
}: {
  groups: MenuGroup[];
  group: string;
  onGroup: (title: string) => void;
  onGo: (item: string, fromGroup: string) => void;
  section: string;
  mail: number;
  viewLabel: string;
  glowUpdates: boolean;
  glowPolls: boolean;
  timers: ReactNode;
  casinos: C[];
  onManage: (c: C) => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [fitH, setFitH] = useState<number | null>(null);

  // The menu fills the space between the top of the page and the bottom tab bar, and the page itself does not scroll.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const html = document.documentElement;
    const body = document.body;
    const prevHtml = html.style.overflow;
    const prevBody = body.style.overflow;
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    const fit = () => {
      if (window.scrollY !== 0) window.scrollTo(0, 0);
      const bar = document.querySelector(".rr-app-bar");
      const barTop = bar ? bar.getBoundingClientRect().top : window.innerHeight;
      const top = root.getBoundingClientRect().top;
      setFitH(Math.max(260, Math.floor(barTop - top - 4)));
    };
    fit();
    const t = window.setTimeout(fit, 150);
    window.addEventListener("resize", fit);
    window.addEventListener("orientationchange", fit);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("resize", fit);
      window.removeEventListener("orientationchange", fit);
      html.style.overflow = prevHtml;
      body.style.overflow = prevBody;
    };
  }, []);
  // The pages inside a tab are in alphabetical order, with Logout (red) always last. The desktop view switch is not shown in the app.
  const found = groups.find((g) => g.title === group) ?? null;
  const open = found
    ? {
        ...found,
        items: [
          ...found.items.filter((i) => i !== "Logout" && i !== "Full Site").sort((a, b) => a.localeCompare(b, "en-GB")),
          ...found.items.filter((i) => i === "Logout")
        ]
      }
    : null;

  const label = (item: string): ReactNode =>
    item === "Full Site" ? (
      viewLabel
    ) : (item === "Polls" && glowPolls) || (item === "Updates" && glowUpdates) ? (
      <span style={{ color: "#f2cf5a", fontWeight: 700 }}>{item}</span>
    ) : (
      item
    );

  const tile = (item: string, from: string, key: string, small = false) => (
    <button
      key={key}
      type="button"
      className={item === "Logout" ? "rr-mn-tile out" : section === item ? "rr-mn-tile on" : "rr-mn-tile"}
      onClick={() => onGo(item, from)}
    >
      {item === "Mailbox" && mail > 0 && <span className="rr-mn-badge">{mail > 99 ? "99+" : mail}</span>}
      <Medal name={iconOf(item)} size={small ? 34 : 40} />
      {label(item)}
    </button>
  );

  // The four shortcuts at the top. Each player picks their own; the choice is kept on this phone.
  const DEFAULT_FAVS = ["Crimes", "Auto Theft", "Bootlegging", "Local Bank"];
  const FAV_KEY = "rr-menu-favs";
  const shortName = (item: string) => (item === "Local Bank" ? "Bank" : item);
  // Every page that can be a shortcut: anything in the menu except logging out and the view switch.
  const allItems = Array.from(new Set(groups.flatMap((g) => g.items))).filter((i) => i !== "Logout" && i !== "Full Site");
  const [saved, setSaved] = useState<string[] | null>(null);
  const [editing, setEditing] = useState(false);
  const [slot, setSlot] = useState<number | null>(null);
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(FAV_KEY);
      const list = raw ? JSON.parse(raw) : null;
      if (Array.isArray(list)) setSaved(list.filter((x): x is string => typeof x === "string"));
    } catch {
      // No storage: the default four are used.
    }
  }, []);
  // A saved page that is not in the menu any more (a staff page, say) falls back to the default for that spot.
  const favs: string[] = [0, 1, 2, 3].map((i) => {
    const want = saved?.[i];
    return want && allItems.includes(want) ? want : DEFAULT_FAVS[i];
  });
  const setFav = (i: number, item: string) => {
    const next = [...favs];
    // Picking a page that is already a favourite swaps the two, so there are never doubles.
    const at = next.indexOf(item);
    if (at >= 0) next[at] = next[i];
    next[i] = item;
    setSaved(next);
    try {
      window.localStorage.setItem(FAV_KEY, JSON.stringify(next));
    } catch {
      // Not saved, but it still works until the app is closed.
    }
    setSlot(null);
  };
    // The class name menu-screen is what the bottom bar looks for to know the menu is showing.
  return (
    <div ref={rootRef} className="menu-screen rr-mn" style={{ position: "relative", height: fitH ?? undefined, opacity: fitH ? 1 : 0, transition: "opacity 0.15s ease-out" }}>
      <style>{CSS}</style>

      {slot !== null && (
        <div className="rr-mn-pick">
          <div className="rr-mn-hd">
            <span className="o" aria-hidden="true">◆</span>
            <span className="t">Pick a shortcut</span>
            <span className="o" aria-hidden="true">◆</span>
          </div>
          <button type="button" className="rr-mn-back" onClick={() => setSlot(null)}>
            « Cancel
          </button>
          <div className="rr-mn-pickgrid">
            {allItems.map((item) => (
              <button key={item} type="button" className={favs[slot] === item ? "rr-mn-tile on" : "rr-mn-tile"} onClick={() => setFav(slot, item)}>
                <Medal name={iconOf(item)} size={34} />
                {shortName(item)}
              </button>
            ))}
          </div>
        </div>
      )}

      {open && open.title === "Casino" ? (
        <CasinoLobby mine={casinos} onManage={onManage} onGo={(item) => onGo(item, "Casino")} onBack={() => onGroup("")} />
      ) : open ? (
        <>
          <div className="rr-mn-hd">
            <span className="o" aria-hidden="true">◆</span>
            <span className="t">{open.title}</span>
            <span className="o" aria-hidden="true">◆</span>
          </div>
          <button type="button" className="rr-mn-back" onClick={() => onGroup("")}>
            « Menu
          </button>
          <div className="rr-mn-grow">
            <div className="rr-mn-grid rr-mn-fill" style={{ gridTemplateColumns: `repeat(${open.items.length > 8 ? 3 : 2}, minmax(0, 1fr))` }}>
              {open.items.map((item) => tile(item, open.title, item, open.items.length > 8))}
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="rr-mn-hd">
            <span className="o" aria-hidden="true">◆</span>
            <span className="t">The Menu</span>
            <span className="o" aria-hidden="true">◆</span>
          </div>

              <div className="rr-mn-sec rr-mn-favhd">
                Favourites
                <button type="button" className="rr-mn-edit" onClick={() => { setEditing((e) => !e); setSlot(null); }}>
                  {editing ? "Done" : "Edit"}
                </button>
              </div>
              <div className="rr-mn-fav">
                {favs.map((f, i) => (
                  <button
                    key={i}
                    type="button"
                    className={editing ? "editing" : undefined}
                    onClick={() => (editing ? setSlot(i) : onGo(f, ""))}
                  >
                    <Medal name={iconOf(f)} size={46} icon={21} />
                    {shortName(f)}
                  </button>
                ))}
              </div>

              {timers}

              <div className="rr-mn-sec">Browse</div>
              <div className="rr-mn-grow">
              <div className="rr-mn-grid rr-mn-fill">
                {groups.map((g, i) => {
                  const last = i === groups.length - 1 && groups.length % 2 === 1;
                  const pic = GROUP_PIC[g.title];
                  const note =
                    g.title === "Casino"
                      ? "Tables and slots"
                      : `${g.items.length} pages`;
                  return (
                    <button
                      key={g.title}
                      type="button"
                      className={last ? "rr-mn-cat wide" : "rr-mn-cat"}
                      onClick={() => onGroup(g.title)}
                      style={pic ? { backgroundImage: `url(${pic})` } : undefined}
                    >
                      {g.title === "Messaging" && mail > 0 && <span className="rr-mn-badge">{mail > 99 ? "99+" : mail}</span>}
                      <Medal name={GROUP_ICON[g.title] ?? "diamond"} size={32} icon={15} />
                      <span className="in">
                        <span className="n" style={{ display: "block" }}>{g.title}</span>
                        <span className="s" style={{ display: "block" }}>{note}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              </div>

              {casinos.length > 0 && <div className="rr-mn-sec">Casinos</div>}
              {casinos.length > 0 && (
                <div
                  className="rr-mn-scroll"
                  style={{
                    display: "grid",
                    gridTemplateColumns: casinos.length >= 5 ? "repeat(2, minmax(0, 1fr))" : "minmax(0, 1fr)",
                    gap: casinos.length >= 3 ? 3 : 5,
                    maxHeight: 104,
                    alignContent: "start"
                  }}
                >
                  {casinos.map((c) => (
                    <div
                      key={`${c.city}-${c.game}`}
                      className="rr-mn-gold"
                      style={{
                        padding: casinos.length >= 5 ? "3px 8px" : casinos.length >= 3 ? "3px 12px" : "6px 14px",
                        fontSize: casinos.length >= 5 ? 11.5 : casinos.length >= 3 ? 13 : 14
                      }}
                    >
                      <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        <span aria-hidden="true" style={{ color: "#4aa8ff", marginRight: 8, fontSize: 11, textShadow: "0 0 6px rgba(74,168,255,0.7)" }}>◆</span>
                        {c.city} {c.game}
                      </span>
                      <button
                        type="button"
                        onClick={() => onManage(c)}
                        style={{ background: "none", border: 0, padding: 0, fontFamily: "inherit", fontSize: "inherit", fontStyle: "italic", textDecoration: "underline", cursor: "pointer", flexShrink: 0, color: c.profit < 0 ? "#e0584f" : "#6fcf6f" }}
                      >
                        {c.profit < 0 ? "-" : "+"}£{Math.abs(Math.round(c.profit)).toLocaleString("en-GB")}
                      </button>
                    </div>
                  ))}
                </div>
              )}
        </>
      )}
    </div>
  );
}
