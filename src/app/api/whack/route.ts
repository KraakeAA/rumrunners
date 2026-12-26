import { isHiddenStaff } from "@/lib/staff";
import { sharesConnection, SAME_CONNECTION_MESSAGE } from "@/lib/sameconn";
import { userTag } from "@/lib/mailtext";
import { lockPlayerId } from "@/lib/lock";
import { cancelLedOc } from "@/lib/oc";
import { isAdminUser, strengthFor } from "@/lib/admin-bypass";
import { dropCasinosOf, sendWitnessStatements } from "@/lib/death";
import { crewOnDeath, layerBlock } from "@/lib/crew-layers";
import { levelFromXp } from "@/lib/game";
import { notifyPromotion } from "@/lib/promotion";
import { rankFor } from "@/lib/titles";
import { DETECTIVES_OFF, WHACK_OFF } from "@/lib/testing";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { jailRemaining } from "@/lib/jail";
import { cleanEquipped, equipmentStats } from "@/lib/store";
import {
  DETECTIVES,
  bulletsToKill,
  isShielded,
  regenHealth,
  rollFindMinutes,
  rollLuck,
  settleHunts,
  windowMinutesFor
} from "@/lib/whack";

import { isStoryName } from "@/lib/storynames";
import { inSafeHouse } from "@/lib/safehouse";
import { SAFE_SELECT, wakeUp } from "@/lib/safehouse-server";
import { bossJob, ensureStoryNpcs, fightBoss } from "@/lib/storynpc";
import { QUICKDRAW_MS, hasPerk, perkUntil } from "@/lib/crew-perks";
import { openShootout, settleShootouts, shootoutOf } from "@/lib/shootout";
import { chaosXp, chaosOn, CHAOS_DETECTIVE_FACTOR } from "@/lib/chaos";
import { CREW_SPY, crewReport, settleCrewSpies } from "@/lib/crew-spy";

class Refuse extends Error {}

async function view(playerId: string) {
  const me = await prisma.player.findUnique({ where: { id: playerId } });
  if (!me) return null;

  await settleHunts(playerId);
  await settleCrewSpies(playerId);

  const hunts = await prisma.hunt.findMany({
    where: { hunterId: playerId },
    orderBy: { createdAt: "desc" },
    take: 15
  });

  const statements = await prisma.statement.findMany({
    where: { ownerId: playerId },
    orderBy: { createdAt: "desc" },
    take: 50
  });

  const now = new Date();
  const stats = equipmentStats(cleanEquipped(me.equipped), strengthFor((await isAdminUser(me.userId)) || (await chaosOn()), me.strengthPts));

  // For a man who has been found: the bullets it would take to kill him as he is right now.
  const huntRows = [];
  for (const h of hunts) {
    let bulletsNeeded: number | null = null;
    let targetCity: string | null = null;
    let targetGender: string | null = null;
    if (h.status === "found") {
      const t = await prisma.player.findUnique({ where: { id: h.targetId } });
      if (t && t.health > 0) {
        targetCity = t.currentCity;
        targetGender = t.gender;
        const key = cleanEquipped(t.equipped).protection;
        const row = key
          ? await prisma.inventoryItem.findUnique({ where: { playerId_itemType: { playerId: t.id, itemType: key } } })
          : null;
        const level = equipmentStats(cleanEquipped(t.equipped)).protection;
        const armourNow = row && row.condition > 0 ? level : 0;
        const healedNow = regenHealth(t.health, t.healthAt, now.getTime());
        bulletsNeeded = bulletsToKill(me.rankLevel, t.rankLevel, stats.firepower, armourNow, healedNow.health);
      }
    }
    huntRows.push({ ...h, bulletsNeeded, targetCity, targetGender });
  }

  // Crew Investigators: waiting for the report, or reported with the report still open (worked out fresh each time).
  const spyRows = await prisma.crewSpy.findMany({
    where: { hunterId: playerId, OR: [{ status: "searching" }, { status: "reported", windowEndsAt: { gt: now } }] },
    orderBy: { createdAt: "desc" },
    take: 10
  });
  const crewSpies = [];
  for (const s of spyRows) {
    const report = s.status === "reported" ? await crewReport(prisma, s.crewId, now) : null;
    crewSpies.push({
      id: s.id,
      crewName: s.crewName,
      status: s.status,
      reportAt: s.reportAt.toISOString(),
      windowEndsAt: s.windowEndsAt ? s.windowEndsAt.toISOString() : null,
      report
    });
  }

  // A mission boss to take down, shot straight from this page (see src/lib/storynpc.ts).
  const job = await bossJob(prisma, playerId);
  const healed = regenHealth(me.health, me.healthAt, now.getTime());
  const mission = job
    ? {
        username: job.username,
        mission: job.m.n,
        title: job.m.title,
        city: job.o.city,
        here: me.currentCity === job.o.city,
        hp: job.hp,
        maxHp: job.o.hp,
        bullets: job.o.bullets,
        health: healed.health,
        protection: stats.protection
      }
    : null;

  return {
    mission,
    money: me.money,
    city: me.currentCity,
    firepower: stats.firepower,
    shielded: isShielded(me, now),
    shieldUntil: me.shieldUntil ? me.shieldUntil.toISOString() : null,
    bullets: me.bullets,
    detectives: DETECTIVES,
    crewSpy: CREW_SPY,
    crewSpies,
    statements: statements.map((x) => ({
      id: x.id,
      victimName: x.victimName,
      city: x.city,
      createdAt: x.createdAt.toISOString(),
      inEscrow: x.escrowId !== null,
      opened: x.opened,
      // Who did it is only ever sent once the statement has been opened.
      killerName: x.opened ? x.killerName : null
    })),
    hunts: huntRows.map((h) => ({
      id: h.id,
      targetName: h.targetName,
      tier: h.tier,
      status: h.status,
      foundAt: h.foundAt.toISOString(),
      foundCity: h.foundCity,
            windowEndsAt: h.windowEndsAt ? h.windowEndsAt.toISOString() : null,
      shots: h.shots,
      targetCity: h.targetCity,
      targetGender: h.targetGender,
      bulletsNeeded: h.bulletsNeeded
    }))
  };
}

export async function GET() {
  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    const me = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
    if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });
    await ensureStoryNpcs();
    await settleShootouts(me.id);
    return NextResponse.json(await view(me.id));
  } catch (error) {
    console.error("Whack load failed:", error);
    return NextResponse.json({ error: "The detectives could not be reached." }, { status: 500 });
  }
}
export async function POST(req: Request) {
  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    // Testing switch: while NEXT_PUBLIC_WHACK_OFF=true nobody can take a shot. Hiring detectives, witness statements and mission shoot-outs still work.
    if (WHACK_OFF && String((await req.clone().json().catch(() => ({}))).action ?? "") === "shoot") {
      return NextResponse.json({ error: "Shooting is closed for testing." }, { status: 400 });
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? "");

    const first = await prisma.player.findUnique({ where: { userId }, select: { id: true, ...SAFE_SELECT } });
    if (!first) return NextResponse.json({ error: "Player not found." }, { status: 404 });
    // Going after someone wakes you up: if you were in the safe house, you leave it.
    if (first.safeEnteredAt && action !== "openStatement") await wakeUp(first.id, first).catch(() => {});
    await settleHunts(first.id);
    // A shootout that has run out plays out now, before anything else is decided.
    await settleShootouts(first.id);
    if (action === "shoot") {
      const h0 = await prisma.hunt.findUnique({ where: { id: String(body.id ?? "") }, select: { targetId: true } });
      if (h0) await settleShootouts(h0.targetId);
    }

    let message = "";

    await prisma.$transaction(async (tx) => {
      await lockPlayerId(tx, first.id);
      const me = await tx.player.findUnique({ where: { id: first.id } });
      if (!me) throw new Refuse("Player not found.");
      if (me.health <= 0) throw new Refuse("You are dead.");
      const now = new Date();

      // Opening a witness statement works from anywhere, even a cell. It can't be undone.
      if (action === "openStatement") {
        const st = await tx.statement.findFirst({ where: { id: String(body.id ?? ""), ownerId: me.id } });
        if (!st) throw new Refuse("No such statement.");
        if (st.escrowId) throw new Refuse("That statement is in an escrow trade.");
        if (!st.opened) await tx.statement.update({ where: { id: st.id }, data: { opened: true } });
        message = `${st.killerName} shot ${st.victimName} in ${st.city}.`;
        return;
      }

      const admin = await isAdminUser(userId, tx);
      if (!admin && jailRemaining(me.jailUntil, now) > 0) throw new Refuse("You can't do that from a prison cell.");

      // Calls off a search that is still under way. The fee is not refunded.
      if (action === "cancel") {
        const hunt = await tx.hunt.findUnique({ where: { id: String(body.id ?? "") } });
        if (!hunt || hunt.hunterId !== me.id) throw new Refuse("No such search.");
        if (hunt.status !== "searching" && hunt.status !== "found") throw new Refuse("That search is already over.");
        await tx.hunt.update({ where: { id: hunt.id }, data: { status: "cancelled" } });
        message = `You called off the search for ${hunt.targetName}. The detective keeps his fee.`;
        return;
      }

      // One round against the mission boss. His account never dies; the damage is kept on your mission.
      if (action === "boss") {
        const job = await bossJob(tx, me.id);
        if (!job) throw new Refuse("You have nobody to take down right now.");
        const r = await fightBoss(tx, me, job, now);
        if (!r.ok) throw new Refuse(r.error);
        message = [...r.log, r.message].join(" ");
        return;
      }

      if (DETECTIVES_OFF && !admin && ["hire", "hireall", "shoot", "spyhire"].includes(action)) throw new Refuse("The detectives are closed for now.");

      // The Crew Investigator: hired by crew name, reports on how the crew's layers stand.
      if (action === "spyhire") {
        const name = String(body.crew ?? "").trim();
        if (!name) throw new Refuse("Enter the name of the crew.");
        const crew = await tx.crew.findFirst({ where: { name: { equals: name, mode: "insensitive" } }, select: { id: true, name: true } });
        if (!crew) throw new Refuse("There is no crew by that name.");
        if (!admin && me.crewId === crew.id) throw new Refuse("That is your own crew. You can look at its layers on the Crew page.");
        const open = await tx.crewSpy.findFirst({
          where: { hunterId: me.id, crewId: crew.id, OR: [{ status: "searching" }, { status: "reported", windowEndsAt: { gt: now } }] },
          select: { id: true }
        });
        if (open) throw new Refuse("You already have an investigator on that crew.");
        const paid = await tx.player.updateMany({ where: { id: me.id, money: { gte: CREW_SPY.price } }, data: { money: { decrement: CREW_SPY.price } } });
        if (paid.count !== 1) throw new Refuse("You can't afford that.");
        const fast = await hasPerk(tx, me.crewId, "detectives", now.getTime());
        const chaos = await chaosOn();
        const mins = (CREW_SPY.minMinutes + Math.random() * (CREW_SPY.maxMinutes - CREW_SPY.minMinutes)) * (fast ? 0.75 : 1) * (chaos ? CHAOS_DETECTIVE_FACTOR : 1);
        await tx.crewSpy.create({
          data: { hunterId: me.id, crewId: crew.id, crewName: crew.name, cost: CREW_SPY.price, reportAt: admin ? now : new Date(now.getTime() + Math.round(mins * 60_000)) }
        });
        message = chaos
          ? `The ${CREW_SPY.name} is watching ${crew.name}. It's chaos: he reports within minutes, and you will get a letter when he does.`
          : `The ${CREW_SPY.name} is watching ${crew.name}. He reports in ${CREW_SPY.minMinutes}-${CREW_SPY.maxMinutes} minutes and you will get a letter. The report then stays open for ${CREW_SPY.windowMinutes} minutes.`;
        return;
      }
      if (action === "spycancel") {
        const s = await tx.crewSpy.findUnique({ where: { id: String(body.id ?? "") } });
        if (!s || s.hunterId !== me.id) throw new Refuse("No such job.");
        if (s.status !== "searching") throw new Refuse("That job is already over.");
        await tx.crewSpy.update({ where: { id: s.id }, data: { status: "cancelled" } });
        message = `You called him off ${s.crewName}. He keeps his fee.`;
        return;
      }

      if (action === "hire" || action === "hireall") {
        const chosen = action === "hireall" ? DETECTIVES : DETECTIVES.filter((d) => d.key === String(body.tier ?? ""));
        if (chosen.length === 0) throw new Refuse("Choose a detective.");

        const name = String(body.target ?? "").trim();
        if (!name) throw new Refuse("Enter the name of the man you want found.");

        const target = await tx.player.findFirst({
          where: { username: { equals: name, mode: "insensitive" } }
        });
        if (!target) throw new Refuse("There is nobody by that name.");
        const targetUser = await tx.user.findUnique({ where: { id: target.userId }, select: { isAdmin: true, staffRole: true } });
        if (isHiddenStaff(targetUser)) throw new Refuse("There is nobody by that name.");
        if (isStoryName(target.username)) throw new Refuse("The detectives won't touch that name. If he's your mission target, he's waiting for you on the Whack page.");
        if (target.id === me.id) throw new Refuse("You can't hire a detective to find yourself.");
        if (!admin && (await sharesConnection(userId, target.userId))) throw new Refuse(SAME_CONNECTION_MESSAGE);
        if (target.health <= 0) throw new Refuse("That man is already dead.");
        if (!admin && isShielded(target, now)) throw new Refuse("That player is new to the city and under protection.");
        if (!admin && me.crewId && target.crewId === me.crewId) throw new Refuse("He is in your own crew. You can't hire a man to find your own. If you want him dead, betray him from the Crew page.");

        // You can have one of each detective on the same man, so all three can work on him at once.
        const open = await tx.hunt.findMany({
          where: { hunterId: me.id, targetId: target.id, status: { in: ["searching", "found"] } },
          select: { tier: true }
        });
                const busy = new Set(open.map((h) => h.tier));
        const toHire = chosen.filter((d) => !busy.has(d.key));
        if (toHire.length === 0) {
          throw new Refuse(chosen.length === 1 ? "You already have that detective on that man." : "You already have all three detectives on that man.");
        }

        const total = toHire.reduce((sum, d) => sum + d.price, 0);
        const paid = await tx.player.updateMany({
          where: { id: me.id, money: { gte: total } },
          data: { money: { decrement: total } }
        });
        if (paid.count !== 1) throw new Refuse(toHire.length === 1 ? "You can't afford that detective." : "You can't afford all of them.");

        // Going after someone ends your own protection.
        if (me.shieldUntil) {
          await tx.player.update({ where: { id: me.id }, data: { shieldUntil: null } });
        }

        // Fast detectives: a crew perk that cuts the search time by a quarter.
        const fastDetectives = await hasPerk(tx, me.crewId, "detectives", now.getTime());
        const chaos = await chaosOn(); // Chaos mode: detectives report in a fraction of the time
        for (const detective of toHire) {
          await tx.hunt.create({
            data: {
              hunterId: me.id,
              targetId: target.id,
              targetName: target.username,
              tier: detective.key,
              cost: detective.price,
              foundAt: admin ? now : new Date(now.getTime() + Math.round(rollFindMinutes(detective) * (fastDetectives ? 0.75 : 1) * (chaos ? CHAOS_DETECTIVE_FACTOR : 1) * 60_000))
            }
          });
        }
        const mins = (m: number) => (m >= 60 ? `${Math.round((m / 60) * 10) / 10} hour${m === 60 ? "" : "s"}` : `${m} minutes`);
        if (toHire.length === 1) {
          const detective = toHire[0];
          const range = detective.minMinutes >= 60
            ? `${Math.round((detective.minMinutes / 60) * 10) / 10}-${Math.round((detective.maxMinutes / 60) * 10) / 10} hours`
            : `${detective.minMinutes}-${detective.maxMinutes} minutes`;
          if (chaos) message = `${detective.name} is on the case. It's chaos: he reports within minutes, and you will get a letter when ${target.username} is found. You then have ${mins(detective.windowMinutes)} to take your one shot.`;
          else message = `${detective.name} is on the case. He reports in ${range}, and you will get a letter when ${target.username} is found. You then have ${mins(detective.windowMinutes)} to take your one shot.`;
        } else {
          message = `${toHire.length} detectives are on the case for ${target.username}. You will get a letter from each one as he reports, and a short window to take your one shot.`;
        }
        return;
      }

      if (action === "shoot") {
        const hunt = await tx.hunt.findUnique({ where: { id: String(body.id ?? "") } });
        if (!hunt || hunt.hunterId !== me.id) throw new Refuse("No such job.");
        if (admin && hunt.status === "searching") {
          const t = await tx.player.findUnique({ where: { id: hunt.targetId }, select: { currentCity: true } });
          await tx.hunt.update({
            where: { id: hunt.id },
            data: { status: "found", foundCity: t?.currentCity ?? me.currentCity, windowEndsAt: new Date(now.getTime() + windowMinutesFor(hunt.tier) * 60_000) }
          });
          hunt.status = "found";
          hunt.foundCity = t?.currentCity ?? me.currentCity;
          hunt.windowEndsAt = new Date(now.getTime() + windowMinutesFor(hunt.tier) * 60_000);
        }
        if (!admin && (hunt.status !== "found" || !hunt.windowEndsAt || hunt.windowEndsAt <= now)) {
          throw new Refuse("The trail has gone cold. You will need to hire again.");
        }

        const stats = equipmentStats(cleanEquipped(me.equipped), strengthFor(admin || (await chaosOn()), me.strengthPts));
        if (!admin && stats.firepower <= 0) throw new Refuse("You need a gun in your hand. Equip one from your Character.");

        // Lock the target so two shooters can't both "kill" him and both collect the bounties.
        await lockPlayerId(tx, hunt.targetId);
        const target = await tx.player.findUnique({ where: { id: hunt.targetId } });
        if (!target || target.health <= 0) {
          // Written outside the transaction so the refusal below does not undo it.
          await prisma.hunt.update({ where: { id: hunt.id }, data: { status: "done" } });
          throw new Refuse("He is already dead.");
        }
        // He may have moved since he was found: you have to be in the city he is in now.
        if (!admin && me.currentCity !== target.currentCity) {
          throw new Refuse(`He is in ${target.currentCity} now. You need to be there to take the shot.`);
        }
        const shotUser = await tx.user.findUnique({ where: { id: target.userId }, select: { isAdmin: true, staffRole: true } });
        if (isHiddenStaff(shotUser)) throw new Refuse("The trail has gone cold.");
        if (!admin && (await sharesConnection(userId, target.userId))) throw new Refuse(SAME_CONNECTION_MESSAGE);
        if (!admin && isShielded(target, now)) throw new Refuse("That player is under protection.");
        if (!admin && me.crewId && target.crewId === me.crewId) throw new Refuse("He is in your own crew. You can't shoot your own. If you want him dead, betray him from the Crew page.");
        // Holed up in a safe house: nobody can get to him in there.
        if (!admin && inSafeHouse(target, now.getTime())) throw new Refuse(`${target.username} is lying low in a safe house. Nobody can get to him in there.`);

        // Layers: if his crew's walls are still standing he can't be shot, and trying kills the shooter instead. This is
        // returned, not thrown, so the death isn't rolled back. (Admins can always shoot.)
        if (!admin) {
          const wall = await layerBlock(tx, target, now);
          if (wall) {
            await tx.player.update({
              where: { id: me.id },
              data: { health: 0, healthAt: null, diedAt: now, killedBy: `${wall.crewName}'s layers` }
            });
            await tx.hunt.update({ where: { id: hunt.id }, data: { status: "failed", shots: { increment: 1 } } });
            await tx.hunt.updateMany({ where: { hunterId: me.id, status: { in: ["searching", "found"] } }, data: { status: "cancelled" } });
            await tx.hunt.updateMany({ where: { targetId: me.id, status: { in: ["searching", "found"] } }, data: { status: "lost" } });
            await cancelLedOc(tx, me.id, me.username);
            await dropCasinosOf(tx, me.id);
            await crewOnDeath(tx, { id: me.id, username: me.username, crewId: me.crewId }, now);
            await tx.message.create({
              data: {
                toId: target.id,
                fromName: "The Evening Standard",
                subject: "A man tried to shoot you and died",
                body: `${userTag(me.username)} found you in ${target.currentCity} and fired at you, but your crew's ${wall.layer === "members" ? "members were" : wall.layer === "enforcers" ? "enforcers were" : "council was"} still standing. The walls of ${wall.crewName} took him instead.`
              }
            });
            message = `${target.username} is behind the walls of ${wall.crewName}, and ${wall.layer === "members" ? "his members" : wall.layer === "enforcers" ? "his enforcers" : "his council"} are still standing. The shot backfired. You are dead.`;
            return;
          }
        }

        // Nobody can be shot at, or shoot, while he is in a shootout (admins too, so they can test it).
        if (await shootoutOf(tx, me.id)) throw new Refuse("You are in a shootout. Finish that first.");
        if (await shootoutOf(tx, target.id)) throw new Refuse(`${target.username} is already in a shootout.`);

        // Let them heal first. The volley is judged against what it takes to kill him as he is now.
        const healed = regenHealth(target.health, target.healthAt, now.getTime());
        const armourKey = cleanEquipped(target.equipped).protection;
        const armourLevel = equipmentStats(cleanEquipped(target.equipped)).protection;
        // The condition belongs to the particular protection he is wearing.
              const armourRow = armourKey
          ? await tx.inventoryItem.findUnique({ where: { playerId_itemType: { playerId: target.id, itemType: armourKey } } })
          : null;
        const armourCondition = armourRow ? armourRow.condition : 0;
        // Broken protection (0%) stops helping until it is repaired.
        const armourNow = armourCondition > 0 ? armourLevel : 0;
        const needed = bulletsToKill(me.rankLevel, target.rankLevel, stats.firepower, armourNow, healed.health);
        // The choice is the chance of killing him: 50, 75, 90 or 95%. A bigger chance costs more of the bullets it takes to kill him.
        const pct = Math.floor(Number(body.percent));
        if (![50, 75, 90, 100].includes(pct)) throw new Refuse("Choose your chance of killing him.");
        // The price in lib/whack.ts is for a 50% chance. 75% costs 1.5 times that, 90% 1.8 times, 100% twice.
        const cost = Math.max(1, Math.ceil((needed * pct) / 50));
        if (!admin) {
          if (me.bullets < cost) throw new Refuse(`You need ${cost.toLocaleString("en-GB")} bullets for that and only have ${me.bullets.toLocaleString("en-GB")}.`);
          // Spent whether he dies or not.
          const spent = await tx.player.updateMany({
                        where: { id: me.id, bullets: { gte: cost } },
            data: { bullets: { decrement: cost } }
          });
          if (spent.count !== 1) throw new Refuse("You do not have that many bullets.");
        }
        // A man with no crew behind him is not shot in one go: it becomes a two minute shootout (see lib/shootout.ts).
        // The bullets are spent now. Crew members are shot as before, behind their layers. Admins get shootouts too, to test them.
        if (!target.crewId) {
          await tx.hunt.update({ where: { id: hunt.id }, data: { status: "failed", shots: { increment: 1 } } });
          await tx.player.update({ where: { id: me.id }, data: { lastFiredAt: now } });
          // A crew with Quick draw bought gets a 30 second shootout instead of 2 minutes.
          const quick = me.crewId ? (await perkUntil(tx, me.crewId, "quickdraw", now.getTime())) > 0 : false;
          await openShootout(tx, me, target, pct, now, quick ? QUICKDRAW_MS : undefined);
          message = `You opened fire on ${target.username} in ${target.currentCity}. It's a shootout: he has ${quick ? "30 seconds" : "2 minutes"} to run or fire back. Whatever he chooses plays out when the time is up, and you can't travel or hide until then.`;
          return;
        }
        const killChance = Math.min(95, pct) / 100;
        const killed = Math.random() < killChance;
        // A volley that does not kill still hurts him, but never takes more than 90% of his health.
        const power = Math.min(0.9, (pct / 100) * rollLuck());
        const damage = killed ? healed.health : Math.round(healed.health * power);
        // Protection is hit first. Only what it cannot soak up reaches his health.
        const worn = armourLevel > 0 ? armourCondition : 0;
        const soaked = killed ? 0 : Math.min(worn, damage);
        const left = killed ? 0 : Math.max(1, healed.health - (damage - soaked));

        await tx.player.update({
          where: { id: target.id },
          data: killed
            ? { health: 0, healthAt: null, diedAt: now, killedBy: me.username, lastShotAt: now }
            : {
                health: left,
                healthAt: now,
                lastShotAt: now
              }
        });
        // For the safe house: his crew can't hide for 2 hours, and the shooter can't for 30 minutes.
        await tx.player.update({ where: { id: me.id }, data: { lastFiredAt: now } });
        if (!killed && armourRow && soaked > 0) {
          await tx.inventoryItem.update({ where: { id: armourRow.id }, data: { condition: worn - soaked } });
        }
        // One chance only: a miss costs you the detective.
        await tx.hunt.update({
          where: { id: hunt.id },
          data: { status: killed ? "done" : "failed", shots: { increment: 1 } }
        });

        await tx.message.create({
          data: {
            toId: target.id,
            fromName: "The Evening Standard",
            subject: killed ? "You were shot dead" : "You were shot",
            body: killed
              ? `${userTag(me.username)} found you in ${target.currentCity} and shot you dead.`
              : `${userTag(me.username)} found you in ${target.currentCity} and shot at you, but you survived. ${soaked > 0 ? `Your protection took ${soaked}% of it${worn - soaked <= 0 ? " and is now broken" : ""}. ` : ""}Your health is ${left}%.`
          }
        });

        if (killed) {
          await cancelLedOc(tx, target.id, target.username);
          await dropCasinosOf(tx, target.id);
          // His crew: locked down for 2 hours, or gone altogether if he was the boss.
          const crewFate = await crewOnDeath(tx, { id: target.id, username: target.username, crewId: target.crewId }, now);
          await sendWitnessStatements(tx, {
            city: target.currentCity,
            victimId: target.id,
            victimName: target.username,
            killer: { id: me.id, username: me.username }
          });
          await tx.hunt.updateMany({
            where: { targetId: target.id, status: { in: ["searching", "found"] } },
            data: { status: "lost" }
          });
          const newXp = me.experience + (await chaosXp(100));
          const newLevel = Math.max(me.rankLevel, levelFromXp(newXp));
          await tx.player.update({
            where: { id: me.id },
            data: {
              kills: { increment: 1 },
              experience: newXp,
              rankLevel: newLevel,
              rank: await rankFor(tx, me.id, newLevel)
            }
          });
          await notifyPromotion(tx, me.id, me.rankLevel, newLevel);
          message = `${target.username} is dead. You shot him down in ${target.currentCity}.${crewFate === "vanished" ? " He was the boss: his crew is finished." : ""}`;

          // Whoever kills him collects every bounty on his head.
          const prizes = await tx.bounty.findMany({
            where: { targetId: target.id, status: "active" }
          });
          const reward = prizes.reduce((n, b) => n + b.amount, 0);
          if (reward > 0) {
            await tx.bounty.updateMany({
              where: { targetId: target.id, status: "active" },
              data: { status: "paid", claimedBy: me.username, resolvedAt: now }
            });
            await tx.player.update({
              where: { id: me.id },
              data: { money: { increment: reward } }
            });
            message += ` The bounties on him paid £${reward.toLocaleString("en-GB")}.`;
            await tx.message.create({
              data: {
                toId: me.id,
                fromName: "The Hitlist",
                subject: "Bounty collected",
                body: `You killed ${target.username} and collected the £${reward.toLocaleString("en-GB")} bounty on his head. It has been added to your cash.`
              }
            });
          }
        } else {
          const hit = healed.health - left;
          message = `You fired everything you put into it, but ${target.username} survived. ${
            soaked > 0 ? `His protection soaked up ${soaked}% of the volley${hit <= 0 ? ", so none of it reached him" : ""}. ` : ""
          }${hit > 0 ? `He lost ${hit}% health. ` : ""}The detective has gone, so you will have to hire again.`;
        }
        return;
      }

      throw new Refuse("Unknown action.");
    });

    const data = await view(first.id);
    return NextResponse.json({ ok: true, message, ...data });
  } catch (error) {
    if (error instanceof Refuse) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Whack failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
