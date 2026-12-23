"use client";

import SecurityFlags from "@/components/SecurityFlags";
import AdminGuide from "@/components/AdminGuide";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { rankForLevel } from "@/lib/ranks";
import StaffLetters from "@/components/StaffLetters";

type Car = { id: string; name: string; plate: string; city: string; held: boolean };
type Prop = { id: string; city: string; game?: string };
type Target = {
  username: string;
  email: string;
  emailVerified: boolean;
  isAdmin: boolean;
  viewerHeadAdmin?: boolean;
  staffRole: string;
  banned: boolean;
  banReason: string;
  banCategory: string;
  banUntil: string;
  bannedBy: string;
  rank: string;
  rankLevel: number;
  xp: number;
  xpFloor: number;
  xpNext: number | null;
  xpPct: number;
  kills: number;
  energy: number;
  maxEnergy: number;
  training: { strength: number; stamina: number; agility: number };
  presence: "online" | "idle" | "offline";
  lastActive: string;
  joined: string;
  accountCreated: string;
  signupIp: string;
  lastIp: string;
  // Other accounts that have played from one of this player's addresses. first: they were on it before this player.
  sameIp: { username: string; ip: string; first: boolean }[];
  // Every device this player has used, and other accounts seen on the same device. first: they were on it before this player.
  devices: { label: string; first: string; last: string; sharedWith: string[] }[];
  sameDevice: { username: string; label: string; first: boolean }[];
  // Accounts whose browser fingerprint matches: possibly the same device (identical phones can match too).
  maybeSame: { username: string; label: string; first: boolean }[];
  dead: boolean;
  diedAt: string;
  killedBy: string;
  jailUntil: string;
  jailReason: string;
  borderHeat: number;
  shieldUntil: string;
  isNpc: boolean;
  incognito: boolean;
  crewRole: string;
  crewLeader: boolean;
  record: {
    theftWins: number;
    theftFails: number;
    bustWins: number;
    bustFails: number;
    ocsDone: number;
    ocsLed: number;
    ocEarned: number;
    boozeBought: number;
    boozeSold: number;
    garageSlots: number;
    profileViews: number;
  };
  bountyTotal: number;
  bountyCount: number;
  huntsOnHim: number;
  money: number;
  bank: number;
  gold: number;
  bullets: number;
  health: number;
  gun: string;
  protection: string;
  jailed: boolean;
  city: string;
  crew: string;
  cars: Car[];
  casinos: Prop[];
  factories: Prop[];
};
type Lists = {
  headAdmin?: boolean;
  cars: { key: string; name: string }[];
  cities: string[];
  casinos: { id: string; label: string; owner: string }[];
  factories: { id: string; label: string; owner: string }[];
};
type CrewRow = { id: string; name: string; leader: string; members: number; bank: number };
type TradeRow = { id: string; at: string; a: string; b: string; aGives: string; bGives: string; oneSided: boolean; sameIp: boolean };
type GoldRow = { id: string; at: string; seller: string; buyer: string; quantity: number; price: number; total: number; sameIp: boolean };
type IpGroup = {
  ip: string;
  lastUsed: string;
  // Oldest on the address first. first: the first account ever seen on it.
  players: { username: string; banned: boolean; staff: boolean; first: boolean; firstSeen: string; lastSeen: string }[];
};
type LogEntry = { id: string; admin: string; action: string; target: string; detail: string; at: string };
type Row = { username: string; rank: string; rankLevel: number; money: number; bank: number; city: string; seen: string; joined: string };

const bar: CSSProperties = {
  padding: "6px 8px",
  textAlign: "center",
  fontFamily: "Georgia, serif",
  fontSize: 15,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  borderTop: "1px solid #b0904a",
  borderBottom: "1px solid #b0904a",
  textShadow: "0 1px 2px #000"
};
const box: CSSProperties = {
  border: "1px solid #6b5d3a",
  borderTop: 0,
  background: "#1f2a25",
  padding: "8px 10px",
  fontSize: 13,
  lineHeight: 1.4,
  display: "grid",
  gap: 6
};
const field: CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  padding: "6px 8px",
  border: "1px solid #a08340",
  borderRadius: 0,
  background: "#0e1411",
  color: "#f7efdb",
  fontSize: 16,
  fontFamily: "inherit"
};
const sub: CSSProperties = { fontSize: 11, color: "#b7ad93" };
const btn: CSSProperties = { padding: "6px 12px", fontSize: 13 };
const ROLE_NAMES: Record<string, string> = { none: "Ordinary player", helper: "Helper", moderator: "Moderator", admin: "Admin", headadmin: "Head administrator" };

const LISTS: { key: string; label: string }[] = [
  { key: "online", label: "Online" },
  { key: "new", label: "Newest" },
  { key: "rich", label: "Richest" },
  { key: "jail", label: "In jail" },
  { key: "dead", label: "Dead" },
  { key: "banned", label: "Banned" },
  { key: "staff", label: "Staff" }
];

const LOG_FILTERS: { key: string; label: string }[] = [
  { key: "", label: "Everything" },
  { key: "money", label: "Money and items" },
  { key: "player", label: "Player changes" },
  { key: "moderation", label: "Moderation" }
];
const ACTION_NAMES: Record<string, string> = {
  adjust: "Cash, bank, gold or bullets",
  wipemoney: "Wiped all money",
  wipeall: "Reset the whole game",
  chaosstart: "Started chaos mode",
  chaosend: "Ended chaos mode",
  givecar: "Gave a car",
  removecar: "Took a car",
  giveproperty: "Gave a casino or factory",
  removeproperty: "Took a casino or factory",
  "referral-pay": "Paid a referral",
  "referral-reject": "Rejected a referral",
  "referral-claims": "Referral claims",
  addxp: "XP",
  setrank: "Set rank",
  setgym: "Set gym stats",
  refillenergy: "Filled energy",
  removeshield: "Removed protection",
  clearheat: "Cleared border heat",
  resetoc: "Reset organised crime timer",
  setstaff: "Changed staff role",
  viewletters: "Read a player's letters",
  setcaps: "Changed admin limits",
  renameplayer: "Renamed a player",
  renamecrew: "Renamed a crew",
  pollcreate: "Started a poll",
  pollclose: "Closed a poll",
  pollreopen: "Reopened a poll",
  polldelete: "Deleted a poll",
  disbandcrew: "Disbanded a crew",
  crewremove: "Removed from a crew",
  deleteplayer: "Removed a player",
  ban: "Banned",
  unban: "Unbanned",
  removeemail: "Removed e-mail",
  verifyemail: "Verified e-mail",
  revive: "Revived",
  release: "Released from jail",
  letter: "Sent a letter"
};

const n = (v: number) => v.toLocaleString("en-GB");
const when = (iso: string) =>
  iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit" }) : "never";
function ago(iso: string) {
  if (!iso) return "never";
  const s = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 90) return "just now";
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}
const pill = (color: string): CSSProperties => ({
  display: "inline-block",
  padding: "0 7px",
  borderRadius: 999,
  fontSize: 10,
  fontWeight: 700,
  color,
  border: `1px solid ${color}`,
  background: "rgba(0,0,0,0.3)"
});

function Meter({ label, right, pct, color }: { label: string; right: string; pct: number; color: string }) {
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 11, color: "#b7ad93" }}>
        <span>{label}</span>
        <span style={{ color: "#e8dfc6" }}>{right}</span>
      </div>
      <div style={{ height: 8, marginTop: 2, borderRadius: 4, background: "#0e1411", border: "1px solid #3d4a41", overflow: "hidden" }}>
        <div style={{ width: `${Math.max(0, Math.min(100, pct))}%`, height: "100%", background: color }} />
      </div>
          </div>
  );
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 10, color: "#b8944a", textTransform: "uppercase", letterSpacing: 0.8 }}>{label}</div>
      <div style={{ fontSize: 13, color: "#f7efdb", overflowWrap: "anywhere" }}>{value}</div>
    </div>
  );
}

function Grid({ children }: { children: ReactNode }) {
  return <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px 10px" }}>{children}</div>;
}

function Section({ title, open, onToggle, children }: { title: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        style={{
          ...bar,
          width: "100%",
          boxSizing: "border-box",
          fontSize: 13,
          padding: "4px 8px",
          marginTop: 6,
          cursor: "pointer",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          border: "none",
          borderTop: "1px solid #b0904a",
          borderBottom: "1px solid #b0904a"
        }}
      >
        <span>{title}</span>
        <span aria-hidden>{open ? "▾" : "▸"}</span>
      </button>
      {open && <div style={box}>{children}</div>}
    </>
  );
}

export default function AdminSection({ staff = 3 }: { staff?: number }) {
  const full = staff >= 3;
  const [lists, setLists] = useState<Lists | null>(null);
  const [query, setQuery] = useState("");
  const [t, setT] = useState<Target | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<Record<string, boolean>>({ wealth: true });
  const toggle = (k: string) => setOpen((o) => ({ ...o, [k]: !o[k] }));

  const [logGroup, setLogGroup] = useState("");
  const [logQ, setLogQ] = useState("");
  const [logRows, setLogRows] = useState<LogEntry[] | null>(null);
  const [logBusy, setLogBusy] = useState(false);

  const [caps, setCaps] = useState<{ cash: string; bullets: string; cars: string; properties: string } | null>(null);
  const [crewList, setCrewList] = useState<CrewRow[] | null>(null);
  const [crewSel, setCrewSel] = useState("");
  const [crewNewName, setCrewNewName] = useState("");
  const [crewConfirm, setCrewConfirm] = useState("");
  const [newName, setNewName] = useState("");
  const [deleteWord, setDeleteWord] = useState("");
  const [trades, setTrades] = useState<TradeRow[] | null>(null);
  const [goldSales, setGoldSales] = useState<GoldRow[] | null>(null);
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [transBusy, setTransBusy] = useState(false);
  const [ipGroups, setIpGroups] = useState<IpGroup[] | null>(null);
  const [ipBusy, setIpBusy] = useState(false);

  const [listKey, setListKey] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [listBusy, setListBusy] = useState(false);

  const [reason, setReason] = useState("");
  const [banCategory, setBanCategory] = useState("Advertising");
  const [banDays, setBanDays] = useState("2");
  const [field1, setField1] = useState("money");
  const [mode, setMode] = useState("add");
  const [amount, setAmount] = useState("");
  const [level, setLevel] = useState("");
  const [xpAmount, setXpAmount] = useState("");
  const [xpMode, setXpMode] = useState("add");
  const [gymStat, setGymStat] = useState("strength");
  const [gymLevel, setGymLevel] = useState("");
  const [carKey, setCarKey] = useState("");
  const [carCity, setCarCity] = useState("London");
  const [propKey, setPropKey] = useState("");
  const [giveKey, setGiveKey] = useState("");
  const [giveAmount, setGiveAmount] = useState("");
  const [giveCity, setGiveCity] = useState("London");
  const [staffPick, setStaffPick] = useState("helper");
  // Keep the dropdown on the person's real role, so it is clear what they are now and what you are changing.
  const roleKey = t ? (t.isAdmin ? (t.staffRole === "HEAD_ADMIN" ? "headadmin" : "admin") : t.staffRole === "MODERATOR" ? "moderator" : t.staffRole === "HELPER" ? "helper" : "none") : "";
    useEffect(() => {
    if (roleKey) setStaffPick(roleKey);
  }, [roleKey, t?.username]);
  const [subject, setSubject] = useState("");
  const [text, setText] = useState("");
  const [wipeWord, setWipeWord] = useState("");
  const [resetWord, setResetWord] = useState("");
  const [resetGold, setResetGold] = useState(true);
  const [chaosWord, setChaosWord] = useState("");
  const [chaosIsOn, setChaosIsOn] = useState<boolean | null>(null);
  const [incognito, setIncognito] = useState<boolean | null>(null);

  // Admins only: whether they are hidden from Users Online.
  useEffect(() => {
    if (staff < 3) return;
    fetch("/api/admin/incognito", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setIncognito(d ? Boolean(d.incognito) : null))
          .catch(() => {});
  }, [staff]);

  async function toggleIncognito() {
    if (incognito === null) return;
    const res = await fetch("/api/admin/incognito", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ on: !incognito })
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) setIncognito(Boolean(d.incognito));
  }

  useEffect(() => {
    fetch("/api/admin", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.cars) setLists(d);
        else setErr(d.error ?? "Admin tools could not be loaded.");
      })
      .catch(() => setErr("Admin tools could not be loaded."));
  }, []);

  async function find(name = query) {
    setErr("");
    setMsg("");
    try {
      const r = await fetch(`/api/admin?username=${encodeURIComponent(name.trim())}`, { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setT(null);
        setErr(d.error ?? "Not found.");
        return;
      }
      setT(d.player);
    } catch {
      setErr("Not found.");
    }
  }

  async function loadLog(group = logGroup, q = logQ) {
    setLogBusy(true);
    try {
      const r = await fetch(`/api/admin?log=1&group=${encodeURIComponent(group)}&q=${encodeURIComponent(q.trim())}`, { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (r.ok) setLogRows(d.entries ?? []);
      else setErr(d.error ?? "The log could not be loaded.");
    } catch {
      setErr("The log could not be loaded.");
    }
    setLogBusy(false);
  }

  useEffect(() => {
    if (open.log && lists?.headAdmin && logRows === null) loadLog();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open.log, lists?.headAdmin]);

  async function loadTransfers() {
    setTransBusy(true);
    try {
      const r = await fetch("/api/admin?transfers=1", { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (r.ok) {
        setTrades(d.trades ?? []);
        setGoldSales(d.gold ?? []);
      } else setErr(d.error ?? "The transfers could not be loaded.");
    } catch {
      setErr("The transfers could not be loaded.");
    }
    setTransBusy(false);
  }

  async function loadCrews() {
    try {
      const r = await fetch("/api/admin?crews=1", { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (r.ok) setCrewList(d.crews ?? []);
      else setErr(d.error ?? "The crews could not be loaded.");
    } catch {
      setErr("The crews could not be loaded.");
    }
  }

  async function crewAct(body: Record<string, unknown>, after?: () => void) {
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const r = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) setErr(d.error ?? "That could not be completed.");
      else {
        setMsg(d.message ?? "Done.");
        after?.();
        loadCrews();
        if (t) find(t.username);
      }
    } catch {
      setErr("That could not be completed.");
    }
    setBusy(false);
  }

  useEffect(() => {
    if (open.crews && full && crewList === null) loadCrews();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open.crews, full]);

  async function loadCaps() {
    try {
      const r = await fetch("/api/admin?caps=1", { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.caps) {
        setCaps({ cash: String(d.caps.cash), bullets: String(d.caps.bullets), cars: String(d.caps.cars), properties: String(d.caps.properties) });
              } else setErr(d.error ?? "The limits could not be loaded.");
    } catch {
      setErr("The limits could not be loaded.");
    }
  }

  async function saveCaps() {
    if (!caps) return;
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const r = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "setcaps", cash: Number(caps.cash), bullets: Number(caps.bullets), cars: Number(caps.cars), properties: Number(caps.properties) })
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) setErr(d.error ?? "That could not be completed.");
      else {
        setMsg(d.message ?? "Saved.");
        if (d.caps) setCaps({ cash: String(d.caps.cash), bullets: String(d.caps.bullets), cars: String(d.caps.cars), properties: String(d.caps.properties) });
        if (logRows !== null) loadLog();
      }
    } catch {
      setErr("That could not be completed.");
    }
    setBusy(false);
  }

  useEffect(() => {
    if (open.caps && lists?.headAdmin && caps === null) loadCaps();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open.caps, lists?.headAdmin]);

  async function loadDupes() {
    setIpBusy(true);
    try {
      const r = await fetch("/api/admin?dupes=1", { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (r.ok) setIpGroups(d.groups ?? []);
      else setErr(d.error ?? "That could not be loaded.");
    } catch {
      setErr("That could not be loaded.");
    }
    setIpBusy(false);
  }

  useEffect(() => {
    if (open.transfers && full && trades === null) loadTransfers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open.transfers, full]);

  useEffect(() => {
    if (open.dupes && full && ipGroups === null) loadDupes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open.dupes, full]);

  async function showList(key: string) {
    if (listKey === key) {
      setListKey("");
      setRows(null);
      return;
    }
    setListKey(key);
    setRows(null);
    setListBusy(true);
    try {
      const r = await fetch(`/api/admin?list=${encodeURIComponent(key)}`, { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (r.ok) setRows(d.players ?? []);
      else {
        setErr(d.error ?? "That list could not be loaded.");
        setListKey("");
      }
    } catch {
      setErr("That list could not be loaded.");
      setListKey("");
    }
    setListBusy(false);
  }

  async function act(body: Record<string, unknown>, after?: () => void) {
    if (!t) return;
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const r = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: t.username, ...body })
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) setErr(d.error ?? "That could not be completed.");
      else {
        setMsg(d.message ?? "Done.");
        if (d.removed) setT(null);
        else if (d.player) setT(d.player);
        after?.();
      }
    } catch {
      setErr("That could not be completed.");
    }
    setBusy(false);
  }

  // Empties all cash, banks, crew banks and casino bankrolls. Needs WIPE typed first.
  async function wipeMoney() {
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const r = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "wipemoney", confirm: wipeWord })
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) setErr(d.error ?? "That could not be completed.");
      else {
        setMsg(d.message ?? "Done.");
        setWipeWord("");
        if (t) find(t.username);
      }
    } catch {
      setErr("That could not be completed.");
    }
    setBusy(false);
  }
  useEffect(() => {
    if (!lists?.headAdmin) return;
    fetch("/api/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "chaosstatus" }) })
      .then((r) => r.json())
      .then((d) => setChaosIsOn(Boolean(d.on)))
      .catch(() => null);
  }, [lists?.headAdmin]);

  // Chaos mode: start (takes nothing from anyone; alive players are boosted) or end. Head administrator only.
  async function chaosCall(action: "chaosstart" | "chaosend") {
    if (action === "chaosstart" && !window.confirm("Start chaos mode? Nobody loses anything; alive players are boosted.")) return;
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const r = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, confirm: chaosWord })
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) setErr(d.error ?? "That could not be completed.");
      else {
        setMsg(d.message ?? "Done.");
        setChaosWord("");
        setChaosIsOn(action === "chaosstart");
      }
    } catch {
      setErr("That could not be completed.");
    }
    setBusy(false);
  }

    // Resets the whole game: every player back to Scum with nothing. Head administrator only, needs RESET EVERYTHING typed.
  async function wipeAll() {
    if (!window.confirm("Reset the WHOLE game for every player? This cannot be undone.")) return;
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const r = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "wipeall", confirm: resetWord, wipeGold: resetGold })
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) setErr(d.error ?? "That could not be completed.");
      else {
        setMsg(d.message ?? "Done.");
        setResetWord("");
        if (t) find(t.username);
      }
    } catch {
      setErr("That could not be completed.");
    }
    setBusy(false);
  }

  const propChoices = lists ? [...lists.casinos.map((c) => ({ ...c, kind: "casino" })), ...lists.factories.map((f) => ({ ...f, kind: "factory" }))] : [];

  const giveKind = giveKey.split(":")[0];
  const giveId = giveKey.slice(giveKey.indexOf(":") + 1);
  const giveReady =
    giveKey !== "" && (giveKind !== "stat" || (giveAmount !== "" && giveAmount !== "-" && Number(giveAmount) !== 0));

  function give() {
    if (giveKind === "stat") {
      act({ action: "adjust", field: giveId, mode: "add", amount: Number(giveAmount) }, () => setGiveAmount(""));
    } else if (giveKind === "car") {
      act({ action: "givecar", model: giveId, city: giveCity });
    } else if (giveKind === "casino" || giveKind === "factory") {
      act({ action: "giveproperty", kind: giveKind, propertyId: giveId });
    }
  }

  const presenceColor = t ? (t.presence === "online" ? "#7fe08f" : t.presence === "idle" ? "#e4c04d" : "#b7ad93") : "#b7ad93";
  const presenceText = t ? (t.presence === "online" ? "Online" : t.presence === "idle" ? "Idle" : "Offline") : "";
    const nextRank = t && t.xpNext !== null ? rankForLevel(t.rankLevel + 1) : "";

  function rowNote(r: Row) {
    if (listKey === "online") return `${r.city} · ${ago(r.seen)}`;
    if (listKey === "new") return `joined ${ago(r.joined)}`;
    if (listKey === "rich") return `£${n(r.money)} cash`;
    return r.city;
  }

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <div style={bar}>Admin</div>
      <div style={box}>
        <AdminGuide />
        <SecurityFlags onPick={(name) => { setQuery(name); find(name); }} />
        <div style={{ display: "flex", gap: 6 }}>
          <input
            value={query}
            placeholder="Player name"
            autoCapitalize="none"
            autoCorrect="off"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && query.trim() && find()}
            style={{ ...field, flex: 1, minWidth: 0 }}
          />
          <button type="button" className="button" disabled={!query.trim()} onClick={() => find()} style={{ ...btn, flexShrink: 0 }}>
            Find
          </button>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
          {LISTS.map((l) => (
            <button
              key={l.key}
                            type="button"
              onClick={() => showList(l.key)}
              style={{
                ...pill(listKey === l.key ? "#e4c04d" : "#b7ad93"),
                fontSize: 11,
                padding: "2px 9px",
                cursor: "pointer",
                background: listKey === l.key ? "rgba(228,192,77,0.15)" : "transparent"
              }}
            >
              {l.label}
            </button>
          ))}
        </div>
        {listKey && (
          <div style={{ maxHeight: 220, overflowY: "auto", border: "1px solid #3d4a41", background: "#151d19" }}>
            {listBusy && <div style={{ ...sub, padding: 8 }}>Loading...</div>}
            {rows && rows.length === 0 && <div style={{ ...sub, padding: 8 }}>Nobody.</div>}
            {rows &&
              rows.map((r) => (
                <button
                  key={r.username}
                  type="button"
                  onClick={() => {
                    setQuery(r.username);
                    find(r.username);
                  }}
                  style={{
                    display: "flex",
                    width: "100%",
                    alignItems: "center",
                    gap: 8,
                    padding: "4px 8px",
                    border: 0,
                    borderBottom: "1px solid #26332c",
                    background: "transparent",
                    color: "#f7efdb",
                    textAlign: "left",
                    cursor: "pointer",
                                        fontSize: 12
                  }}
                >
                  <strong style={{ flexShrink: 0 }}>{r.username}</strong>
                  <span style={{ ...sub, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {r.rank} · {rowNote(r)}
                  </span>
                </button>
              ))}
          </div>
        )}
        {err && <div style={{ color: "#f09a8c" }}>{err}</div>}
        {msg && <div style={{ color: "#9be39f" }}>{msg}</div>}
      </div>

      {staff >= 3 && (
        <div style={{ ...box, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <span style={{ minWidth: 0 }}>
            Incognito:{" "}
            {incognito === null ? "..." : incognito ? "ON (hidden from Users Online, profile shows offline)" : "off"}
          </span>
          <button type="button" className="button" disabled={incognito === null} onClick={toggleIncognito} style={{ ...btn, flexShrink: 0 }}>
            {incognito ? "Turn off" : "Turn on"}
          </button>
        </div>
      )}

      {lists?.headAdmin && (
        <Section title="Staff activity log (head administrator only)" open={Boolean(open.log)} onToggle={() => toggle("log")}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
            {LOG_FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => {
                  setLogGroup(f.key);
                  loadLog(f.key, logQ);
                }}
                style={{
                  ...pill(logGroup === f.key ? "#e4c04d" : "#b7ad93"),
                  fontSize: 11,
                  padding: "2px 9px",
                  cursor: "pointer",
                  background: logGroup === f.key ? "rgba(228,192,77,0.15)" : "transparent"
                }}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            <input
              value={logQ}
              placeholder="Filter by admin or player name"
              autoCapitalize="none"
              autoCorrect="off"
              onChange={(e) => setLogQ(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && loadLog()}
              style={{ ...field, flex: 1, minWidth: 0 }}
            />
            <button type="button" className="button" disabled={logBusy} onClick={() => loadLog()} style={{ ...btn, flexShrink: 0 }}>
              Refresh
            </button>
          </div>
          <div style={{ maxHeight: 340, overflowY: "auto", border: "1px solid #3d4a41", background: "#151d19" }}>
            {logBusy && <div style={{ ...sub, padding: 8 }}>Loading...</div>}
            {logRows && logRows.length === 0 && <div style={{ ...sub, padding: 8 }}>Nothing logged yet.</div>}
            {logRows &&
              logRows.map((e) => (
                <div key={e.id} style={{ padding: "5px 8px", borderBottom: "1px solid #26332c", fontSize: 12, lineHeight: 1.35 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <span>
                      <strong>{e.admin}</strong>
                      {e.target ? <span style={{ color: "#b7ad93" }}> to </span> : null}
                      {e.target ? <strong>{e.target}</strong> : null}
                    </span>
                    <span style={{ ...sub, flexShrink: 0 }}>{when(e.at)}</span>
                  </div>
                  <div style={{ color: "#e4c04d", fontSize: 11 }}>{ACTION_NAMES[e.action] ?? e.action}</div>
                  <div style={{ color: "#c9bfa6", fontSize: 11, overflowWrap: "anywhere" }}>{e.detail}</div>
                </div>
              ))}
          </div>
        </Section>
      )}

      {full && (
        <Section title="Trades and gold sales" open={Boolean(open.transfers)} onToggle={() => toggle("transfers")}>
          <div style={sub}>
            The last 14 days between players. Marked: one side gave nothing, or both accounts have played from the same address.
          </div>
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <button
              type="button"
              onClick={() => setFlaggedOnly((v) => !v)}
              style={{ ...pill(flaggedOnly ? "#e4c04d" : "#b7ad93"), fontSize: 11, padding: "2px 9px", cursor: "pointer", background: flaggedOnly ? "rgba(228,192,77,0.15)" : "transparent" }}
            >
              Marked only
            </button>
            <button type="button" className="button" disabled={transBusy} onClick={loadTransfers} style={{ ...btn, padding: "3px 10px", fontSize: 12 }}>
              Refresh
            </button>
          </div>
          {transBusy && <div style={sub}>Loading...</div>}
          <div style={{ fontFamily: "Georgia, serif", fontSize: 12, color: "#f7efdb" }}>Trades</div>
          <div style={{ maxHeight: 260, overflowY: "auto", border: "1px solid #3d4a41", background: "#151d19" }}>
            {trades && trades.filter((x) => !flaggedOnly || x.oneSided || x.sameIp).length === 0 && <div style={{ ...sub, padding: 8 }}>Nothing.</div>}
            {trades &&
              trades
                .filter((x) => !flaggedOnly || x.oneSided || x.sameIp)
                .map((x) => (
                  <div key={x.id} style={{ padding: "5px 8px", borderBottom: "1px solid #26332c", fontSize: 12, lineHeight: 1.35 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <span>
                        <strong>{x.a}</strong> <span style={{ color: "#b7ad93" }}>and</span> <strong>{x.b}</strong>
                      </span>
                      <span style={{ ...sub, flexShrink: 0 }}>{when(x.at)}</span>
                    </div>
                    <div style={{ color: "#c9bfa6", fontSize: 11 }}>
                      {x.a} gave {x.aGives}. {x.b} gave {x.bGives}.
                    </div>
                    {(x.oneSided || x.sameIp) && (
                      <div style={{ display: "flex", gap: 4, marginTop: 2 }}>
                        {x.oneSided && <span style={pill("#e4c04d")}>One side gave nothing</span>}
                        {x.sameIp && <span style={pill("#f09a8c")}>Same address</span>}
                      </div>
                    )}
                  </div>
                ))}
          </div>
          <div style={{ fontFamily: "Georgia, serif", fontSize: 12, color: "#f7efdb" }}>Gold sales</div>
          <div style={{ maxHeight: 260, overflowY: "auto", border: "1px solid #3d4a41", background: "#151d19" }}>
            {goldSales && goldSales.filter((x) => !flaggedOnly || x.sameIp).length === 0 && <div style={{ ...sub, padding: 8 }}>Nothing.</div>}
            {goldSales &&
              goldSales
                .filter((x) => !flaggedOnly || x.sameIp)
                .map((x) => (
                  <div key={x.id} style={{ padding: "5px 8px", borderBottom: "1px solid #26332c", fontSize: 12, lineHeight: 1.35 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <span>
                        <strong>{x.seller}</strong> <span style={{ color: "#b7ad93" }}>sold to</span> <strong>{x.buyer}</strong>
                      </span>
                      <span style={{ ...sub, flexShrink: 0 }}>{when(x.at)}</span>
                    </div>
                    <div style={{ color: "#c9bfa6", fontSize: 11 }}>
                      {n(x.quantity)} gold at £{n(x.price)} each, £{n(x.total)} in all.
                    </div>
                    {x.sameIp && (
                      <div style={{ marginTop: 2 }}>
                        <span style={pill("#f09a8c")}>Same address</span>
                      </div>
                    )}
                  </div>
                ))}
          </div>
        </Section>
      )}

      {lists?.headAdmin && (
        <Section title="Admin limits (head administrator only)" open={Boolean(open.caps)} onToggle={() => toggle("caps")}>
          <div style={sub}>
            The most each admin can hand out in any 24 hours, using Give or Set / take away. You have no limit. Set a box to 0 to stop admins giving that
            at all.
          </div>
          {!caps && <div style={sub}>Loading...</div>}
          {caps && (
            <>
              {(
                [
                  ["cash", "Cash and bank (£)"],
                  ["bullets", "Bullets"],
                  ["cars", "Cars"],
                  ["properties", "Casinos and factories"]
                ] as const
              ).map(([key, label]) => (
                <div key={key} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <div style={{ flex: 1, minWidth: 0, fontSize: 12 }}>{label}</div>
                  <input
                    value={caps[key]}
                    inputMode="numeric"
                    onChange={(e) => setCaps({ ...caps, [key]: e.target.value.replace(/\D/g, "") })}
                    style={{ ...field, width: 150, flexShrink: 0 }}
                  />
                </div>
              ))}
              <button
                type="button"
                className="button"
                disabled={busy || Object.values(caps).some((v) => v === "")}
                onClick={saveCaps}
                style={btn}
              >
                Save limits
              </button>
            </>
          )}
        </Section>
      )}

      {full && (
        <Section title="Crews" open={Boolean(open.crews)} onToggle={() => toggle("crews")}>
                    {!crewList && <div style={sub}>Loading...</div>}
          {crewList && crewList.length === 0 && <div style={sub}>No crews.</div>}
          {crewList && (
            <div style={{ maxHeight: 200, overflowY: "auto", border: "1px solid #3d4a41", background: "#151d19" }}>
              {crewList.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setCrewSel(c.name);
                    setCrewNewName(c.name);
                    setCrewConfirm("");
                  }}
                  style={{
                    display: "flex",
                    width: "100%",
                    alignItems: "center",
                    gap: 8,
                    padding: "4px 8px",
                    border: 0,
                    borderBottom: "1px solid #26332c",
                    background: crewSel === c.name ? "rgba(228,192,77,0.12)" : "transparent",
                    color: "#f7efdb",
                    textAlign: "left",
                    cursor: "pointer",
                    fontSize: 12
                  }}
                >
                  <strong style={{ flexShrink: 0 }}>{c.name}</strong>
                  <span style={{ ...sub, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    led by {c.leader} · {c.members} member{c.members === 1 ? "" : "s"} · £{n(c.bank)}
                  </span>
                </button>
              ))}
            </div>
          )}
          {crewSel && (
            <>
              <div style={{ fontSize: 12 }}>
                Selected: <strong>{crewSel}</strong>
                              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <input value={crewNewName} maxLength={24} onChange={(e) => setCrewNewName(e.target.value)} style={{ ...field, flex: 1, minWidth: 0 }} />
                <button
                  type="button"
                  className="button"
                  disabled={busy || !crewNewName.trim() || crewNewName.trim() === crewSel}
                  onClick={() => crewAct({ action: "renamecrew", crewName: crewSel, newName: crewNewName }, () => setCrewSel(crewNewName.trim()))}
                  style={{ ...btn, flexShrink: 0 }}
                >
                  Rename
                </button>
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <input value={crewConfirm} placeholder="Type the crew name to disband it" onChange={(e) => setCrewConfirm(e.target.value)} style={{ ...field, flex: 1, minWidth: 0 }} />
                <button
                  type="button"
                  className="button"
                  disabled={busy || crewConfirm.trim().toLowerCase() !== crewSel.toLowerCase()}
                  onClick={() => crewAct({ action: "disbandcrew", crewName: crewSel, confirm: crewConfirm }, () => { setCrewSel(""); setCrewConfirm(""); })}
                  style={{ ...btn, flexShrink: 0, background: "#7a2f2a", borderColor: "#b13f38" }}
                >
                  Disband
                </button>
              </div>
              <div style={sub}>Disbanding frees every member, gives what is in the crew bank to its leader and tells them all.</div>
            </>
          )}
        </Section>
      )}

      {full && (
        <Section title="Shared addresses (duplicate accounts)" open={Boolean(open.dupes)} onToggle={() => toggle("dupes")}>
          <div style={sub}>
            Accounts that have played from the same address, at sign-up or any time since. The account marked 1st was on the address first, so any
            others are the likely duplicates. Tap a name to open them. Families and shared houses show up here too.
          </div>
                    <button type="button" className="button" disabled={ipBusy} onClick={loadDupes} style={{ ...btn, padding: "3px 10px", fontSize: 12 }}>
            Refresh
          </button>
          {ipBusy && <div style={sub}>Loading...</div>}
          {ipGroups && ipGroups.length === 0 && <div style={sub}>None.</div>}
          {ipGroups &&
            ipGroups.map((g) => (
              <div key={g.ip} style={{ border: "1px solid #3d4a41", background: "#151d19", padding: "5px 8px" }}>
                <div style={{ ...sub, marginBottom: 4, display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <span style={{ overflowWrap: "anywhere" }}>
                    {g.ip} ({g.players.length} accounts)
                  </span>
                  <span style={{ flexShrink: 0 }}>used {ago(g.lastUsed)}</span>
                </div>
                <div style={{ display: "grid", gap: 3 }}>
                  {g.players.map((p) => (
                    <button
                      key={p.username}
                      type="button"
                      onClick={() => {
                        setQuery(p.username);
                        find(p.username);
                      }}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        width: "100%",
                        padding: "3px 6px",
                        border: `1px solid ${p.first ? "#7fe08f" : "#3d4a41"}`,
                        background: p.first ? "rgba(127,224,143,0.08)" : "transparent",
                        color: "#f7efdb",
                        textAlign: "left",
                        cursor: "pointer",
                        fontSize: 12
                      }}
                    >
                      {p.first && <span style={pill("#7fe08f")}>1st</span>}
                      <strong style={{ color: p.banned ? "#f09a8c" : "#f7efdb" }}>{p.username}</strong>
                      {p.banned && <span style={pill("#f09a8c")}>Banned</span>}
                      {p.staff && <span style={pill("#8ec9e8")}>Staff</span>}
                      <span style={{ ...sub, marginLeft: "auto", flexShrink: 0, textAlign: "right" }}>
                        first {when(p.firstSeen)}
                        <br />
                        last {ago(p.lastSeen)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
        </Section>
      )}

      {t && (
        <>
          <div style={{ ...bar, fontSize: 13, padding: "4px 8px", marginTop: 6 }}>
            {t.username}
            {t.isAdmin ? (t.staffRole === "HEAD_ADMIN" ? " (head administrator)" : " (admin)") : t.staffRole === "MODERATOR" ? " (moderator)" : t.staffRole === "HELPER" ? " (helper)" : ""}
          </div>
          <div style={box}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
              <span style={pill(presenceColor)}>{presenceText}</span>
              {t.banned && <span style={pill("#f09a8c")}>Banned</span>}
              {t.jailed && <span style={pill("#8ec9e8")}>In jail</span>}
              {t.dead && <span style={pill("#f09a8c")}>Dead</span>}
              {t.shieldUntil && <span style={pill("#8ec9e8")}>New-player protection</span>}
              {t.isNpc && <span style={pill("#b7ad93")}>Computer player</span>}
              {t.incognito && <span style={pill("#b7ad93")}>Incognito</span>}
              {t.bountyCount > 0 && <span style={pill("#e4c04d")}>Bounty £{n(t.bountyTotal)}</span>}
              {t.huntsOnHim > 0 && <span style={pill("#e4c04d")}>{t.huntsOnHim} detective{t.huntsOnHim === 1 ? "" : "s"} on him</span>}
            </div>

            <div style={{ fontSize: 14 }}>
              <strong>{t.rank}</strong> <span style={sub}>level {t.rankLevel}</span>
            </div>

            <Meter
              label={t.xpNext === null ? "XP (top rank)" : `XP to ${nextRank}`}
              right={t.xpNext === null ? `${n(t.xp)} XP` : `${n(t.xp)} / ${n(t.xpNext)} · ${t.xpPct}%`}
              pct={t.xpPct}
              color="linear-gradient(90deg, #8a7038, #e4c04d)"
            />
            <Meter label="Health" right={`${t.health}%`} pct={t.health} color={t.health > 50 ? "#5fae6b" : t.health > 20 ? "#d0a23c" : "#c25448"} />
            <Meter label="Energy" right={`${n(t.energy)} / ${n(t.maxEnergy)}`} pct={t.maxEnergy > 0 ? (t.energy / t.maxEnergy) * 100 : 0} color="#5c8fc2" />

            <Grid>
              <Stat label="City" value={t.city} />
              <Stat label="Crew" value={t.crew ? `${t.crew}${t.crewRole === "council" ? " (council)" : ""}` : "None"} />
              <Stat label="Kills" value={n(t.kills)} />
              <Stat label="Last seen" value={t.presence === "offline" ? ago(t.lastActive) : presenceText} />
              <Stat label="Gun" value={t.gun} />
              <Stat label="Protection" value={t.protection} />
            </Grid>

            {t.dead && (
              <div style={{ color: "#f09a8c", fontSize: 12 }}>
                Dead{t.diedAt ? ` since ${when(t.diedAt)}` : ""}{t.killedBy ? `, killed by ${t.killedBy}` : ""}.
              </div>
            )}
            {t.jailed && (
              <div style={{ color: "#8ec9e8", fontSize: 12 }}>
                In jail{t.jailUntil ? ` until ${when(t.jailUntil)}` : ""}{t.jailReason ? ` (${t.jailReason})` : ""}.
              </div>
            )}
            {t.banned && (
              <div style={{ color: "#f09a8c", fontSize: 12 }}>
                Banned ({t.banCategory || "Other"}, {t.banUntil ? `until ${when(t.banUntil)}` : "permanent"})
                {t.bannedBy ? ` by ${t.bannedBy}` : ""}{t.banReason ? `: ${t.banReason}` : ""}
              </div>
            )}
          </div>

          <Section title="Wealth" open={Boolean(open.wealth)} onToggle={() => toggle("wealth")}>
            <Grid>
              <Stat label="Cash" value={`£${n(t.money)}`} />
              <Stat label="Bank" value={`£${n(t.bank)}`} />
              <Stat label="Together" value={`£${n(t.money + t.bank)}`} />
              <Stat label="Gold" value={n(t.gold)} />
              <Stat label="Bullets" value={n(t.bullets)} />
              <Stat label="Cars" value={n(t.cars.length)} />
              <Stat label="Casinos" value={n(t.casinos.length)} />
              <Stat label="Bullet factories" value={n(t.factories.length)} />
            </Grid>
          </Section>

          <Section title="Record and training" open={Boolean(open.record)} onToggle={() => toggle("record")}>
            <Grid>
              <Stat label="Strength" value={`level ${t.training.strength}`} />
              <Stat label="Stamina" value={`level ${t.training.stamina}`} />
              <Stat label="Agility" value={`level ${t.training.agility}`} />
              <Stat label="Garage slots" value={n(t.record.garageSlots)} />
              <Stat label="Thefts won / lost" value={`${n(t.record.theftWins)} / ${n(t.record.theftFails)}`} />
              <Stat label="Busts won / lost" value={`${n(t.record.bustWins)} / ${n(t.record.bustFails)}`} />
              <Stat label="Organised crimes" value={`${n(t.record.ocsDone)} done, ${n(t.record.ocsLed)} led`} />
              <Stat label="Organised crime earned" value={`£${n(t.record.ocEarned)}`} />
              <Stat label="Booze bought / sold" value={`${n(t.record.boozeBought)} / ${n(t.record.boozeSold)} crates`} />
              <Stat label="Profile views" value={n(t.record.profileViews)} />
              <Stat label="Border heat" value={n(t.borderHeat)} />
              <Stat label="Protection until" value={t.shieldUntil ? when(t.shieldUntil) : "None"} />
            </Grid>
          </Section>
                    <Section title="Account" open={Boolean(open.account)} onToggle={() => toggle("account")}>
            <Grid>
              <Stat label="E-mail" value={t.email.endsWith("@removed.invalid") ? "Removed" : t.email} />
              <Stat label="Verified" value={t.email.endsWith("@removed.invalid") ? "No" : t.emailVerified ? "Yes" : "No"} />
              <Stat label="Account made" value={when(t.accountCreated)} />
              <Stat label="This life began" value={when(t.joined)} />
              {full && <Stat label="Sign-up IP" value={t.signupIp || "Unknown"} />}
              {full && <Stat label="Latest IP" value={t.lastIp || "Unknown"} />}
              <Stat label="Role" value={ROLE_NAMES[roleKey] ?? "Ordinary player"} />
            </Grid>
            {full && t.sameIp.length > 0 && (
              <div>
                <div style={{ fontSize: 10, color: "#b8944a", textTransform: "uppercase", letterSpacing: 0.8 }}>Same address as</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 2 }}>
                  {t.sameIp.map((o) => (
                    <button
                      key={o.username}
                      type="button"
                      title={o.ip}
                      onClick={() => {
                        setQuery(o.username);
                                                find(o.username);
                      }}
                      style={{ ...pill(o.first ? "#7fe08f" : "#f09a8c"), fontSize: 11, padding: "1px 9px", cursor: "pointer", background: "transparent" }}
                    >
                      {o.username}
                      {o.first ? " (there first)" : ""}
                    </button>
                  ))}
                </div>
                <div style={{ ...sub, marginTop: 2 }}>Green: that account was on the shared address before {t.username}.</div>
              </div>
            )}
            {full && t.sameDevice.length > 0 && (
              <div>
                <div style={{ fontSize: 10, color: "#b8944a", textTransform: "uppercase", letterSpacing: 0.8 }}>Same device as</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 2 }}>
                  {t.sameDevice.map((o) => (
                    <button
                      key={o.username}
                      type="button"
                      title={o.label}
                      onClick={() => {
                        setQuery(o.username);
                        find(o.username);
                      }}
                      style={{ ...pill(o.first ? "#7fe08f" : "#f09a8c"), fontSize: 11, padding: "1px 9px", cursor: "pointer", background: "transparent" }}
                    >
                      {o.username}
                      {o.first ? " (there first)" : ""}
                    </button>
                  ))}
                </div>
                <div style={{ ...sub, marginTop: 2 }}>The same phone or computer, even on a different address. Much stronger than a shared IP.</div>
              </div>
            )}
            {full && (t.maybeSame ?? []).length > 0 && (
              <div>
                <div style={{ fontSize: 10, color: "#b8944a", textTransform: "uppercase", letterSpacing: 0.8 }}>Possible same device</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 2 }}>
                  {t.maybeSame.map((o) => (
                    <button
                      key={o.username}
                      type="button"
                      title={o.label}
                      onClick={() => {
                        setQuery(o.username);
                        find(o.username);
                      }}
                      style={{ ...pill(o.first ? "#7fe08f" : "#e8c26a"), fontSize: 11, padding: "1px 9px", cursor: "pointer", background: "transparent" }}
                    >
                      {o.username}
                      {o.first ? " (there first)" : ""}
                    </button>
                  ))}
                </div>
                <div style={{ ...sub, marginTop: 2 }}>
                  Same browser fingerprint. Catches cleared cookies and private tabs, but two identical phones can match too. Check it against the IPs.
                </div>
              </div>
            )}
            {full && (
              <div>
                <div style={{ fontSize: 10, color: "#b8944a", textTransform: "uppercase", letterSpacing: 0.8 }}>Devices</div>
                {(t.devices ?? []).length === 0 ? (
                  <div style={sub}>None recorded yet. Devices are logged from the next time they play.</div>
                ) : (
                  t.devices.map((d, i) => (
                    <div key={i} style={{ border: "1px solid #3d4a41", background: "#151d19", padding: "5px 8px", marginTop: 4 }}>
                      <div style={{ fontSize: 13, color: "#f7efdb" }}>{d.label}</div>
                      <div style={sub}>
                        First seen {when(d.first)} · Last seen {when(d.last)}
                      </div>
                      {d.sharedWith.length > 0 && (
                        <div style={{ ...sub, color: "#f09a8c" }}>Also used by: {d.sharedWith.join(", ")}</div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
          </Section>

          <Section title="Rank, XP and status" open={Boolean(open.status)} onToggle={() => toggle("status")}>
            {full && (
              <>
                <div style={{ display: "flex", gap: 6 }}>
                  <select value={xpMode} onChange={(e) => setXpMode(e.target.value)} style={{ ...field, flex: 1, minWidth: 0 }}>
                    <option value="add">Add XP (minus takes)</option>
                    <option value="set">Set XP to</option>
                  </select>
                  <input
                    value={xpAmount}
                    inputMode="numeric"
                    placeholder="XP"
                    onChange={(e) => setXpAmount(e.target.value.replace(/[^\d-]/g, ""))}
                    style={{ ...field, flex: 1, minWidth: 0 }}
                  />
                  <button
                    type="button"
                    className="button"
                    disabled={busy || !xpAmount || xpAmount === "-"}
                    onClick={() => act({ action: "addxp", mode: xpMode, amount: Number(xpAmount) }, () => setXpAmount(""))}
                    style={{ ...btn, flexShrink: 0 }}
                  >
                    Apply
                  </button>
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <input value={level} placeholder="Rank level (1-13)" onChange={(e) => setLevel(e.target.value.replace(/\D/g, ""))} style={{ ...field, flex: 1, minWidth: 0 }} />
                                    <button type="button" className="button" disabled={busy || !level} onClick={() => act({ action: "setrank", level: Number(level) }, () => setLevel(""))} style={{ ...btn, flexShrink: 0 }}>
                    Set rank
                  </button>
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <select value={gymStat} onChange={(e) => setGymStat(e.target.value)} style={{ ...field, flex: 1, minWidth: 0 }}>
                    <option value="strength">Strength</option>
                    <option value="stamina">Stamina</option>
                    <option value="agility">Agility</option>
                    <option value="all">All three</option>
                  </select>
                  <input
                    value={gymLevel}
                    inputMode="numeric"
                    placeholder="Gym level (0-30)"
                    onChange={(e) => setGymLevel(e.target.value.replace(/\D/g, ""))}
                    style={{ ...field, flex: 1, minWidth: 0 }}
                  />
                  <button
                    type="button"
                    className="button"
                    disabled={busy || !gymLevel}
                    onClick={() => act({ action: "setgym", stat: gymStat, level: Number(gymLevel) }, () => setGymLevel(""))}
                    style={{ ...btn, flexShrink: 0 }}
                  >
                    Set gym
                  </button>
                </div>
              </>
            )}
            <div style={{ display: "flex", gap: 6 }}>
              <button type="button" className="button secondary" disabled={busy} onClick={() => act({ action: "revive" })} style={{ ...btn, flex: 1 }}>
                Revive / heal
              </button>
              <button type="button" className="button secondary" disabled={busy || !t.jailed} onClick={() => act({ action: "release" })} style={{ ...btn, flex: 1 }}>
                Release from jail
              </button>
            </div>
            {full && (
              <>
                <div style={{ display: "flex", gap: 6 }}>
                  <button type="button" className="button secondary" disabled={busy} onClick={() => act({ action: "refillenergy" })} style={{ ...btn, flex: 1 }}>
                    Fill energy
                  </button>
                  <button type="button" className="button secondary" disabled={busy || !t.shieldUntil} onClick={() => act({ action: "removeshield" })} style={{ ...btn, flex: 1 }}>
                    Remove protection
                  </button>
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <button type="button" className="button secondary" disabled={busy || t.borderHeat <= 0} onClick={() => act({ action: "clearheat" })} style={{ ...btn, flex: 1 }}>
                    Clear border heat
                  </button>
                  <button type="button" className="button secondary" disabled={busy} onClick={() => act({ action: "resetoc" })} style={{ ...btn, flex: 1 }}>
                    Reset organised crime timer
                  </button>
                </div>
              </>
            )}
          </Section>

          {full && (
            <Section title="Name, crew and removal" open={Boolean(open.manage)} onToggle={() => toggle("manage")}>
              <div style={{ display: "flex", gap: 6 }}>
                <input
                  value={newName}
                  maxLength={18}
                  placeholder="New name"
                  autoCapitalize="none"
                  autoCorrect="off"
                  onChange={(e) => setNewName(e.target.value.replace(/[^a-zA-Z0-9_]/g, ""))}
                  style={{ ...field, flex: 1, minWidth: 0 }}
                />
                <button
                  type="button"
                  className="button"
                  disabled={busy || newName.length < 3}
                  onClick={() => act({ action: "renameplayer", newName }, () => setNewName(""))}
                  style={{ ...btn, flexShrink: 0 }}
                >
                  Rename
                </button>
              </div>
              <div style={sub}>Old messages and history keep the old name.</div>
              <button
                type="button"
                className="button secondary"
                disabled={busy || !t.crew || t.crewLeader}
                onClick={() => {
                  if (window.confirm(`Remove ${t.username} from ${t.crew}?`)) act({ action: "crewremove" });
                }}
                style={btn}
              >
                {t.crewLeader ? "Leads their crew (use Crews to disband)" : t.crew ? `Remove from ${t.crew}` : "Not in a crew"}
              </button>
              <div style={{ display: "flex", gap: 6 }}>
                <input
                  value={deleteWord}
                  placeholder={`Type ${t.username} to remove them`}
                  autoCapitalize="none"
                  autoCorrect="off"
                  onChange={(e) => setDeleteWord(e.target.value)}
                  style={{ ...field, flex: 1, minWidth: 0 }}
                />
                <button
                  type="button"
                  className="button"
                  disabled={busy || deleteWord.trim().toLowerCase() !== t.username.toLowerCase()}
                  onClick={() => act({ action: "deleteplayer", confirm: deleteWord }, () => setDeleteWord(""))}
                  style={{ ...btn, flexShrink: 0, background: "#7a2f2a", borderColor: "#b13f38" }}
                >
                  Remove
                </button>
              </div>
              <div style={sub}>Removing deletes the whole account for good: character, cars, everything. It cannot be undone.</div>
            </Section>
          )}

          <Section title="E-mail" open={Boolean(open.email)} onToggle={() => toggle("email")}>
                        <button
              type="button"
              className="button secondary"
              disabled={busy || t.isAdmin || t.email.endsWith("@removed.invalid")}
              onClick={() => {
                if (window.confirm(`Remove the e-mail address from ${t.username}? They will have to add a new one.`)) act({ action: "removeemail" });
              }}
              style={btn}
            >
              Remove e-mail from {t.username}
            </button>
            {!t.emailVerified && !t.email.endsWith("@removed.invalid") && (
              <button
                                type="button"
                className="button secondary"
                disabled={busy}
                onClick={() => {
                  if (window.confirm(`Mark the e-mail address of ${t.username} as verified?`)) act({ action: "verifyemail" });
                }}
                style={{ ...btn, marginTop: 6 }}
              >
                Verify e-mail for {t.username}
              </button>
            )}
          </Section>

          <Section title="Ban" open={Boolean(open.ban)} onToggle={() => toggle("ban")}>
            {t.banned ? (
              <button type="button" className="button" disabled={busy} onClick={() => act({ action: "unban" })} style={btn}>
                Unban {t.username}
              </button>
            ) : (
              <>
                <select value={banCategory} onChange={(e) => setBanCategory(e.target.value)} style={field}>
                  {["Advertising", "Multi-accounting", "Harassment or abuse", "Cheating or bug abuse", "Scamming", "Inappropriate content", "Other"].map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <select value={banDays} onChange={(e) => setBanDays(e.target.value)} style={field}>
                  {[1, 2, 3, 7, 14, 30].map((d) => (
                    <option key={d} value={String(d)}>{d} day{d === 1 ? "" : "s"} (temporary)</option>
                  ))}
                  <option value="0">Permanent (they can appeal)</option>
                </select>
                <input value={reason} maxLength={200} placeholder="Additional information (they will see it)" onChange={(e) => setReason(e.target.value)} style={field} />
                <button
                  type="button"
                  className="button secondary"
                  disabled={busy || t.isAdmin}
                  onClick={() => act({ action: "ban", reason, category: banCategory, days: Number(banDays) }, () => setReason(""))}
                  style={btn}
                >
                  Ban {t.username}
                </button>
              </>
            )}
          </Section>

          {full && (
            <>
              <Section title="Staff role" open={Boolean(open.role)} onToggle={() => toggle("role")}>
                <div style={{ fontSize: 12 }}>
                  Current role: <strong>{ROLE_NAMES[roleKey] ?? "Ordinary player"}</strong>
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <select value={staffPick} onChange={(e) => setStaffPick(e.target.value)} style={{ ...field, flex: 1, minWidth: 0 }}>
                    <option value="none">Ordinary player</option>
                    <option value="helper">Helper (answers tickets)</option>
                    <option value="moderator">Moderator (tickets, bans, reports)</option>
                    <option value="admin">Admin (everything except gold)</option>
                    <option value="headadmin">Head administrator (everything, and gold)</option>
                  </select>
                  <button type="button" className="button" disabled={busy} onClick={() => act({ action: "setstaff", role: staffPick })} style={{ ...btn, flexShrink: 0 }}>
                    Set
                  </button>
                </div>
              </Section>

              <Section title="Give" open={Boolean(open.give)} onToggle={() => toggle("give")}>
                <select value={giveKey} onChange={(e) => setGiveKey(e.target.value)} style={field}>
                  <option value="">Pick something to give…</option>
                  <optgroup label="Money and supplies">
                    <option value="stat:money">Cash</option>
                    <option value="stat:bank">Bank</option>
                    {t.viewerHeadAdmin && <option value="stat:gold">Gold</option>}
                    <option value="stat:bullets">Bullets</option>
                  </optgroup>
                  {lists && (
                    <optgroup label="Cars">
                      {lists.cars.map((c) => (
                        <option key={c.key} value={`car:${c.key}`}>
                          {c.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {lists && (
                    <optgroup label="Casinos">
                      {lists.casinos
                        .filter((c) => !c.label.startsWith("War"))
                        .map((c) => (
                          <option key={c.id} value={`casino:${c.id}`}>
                            {c.label}
                            {c.owner ? ` (now ${c.owner})` : ""}
                          </option>
                        ))}
                    </optgroup>
                  )}
                  {lists && (
                    <optgroup label="Bullet factories">
                      {lists.factories.map((f) => (
                        <option key={f.id} value={`factory:${f.id}`}>
                          {f.label}
                          {f.owner ? ` (now ${f.owner})` : ""}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
                {giveKind === "stat" && (
                  <input
                    value={giveAmount}
                    inputMode="numeric"
                    placeholder="Amount"
                    onChange={(e) => setGiveAmount(e.target.value.replace(/[^\d-]/g, ""))}
                                        style={field}
                  />
                )}
                {giveKind === "car" && lists && (
                  <select value={giveCity} onChange={(e) => setGiveCity(e.target.value)} style={field}>
                    {lists.cities.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                )}
                <button type="button" className="button" disabled={busy || !giveReady} onClick={give} style={btn}>
                  Give {t.username}
                </button>
              </Section>

              <Section title="Set or take away" open={Boolean(open.adjust)} onToggle={() => toggle("adjust")}>
                <div style={{ display: "flex", gap: 6 }}>
                  <select value={field1} onChange={(e) => setField1(e.target.value)} style={{ ...field, flex: 1 }}>
                    <option value="money">Cash</option>
                    <option value="bank">Bank</option>
                    {t.viewerHeadAdmin && <option value="gold">Gold</option>}
                    <option value="bullets">Bullets</option>
                  </select>
                  <select value={mode} onChange={(e) => setMode(e.target.value)} style={{ ...field, flex: 1 }}>
                    <option value="add">Add / take (use minus)</option>
                    <option value="set">Set to</option>
                  </select>
                </div>
                <input value={amount} placeholder="Amount" onChange={(e) => setAmount(e.target.value.replace(/[^\d-]/g, ""))} style={field} />
                <button
                  type="button"
                  className="button"
                  disabled={busy || !amount || amount === "-"}
                  onClick={() => act({ action: "adjust", field: field1, mode, amount: Number(amount) }, () => setAmount(""))}
                  style={btn}
                >
                  Apply
                </button>
              </Section>

              <Section title={`Cars (${t.cars.length})`} open={Boolean(open.cars)} onToggle={() => toggle("cars")}>
                {t.cars.length === 0 && <div style={sub}>No cars.</div>}
                {t.cars.map((c) => (
                  <div key={c.id} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      {c.name} <span style={sub}>[{c.plate}] · {c.city}{c.held ? " · held by escrow" : ""}</span>
                    </div>
                    <button type="button" className="button secondary" disabled={busy} onClick={() => act({ action: "removecar", carId: c.id })} style={{ padding: "4px 10px", fontSize: 11, flexShrink: 0 }}>
                      Take
                    </button>
                  </div>
                ))}
                {lists && (
                  <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
                    <select value={carKey} onChange={(e) => setCarKey(e.target.value)} style={{ ...field, flex: 2, minWidth: 0 }}>
                      <option value="">Give a car…</option>
                      {lists.cars.map((c) => (
                        <option key={c.key} value={c.key}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <select value={carCity} onChange={(e) => setCarCity(e.target.value)} style={{ ...field, flex: 1, minWidth: 0 }}>
                      {lists.cities.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <button type="button" className="button" disabled={busy || !carKey} onClick={() => act({ action: "givecar", model: carKey, city: carCity }, () => setCarKey(""))} style={{ ...btn, flexShrink: 0 }}>
                      Give
                    </button>
                  </div>
                )}
              </Section>

              <Section title={`Casinos and factories (${t.casinos.length + t.factories.length})`} open={Boolean(open.props)} onToggle={() => toggle("props")}>
                {t.casinos.length + t.factories.length === 0 && <div style={sub}>Owns none.</div>}
                {t.casinos.map((c) => (
                  <div key={c.id} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <div style={{ flex: 1 }}>
                      {c.game} in {c.city}
                    </div>
                    <button type="button" className="button secondary" disabled={busy} onClick={() => act({ action: "removeproperty", kind: "casino", propertyId: c.id })} style={{ padding: "4px 10px", fontSize: 11 }}>
                      Take
                    </button>
                  </div>
                ))}
                {t.factories.map((f) => (
                  <div key={f.id} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <div style={{ flex: 1 }}>Bullet factory in {f.city}</div>
                    <button type="button" className="button secondary" disabled={busy} onClick={() => act({ action: "removeproperty", kind: "factory", propertyId: f.id })} style={{ padding: "4px 10px", fontSize: 11 }}>
                      Take
                    </button>
                  </div>
                ))}
                {lists && (
                  <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
                    <select value={propKey} onChange={(e) => setPropKey(e.target.value)} style={{ ...field, flex: 1, minWidth: 0 }}>
                      <option value="">Give one…</option>
                      {propChoices.map((p) => (
                        <option key={`${p.kind}:${p.id}`} value={`${p.kind}:${p.id}`}>
                          {p.label}
                          {p.owner ? ` (now ${p.owner})` : ""}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="button"
                      disabled={busy || !propKey}
                      onClick={() => {
                        const [kind, id] = propKey.split(":");
                        act({ action: "giveproperty", kind, propertyId: id }, () => setPropKey(""));
                      }}
                      style={{ ...btn, flexShrink: 0 }}
                                          >
                      Give
                    </button>
                  </div>
                )}
              </Section>
            </>
          )}
          
          <Section title="Letters between players" open={Boolean(open.letters)} onToggle={() => toggle("letters")}>
          <StaffLetters username={t.username} />
          </Section>
          <Section title="Send a letter" open={Boolean(open.letter)} onToggle={() => toggle("letter")}>
            <input value={subject} maxLength={100} placeholder="Subject" onChange={(e) => setSubject(e.target.value)} style={field} />
            <textarea value={text} rows={4} maxLength={5000} placeholder="Message" onChange={(e) => setText(e.target.value)} style={{ ...field, resize: "vertical" }} />
            <button
              type="button"
              className="button"
              disabled={busy || !subject.trim() || !text.trim()}
              onClick={() => act({ action: "letter", subject, text }, () => { setSubject(""); setText(""); })}
              style={btn}
            >
              Send
            </button>
          </Section>
        </>
      )}

      {full && lists && lists.cars.length > 0 && (
        <>
          <div style={{ ...bar, fontSize: 13, padding: "4px 8px", marginTop: 12, borderColor: "#b13f38", background: "linear-gradient(180deg, #7a2f2a, #43191a)" }}>
            Wipe all money
          </div>
          <div style={{ ...box, borderColor: "#b13f38" }}>
            <div style={sub}>
              Takes every player&apos;s cash and bank to £0, every crew bank to £0. Every casino and bullet factory is dropped, so nobody owns them and they go back on the market. It also clears
              hands in play, open bounties, cash held in trades and uncollected racket takings. Gold and cars stay.
              This cannot be undone.
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <input
                value={wipeWord}
                placeholder="Type WIPE"
                autoCapitalize="characters"
                autoCorrect="off"
                onChange={(e) => setWipeWord(e.target.value)}
                style={{ ...field, flex: 1, minWidth: 0 }}
              />
              <button
                type="button"
                className="button"
                disabled={busy || wipeWord !== "WIPE"}
                onClick={wipeMoney}
                style={{ ...btn, flexShrink: 0, background: "#7a2f2a", borderColor: "#b13f38" }}
              >
                Wipe
              </button>
            </div>
          </div>
        </>
      )}

      {full && lists?.headAdmin && (
        <>
          <div style={{ ...bar, fontSize: 13, padding: "4px 8px", marginTop: 12, borderColor: "#b13f38", background: "linear-gradient(180deg, #7a2f2a, #43191a)" }}>
            Chaos mode {chaosIsOn === null ? "" : chaosIsOn ? "(ON)" : "(off)"}
          </div>
          <div style={{ ...box, borderColor: "#b13f38" }}>
            <div style={sub}>
              Starting chaos mode takes nothing from anyone. Every player who is alive keeps everything on their account, and is boosted: anyone below Gangster goes up to Gangster, cash is topped up to £1,000,000,000 and bullets to 1,000,000 (anyone with more keeps theirs), and the best gun and best protection are added if they do not have them (and worn if nothing was worn). Experience and cash earned are 5 times bigger, crime, auto theft and detective waits are much shorter, and nobody gets a new-player shield. New sign-ups and anyone who is shot and starts again get the full start: £1,000,000,000, 1,000,000 bullets, the best gun and best protection, and Gangster rank. Every player sees a red CHAOS MODE screen for 10 seconds. Ending it just puts the rules back.
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <input
                value={chaosWord}
                placeholder="Type START CHAOS"
                autoCapitalize="characters"
                autoCorrect="off"
                onChange={(e) => setChaosWord(e.target.value)}
                style={{ ...field, flex: 1, minWidth: 0 }}
              />
              <button
                type="button"
                className="button"
                disabled={busy || chaosWord !== "START CHAOS"}
                onClick={() => chaosCall("chaosstart")}
                style={{ ...btn, flexShrink: 0, background: "#7a2f2a", borderColor: "#b13f38" }}
              >
                Start
              </button>
            </div>
            <button type="button" className="button" disabled={busy || chaosIsOn === false} onClick={() => chaosCall("chaosend")} style={{ ...btn, marginTop: 6 }}>
              End chaos mode
            </button>
          </div>
          <div style={{ ...bar, fontSize: 13, padding: "4px 8px", marginTop: 12, borderColor: "#b13f38", background: "linear-gradient(180deg, #7a2f2a, #43191a)" }}>
            Reset the whole game
          </div>
          <div style={{ ...box, borderColor: "#b13f38" }}>
            <div style={sub}>
              Every player goes back to Scum with £0 cash and bank, no bullets, guns, protection, cars or garage space, no booze or smokes, no gym stats,
              no experience and no crime practice, so every crime unlock starts again. Every City Don and the Nation Don are removed. Every crew is
              disbanded. Every casino and bullet factory goes back to the house. Rackets, stocks, trades, auctions, market listings, bounties, hunts,
              organised crimes, bets, lottery tickets, ornaments and all lifetime stats are cleared. Everyone is put in London, out of jail, alive, with a fresh
              7-day new-player shield. The game statistics go back to 0 at once. Game admins and the head administrator are not touched: they keep their rank,
              money, gold, cars, guns, crew and everything else. Accounts, names, profiles, letters, forums, chat, friends and the Graveyard stay. This cannot be undone.
            </div>
            <label style={{ ...sub, display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
              <input type="checkbox" checked={resetGold} onChange={(e) => setResetGold(e.target.checked)} />
              Wipe gold too
            </label>
            <div style={{ display: "flex", gap: 6 }}>
              <input
                value={resetWord}
                placeholder="Type RESET EVERYTHING"
                autoCapitalize="characters"
                autoCorrect="off"
                onChange={(e) => setResetWord(e.target.value)}
                style={{ ...field, flex: 1, minWidth: 0 }}
              />
              <button
                type="button"
                className="button"
                disabled={busy || resetWord !== "RESET EVERYTHING"}
                onClick={wipeAll}
                style={{ ...btn, flexShrink: 0, background: "#7a2f2a", borderColor: "#b13f38" }}
              >
                Reset
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
