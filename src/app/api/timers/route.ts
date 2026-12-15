import { NextResponse } from "next/server";
import { factorAt, halfWindow, ocShaveMs } from "@/lib/brothel-server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { CRIMES, crimeCooldownSeconds } from "@/lib/game";
import { THEFT_COOLDOWNS, THEFT_LEVELS } from "@/lib/era";
import { ocWaitLeft } from "@/lib/oc";
import { jailRemaining } from "@/lib/jail";
import { MAJOR_CRIMES, MAJOR_TABS, majorCooldownSeconds } from "@/lib/major-crimes";
import { SUPPLIES, crimesClearedAt, supplyWaitLeft } from "@/lib/supplies";
import { DRINKS, TIP_KEY, TIP_WAIT_MIN, barWaitLeft } from "@/lib/speakeasy";
import { HOSTESSES } from "@/lib/brothel";
import { INTEREST_MS } from "@/lib/interest";
import { BORDER_HEAT_STEP, BORDER_HEAT_STEP_MINUTES, borderHeatNow } from "@/lib/borderheat";
import { MAX_MENU_TIMERS, TIMER_KEY_RE, menuTimersOf, type TimerRow } from "@/lib/timers";
import { MISSIONS } from "@/lib/missions";

// Names for the found items that share a wait.
const ITEM_NAMES: Record<string, string> = {
  smoke: "Cigarettes",
  coffee: "Coffee",
  beer: "Beer",
  joint: "Joint"
};

// Everything you wait on: the next mission, crimes, major crimes, auto theft, organised crime, travel, jail, border heat,
// found items, Speakeasy drinks, the Brothel's hostesses and bank interest.
// Every timer is listed, with 0 seconds when it is ready. "show" is the player's pick for the menu.
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const player = await prisma.player.findUnique({
    where: { userId },
    select: {
      id: true,
      rankLevel: true,
      ocResetAt: true,
      jailUntil: true,
      theftTimes: true,
      travelArrivesAt: true,
      driveArrivesAt: true,
      suppliesUsedAt: true,
      borderHeat: true,
      borderHeatAt: true,
      bank: true,
      bankSince: true,
      menuTimers: true
    }
  });
  if (!player) return NextResponse.json({ error: "Player not found." }, { status: 404 });

  const now = Date.now();
  const window = await halfWindow(prisma, player.id);
  const left = (endMs: number) => Math.max(0, Math.ceil((endMs - now) / 1000));
  const rank = player.rankLevel;

  const [last, lastOc, visits, run] = await Promise.all([
    prisma.crimeLog.groupBy({
      by: ["crimeType"],
      where: { playerId: player.id },
      _max: { createdAt: true }
    }),
    prisma.ocRecord.findFirst({
      where: { playerId: player.id },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true }
    }),
    prisma.brothelVisit.findMany({ where: { playerId: player.id }, select: { key: true, readyAt: true } }),
    prisma.missionRun.findUnique({ where: { playerId: player.id }, select: { mission: true, active: true, readyAt: true } })
  ]);
  const byName = new Map(last.map((l) => [l.crimeType, l._max.createdAt]));

  const rows: TimerRow[] = [];
  const add = (key: string, name: string, group: string, seconds: number, page: string | null, ready = "Ready") =>
    rows.push({ key, name, group, seconds: Math.max(0, seconds), ready, page });

  // Missions: the wait before the next one can be taken. "On a job" while one is under way.
  if (!run || run.mission <= MISSIONS.length) {
    const ready = run?.readyAt && !run.active ? left(run.readyAt.getTime()) : 0;
    add("mission", "Next mission", "Missions", ready, "Missions", run?.active ? "On a job" : "Ready");
  }

  const beer = crimesClearedAt(player.suppliesUsedAt);
  // Crimes open at your rank. Dolly's half timers count if they were running when the crime was done.
  for (const c of CRIMES) {
    if (c.minRankLevel > rank) continue;
    const at = byName.get(c.name);
    const s = at && at.getTime() > beer ? left(at.getTime() + crimeCooldownSeconds(c.energyCost) * 1000 * factorAt(window, at.getTime())) : 0;
    add(`crime:${c.id}`, c.name, "Crimes", s, "Crimes");
  }

  // Major crimes, one per tier of the Crimes page.
  for (const m of MAJOR_CRIMES) {
    const tab = MAJOR_TABS[m.tier];
    if (!tab || tab.from > rank) continue;
    const at = byName.get(m.name);
    const s = at ? left(at.getTime() + majorCooldownSeconds(m.tier) * 1000) : 0;
    add(`major:${m.id}`, m.name, "Major Crimes", s, "Crimes");
  }

  // Auto theft levels open at your rank.
  const times =
    player.theftTimes && typeof player.theftTimes === "object" ? (player.theftTimes as Record<string, string>) : {};
  for (const lv of THEFT_LEVELS) {
    if (lv.minRank > rank) continue;
    const secs = THEFT_COOLDOWNS[lv.level] ?? 180;
    const raw = times[String(lv.level)];
    let s = 0;
    if (raw) {
      const t = new Date(raw);
      if (!Number.isNaN(t.getTime())) s = left(t.getTime() + secs * 1000 * factorAt(window, t.getTime()));
    }
    add(`theft:${lv.level}`, lv.name, "Auto Theft", s, "Auto Theft");
  }

  // Organised crime. Clearing the wait (Gold Shop, Vera or an admin) ends the timer too.
  const oc = lastOc
    ? ocWaitLeft(lastOc.createdAt, player.ocResetAt, new Date(now), await ocShaveMs(prisma, player.id, lastOc.createdAt))
    : 0;
  add("oc", "Organised crime", "Organised Crime", oc, "Organised Crime");

  // Travel, jail and border heat.
  add("jail", "Jail", "Travel and Jail", jailRemaining(player.jailUntil, new Date(now)), "Jail", "Free");
  add("train", "Train", "Travel and Jail", player.travelArrivesAt ? left(player.travelArrivesAt.getTime()) : 0, "Travel");
  add("drive", "Drive", "Travel and Jail", player.driveArrivesAt ? left(player.driveArrivesAt.getTime()) : 0, "Travel");
  let heatSecs = 0;
  const heat = borderHeatNow(player.borderHeat, player.borderHeatAt, now);
  if (heat > 0 && player.borderHeatAt) {
    const stepMs = BORDER_HEAT_STEP_MINUTES * 60_000;
    const steps = Math.ceil(heat / BORDER_HEAT_STEP);
    const into = Math.max(0, now - player.borderHeatAt.getTime()) % stepMs;
    heatSecs = Math.ceil(((steps - 1) * stepMs + (stepMs - into)) / 1000);
  }
  add("heat", "Border heat", "Travel and Jail", heatSecs, "Travel", "Clear");

  // Found items that have a wait (items sharing a wait are one timer).
  const seen = new Set<string>();
  for (const s of SUPPLIES) {
    if (s.waitMs <= 0 || seen.has(s.wait)) continue;
    seen.add(s.wait);
    add(`item:${s.wait}`, ITEM_NAMES[s.wait] ?? s.name, "Items", supplyWaitLeft(player.suppliesUsedAt, s, now), null);
  }

  // Speakeasy: the wait before each drink can be had again, and Eddie's tip.
  for (const d of DRINKS) {
    add(`bar:${d.key}`, d.name, "Speakeasy", barWaitLeft(player.suppliesUsedAt, d.key, d.waitMin, now), "Speakeasy");
  }
  add(`bar:${TIP_KEY}`, "Eddie's tip", "Speakeasy", barWaitLeft(player.suppliesUsedAt, TIP_KEY, TIP_WAIT_MIN, now), "Speakeasy");

  // The Brothel: each hostess's rest.
  for (const h of HOSTESSES) {
    const v = visits.find((x) => x.key === h.key);
    add(`brothel:${h.key}`, h.name, "Brothel", v ? left(v.readyAt.getTime()) : 0, "Brothel");
  }

  // Bank interest: paid 24 hours after the balance last changed.
  if (player.bank > 0 && player.bankSince) {
    add("bank", "Bank interest", "Bank", left(player.bankSince.getTime() + INTEREST_MS), "Local Bank", "Due");
  } else {
    add("bank", "Bank interest", "Bank", 0, "Local Bank", "Nothing banked");
  }

  return NextResponse.json({ timers: rows, show: menuTimersOf(player.menuTimers) });
}

// Save which timers show on the menu.
export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  if (!Array.isArray(body?.show)) return NextResponse.json({ error: "Nothing to save." }, { status: 400 });

  const show: string[] = [];
  for (const v of body.show) {
    if (typeof v === "string" && TIMER_KEY_RE.test(v) && !show.includes(v)) show.push(v);
    if (show.length >= MAX_MENU_TIMERS) break;
  }

  const done = await prisma.player.updateMany({ where: { userId }, data: { menuTimers: show } });
  if (done.count !== 1) return NextResponse.json({ error: "Player not found." }, { status: 404 });
  return NextResponse.json({ ok: true, show });
}
