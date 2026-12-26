import { denyIfDead } from "@/lib/alive";
import { sharesConnection, SAME_CONNECTION_MESSAGE } from "@/lib/sameconn";
import { ocShaveMs } from "@/lib/brothel-server";
import { userTag } from "@/lib/mailtext";
import { lockPlayer } from "@/lib/lock";
import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { jailRemaining, sendToJail, sentenceFor } from "@/lib/jail";
import { cleanEquipped } from "@/lib/store";
import { levelFromXp, maxEnergyFor } from "@/lib/game";
import { notifyPromotion } from "@/lib/promotion";
import { carModel, currentHeat } from "@/lib/era";
import { BIRTHDAY_VAULT, driverCost, driverOdds, driverVaultBonus, driverVaultMultiplier, policeBackedOdds } from "@/lib/cars";
import { equippedCar } from "@/lib/cars-server";
import { ocCut, rankFor } from "@/lib/titles";
import { crewTax } from "@/lib/crew-tax";
import {
  OC_CHOICES,
  OC_ITEMS,
  OC_ROLES,
  type OcRole,
  ocStartCost,
  OC_MIN_RANK,
  ocCost,
  ocOdds,
  ocXp,
  jobChanceFromOdds,
  ocWaitLeft,
  roleName,
  rollVault,
  type OcChoice
} from "@/lib/oc";
import { chaosXp } from "@/lib/chaos";
import { storeOpen } from "@/christmas/config";

const ROLE_KEYS = OC_ROLES.map((r) => r.key as string);

// The part a box is playing: whatever the leader chose for it, else the box's own role.
const posOf = (s: { role: string; position?: string | null }) => s.position ?? s.role;

// The driver's car for a slot, if it is still theirs and can be used: its odds, vault boost and running costs.
async function driverCarOf(
  db: Pick<Prisma.TransactionClient, "car">,
  slot: { carId: string | null; playerId: string | null }
) {
  if (!slot.carId || !slot.playerId) return null;
  const car = await db.car.findFirst({ where: { id: slot.carId, ownerId: slot.playerId, escrowId: null } });
  const model = car ? carModel(car.model) : undefined;
  if (!car || !model) return null;
  return {
    car,
    model,
    odds: driverOdds(model, car.damage, currentHeat(car.heat, car.heatAt)),
    vault: driverVaultMultiplier(model),
    bonus: driverVaultBonus(model),
    cost: driverCost(model)
  };
}

// Finds the team a player belongs to: the one they lead, or the one they
// have joined (accepted slots only, not pending invitations).
async function findMyOc(playerId: string) {
  const led = await prisma.organisedCrime.findUnique({
    where: { leaderId: playerId },
    include: { slots: { include: { player: { select: { id: true, username: true, gender: true } } } }, leader: { select: { username: true, gender: true } } }
  });
  if (led) return led;

  const slot = await prisma.ocSlot.findFirst({
    where: { playerId, state: { in: ["selecting", "ready"] } },
    select: { ocId: true }
  });
  if (!slot) return null;

  return prisma.organisedCrime.findUnique({
    where: { id: slot.ocId },
    include: { slots: { include: { player: { select: { id: true, username: true, gender: true } } } }, leader: { select: { username: true, gender: true } } }
  });
}

export async function GET() {
  const userId = await getSessionUserId();

  if (!userId) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }

  const me = await prisma.player.findUnique({ where: { userId } });

  if (!me) {
    return NextResponse.json({ error: "Player not found." }, { status: 404 });
  }

  const now = new Date();
  const oc = await findMyOc(me.id);

  // Invitations waiting for this player.
  const inviteSlots = await prisma.ocSlot.findMany({
    where: { playerId: me.id, state: "invited" },
    include: { oc: { include: { leader: { select: { username: true } } } } },
    orderBy: { id: "asc" }
  });

  const invites = inviteSlots.map((s) => ({
    ocId: s.ocId,
    leader: s.oc.leader.username,
    city: s.oc.city,
    role: posOf(s),
    roleName: roleName(posOf(s)),
    percent: s.percent
  }));

  // The player's last ten finished jobs.
  const recent = await prisma.ocRecord.findMany({
    where: { playerId: me.id },
    orderBy: { createdAt: "desc" },
    take: 10
  });
  const cooldownLeft = ocWaitLeft(recent[0]?.createdAt, me.ocResetAt, now, await ocShaveMs(prisma, me.id, recent[0]?.createdAt));
  // Everyone who was on each of those jobs: their records share the leader, city and time.
  const mates = recent.length
    ? await prisma.ocRecord.findMany({
        where: { OR: recent.map((r) => ({ leaderName: r.leaderName, city: r.city, createdAt: r.createdAt })) },
        select: { leaderName: true, city: true, createdAt: true, role: true, player: { select: { username: true } } }
      })
    : [];
  const order = ["leader", "weapons", "explosives", "driver"];
  const history = recent.map((r) => ({
    at: r.createdAt.toISOString(),
    city: r.city,
    leader: r.leaderName,
    roleName: r.role === "leader" ? "Leader" : roleName(r.role),
    percent: r.percent,
    vault: r.vault,
    amount: r.amount,
    team: mates
      .filter((m) => m.leaderName === r.leaderName && m.city === r.city && m.createdAt.getTime() === r.createdAt.getTime())
      .sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role))
      .map((m) => ({ name: m.player.username, role: m.role === "leader" ? "Leader" : roleName(m.role) }))
  }));

  let view = null;

  if (oc) {
    const isLeader = oc.leaderId === me.id;
    const members = oc.slots.reduce((sum, s) => sum + (s.percent ?? 0), 0);

    const everyoneReady = OC_ROLES.every((r) => oc.slots.find((x) => x.role === r.key)?.state === "ready");
    const sharesSet = OC_ROLES.every((r) => oc.slots.find((x) => x.role === r.key)?.percent !== null);

    const slotViews = await Promise.all(
      OC_ROLES.map(async (r) => {
        const s = oc.slots.find((x) => x.role === r.key);
        const pos = s && s.state !== "empty" ? posOf(s) : r.key;
        const choice = s?.choice ?? null;
        const ride = pos === "driver" && s ? await driverCarOf(prisma, s) : null;
        const odds = ride ? ride.odds : ocOdds(choice);
        return {
          role: r.key,
          position: pos,
          roleName: roleName(pos),
          state: s?.state ?? "empty",
          username: s?.player?.username ?? null,
          gender: s?.player?.gender ?? null,
          percent: s?.percent ?? null,
          choice,
          choiceLabel: ride
            ? `${ride.model.name} · ${ride.odds}%`
            : choice === "car"
              ? "Car no longer available"
              : choice
                ? OC_ITEMS[pos as OcRole][choice as OcChoice]
                : null,
          carKey: ride ? ride.model.key : null,
          police: !!ride?.model.police,
          birthday: !!ride?.model.birthday,
          odds,
          mine: s?.playerId === me.id
        };
      })
    );

    // With the police car driving, the rest of the crew slip half as often.
    const policeDriving = slotViews.some((x) => x.police);
    if (policeDriving) {
      for (const x of slotViews) if (!x.police) x.odds = policeBackedOdds(x.odds);
    }
    // With the birthday car driving, nobody can slip.
        if (slotViews.some((x) => x.birthday)) {
      for (const x of slotViews) x.odds = 100;
    }

    view = {
      id: oc.id,
      chance: jobChanceFromOdds(slotViews.map((x) => x.odds)),
      everyoneReady,
      sharesSet,
      // Exactly one weapons expert, one explosive expert and one driver, or the job fails.
      comboOk: OC_ROLES.every((r) => oc.slots.filter((x) => x.state !== "empty" && posOf(x) === r.key).length === 1),
      city: oc.city,
      leader: oc.leader.username,
      leaderGender: oc.leader.gender ?? null,
      isLeader,
      leaderPercent: Math.max(0, 100 - members),
      slots: slotViews
    };
  }

  // The car this player has equipped and could bring as the driver (it has to be in the city they are standing in).
  const mine = await equippedCar(prisma, me.id, me.equippedCarId, me.currentCity);
  const mineModel = mine ? carModel(mine.model) : undefined;
  const myCar = mine && mineModel
    ? {
        key: mineModel.key,
        name: mineModel.name,
        odds: driverOdds(mineModel, mine.damage, currentHeat(mine.heat, mine.heatAt)),
        cost: driverCost(mineModel)
      }
    : null;

  return NextResponse.json({
    me: {
      city: me.currentCity,
      money: me.money,
      jailed: jailRemaining(me.jailUntil, now) > 0
    },
    myCar,
    startCost: ocStartCost(me.rankLevel),
    minRank: OC_MIN_RANK,
    rankLevel: me.rankLevel,
    cooldownLeft,
    oc: view,
    invites,
    history
  });
}

type Db = Prisma.TransactionClient;

// Seconds before this player may take part in another organised crime.
async function cooldownLeft(tx: Db, playerId: string, now: Date) {
  const last = await tx.ocRecord.findFirst({ where: { playerId }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
  const who = await tx.player.findUnique({ where: { id: playerId }, select: { ocResetAt: true } });
  return ocWaitLeft(last?.createdAt, who?.ocResetAt, now, await ocShaveMs(tx, playerId, last?.createdAt));
}

async function mail(
  tx: Db,
  toId: string,
  fromName: string,
  subject: string,
  body: string,
  ocId: string | null = null
) {
  await tx.message.create({ data: { toId, fromName, subject, body, ocId } });
}
export async function POST(req: Request) {
  const __dead = await denyIfDead();
  if (__dead) return __dead;

  const userId = await getSessionUserId();

  if (!userId) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "");

  let failed = false;

  try {
    const message = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const me = await tx.player.findUnique({ where: { userId } });
      if (!me) throw new Error("PLAYER_NOT_FOUND");

      const now = new Date();
      const jailed = jailRemaining(me.jailUntil, now) > 0;

      const led = await tx.organisedCrime.findUnique({
        where: { leaderId: me.id },
        include: { slots: true }
      });

      const joined = await tx.ocSlot.findFirst({
        where: { playerId: me.id, state: { in: ["selecting", "ready"] } },
        include: { oc: true }
      });

      // ---------- START ----------
      if (action === "start") {
        if (jailed) throw new Error("JAILED");
        if (led || joined) throw new Error("ALREADY_IN_OC");
        if (me.rankLevel < OC_MIN_RANK) throw new Error("RANK_TOO_LOW");
        const waitStart = await cooldownLeft(tx, me.id, now);
        if (waitStart > 0) throw new Error("COOLDOWN:" + waitStart);

        const paid = await tx.player.updateMany({
          where: { id: me.id, money: { gte: ocStartCost(me.rankLevel) } },
          data: { money: { decrement: ocStartCost(me.rankLevel) } }
        });
                if (paid.count !== 1) throw new Error("INSUFFICIENT_FUNDS");

        await tx.organisedCrime.create({
          data: {
                        leaderId: me.id,
            city: me.currentCity,
            slots: { create: OC_ROLES.map((r) => ({ role: r.key })) }
          }
        });

        return `The job is on. You have put £${ocStartCost(me.rankLevel).toLocaleString("en-GB")} down to plan a raid in ${me.currentCity}. Now find your crew.`;
      }

      // ---------- ACCEPT / DECLINE ----------
               if (action === "accept" || action === "decline") {
        const ocId = String(body.ocId ?? "");
        const slot = await tx.ocSlot.findFirst({
          where: { ocId, playerId: me.id, state: "invited" },
          include: { oc: { include: { leader: { select: { id: true, username: true } } } } }
        });
        if (!slot) throw new Error("NO_INVITE");

        if (action === "decline") {
          await tx.ocSlot.update({
            where: { id: slot.id },
            data: { state: "empty", playerId: null }
          });
          await mail(
            tx,
            slot.oc.leader.id,
            me.username,
            "Invitation declined",
            `${userTag(me.username)} has turned you down. The ${roleName(posOf(slot))} job is still open.`,
            slot.ocId
          );
          return "You turned the job down.";
        }

        if (jailed) throw new Error("JAILED");
        if (led || joined) throw new Error("ALREADY_IN_OC");
        if (me.currentCity !== slot.oc.city) throw new Error("WRONG_CITY:" + slot.oc.city);
        const waitJoin = await cooldownLeft(tx, me.id, now);
        if (waitJoin > 0) throw new Error("COOLDOWN:" + waitJoin);

        await tx.ocSlot.update({
          where: { id: slot.id },
          data: { state: "selecting" }
        });

        // Any other offers they were holding are now off the table.
        await tx.ocSlot.updateMany({
          where: { playerId: me.id, state: "invited", NOT: { id: slot.id } },
          data: { state: "empty", playerId: null }
        });

        await mail(
          tx,
          slot.oc.leader.id,
          me.username,
          "Invitation accepted",
          `${userTag(me.username)} is in. They will be your ${roleName(posOf(slot))}.`,
          slot.ocId
        );

        return `You are in. You will be ${slot.oc.leader.username}'s ${roleName(posOf(slot))}. Now sort your kit.`;
      }

      // ---------- CHOOSE ITEMS ----------
      if (action === "choose") {
        if (jailed) throw new Error("JAILED");
        if (!joined) throw new Error("NOT_IN_OC");
        if (me.currentCity !== joined.oc.city) throw new Error("WRONG_CITY:" + joined.oc.city);
        // Kit is bought once and can't be swapped afterwards.
        if (joined.choice) throw new Error("CHOICE_LOCKED");

        // The driver brings the car they have equipped: no car, no job.
                if (posOf(joined) === "driver") {
          if (String(body.choice ?? "") !== "car") throw new Error("BAD_CHOICE");
          const ride = await equippedCar(tx, me.id, me.equippedCarId, me.currentCity);
          const rideModel = ride ? carModel(ride.model) : undefined;
          if (!ride || !rideModel) throw new Error("NO_CAR");
          const runCost = driverCost(rideModel);
          const paidRun = await tx.player.updateMany({
            where: { id: me.id, money: { gte: runCost } },
            data: { money: { decrement: runCost } }
          });
          if (paidRun.count !== 1) throw new Error("CANT_AFFORD_ITEM:" + runCost);
          await tx.ocSlot.update({
            where: { id: joined.id },
            data: { state: "ready", choice: "car", carId: ride.id }
          });
          return `Sorted. You are bringing your ${rideModel.name}.`;
        }

        const choice = String(body.choice ?? "") as OcChoice;
        if (!OC_CHOICES.includes(choice)) throw new Error("BAD_CHOICE");

        const kitCost = ocCost(posOf(joined), choice, me.rankLevel);
        const paidKit = await tx.player.updateMany({
          where: { id: me.id, money: { gte: kitCost } },
          data: { money: { decrement: kitCost } }
        });
        if (paidKit.count !== 1) throw new Error("CANT_AFFORD_ITEM:" + kitCost);

        await tx.ocSlot.update({
          where: { id: joined.id },
          data: { state: "ready", choice }
        });
        return `Sorted. You have lined up: ${OC_ITEMS[posOf(joined) as OcRole][choice]}.`;
      }

      // ---------- LEAVE ----------
      if (action === "leave") {
        if (!joined) throw new Error("NOT_IN_OC");

        const leader = await tx.player.findUnique({
          where: { id: joined.oc.leaderId },
          select: { id: true }
        });

        await tx.ocSlot.update({
          where: { id: joined.id },
          data: { state: "empty", playerId: null, choice: null, carId: null }
                  });

        if (leader) {
          await mail(
            tx,
            leader.id,
            me.username,
            "Team member left",
            `${userTag(me.username)} has walked away from the job. You need a new ${roleName(posOf(joined))}.`,
            joined.ocId
          );
        }
        return "You have walked away from the job.";
      }
            // Everything below belongs to the leader.
      if (!led) throw new Error("NOT_LEADER");

      // ---------- COMMIT ----------
      if (action === "commit") {
        if (jailed) throw new Error("JAILED");
        if (me.currentCity !== led.city) throw new Error("LEADER_ELSEWHERE");

        // Three boxes, each playing whatever part the leader gave it.
        const seats = ROLE_KEYS.map((k) => led.slots.find((s) => s.role === k));
        if (seats.some((s) => !s || s.state !== "ready" || !s.playerId)) {
          throw new Error("NOT_READY");
        }
        const all = seats as NonNullable<(typeof seats)[number]>[];
        if (all.some((s) => s.percent === null)) {
          throw new Error("SHARES_UNSET");
        }

        // Nobody on the job may have died since they signed up.
        const crewmen = await tx.player.findMany({
          where: { id: { in: all.map((x) => x.playerId as string) } },
          select: { id: true, health: true, username: true, currentCity: true, rankLevel: true }
        });
        if (crewmen.length !== 3 || crewmen.some((c) => c.health <= 0)) throw new Error("MEMBER_DEAD");

        // Members may travel after they are ready, but every one of them has to be
        // back in the team's city when the job is committed.
        const away = crewmen.filter((c) => c.currentCity !== led.city);
        if (away.length > 0) throw new Error("MEMBER_ELSEWHERE:" + away.map((c) => c.username).join(", "));

        // The leader chooses who does what. Anything other than one of each and the job falls apart.
        const wrongCombo = !ROLE_KEYS.every((k) => all.filter((s) => posOf(s) === k).length === 1);
        const weapons = all.find((s) => posOf(s) === "weapons");
        const explosives = all.find((s) => posOf(s) === "explosives");
        const driver = all.find((s) => posOf(s) === "driver");

        // The driver's car sets their odds and part of the vault. It has to be where the job is.
        const driverRide = !wrongCombo && driver && driver.choice === "car" ? await driverCarOf(tx, driver) : null;
        if (!wrongCombo && driver && driver.choice === "car") {
          if (!driverRide) throw new Error("DRIVER_CAR_GONE");
          if (driverRide.car.city !== led.city) throw new Error("DRIVER_CAR_ELSEWHERE");
        }

        // The birthday car's one job: it can't fail and the vault is a set amount. The car is gone afterwards.
        const birthdayJob = !!driverRide?.model.birthday;
        const take =
          wrongCombo || !weapons || !explosives || !driver
            ? { vault: 0, boostNote: undefined as string | undefined }
            : birthdayJob
              ? { vault: BIRTHDAY_VAULT, boostNote: `It was Lawyer's birthday job. ${driverRide!.model.name} has done its one run and is gone now.` as string | undefined }
              : rollVault({
                weapons: weapons.choice as OcChoice,
                explosives: explosives.choice as OcChoice,
                driver: driverRide ? { multiplier: driverRide.vault, bonus: driverRide.bonus } : (driver.choice as OcChoice)
              }, Math.random, [me.rankLevel, ...crewmen.map((c) => c.rankLevel)]);

        const members = all.map((s) => ({
          playerId: s.playerId as string,
          role: posOf(s),
          choice: s.choice,
          percent: s.percent as number,
          amount: Math.floor((take.vault * (s.percent as number)) / 100)
        }));
        const memberTotal = members.reduce((n, m) => n + m.amount, 0);
        const memberPercent = members.reduce((n, m) => n + m.percent, 0);
        const leaderPercent = Math.max(0, 100 - memberPercent);
        const leaderAmount = take.vault - memberTotal;

        type Member = (typeof members)[number];
        // Each member already paid for their kit when they chose it (it is lost if the job fails).
        const costOf = (m: Member) => (m.role === "driver" && driverRide ? driverRide.cost : ocCost(m.role, m.choice, crewmen.find((c) => c.id === m.playerId)?.rankLevel ?? 1));
        // With the police car driving, the rest of the crew slip half as often.
        const oddsOf = (m: Member) =>
          birthdayJob
            ? 100
            : m.role === "driver" && driverRide
            ? driverRide.odds
            : driverRide?.model.police
              ? policeBackedOdds(ocOdds(m.choice))
              : ocOdds(m.choice);

        // Everyone's part has to go right. Better kit means better odds.
        const slips = wrongCombo ? members : members.filter((m) => Math.random() * 100 >= oddsOf(m));
        if (slips.length > 0) {
          failed = true;
          const sentence = (rankLevel: number) => sentenceFor(5, rankLevel);
          const names = slips.map((m) => crewmen.find((c) => c.id === m.playerId)?.username ?? "Someone");
          const everyone = [
            { playerId: me.id, role: "leader", percent: leaderPercent, cost: 0, rankLevel: me.rankLevel },
            ...members.map((m) => ({
              playerId: m.playerId,
              role: m.role,
              percent: m.percent,
              cost: costOf(m),
              rankLevel: crewmen.find((c) => c.id === m.playerId)?.rankLevel ?? 1
            }))
          ];
          for (const p of everyone) {
            const j = sentence(p.rankLevel);
            await sendToJail(tx, p.playerId, j.seconds, j.security, `Caught robbing the ${led.city} City Bank`, now);

            // The shoot-out wrecks some of whatever protection they are wearing: 10 to 60 points off its condition.
            let wornDown = 0;
            const wearer = await tx.player.findUnique({ where: { id: p.playerId }, select: { equipped: true } });
            const armourKey = cleanEquipped(wearer?.equipped).protection;
                        if (armourKey) {
              const armour = await tx.inventoryItem.findUnique({
                where: { playerId_itemType: { playerId: p.playerId, itemType: armourKey } }
              });
              if (armour && armour.condition > 0) {
                wornDown = Math.min(armour.condition, 10 + Math.floor(Math.random() * 51));
                await tx.inventoryItem.update({ where: { id: armour.id }, data: { condition: armour.condition - wornDown } });
              }
            }
            await tx.ocRecord.create({
              data: {
                createdAt: now,
                playerId: p.playerId,
                leaderName: me.username,
                city: led.city,
                role: p.role,
                percent: p.percent,
                vault: 0,
                amount: -p.cost
              }
            });
            await mail(
              tx,
              p.playerId,
                            me.username,
              "Organised crime failed",
              [
                `It all fell apart at the ${led.city} City Bank.`,
                ``,
                wrongCombo
                  ? `The team was the wrong mix for the job. Without a weapons expert, an explosive expert and a driver, nobody knew what they were doing. The alarm went up, the Flying Squad were on the doorstep within minutes, and there was no way out of the street.`
                  : `${names.map(userTag).join(" and ")} lost their nerve at the wrong moment. The alarm went up, the Flying Squad were on the doorstep within minutes, and there was no way out of the street.`,
                ``,
                `You were taken away in handcuffs. The job is over and the vault stays shut.`,
                wornDown > 0 ? `The shoot-out chewed up your protection: ${wornDown}% worn away.` : "",
                p.cost > 0 ? `Lost with the job: £${p.cost.toLocaleString("en-GB")} of gear and expenses.` : "Nothing was lost but your freedom."
              ]
                .filter((line, i, all) => line !== "" || all[i - 1] !== "")
                .join("\n")
            );
          }
          await tx.organisedCrime.delete({ where: { id: led.id } });
          if (wrongCombo) {
            return `The job fell apart. A team without one weapons expert, one explosive expert and one driver was never going to get through the door. The Flying Squad closed in and the whole team was nicked.`;
          }
          return `The job fell apart. ${names.join(" and ")} lost their nerve, the Flying Squad closed in, and the whole team was nicked. The vault stays shut.`;
        }

        // The Guv'nor of the city and the Boss of Britain take a small cut of the vault, out of the leader's share.
        const titlesTook = await ocCut(tx, me.id, led.city, take.vault, leaderAmount);
        const payouts = [
          { playerId: me.id, role: "leader", percent: leaderPercent, amount: leaderAmount - titlesTook, cost: 0 },
          ...members.map((m) => ({ ...m, cost: costOf(m) }))
        ];

        // Rank comes from experience: each person earns XP by their own rank (see ocXp), one job per rank at Scum, two at Mug, and so on.
        const chance = jobChanceFromOdds(members.map(oddsOf));
        let leaderTax = 0;
        for (const p of payouts) {
          // Each person's crew takes its tax off their share, into that crew's bank.
          const crewTook = await crewTax(tx, p.playerId, Math.max(0, p.amount));
          if (p.role === "leader") leaderTax = crewTook;
          const before = await tx.player.findUnique({ where: { id: p.playerId }, select: { experience: true, rankLevel: true } });
          const xp = await chaosXp(ocXp(before?.rankLevel ?? 1, chance));
          const newXp = (before?.experience ?? 0) + xp;
          const newLevel = Math.max(before?.rankLevel ?? 1, levelFromXp(newXp));
          await tx.player.update({
            where: { id: p.playerId },
            data: {
              experience: newXp,
              rankLevel: newLevel,
              rank: await rankFor(tx, p.playerId, newLevel),
              maxEnergy: maxEnergyFor(newLevel)
            }
          });
          await notifyPromotion(tx, p.playerId, before?.rankLevel ?? 1, newLevel);

          await tx.player.update({
                        where: { id: p.playerId },
            data: {
              money: { increment: Math.max(0, p.amount) - crewTook },
              ocsDone: { increment: 1 },
              ocEarned: { increment: Math.max(0, p.amount) - crewTook },
              ...(p.role === "leader" ? { ocsLed: { increment: 1 } } : {})
            }
          });

          // Christmas: every person on a successful job also gets a random pile of ornaments.
          const baubles = storeOpen(now.getTime()) ? 600 + Math.floor(Math.random() * 1101) : 0;
          if (baubles > 0) {
            await tx.ornament.upsert({
              where: { playerId: p.playerId },
              update: { count: { increment: baubles }, ever: { increment: baubles } },
              create: { playerId: p.playerId, count: baubles, ever: baubles }
            });
          }

          await tx.ocRecord.create({
            data: {
              createdAt: now,
              playerId: p.playerId,
              leaderName: me.username,
              city: led.city,
              role: p.role,
              percent: p.percent,
              vault: take.vault,
              amount: p.amount - crewTook - p.cost
            }
          });

          await mail(
            tx,
            p.playerId,
            "Organised Crime",
            "Organised crime successful",
            [
              `Organised Crime:`,
              ``,
              `Your team successfully committed the organised crime! There was **£${take.vault.toLocaleString("en-GB")}** in the vault. You received **£${p.amount.toLocaleString("en-GB")}** (**${p.percent}%**) of the profit.${crewTook > 0 ? ` Your crew took **£${crewTook.toLocaleString("en-GB")}** for the crew bank.` : ""}${baubles > 0 ? ` You also found **${baubles.toLocaleString("en-GB")} Christmas ornaments** in the vault.` : ""}`
            ]
              .filter((line, i, all) => line !== "" || all[i - 1] !== "")
              .join("\n")
          );
        }

        await tx.organisedCrime.delete({ where: { id: led.id } });

        // The birthday car does one job, then it's gone (and taken off the driver if they had it equipped).
        if (birthdayJob && driverRide) {
          await tx.car.deleteMany({ where: { id: driverRide.car.id } });
          await tx.player.updateMany({
            where: { id: driverRide.car.ownerId, equippedCarId: driverRide.car.id },
            data: { equippedCarId: null, cargo: {}, cargoFrom: {} }
          });
        }

        return `Clean job. The vault held £${take.vault.toLocaleString("en-GB")}. You were on ${leaderPercent}% and walked away with £${(leaderAmount - titlesTook - leaderTax).toLocaleString("en-GB")}.${leaderTax > 0 ? ` Your crew took £${leaderTax.toLocaleString("en-GB")} for its bank.` : ""}${take.boostNote ? " " + take.boostNote : ""}`;
      }

      // ---------- DISBAND ----------
      if (action === "disband") {
        const people = led.slots.filter((s) => s.playerId);
        for (const s of people) {
          await mail(
            tx,
            s.playerId as string,
            me.username,
            "Team disbanded",
            `${userTag(me.username)} has called off the ${led.city} job. The team is finished.`
          );
        }
        await tx.organisedCrime.delete({ where: { id: led.id } });
        return "The job is called off and the team is finished.";
      }

      // ---------- SET ALL PERCENTAGES ----------
      // The leader sets every share in one go. Shares are final once set, every position has to
      // be filled, and the leader keeps whatever the three members don't take.
      if (action === "percents") {
        const given = (body.percents ?? {}) as Record<string, unknown>;
        let total = 0;
        const updates: { id: string; percent: number }[] = [];
        for (const r of ROLE_KEYS) {
          const sl = led.slots.find((x) => x.role === r);
          if (!sl) throw new Error("SLOTS_NOT_FULL");
          if (sl.percent !== null) {
            total += sl.percent;
            continue;
          }
          const n = Math.floor(Number(given[r]));
          if (!Number.isFinite(n) || n < 1 || n > 99) throw new Error("BAD_PERCENT");
          total += n;
          updates.push({ id: sl.id, percent: n });
        }
        if (updates.length === 0) throw new Error("ALREADY_SET");
        if (total > 99) throw new Error("PERCENT_TOTAL");
        for (const u of updates) {
          await tx.ocSlot.update({ where: { id: u.id }, data: { percent: u.percent } });
        }
        return `Shares set. You keep ${100 - total}%.`;
      }

      const role = String(body.role ?? "");
      if (!ROLE_KEYS.includes(role)) throw new Error("BAD_ROLE");
      const slot = led.slots.find((s) => s.role === role);
      if (!slot) throw new Error("BAD_ROLE");

      const parsePercent = (): number | null => {
        const raw = body.percent;
        if (raw === null || raw === undefined || raw === "") return null;
        const n = Math.floor(Number(raw));
        if (!Number.isFinite(n) || n < 0 || n > 100) throw new Error("BAD_PERCENT");
        const others = led.slots
          .filter((s) => s.role !== role && s.state !== "empty")
          .reduce((sum, s) => sum + (s.percent ?? 0), 0);
        if (others + n > 100) throw new Error("PERCENT_TOTAL");
        return n;
      };

      // ---------- SET PERCENT ----------
      if (action === "percent") {
        if (slot.state === "empty") throw new Error("SLOT_EMPTY");
        // A share is final once set. To change it, remove them and invite them again.
        if (slot.percent !== null) throw new Error("SHARE_LOCKED");
                await tx.ocSlot.update({ where: { id: slot.id }, data: { percent: parsePercent() } });
        return "Share updated.";
      }

      // ---------- KICK / WITHDRAW ----------
      if (action === "kick") {
        if (slot.state === "empty" || !slot.playerId) throw new Error("SLOT_EMPTY");

        const wasInvite = slot.state === "invited";
        await tx.ocSlot.update({
                    where: { id: slot.id },
          data: { state: "empty", playerId: null, choice: null, carId: null }
        });
        await mail(
          tx,
          slot.playerId,
          me.username,
          wasInvite ? "Invitation withdrawn" : "Removed from team",
          wasInvite
            ? `${userTag(me.username)} has withdrawn the ${roleName(posOf(slot))} invitation.`
            : `${userTag(me.username)} has removed you from their team in ${led.city}.`,
          led.id
        );
        return wasInvite ? "Invitation withdrawn." : "They have been removed from the team.";
      }

      // ---------- INVITE ----------
      if (action === "invite") {
        if (slot.state !== "empty") throw new Error("SLOT_TAKEN");

        // The leader picks the part. The box only holds the place.
        const position = String(body.position ?? role);
        if (!ROLE_KEYS.includes(position)) throw new Error("BAD_ROLE");

        const name = String(body.username ?? "").trim();
        if (!name) throw new Error("NO_NAME");

        const target = await tx.player.findFirst({
          where: { username: { equals: name, mode: "insensitive" } },
          select: { id: true, userId: true, username: true, isNpc: true, jailUntil: true }
        });
        if (!target) throw new Error("NO_SUCH_PLAYER");
        if (target.id === me.id) throw new Error("SELF_INVITE");
        if (await sharesConnection(userId, target.userId)) throw new Error("SAME_CONNECTION");
        if (me.currentCity !== led.city) throw new Error("LEADER_AWAY");
        const targetAlive = await tx.player.findUnique({ where: { id: target.id }, select: { health: true } });
        if (!targetAlive || targetAlive.health <= 0) throw new Error("NO_SUCH_PLAYER");

        if ((await cooldownLeft(tx, target.id, now)) > 0) throw new Error("TARGET_COOLDOWN");

        const theirs = await tx.organisedCrime.findUnique({ where: { leaderId: target.id } });
        const theirJoined = await tx.ocSlot.findFirst({
          where: { playerId: target.id, state: { in: ["selecting", "ready"] } }
        });
        if (theirs || theirJoined) throw new Error("TARGET_BUSY");

        const already = await tx.ocSlot.findFirst({
          where: { ocId: led.id, playerId: target.id }
        });
        if (already) throw new Error("ALREADY_ASKED");

        // A position keeps its share once the leader has set it, whoever fills it.
        const percent: number | null = slot.percent;

        // Computer-run players never take part in organised crime: they always look tired up.
        if (target.isNpc) throw new Error("TARGET_UNAVAILABLE");

        await tx.ocSlot.update({
          where: { id: slot.id },
          data: { state: "invited", playerId: target.id, position, percent, choice: null, carId: null }
        });

        await mail(
          tx,
          target.id,
          me.username,
          "Organised crime invitation",
          [
            `${userTag(me.username)} is planning a job on the ${led.city} City Bank and wants you in.`,
            ``,
            `Your part: ${roleName(position)}`,
            `Your cut: ${percent === null ? "to be agreed" : percent + "%"}`,
            ``,
            `If you are in, get yourself to ${led.city} and open the Organised Crime page.`
          ].join("\n"),
          led.id
        );

        return `${target.username} has been invited as ${roleName(position)}.`;
      }

      throw new Error("BAD_ACTION");
    });

    return NextResponse.json({ ok: true, message, failed });
  } catch (error) {
    const m = error instanceof Error ? error.message : "";

    if (m.startsWith("MEMBER_ELSEWHERE:")) {
      const names = m.slice("MEMBER_ELSEWHERE:".length);
      return NextResponse.json(
        { error: `Everyone has to be in the team's city to commit. Not there yet: ${names}.` },
        { status: 400 }
      );
    }

    if (m.startsWith("COOLDOWN:")) {
      const secs = Number(m.split(":")[1]) || 0;
      const h = Math.floor(secs / 3600);
      const min = Math.ceil((secs % 3600) / 60);
      return NextResponse.json(
        { error: `You can only do an organised crime every 8 hours. You can do another in ${h > 0 ? `${h}h ` : ""}${min}m.` },
        { status: 400 }
      );
    }

    if (m.startsWith("CANT_AFFORD:")) {
      const [, who, cost] = m.split(":");
      return NextResponse.json(
        { error: `${who} cannot afford their equipment (£${Number(cost).toLocaleString("en-GB")}). The job is off until they can.` },
        { status: 400 }
      );
    }

    if (m.startsWith("CANT_AFFORD_ITEM:")) {
      const cost = Number(m.split(":")[1]) || 0;
      return NextResponse.json(
        { error: `You can't afford that. It costs £${cost.toLocaleString("en-GB")}.` },
        { status: 400 }
      );
    }

    if (m.startsWith("WRONG_CITY:")) {
      return NextResponse.json(
        { error: `You have to be in ${m.split(":")[1]} for that.` },
        { status: 400 }
      );
    }

    const map: Record<string, [string, number]> = {
      PLAYER_NOT_FOUND: ["Player not found.", 404],
      JAILED: ["You can't do that from a prison cell.", 403],
      ALREADY_IN_OC: ["You are already part of a team.", 400],
      INSUFFICIENT_FUNDS: ["You do not have enough cash to start a team.", 400],
      TARGET_COOLDOWN: ["That player did an organised crime recently and can't take another for a while.", 400],
      RANK_TOO_LOW: ["You need to be a Crook (rank 4) to start a team.", 403],
      NO_INVITE: ["That invitation is no longer open.", 400],
      NOT_IN_OC: ["You are not in a team.", 400],
      NOT_LEADER: ["Only the leader can do that.", 403],
      CHOICE_LOCKED: ["You have already bought your equipment. It can't be changed.", 400],
      BAD_CHOICE: ["Pick one of the two options.", 400],
      NO_CAR: ["You have no car equipped here. Equip one on the Cars page (it has to be in this city).", 400],
      DRIVER_CAR_GONE: ["The driver's car is no longer available. The driver needs to leave the job and join again.", 400],
      DRIVER_CAR_ELSEWHERE: ["The driver's car isn't in the team's city. Bring it back, or the driver can leave and rejoin.", 400],
      NOT_READY: ["Everyone has to be ready before you can commit.", 400],
      SHARES_UNSET: ["Set a share for every team member first.", 400],
      LEADER_AWAY: ["You have to be in the team's city to invite anyone.", 400],
      LEADER_ELSEWHERE: ["You have to be in the team's city to commit.", 400],
      BAD_ROLE: ["Unknown position.", 400],
      BAD_PERCENT: ["Each share must be a whole number from 1 to 99.", 400],
      SHARE_LOCKED: ["That share is final. Remove them and invite them again to change it.", 400],
      SLOTS_NOT_FULL: ["Invite all three players before setting percentages.", 400],
      ALREADY_SET: ["The percentages are already set.", 400],
      MEMBER_DEAD: ["One of your team has died. Remove them and invite someone else.", 400],
      PERCENT_TOTAL: ["The three members' shares must leave you at least 1%. All four have to add up to 100%.", 400],
      SLOT_EMPTY: ["That position is empty.", 400],
      SLOT_TAKEN: ["That position is already filled or offered.", 400],
      NO_NAME: ["Type the name of the player to invite.", 400],
      SAME_CONNECTION: [SAME_CONNECTION_MESSAGE, 400],
      NO_SUCH_PLAYER: ["There is no player with that name.", 404],
      SELF_INVITE: ["You are already the leader.", 400],
      TARGET_BUSY: ["That player is already in a team.", 400],
      TARGET_UNAVAILABLE: ["That player isn't taking on jobs right now.", 400],
      ALREADY_ASKED: ["That player already has an offer from you.", 400],
      BAD_ACTION: ["Unknown action.", 400]
    };

    if (map[m]) {
      return NextResponse.json({ error: map[m][0] }, { status: map[m][1] });
    }

    console.error("Organised crime failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
