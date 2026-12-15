"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import ImagePicker from "@/components/ImagePicker";
import { withImages } from "@/lib/imgtags";
import { RULES_BODY, RULES_ID, RULES_TITLE } from "@/lib/forumrules";
import { GIFT_SUPPLIES, type GiftKind, type GiftView } from "@/lib/forumgift";

export type ForumCategory = "OFFICIAL" | "CLASSIFIEDS" | "OFF_TOPIC" | "SUGGESTIONS" | "CREW";

type Post = {
  id: string;
  authorId: string;
  body: string;
  createdAt: string;
  author: { username: string };
};

type Topic = {
  id: string;
  authorId: string;
  category: ForumCategory;
  title: string;
  body: string;
  pinned: boolean;
  locked: boolean;
  createdAt: string;
  updatedAt: string;
  author: { username: string };
  posts: Post[];
  _count: { posts: number };
  gift?: GiftView | null;
};

// The built-in Forum Rules: always pinned and locked, never stored in the database.
const RULES_TOPIC: Topic = {
  id: RULES_ID,
  authorId: "",
  category: "OFFICIAL",
  title: RULES_TITLE,
  body: RULES_BODY,
  pinned: true,
  locked: true,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  author: { username: "Staff" },
  posts: [],
  _count: { posts: 0 }
};

const PER_PAGE = 15;
const POSTS_PER_PAGE = 20;

// Text sizes, copied from the Bootleggers forum. Change a number here and it
// changes everywhere on the forums.
const SIZE = { bar: 14, row: 11, name: 12, body: 12, small: 10, input: 16 };

const bar: CSSProperties = {
  position: "relative",
  padding: "3px 8px",
  textAlign: "center",
  fontFamily: "Georgia, serif",
  fontSize: SIZE.bar,
  lineHeight: 1.25,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  border: "1px solid #b0904a",
  textShadow: "0 1px 2px #000"
};

const panel: CSSProperties = {
  border: "1px solid #6b5d3a",
  borderTop: 0,
  background: "#1f2a25",
  padding: 4
};

const field: CSSProperties = {
  display: "block",
  width: "100%",
  boxSizing: "border-box",
  padding: "6px 8px",
  border: "1px solid #a08340",
  borderRadius: 0,
  background: "#0e1411",
  color: "#f7efdb",
  fontSize: SIZE.input,
  fontFamily: "inherit"
};

// The big white reply box, rounded like Bootleggers.
const whiteBox: CSSProperties = {
  display: "block",
  width: "100%",
  boxSizing: "border-box",
  minHeight: 70,
  padding: "6px 8px",
  border: 0,
  borderRadius: 8,
  background: "#fff",
  color: "#111",
  fontSize: SIZE.input,
  fontFamily: "inherit",
  resize: "vertical"
};

const blueButton: CSSProperties = {
  padding: "1px 16px",
  border: "2px solid #4aa3ff",
  borderRadius: 14,
  background: "#0a6cf0",
  color: "#fff",
  fontSize: 12,
  fontFamily: "inherit",
  cursor: "pointer"
};

const greyButton: CSSProperties = {
  padding: "1px 14px",
  border: "2px solid #7a7a7a",
  borderRadius: 14,
  background: "linear-gradient(180deg, #f4f4f4, #c8c8c8)",
  color: "#222",
  fontSize: 12,
  fontFamily: "inherit",
  cursor: "pointer"
};

// The pale rounded dropdown, like the Bootleggers one.
const pill: CSSProperties = {
  display: "block",
  width: "100%",
  boxSizing: "border-box",
  height: 28,
  padding: "0 10px",
  border: "1px solid #9a9a9a",
  borderRadius: 17,
  background: "linear-gradient(180deg, #f4f4f4, #dcdcdc)",
  color: "#1d1d1d",
  fontSize: SIZE.input,
  fontFamily: "inherit"
};

// A gift an admin put on the topic, with its Claim now button.
function GiftCard({ gift, busy, onClaim }: { gift: GiftView; busy: boolean; onClaim: () => void }) {
  const [bad, setBad] = useState(false);
  const left = Math.max(0, gift.claims - gift.claimed);
  const isTile = gift.kind === "supply";
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        margin: "0 4px 6px",
        padding: 8,
        borderRadius: 8,
        border: "1px solid #b0904a",
        background: "linear-gradient(180deg, #2b3a31, #17201c)"
      }}
    >
      <div
        style={{
          width: 56,
          height: 56,
          flex: "0 0 56px",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          borderRadius: isTile ? 6 : 0,
          border: isTile ? "2px solid #e4c04d" : 0,
          background: isTile ? "linear-gradient(135deg, #2f8f5f, #0f3d28)" : "transparent"
        }}
      >
        {gift.image && !bad ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={gift.image} alt="" onError={() => setBad(true)} style={{ width: "100%", height: "100%", objectFit: isTile ? "cover" : "contain", display: "block" }} />
        ) : (
          <span style={{ fontSize: 30 }}>🎁</span>
        )}
      </div>
      <div style={{ flex: 1, minWidth: 0, textAlign: "left" }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: "#f2cf5a" }}>{gift.label}</div>
        <div style={{ fontSize: SIZE.small + 1, color: "#cfc6ad", marginTop: 2 }}>
          {gift.claims === 1 ? (left > 0 ? "One claim only. First to claim it gets it." : "Claimed.") : `${left.toLocaleString("en-GB")} of ${gift.claims.toLocaleString("en-GB")} claims left. One each.`}
        </div>
      </div>
      {gift.mine ? (
        <span style={{ fontSize: 12, fontWeight: 700, color: "#8fdf9a", whiteSpace: "nowrap" }}>✓ Claimed</span>
      ) : left > 0 ? (
        <button
          type="button"
          disabled={busy}
          onClick={onClaim}
          style={{
            padding: "5px 12px",
            border: "2px solid #e4c04d",
            borderRadius: 14,
            background: "linear-gradient(180deg, #2f8f5f, #146b3f)",
            color: "#fff",
            fontSize: 12,
            fontWeight: 700,
            fontFamily: "inherit",
            whiteSpace: "nowrap",
            cursor: busy ? "default" : "pointer",
            opacity: busy ? 0.6 : 1
          }}
        >
          Claim now
        </button>
      ) : (
        <span style={{ fontSize: 12, color: "#9a937d", whiteSpace: "nowrap" }}>All gone</span>
      )}
    </div>
  );
}

// Classifieds topics carry their category in the title, as "[Cars] Selling my Ford".
const CLASSIFIED_CATEGORIES = ["Gold", "Crew", "Pictures & Music", "Casino", "Cars", "Organized Crime", "Mission Requests", "Other"];
function splitTag(title: string): { tag: string; text: string } {
  const m = /^\[([^\]]{1,30})\]\s*(.*)$/.exec(title);
  if (m && CLASSIFIED_CATEGORIES.includes(m[1])) return { tag: m[1], text: m[2] };
  return { tag: "", text: title };
}

function Padlock({ size = 12 }: { size?: number }) {
  return (
    <svg viewBox="0 0 12 14" width={size} height={size * 1.16} aria-label="Locked" style={{ display: "inline-block", verticalAlign: "-0.15em", marginRight: 5 }}>
      <path d="M3 6 V4 a3 3 0 0 1 6 0 V6" fill="none" stroke="#c9922e" strokeWidth="1.5" />
      <rect x="1" y="6" width="10" height="7" rx="1.4" fill="#e8a63a" stroke="#8a5a14" strokeWidth="0.9" />
      <circle cx="6" cy="9.4" r="1.1" fill="#5c3a0a" />
    </svg>
  );
}

const linkButton: CSSProperties = {
  background: "none",
  border: 0,
  padding: 0,
  color: "#e4c04d",
  textDecoration: "underline",
  fontSize: "inherit",
  fontFamily: "inherit",
  cursor: "pointer"
};

// A small flag button for reporting a post to staff.
function ReportButton({ author, onClick, style }: { author: string; onClick: () => void; style?: CSSProperties }) {
  return (
    <button
      type="button"
      aria-label={`Report ${author}`}
      title="Report this post"
      onClick={onClick}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: 24,
        height: 22,
        padding: 0,
        border: "1px solid #7a5a3a",
        borderRadius: 6,
        background: "linear-gradient(180deg, #3a2a22, #26180f)",
        cursor: "pointer",
        ...style
      }}
    >
      <svg viewBox="0 0 14 14" width={13} height={13} aria-hidden="true">
        <path d="M3 1.5 V13" stroke="#d9c9a0" strokeWidth="1.4" strokeLinecap="round" />
        <path d="M3.6 2 H11.4 L9.6 4.8 L11.4 7.6 H3.6 Z" fill="#d9542f" stroke="#8a2a12" strokeWidth="0.8" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
// The forum smileys: yellow faces drawn here, typed into a post as :name:.
const SMILEYS = ["smile", "sad", "shock", "tongue", "unsure", "nerd", "grin", "happy", "cool", "laugh", "up", "down"] as const;
type SmileyName = (typeof SMILEYS)[number];

function Smiley({ name, size = 20 }: { name: SmileyName; size?: number }) {
  const ink = "#3a2400";
  const defs = (
    <defs>
      <radialGradient id="sm-face" cx="0.35" cy="0.28" r="0.85">
        <stop offset="0" stopColor="#fff59a" />
        <stop offset="0.45" stopColor="#ffd62a" />
        <stop offset="1" stopColor="#e08c00" />
      </radialGradient>
      <linearGradient id="sm-skin" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#ffe2b8" />
        <stop offset="1" stopColor="#e5a060" />
      </linearGradient>
    </defs>
  );
  const face = (
    <>
      <circle cx="12" cy="12" r="11" fill="url(#sm-face)" stroke="#6b4300" strokeWidth="1.2" />
      <ellipse cx="9" cy="6" rx="5" ry="2.6" fill="#fff" opacity="0.45" />
    </>
  );
  const eye = (cx: number) => (
    <g>
      <ellipse cx={cx} cy="10" rx="1.6" ry="2.2" fill={ink} />
      <circle cx={cx - 0.5} cy="9.1" r="0.55" fill="#fff" />
    </g>
  );
  const eyes = (
    <>
      {eye(8.4)}
      {eye(15.6)}
    </>
  );
  const line = { fill: "none", stroke: ink, strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  let inner: ReactNode = null;
  if (name === "smile") inner = <>{eyes}<path d="M6.6 14 Q12 19.6 17.4 14" {...line} /></>;
  if (name === "sad") inner = <>{eyes}<path d="M7 18.4 Q12 13.4 17 18.4" {...line} /></>;
  if (name === "shock")
    inner = (
      <>
        <circle cx="8.4" cy="9.6" r="2.5" fill="#fff" stroke={ink} strokeWidth="1" />
        <circle cx="15.6" cy="9.6" r="2.5" fill="#fff" stroke={ink} strokeWidth="1" />
        <circle cx="8.4" cy="9.8" r="1.1" fill={ink} />
        <circle cx="15.6" cy="9.8" r="1.1" fill={ink} />
        <ellipse cx="12" cy="17.4" rx="2.3" ry="3" fill={ink} />
      </>
    );
  if (name === "tongue")
    inner = (
      <>
        {eyes}
        <path d="M6.8 14.2 Q12 19 17.2 14.2" {...line} />
        <path d="M9.6 16.4 H14.4 V19 Q12 22 9.6 19 Z" fill="#ef4b6c" stroke={ink} strokeWidth="1" strokeLinejoin="round" />
        <path d="M12 16.8 V19.4" stroke={ink} strokeWidth="0.7" />
      </>
    );
  if (name === "unsure")
    inner = (
      <>
        {eyes}
        <path d="M6.2 6.6 L10.6 7.4 M13.6 7.4 L17.8 6.2" {...line} strokeWidth={1.3} />
        <path d="M7.6 17.2 L16.4 15.6" {...line} />
      </>
    );
  if (name === "nerd")
    inner = (
      <>
        <circle cx="8" cy="10" r="3.6" fill="#fff" stroke={ink} strokeWidth="1.4" />
        <circle cx="16" cy="10" r="3.6" fill="#fff" stroke={ink} strokeWidth="1.4" />
        <path d="M11.6 10 H12.4" stroke={ink} strokeWidth="1.4" />
        <path d="M4.4 9.4 L2.4 8.6 M19.6 9.4 L21.6 8.6" stroke={ink} strokeWidth="1.2" strokeLinecap="round" />
        <circle cx="8.3" cy="10.3" r="1.2" fill={ink} />
        <circle cx="15.7" cy="10.3" r="1.2" fill={ink} />
        <path d="M7.2 16 Q12 20 16.8 16" {...line} />
        <rect x="11" y="17.2" width="2" height="2" rx="0.4" fill="#fff" stroke={ink} strokeWidth="0.7" />
      </>
    );
  if (name === "grin")
    inner = (
      <>
        {eyes}
        <path d="M5.8 13.6 H18.2 Q17.4 21 12 21 Q6.6 21 5.8 13.6 Z" fill="#fff" stroke={ink} strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M6.6 16.8 H17.4 M12 13.8 V20.8" stroke={ink} strokeWidth="0.8" />
      </>
    );
  if (name === "happy") inner = <>{eyes}<path d="M7.6 14.6 Q12 18 16.4 14.6" {...line} /></>;
  if (name === "cool")
    inner = (
      <>
        <path d="M3.4 7.6 H20.6 V10 Q20.6 13.4 17.2 13.4 Q14 13.4 13.4 10 H10.6 Q10 13.4 6.8 13.4 Q3.4 13.4 3.4 10 Z" fill="#1a1a1a" stroke="#000" strokeWidth="0.8" strokeLinejoin="round" />
        <path d="M5.4 9 L8.4 8.6 M14.6 9 L17.6 8.6" stroke="#8a8a8a" strokeWidth="0.9" strokeLinecap="round" />
        <path d="M6.8 15.6 Q12 20.4 17.2 15.6" {...line} />
      </>
    );
  if (name === "laugh")
    inner = (
      <>
        <path d="M5.8 10.4 L8.4 7.8 L11 10.4" {...line} strokeWidth={1.5} />
        <path d="M13 10.4 L15.6 7.8 L18.2 10.4" {...line} strokeWidth={1.5} />
        <path d="M5.4 13.4 H18.6 Q17.6 21.4 12 21.4 Q6.4 21.4 5.4 13.4 Z" fill="#7a1f1f" stroke={ink} strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M6 13.8 H18 V15.6 H6 Z" fill="#fff" />
        <path d="M9.4 18.6 Q12 16.4 14.6 18.6 Q12 21 9.4 18.6 Z" fill="#ef4b6c" />
      </>
    );
  if (name === "up" || name === "down")
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} aria-label={name === "up" ? "thumbs up" : "thumbs down"} style={{ display: "inline-block", verticalAlign: "-0.3em" }}>
        {defs}
        <g transform={name === "up" ? undefined : "translate(0 24) scale(1 -1)"}>
          <path d="M2 11.5 H6.6 V21.6 H2 Z" fill="#5a7ea8" stroke="#1d2f45" strokeWidth="1.1" strokeLinejoin="round" />
          <path
            d="M7.4 12.2 L10.4 6 Q11.2 2.4 13.8 3.4 Q15.4 4.4 14.4 7.4 L13.6 9.8 H20 Q22.2 10 21.8 12.4 L20.8 18.4 Q20.4 20.8 18.2 20.8 H10 Q8.2 20.8 7.4 19.4 Z"
            fill="url(#sm-skin)"
            stroke="#7a4a1a"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          <path d="M11 14.6 H19.4 M10.6 17.4 H19" stroke="#b97a3a" strokeWidth="0.7" strokeLinecap="round" />
        </g>
      </svg>
    );
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-label={name} style={{ display: "inline-block", verticalAlign: "-0.3em" }}>
      {defs}
      {face}
      {inner}
    </svg>
  );
}
// Plain text with :name: swapped for the matching smiley, and **text** made bold.
function withSmileys(text: string, keyBase: string): ReactNode[] {
  return text.split(/(\*\*[^*\n]+\*\*)/g).flatMap((chunk, c) => {
    const bold = /^\*\*([^*\n]+)\*\*$/.exec(chunk);
    const inner = bold ? bold[1] : chunk;
    const parts = inner.split(/(:(?:smile|sad|shock|tongue|unsure|nerd|grin|happy|cool|laugh|up|down):)/g).map((part, i) => {
      const m = /^:(\w+):$/.exec(part);
      if (m && (SMILEYS as readonly string[]).includes(m[1])) return <Smiley key={`${keyBase}-${c}-${i}`} name={m[1] as SmileyName} size={15} />;
      return <span key={`${keyBase}-${c}-${i}`}>{part}</span>;
    });
    return bold ? [<strong key={`${keyBase}-b${c}`}>{parts}</strong>] : parts;
  });
}

const nth = (n: number) => {
  const t = n % 100;
  if (t >= 11 && t <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10 > 3 ? 0 : n % 10]}`;
};

// "Nov 20th, 2026 10:41:51 AM", UK time.
const stamp = (value: string) => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/London",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true
  }).formatToParts(new Date(value));
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${g("month")} ${nth(Number(g("day")))}, ${g("year")} ${g("hour")}:${g("minute")}:${g("second")} ${g("dayPeriod")}`;
};
// Turns "[quote=Name]...text...[/quote]" (what the (Q) button adds) into speech bubbles.
// The older "[Name wrote]" quotes still work too.
function renderBody(text: string) {
  const sm = (t: string, k: string) => withImages(t, (c, kk) => withSmileys(c, kk), k).flat();
  const out: ReactNode[] = [];
  const re = /\[quote=([^\]\n]{1,40})\]([\s\S]*?)\[\/quote\]\n?|\[([^\]\n]{1,40}) wrote\]\n([\s\S]*?)(?:\n\n|$)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(...sm(text.slice(last, m.index), `t${k++}`));
    out.push(
      <div key={k++} style={{ margin: "2px 0 10px" }}>
        <div
          style={{
            padding: "7px 11px",
            borderRadius: 14,
            background: "linear-gradient(180deg, #f2f2f2, #c9c9c9)",
            color: "#1d1d1d",
            whiteSpace: "pre-wrap",
            wordBreak: "break-word"
          }}
        >
          {sm(m[2] ?? m[4] ?? "", `q${k}`)}
        </div>
        <div style={{ textAlign: "right", fontSize: SIZE.row, color: "#cfc6ad", padding: "2px 10px 0" }}>{m[1] ?? m[3]} said</div>
      </div>
    );
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(...sm(text.slice(last), `t${k++}`));
  return out;
}

export default function ForumBoard({
  category,
  title,
  isAdmin,
  playerId,
  leader = false
}: {
  category: ForumCategory;
  title: string;
  isAdmin: boolean;
  playerId: string;
  leader?: boolean;
}) {
  const [topics, setTopics] = useState<Topic[]>([]);
  const [selected, setSelected] = useState<Topic | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
  const [page, setPage] = useState(0);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [newTag, setNewTag] = useState("");
  const [filterTag, setFilterTag] = useState("");
  const [noCrew, setNoCrew] = useState(false);
  const [checked, setChecked] = useState(false);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [reply, setReply] = useState("");
  const [postPage, setPostPage] = useState(0);
  // Admins only: an item to put on a new topic for players to claim.
  const [giftOn, setGiftOn] = useState(false);
  const [giftKind, setGiftKind] = useState<GiftKind>("supply");
  const [giftKey, setGiftKey] = useState<string>("lootbox");
  const [giftAmount, setGiftAmount] = useState("1");
  const [giftClaims, setGiftClaims] = useState("1");
  const [claimNote, setClaimNote] = useState("");
  const topicRef = useRef<HTMLDivElement>(null);
  // The first time a forum loads, the Forum Rules open by themselves (without scrolling), so the reply box is ready at the top.
  const autoOpened = useRef(false);
  const skipScroll = useRef(false);
  const [staff, setStaff] = useState(isAdmin ? 3 : leader ? 1 : 0);
    // Helpers, moderators and admins can pin topics, so find out who this is.
  useEffect(() => {
    fetch("/api/balance", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && typeof d.staff === "number") setStaff(Math.max(d.staff, isAdmin ? 3 : leader ? 1 : 0));
      })
      .catch(() => {});
  }, [isAdmin, leader]);

  const loadTopics = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch(`/api/forum?category=${category}`, { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (r.status === 403 && category === "CREW") {
        setNoCrew(true);
        return;
      }
      if (!r.ok) throw new Error(d.error || "Could not load the forum.");
      setNoCrew(false);
      const real: Topic[] = (d.topics ?? []).filter((t: Topic) => !/^forum rules\b/i.test(t.title));
      setTopics(category === "OFFICIAL" ? [RULES_TOPIC, ...real] : real);
      setError("");
      if (!autoOpened.current && Array.isArray(d.topics)) {
        autoOpened.current = true;
        try {
          // Game, Classifieds and Off Topic all open on the built-in Forum Rules.
          if (category === "OFFICIAL" || category === "CLASSIFIEDS" || category === "OFF_TOPIC") {
            skipScroll.current = true;
            setSelected(RULES_TOPIC);
          } else if (real[0]) {
            // Anywhere else the top topic opens, so the reply box is always ready.
            const tr = await fetch(`/api/forum/topic/${real[0].id}`, { cache: "no-store" });
            const td = await tr.json().catch(() => ({}));
            if (tr.ok && td.topic) {
              skipScroll.current = true;
              setSelected(td.topic);
            }
          }
        } catch {}
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the forum.");
    } finally {
      setLoading(false);
      setChecked(true);
    }
  }, [category]);

  useEffect(() => {
    loadTopics();
  }, [loadTopics]);

  // The forum stays on screen; opening a topic just brings that topic into view.
  const selectedId = selected?.id;
  useEffect(() => {
    if (skipScroll.current) {
      skipScroll.current = false;
      return;
    }
    if (selectedId) topicRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [selectedId]);

  async function openTopic(id: string) {
    setError("");
    if (id === RULES_ID) {
      setSelected(RULES_TOPIC);
      setPostPage(0);
      setReply("");
      return;
    }
    try {
      const r = await fetch(`/api/forum/topic/${id}`, { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Could not open that topic.");
      setSelected(d.topic);
      setPostPage(0);
      setReply("");
      setClaimNote("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not open that topic.");
    }
  }

  async function createTopic() {
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/forum", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          title: category === "CLASSIFIEDS" && newTag ? `[${newTag}] ${subject.trim()}` : subject,
          body,
          ...(giftOn
            ? { gift: { kind: giftKind, key: giftKind === "supply" ? giftKey : null, amount: Number(giftAmount), claims: Number(giftClaims) } }
            : {})
        })
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(d.error || "Could not add the topic.");
        return;
      }
      setSubject("");
      setBody("");
      setNewTag("");
      setGiftOn(false);
      setGiftAmount("1");
      setGiftClaims("1");
      setShowNew(false);
      setPage(0);
      await loadTopics();
      if (d.topic?.id) await openTopic(d.topic.id);
    } catch {
      setError("Unable to connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function claimGift() {
    if (!selected?.gift) return;
    setBusy(true);
    setError("");
    setClaimNote("");
    try {
      const r = await fetch(`/api/forum/gift/${selected.id}`, { method: "POST" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(d.error || "Could not claim this.");
      } else {
        setClaimNote(d.message || "Claimed.");
      }
      // Fetch the topic again so the claims left are right either way.
      const tr = await fetch(`/api/forum/topic/${selected.id}`, { cache: "no-store" });
      const td = await tr.json().catch(() => ({}));
      if (tr.ok && td.topic) setSelected(td.topic);
    } catch {
      setError("Unable to connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function sendReply() {
    if (!selected) return;
    if (selected.locked) {
      setError("This topic is locked, so it can't be replied to.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const r = await fetch(`/api/forum/${selected.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: reply })
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(d.error || "Could not add the reply.");
        return;
      }
      setReply("");
      await openTopic(selected.id);
      await loadTopics();
    } catch {
      setError("Unable to connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function moderate(values: { pinned?: boolean; locked?: boolean }) {
    if (!selected) return;
    setError("");
    try {
      const r = await fetch(`/api/forum/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values)
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(d.error || "That did not work.");
        return;
      }
      setSelected({ ...selected, ...d.topic });
      await loadTopics();
    } catch {
      setError("Unable to connect. Please try again.");
    }
  }
    async function deleteTopic() {
    if (!selected) return;
    if (!window.confirm("Delete this topic and all its replies?")) return;
    setError("");
    try {
      const r = await fetch(`/api/forum/${selected.id}`, { method: "DELETE" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(d.error || "Could not delete the topic.");
        return;
      }
      setSelected(null);
      await loadTopics();
    } catch {
      setError("Unable to connect. Please try again.");
    }
  }
    const quote = (author: string, text: string) => {
    // Quotes inside the quoted post are dropped, so they never nest.
    const plain = text
      .replace(/\[quote=[^\]\n]*\][\s\S]*?\[\/quote\]\n?/g, "")
      .replace(/\[[^\]\n]{1,40} wrote\]\n[\s\S]*?(?:\n\n|$)/g, "")
      .trim();
    const short = (plain.length > 300 ? plain.slice(0, 300) + "…" : plain).replace(/\n+/g, " ");
    setReply((cur) => `${cur}${cur ? "\n" : ""}[quote=${author}]${short}[/quote]\n`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const shown = topics.filter(
    (t) =>
      (search ? t.title.toLowerCase().includes(search.toLowerCase()) : true) &&
      (category !== "CLASSIFIEDS" || !filterTag || splitTag(t.title).tag === filterTag)
  );
  const pages = Math.max(1, Math.ceil(shown.length / PER_PAGE));
  const pageNo = Math.min(page, pages - 1);
  const rows = shown.slice(pageNo * PER_PAGE, pageNo * PER_PAGE + PER_PAGE);

  const report = (author: string, text: string) => {
    const q = new URLSearchParams({ report: author, quote: text.slice(0, 300) });
    window.location.href = `/helpdesk?${q.toString()}`;
  };

  // Mods and admins can delete any reply, a crew leader can on the crew board, and anyone can delete their own.
  const canDeletePost = (authorId: string) =>
    staff >= 2 || isAdmin || (category === "CREW" && leader) || authorId === playerId;

  async function deletePost(id: string, author: string) {
    if (!window.confirm("Delete this reply?")) return;
    // Staff can clear out a spammer in one go.
    const wipe = staff >= 2 || isAdmin ? window.confirm(`Also delete EVERYTHING else ${author} has posted on the forums?`) : false;
    setError("");
    try {
      const r = await fetch(`/api/forum/post/${id}${wipe ? "?all=1" : ""}`, { method: "DELETE" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(d.error || "Could not delete the reply.");
        return;
      }
      if (selected) await openTopic(selected.id);
      await loadTopics();
    } catch {
      setError("Unable to connect. Please try again.");
    }
  }

  const postCard = (key: string, n: number, author: string, text: string, when: string, del?: () => void) => (
    <div key={key} style={{ border: "1px solid #6b5d3a", background: "#1f2a25", marginBottom: 8 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 8,
          padding: "3px 6px",
          fontSize: SIZE.name,
          background: "#2a382f",
          borderBottom: "1px solid #6b5d3a"
        }}
      >
        <span>
          <a href={`/profile/${encodeURIComponent(author)}`} style={{ color: "#f7efdb", fontWeight: 700, textDecoration: "none" }}>
            {author}
          </a>{" "}
          <button
            type="button"
            aria-label={`Quote ${author}`}
            title="Quote"
            onClick={() => quote(author, text)}
            style={{ ...linkButton, textDecoration: "none", color: "#b7ad93", padding: "4px 2px" }}
          >
            (Q)
          </button>
        </span>
        <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {del && (
            <button
              type="button"
              aria-label="Delete this reply"
              title="Delete this reply"
              onClick={del}
              style={{
                width: 24,
                height: 22,
                padding: 0,
                border: "1px solid #7a5a3a",
                borderRadius: 6,
                background: "linear-gradient(180deg, #3a2a22, #26180f)",
                color: "#d9c9a0",
                fontSize: 12,
                lineHeight: "20px",
                cursor: "pointer"
              }}
            >
              ✕
            </button>
          )}
          <ReportButton author={author} onClick={() => report(author, text)} />
          <span style={{ fontStyle: "italic", color: "#8f8873" }}>#{n}</span>
        </span>
      </div>
      <div style={{ padding: "7px 8px", whiteSpace: "pre-wrap", wordBreak: "break-word", fontSize: SIZE.body, lineHeight: 1.35, color: "#e8dfc8" }}>
        {renderBody(text)}
      </div>
      <div style={{ margin: "0 4px 4px", padding: "5px 8px", textAlign: "right", fontSize: SIZE.small, color: "#9a937d", background: "#17201c" }}>
        {when}
      </div>
    </div>
  );
    // Replies are numbered from #1 and shown newest first, so the first reply is
  // last. The topic itself (its author's opening post) sits above them.
  const thread = selected
    ? selected.posts
        .map((p, i) => ({ id: p.id, authorId: p.authorId, n: i + 1, author: p.author.username, text: p.body, at: p.createdAt }))
        .reverse()
    : [];
  const postPages = Math.max(1, Math.ceil(thread.length / POSTS_PER_PAGE));
  const postPageNo = Math.min(postPage, postPages - 1);
  const postRows = thread.slice(postPageNo * POSTS_PER_PAGE, postPageNo * POSTS_PER_PAGE + POSTS_PER_PAGE);
    // The crew forum shows nothing until the server has said whether you are in a crew, so a non-member never sees the board flash up.
  if (category === "CREW" && !checked) {
    return <div style={{ minHeight: 260 }} />;
  }

  // Only crew members can see a crew forum; everyone else just gets one line on the plain game background.
  if (noCrew) {
    return (
      <div
        style={{
          width: "100%",
          maxWidth: 560,
          margin: "0 auto",
          padding: "8px 6px",
          boxSizing: "border-box",
          textAlign: "left",
          fontFamily: "Georgia, serif",
          fontSize: 15,
          color: "#b7ad93"
        }}
      >
        You are not currently in a crew.
      </div>
    );
  }

  return (
    <div className="forum-wrap" style={{ width: "100%", minWidth: 0, fontSize: SIZE.row }}>
      <div className="fl">
      {error && (
        <p className="notice" style={{ margin: "0 0 6px", color: "#f09a8c" }}>
          {error}
        </p>
      )}

      {/* ---------- ADD REPLY (to the topic that is open) ---------- */}
      {selected && !showNew && (
        <>
          <div style={bar}>Add reply</div>
          <div style={panel}>
            <>
                <textarea
                  aria-label="Your reply"
                  rows={4}
                  maxLength={5000}
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                                    style={{ ...whiteBox, minHeight: 96 }}
                />
                <div style={{ margin: "0 4px" }}>
                  <ImagePicker
                    onInsert={(t) => setReply((cur) => `${cur}${cur && !cur.endsWith("\n") ? "\n" : ""}${t}\n`)}
                    right={
                      <button
                        type="button"
                        style={{ ...blueButton, opacity: busy || !reply.trim() ? 0.55 : 1 }}
                        disabled={busy || !reply.trim()}
                        onClick={sendReply}
                      >
                        Post
                      </button>
                    }
                  />
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 3, marginTop: 3 }}>
                  {SMILEYS.map((e) => (
                    <button
                      key={e}
                      type="button"
                      aria-label={`Add ${e}`}
                      onClick={() => setReply((cur) => `${cur}:${e}:`)}
                      style={{ ...linkButton, textDecoration: "none", lineHeight: 1, padding: 2 }}
                    >
                      <Smiley name={e} size={17} />
                    </button>
                  ))}
                </div>
            </>
          </div>
        </>
      )}

      {/* ---------- THE TOPIC LIST (always on the page) ---------- */}
      {showNew && (
        <>
          <div style={bar}>New topic</div>
          <div style={panel}>
            <label style={{ fontSize: SIZE.name, color: "#d4cab2" }}>Subject:</label>
            <input
              aria-label="Subject"
              value={subject}
              maxLength={50}
              onChange={(e) => setSubject(e.target.value)}
              style={{ ...field, height: 28, margin: "3px 0 4px" }}
            />
            <label style={{ fontSize: SIZE.name, color: "#d4cab2" }}>Message:</label>
            <textarea
              aria-label="Message"
              rows={6}
              maxLength={5000}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              style={{ ...whiteBox, margin: "4px 0 6px" }}
            />
            {category === "CLASSIFIEDS" && (
              <>
                <label style={{ fontSize: SIZE.name, color: "#d4cab2" }}>Category:</label>
                <select aria-label="Category" value={newTag} onChange={(e) => setNewTag(e.target.value)} style={{ ...pill, margin: "4px 0 8px" }}>
                  <option value="">--- CLASSIFIEDS ---</option>
                  {CLASSIFIED_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </>
            )}
            {(staff >= 3 || isAdmin) && (
              <div style={{ margin: "0 0 8px", padding: 6, border: "1px solid #6b5d3a", background: "#17201c" }}>
                <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: SIZE.name, color: "#f2cf5a", fontWeight: 700 }}>
                  <input type="checkbox" checked={giftOn} onChange={(e) => setGiftOn(e.target.checked)} />
                  Add item for players to claim
                </label>
                {giftOn && (
                  <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", alignItems: "center", gap: "6px 8px", marginTop: 6, fontSize: SIZE.name, color: "#d4cab2" }}>
                    <span>Give:</span>
                    <select
                      aria-label="What to give"
                      value={giftKind === "supply" ? `supply:${giftKey}` : giftKind}
                      onChange={(e) => {
                        const v = e.target.value;
                        if (v.startsWith("supply:")) {
                          setGiftKind("supply");
                          setGiftKey(v.slice(7));
                        } else {
                          setGiftKind(v as GiftKind);
                        }
                      }}
                      style={{ ...pill, height: 28 }}
                    >
                      {GIFT_SUPPLIES.map((x) => (
                        <option key={x.key} value={`supply:${x.key}`}>
                          {x.name}
                        </option>
                      ))}
                      <option value="cash">Cash (£)</option>
                      <option value="bullets">Bullets</option>
                      <option value="gold">Gold (head admin only)</option>
                    </select>
                    <span>{giftKind === "supply" ? "How many:" : "Amount:"}</span>
                    <input
                      aria-label="Amount"
                      inputMode="numeric"
                      value={giftAmount}
                      onChange={(e) => setGiftAmount(e.target.value.replace(/[^0-9]/g, ""))}
                      style={{ ...field, height: 28 }}
                    />
                    <span>Claims:</span>
                    <input
                      aria-label="How many players can claim it"
                      inputMode="numeric"
                      value={giftClaims}
                      onChange={(e) => setGiftClaims(e.target.value.replace(/[^0-9]/g, ""))}
                      style={{ ...field, height: 28 }}
                    />
                    <span />
                    <span style={{ fontSize: SIZE.small, color: "#9a937d" }}>
                      How many players can claim it. 1 means the first player to claim gets it. Nobody can claim twice.
                    </span>
                  </div>
                )}
              </div>
            )}
            <ImagePicker
              onInsert={(t) => setBody((cur) => `${cur}${cur && !cur.endsWith("\n") ? "\n" : ""}${t}\n`)}
              right={
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="button" style={greyButton} onClick={() => setShowNew(false)}>
                    Cancel
                  </button>
                  <button
                    type="button"
                    style={{ ...blueButton, opacity: busy || subject.trim().length < 4 || body.trim().length < 3 ? 0.55 : 1 }}
                    disabled={busy || subject.trim().length < 4 || body.trim().length < 3 || (giftOn && (!Number(giftAmount) || !Number(giftClaims)))}
                    onClick={createTopic}
                  >
                    Post
                  </button>
                </div>
              }
            />
          </div>
        </>
      )}
              <div style={{ ...bar, marginTop: showNew || selected ? 6 : 0 }}>
        {title}
        {" "}(
        <button type="button" onClick={() => setShowNew((v) => !v)} style={{ ...linkButton, color: "#f7efdb" }}>
          {showNew ? "Cancel" : "Add topic"}
        </button>
        )
        <button
          type="button"
          aria-label="Refresh"
          onClick={loadTopics}
          style={{ ...linkButton, position: "absolute", right: 10, top: 4, fontSize: 18, color: "#f7efdb", textDecoration: "none" }}
        >
          ⟳
        </button>
      </div>
              {category === "CLASSIFIEDS" && (
        <div style={{ border: "1px solid #6b5d3a", borderTop: 0, background: "#1f2a25", padding: "5px 5px 2px" }}>
          <select
            aria-label="Filter classifieds"
            value={filterTag}
            onChange={(e) => {
              setFilterTag(e.target.value);
              setPage(0);
            }}
            style={pill}
          >
            <option value="">--- CLASSIFIEDS ---</option>
            {CLASSIFIED_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      )}

      <div style={{ border: "1px solid #6b5d3a", borderTop: 0, background: "#1f2a25", padding: "3px 3px 0" }}>
        {loading ? (
          <p style={{ margin: 0, padding: 10, fontSize: SIZE.row, color: "#b7ad93", textAlign: "center" }}>Loading…</p>
        ) : rows.length === 0 ? (
          <p style={{ margin: 0, padding: 10, fontSize: SIZE.row, color: "#b7ad93", textAlign: "center" }}>
            {search ? "Nothing matches that search." : "No topics yet. Be the first to start one."}
          </p>
        ) : (
          rows.map((t, i) => (
            <button
              key={t.id}
              type="button"
              onClick={() => openTopic(t.id)}
              style={{
                display: "flex",
                width: "100%",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
                padding: "3px 6px",
                margin: 0,
                border: 0,
                background: selected?.id === t.id ? "#5a4444" : i % 2 === 0 ? "#2a382f" : "#222e27",
                color: "#f1e8d3",
                fontSize: SIZE.row,
                fontFamily: "inherit",
                lineHeight: 1.25,
                textAlign: "left",
                cursor: "pointer"
              }}
            >
              <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {t.locked ? <Padlock /> : null}
                {t.pinned ? "★ " : ""}
                {splitTag(t.title).text}
              </span>
              <span style={{ flexShrink: 0, color: "#cfc6ad" }}>
                {splitTag(t.title).tag ? <small style={{ marginRight: 8, color: "#b8944a", fontSize: SIZE.small }}>{splitTag(t.title).tag}</small> : null}
                {t.id === RULES_ID ? "" : t._count.posts}
              </span>
            </button>
          ))
        )}

        <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 14px 6px", fontSize: SIZE.name, minHeight: 20 }}>
          <span>
            {pageNo > 0 && (
              <button type="button" onClick={() => setPage(pageNo - 1)} style={{ ...linkButton, textDecoration: "none", color: "#f7efdb" }}>
                Prev
              </button>
            )}
          </span>
          <span>
            {pageNo < pages - 1 && (
              <button type="button" onClick={() => setPage(pageNo + 1)} style={{ ...linkButton, textDecoration: "none", color: "#f7efdb" }}>
                Next
              </button>
            )}
          </span>
        </div>
      </div>

      <div style={{ ...bar, marginTop: 0 }}>Search</div>
      <div style={{ ...panel, display: "flex", gap: 6, alignItems: "center", padding: "4px 5px" }}>
        <label htmlFor="forum-search" style={{ fontSize: SIZE.name, color: "#d4cab2", flexShrink: 0 }}>
          Search for:
        </label>
        <input
          id="forum-search"
          aria-label="Search topics"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              setSearch(query.trim());
              setPage(0);
            }
          }}
          style={{ ...field, flex: 1, minWidth: 0, height: 28, borderRadius: 8, background: "#fff", color: "#111", border: 0 }}
        />
        <button
          type="button"
          style={{ ...greyButton, padding: "1px 12px", flexShrink: 0 }}
          onClick={() => {
            setSearch(query.trim());
            setPage(0);
          }}
        >
          Search!
        </button>
      </div>

      </div>

      {/* ---------- THE OPEN TOPIC (beside the list on desktop, below it on a phone) ---------- */}
      {selected && (
        <div className="fr" ref={topicRef} style={{ marginTop: 10, scrollMarginTop: 8 }}>
          <div style={{ ...bar, textAlign: "left", paddingLeft: 6, paddingRight: 36 }}>
            <strong>
              {selected.locked ? <Padlock size={13} /> : null}
              {selected.pinned ? "★ " : ""}
              {splitTag(selected.title).text}
            </strong>
            {selected.id !== RULES_ID && (
              <>
                {" "}
                -{" "}
                <a href={`/profile/${encodeURIComponent(selected.author.username)}`} style={{ color: "#f7efdb", textDecoration: "none" }}>
                  {selected.author.username}
                </a>{" "}
                <button
                  type="button"
                  aria-label={`Quote ${selected.author.username}`}
                  title="Quote"
                  onClick={() => quote(selected.author.username, selected.body)}
                  style={{ ...linkButton, textDecoration: "none", color: "#cfc6ad", padding: "4px 2px" }}
                >
                  (Q)
                </button>
                {selected.authorId !== playerId && (
                  <ReportButton
                    author={selected.author.username}
                    onClick={() => report(selected.author.username, selected.body)}
                    style={{ position: "absolute", right: 6, top: "50%", transform: "translateY(-50%)" }}
                  />
                )}
              </>
            )}
          </div>
          <div style={{ border: "1px solid #6b5d3a", borderTop: 0, background: "#1f2a25", marginBottom: 8 }}>
            <div style={{ padding: "7px 8px", whiteSpace: "pre-wrap", wordBreak: "break-word", fontSize: SIZE.body, lineHeight: 1.35, color: "#e8dfc8" }}>
              {renderBody(selected.body)}
            </div>
            {selected.gift && <GiftCard gift={selected.gift} busy={busy} onClaim={claimGift} />}
            {claimNote && <div style={{ margin: "0 4px 6px", fontSize: SIZE.name, color: "#8fdf9a", textAlign: "center" }}>{claimNote}</div>}
            {selected.id !== RULES_ID && (
              <div style={{ margin: "0 4px 4px", padding: "5px 8px", textAlign: "right", fontSize: SIZE.small, color: "#9a937d", background: "#17201c" }}>
                {stamp(selected.createdAt)}
              </div>
            )}
          </div>

          {postRows.map((p) =>
            postCard(p.id, p.n, p.author, p.text, stamp(p.at), canDeletePost(p.authorId) ? () => deletePost(p.id, p.author) : undefined)
          )}

          {postPages > 1 && (
            <div style={{ textAlign: "center", fontSize: SIZE.name, color: "#d4cab2", padding: "4px 0 8px" }}>
              Page
              <br />
              <select
                aria-label="Page"
                value={postPageNo}
                onChange={(e) => setPostPage(Number(e.target.value))}
                style={{ ...field, display: "inline-block", width: "auto", padding: "2px 8px", marginTop: 3 }}
              >
                {Array.from({ length: postPages }, (_, i) => (
                  <option key={i} value={i}>
                    {i + 1}
                  </option>
                ))}
              </select>
            </div>
          )}

          {selected.id !== RULES_ID && (staff >= 1 || isAdmin || leader || selected.authorId === playerId) && (
            <div style={{ display: "flex", justifyContent: "flex-end", margin: "0 0 8px" }}>
              <div style={{ width: "58%", border: "1px solid #6b5d3a", background: "#1f2a25" }}>
                <div style={{ ...bar, fontSize: SIZE.name, padding: "3px 8px" }}>Privileges</div>
                <div style={{ padding: 5 }}>
                  <select
                    aria-label="Topic privileges"
                    value=""
                    onChange={(e) => {
                      const v = e.target.value;
                      e.target.value = "";
                      if (v === "pin") moderate({ pinned: !selected.pinned });
                      else if (v === "lock") {
                        if (selected.locked || window.confirm("Do you really want to lock this topic?")) moderate({ locked: !selected.locked });
                      } else if (v === "delete") deleteTopic();
                    }}
                    style={pill}
                  >
                    <option value="">---------</option>
                    {(staff >= 1 || isAdmin) && <option value="pin">{selected.pinned ? "Unpin" : "Pin"}</option>}
                    <option value="lock">{selected.locked ? "Unlock" : "Lock"}</option>
                    {(isAdmin || leader || selected.authorId === playerId) && <option value="delete">Delete topic</option>}
                  </select>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
