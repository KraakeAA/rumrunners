import { denyIfDead } from "@/lib/alive";
import { userTag } from "@/lib/mailtext";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { splitTransfer } from "@/lib/fees";
import { getSessionUserId } from "@/lib/session";
import { lockPlayerId } from "@/lib/lock";
import { isAdminUser, strengthFor } from "@/lib/admin-bypass";
import { levelOf } from "@/lib/training";
import { TESTER_GEAR } from "@/lib/testing";
import { canWield, cleanEquipped, equipmentStats, findByType, findItem, itemKey, slotOf } from "@/lib/store";
import { isHeadAdmin } from "@/lib/staff";
import { CREW_LOG_IN, crewLog } from "@/lib/crew-log";
import { PERKS, PERK_MS, perkKey, perkUntil } from "@/lib/crew-perks";
import { WALL_SELECT, counts, crewOnDeath, layerState, lockedNow, settleLayers, wallInSeconds } from "@/lib/crew-layers";
import { cancelLedOc } from "@/lib/oc";
import { dropCasinosOf } from "@/lib/death";
import { inSafeHouse } from "@/lib/safehouse";
import { isShielded } from "@/lib/whack";
import {
  COUNTED_CREWS,
  CREW_CHANGE_COST,
  CREW_TAX_OPTIONS,
  CREW_COST,
  CREW_OVERDRAFT,
  LAYER_FEE,
  LAYER_WARMUP_MS,
  BETRAY_BULLETS,
  MAX_ANSWER_LENGTH,
  MAX_COUNCIL,
  MAX_ENFORCERS,
  MAX_CREWS,
  MAX_MEMBERS,
  MAX_MOTTO_LENGTH,
  cleanCrewName,
  cleanQuestions,
  isCrewColour,
  questionsOf
} from "@/lib/crew";

class Refuse extends Error {}

const ROLE_ORDER: Record<string, number> = { leader: 0, council: 1, enforcer: 2, member: 3 };

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;

// A member's request to be let go is stored as a crew application whose answers are an object, not a list of answers.
const isLeaveAsk = (answers: unknown) => !!answers && typeof answers === "object" && !Array.isArray(answers);

// The price of leaving the hard way, or of being thrown out the hard way: health down to 1%, and every gun and piece of
// protection he owns is taken and gone for good. Everything else he owns stays. Someone already dead owes nothing.
async function stripOnExit(tx: Prisma.TransactionClient, playerId: string) {
  await lockPlayerId(tx, playerId);
  const p = await tx.player.findUnique({ where: { id: playerId }, select: { health: true } });
  if (!p || p.health <= 0) return;
  // Every gun and every piece of protection he owns goes, whether he was wearing it or not.
  const owned = await tx.inventoryItem.findMany({ where: { playerId }, select: { id: true, itemType: true } });
  const gear = owned.filter((i) => {
    const kind = findByType(i.itemType)?.kind;
    return kind === "gun" || kind === "protection";
  });
  if (gear.length > 0) await tx.inventoryItem.deleteMany({ where: { id: { in: gear.map((i) => i.id) } } });
  await tx.player.update({
    where: { id: playerId },
    data: { health: 1, healthAt: new Date(), equipped: {}, protection: 0, protectionHealth: 100 }
  });
}

async function mail(toId: string, fromName: string, subject: string, body: string) {
  try {
    await prisma.message.create({ data: { toId, fromName, subject, body } });
  } catch {
    /* the letter is a courtesy; the action has already happened */
  }
}

// Everything the Crew screen needs for this player.
async function view(playerId: string) {
  const me = await prisma.player.findUnique({
    where: { id: playerId },
    select: { id: true, username: true, money: true, crewId: true, crewRole: true, user: { select: { isAdmin: true, staffRole: true } } }
  });
  if (!me) return null;

  const counted = await prisma.crew.count({ where: COUNTED_CREWS });
  const crews = await prisma.crew.findMany({
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, color: true, _count: { select: { members: true } } }
  });

  let mine = null;
  if (me.crewId) {
    await settleLayers(prisma, me.crewId);
    const crew = await prisma.crew.findUnique({
      where: { id: me.crewId },
      select: {
        id: true,
        name: true,
        color: true,
        motto: true,
        questions: true,
        bank: true,
        tax: true,
        leaderId: true,
        createdAt: true,
        layersOn: true,
        layersStartAt: true,
        layersPaidUntil: true,
        lockUntil: true,
        leader: { select: { username: true } },
        members: { select: { ...WALL_SELECT, rank: true, rankLevel: true } }
      }
    });
    if (crew) {
      const isLeader = crew.leaderId === me.id;
      const isCouncil = !isLeader && me.crewRole === "council";
      const canManage = isLeader || isCouncil;
      const given = await prisma.crewDonation.groupBy({
        by: ["playerId"],
        where: { crewId: crew.id },
        _sum: { amount: true }
      });
      const givenBy = new Map(given.map((g) => [g.playerId, g._sum.amount ?? 0]));

      const leaveRows = await prisma.crewApplication.findMany({ where: { crewId: crew.id }, select: { playerId: true, answers: true } });
      const leaveAsks = new Set(leaveRows.filter((r) => isLeaveAsk(r.answers)).map((r) => r.playerId));
      let applications: {
        id: string;
        username: string;
        rank: string;
        answers: string[];
        createdAt: string;
      }[] = [];
      if (canManage) {
        const rows = await prisma.crewApplication.findMany({
          where: { crewId: crew.id },
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            answers: true,
            createdAt: true,
            player: { select: { username: true, rank: true } }
          }
        });
        applications = rows.filter((r) => !isLeaveAsk(r.answers)).map((r) => ({
          id: r.id,
          username: r.player.username,
          rank: r.player.rank,
          answers: questionsOf(r.answers),
          createdAt: r.createdAt.toISOString()
        }));
      }

      mine = {
        id: crew.id,
        name: crew.name,
        color: crew.color,
        motto: crew.motto ?? "",
        questions: questionsOf(crew.questions),
        bank: crew.bank,
        tax: crew.tax,
        isLeader,
        isCouncil,
        canManage,
        myRole: isLeader ? "leader" : me.crewRole === "council" ? "council" : me.crewRole === "enforcer" ? "enforcer" : "member",
        betrayCost: BETRAY_BULLETS,
        askedToLeave: leaveAsks.has(me.id),
        leaderName: crew.leader.username,
        createdAt: crew.createdAt.toISOString(),
        layers: {
          state: layerState(crew),
          startsAt: crew.layersStartAt ? crew.layersStartAt.toISOString() : null,
          paidUntil: crew.layersPaidUntil ? crew.layersPaidUntil.toISOString() : null,
          fee: LAYER_FEE,
          maxCouncil: MAX_COUNCIL,
          maxEnforcers: MAX_ENFORCERS
        },
        perks: await Promise.all(
          PERKS.map(async (p) => {
            const until = await perkUntil(prisma, crew.id, p.key);
            return { key: p.key, name: p.name, price: p.price, text: p.text, until: until ? new Date(until).toISOString() : null };
          })
        ),
        lockUntil: lockedNow(crew.lockUntil) ? crew.lockUntil!.toISOString() : null,
        members: crew.members
          .map((m) => ({
            username: m.username,
            rank: m.rank,
            isLeader: m.id === crew.leaderId,
            role: m.id === crew.leaderId ? "leader" : m.crewRole === "council" ? "council" : m.crewRole === "enforcer" ? "enforcer" : "member",
            donated: givenBy.get(m.id) ?? 0,
            // Only the leader and council see who has asked to be let go.
            askedToLeave: canManage && leaveAsks.has(m.id),
            dead: m.health <= 0,
            // Seconds before a freshly revived member counts towards a wall again.
            wallIn: m.health > 0 ? wallInSeconds(m) : 0,
            counts: counts(m)
          }))
          .sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || a.username.localeCompare(b.username)),
        applications
      };
    }
  }

  return {
    money: me.money,
    cost: CREW_COST,
    changeCost: CREW_CHANGE_COST,
    maxCrews: MAX_CREWS,
    maxMembers: MAX_MEMBERS,
    crewCount: counted,
    staff: isHeadAdmin(me.user),
    crews: crews.map((c) => ({ id: c.id, name: c.name, color: c.color, members: c._count.members })),
    mine
  };
}
export async function GET(req: Request) {
  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

    const me = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
    if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });

    const params = new URL(req.url).searchParams;

    // The crew ledger: every payment in and out of the crew bank. Only the crew boss (the leader) can see it.
    if (params.get("log")) {
      const p = await prisma.player.findUnique({ where: { id: me.id }, select: { crew: { select: { id: true, leaderId: true } } } });
      if (!p?.crew || p.crew.leaderId !== me.id) {
        return NextResponse.json({ error: "Only the crew boss can see the ledger." }, { status: 403 });
      }
      const crewId = p.crew.id;
      const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const [rows, week] = await Promise.all([
        prisma.crewLog.findMany({ where: { crewId }, orderBy: { createdAt: "desc" }, take: 200 }),
        prisma.crewLog.groupBy({ by: ["kind"], where: { crewId, createdAt: { gte: weekAgo } }, _sum: { amount: true } })
      ]);
      let weekIn = 0;
      let weekOut = 0;
      for (const w of week) {
        const sum = w._sum.amount ?? 0;
        if (CREW_LOG_IN.includes(w.kind)) weekIn += sum;
        else weekOut += sum;
      }
      return NextResponse.json({
        weekIn,
        weekOut,
        rows: rows.map((r) => ({
          id: r.id,
          kind: r.kind,
          into: CREW_LOG_IN.includes(r.kind),
          actor: r.actor,
          target: r.target,
          amount: r.amount,
          note: r.note,
          day: r.day,
          at: r.createdAt.toISOString()
        }))
      });
    }

    // The questionnaire for one crew, shown when you press Apply.
    const apply = params.get("apply");
    if (apply) {
      const crew = await prisma.crew.findUnique({
        where: { id: apply },
        select: { id: true, name: true, color: true, questions: true, _count: { select: { members: true } } }
      });
      if (!crew) return NextResponse.json({ error: "That crew no longer exists." }, { status: 404 });
      const pending = await prisma.crewApplication.findUnique({
        where: { crewId_playerId: { crewId: crew.id, playerId: me.id } },
        select: { id: true }
      });
      return NextResponse.json({
        id: crew.id,
        name: crew.name,
        color: crew.color,
        questions: questionsOf(crew.questions),
        members: crew._count.members,
        maxMembers: MAX_MEMBERS,
        alreadyApplied: Boolean(pending)
      });
    }

    return NextResponse.json(await view(me.id));
  } catch (error) {
    console.error("Crew load failed:", error);
    return NextResponse.json({ error: "Crews could not be loaded." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const __dead = await denyIfDead();
  if (__dead) return __dead;

  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? "");

    const me = await prisma.player.findUnique({
      where: { userId },
      select: { id: true, username: true, money: true, crewId: true, crewRole: true, user: { select: { isAdmin: true, staffRole: true } } }
    });
    if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });

    // Leader or council. Council run the crew day to day; only the leader can promote, demote or disband.
    const manage = async () => {
      if (!me.crewId) return null;
      const c = await prisma.crew.findUnique({ where: { id: me.crewId }, select: { id: true, name: true, leaderId: true } });
      if (!c) return null;
      const leader = c.leaderId === me.id;
      return leader || me.crewRole === "council" ? { ...c, leader } : null;
    };

    // Layer fees come due whenever the crew is touched. While the crew is locked down after a death, nobody can be moved.
    // Money can still come out of the bank (but never while it is in debt).
    if (me.crewId) {
      await settleLayers(prisma, me.crewId);
      const locked = ["kick", "promote", "demote", "leave", "transfer", "disband", "betray", "release", "hardkick"].includes(action) || (action === "review" && body.accept === true);
      if (locked) {
        const row = await prisma.crew.findUnique({ where: { id: me.crewId }, select: { lockUntil: true } });
        if (row && lockedNow(row.lockUntil)) {
          const until = row.lockUntil!.toLocaleTimeString("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit" });
          throw new Refuse(`The crew is locked down after a death. Nobody can join, leave or be moved until ${until}.`);
        }
      }
    }

    let message = "";

    // ---------------------------------------------------------------- start
    if (action === "start") {
      const name = cleanCrewName(body.name);
      if (!name) {
        return NextResponse.json(
          { error: "Pick a name of 3 to 24 characters: letters, numbers, spaces and . ' & -" },
          { status: 400 }
        );
      }
      if (!isCrewColour(body.color)) {
        return NextResponse.json({ error: "Choose a colour for your crew." }, { status: 400 });
      }
      const color = body.color;

      await prisma.$transaction(async (tx) => {
        const player = await tx.player.findUnique({ where: { id: me.id } });
        if (!player) throw new Refuse("Player not found.");
        if (player.crewId) throw new Refuse("You are already in a crew.");
        // The head administrator's crew has its own Staff slot, so it never uses up one of the 10 places.
        if (!isHeadAdmin(me.user) && (await tx.crew.count({ where: COUNTED_CREWS })) >= MAX_CREWS) {
          throw new Refuse(`There are already ${MAX_CREWS} crews. No more can be started.`);
        }
        const taken = await tx.crew.findFirst({
          where: { name: { equals: name, mode: "insensitive" } },
          select: { id: true }
        });
        if (taken) throw new Refuse("A crew with that name already exists.");
        const colourTaken = await tx.crew.findFirst({ where: { color }, select: { id: true } });
        if (colourTaken) throw new Refuse("Another crew is already using that colour. Pick a different one.");

        const paid = await tx.player.updateMany({
          where: { id: me.id, money: { gte: CREW_COST } },
          data: { money: { decrement: CREW_COST } }
        });
        if (paid.count !== 1) throw new Refuse(`Starting a crew costs ${gbp(CREW_COST)}. You don't have enough cash.`);

        const crew = await tx.crew.create({ data: { name, color, leaderId: me.id } });
        await tx.player.update({ where: { id: me.id }, data: { crewId: crew.id } });
        // Anything else you had applied for no longer matters.
        await tx.crewApplication.deleteMany({ where: { playerId: me.id } });
      });
      message = `${name} is yours. You lead the crew.`;
    }

    // ---------------------------------------------------------------- apply
    else if (action === "apply") {
      const crewId = String(body.crewId ?? "");
      const answersIn: unknown[] = Array.isArray(body.answers) ? body.answers : [];

      const crew = await prisma.crew.findUnique({
        where: { id: crewId },
        select: { id: true, name: true, leaderId: true, questions: true, _count: { select: { members: true } } }
      });
      if (!crew) return NextResponse.json({ error: "That crew no longer exists." }, { status: 404 });
      if (me.crewId) return NextResponse.json({ error: "You are already in a crew." }, { status: 400 });
      if (crew._count.members >= MAX_MEMBERS) {
        return NextResponse.json({ error: "That crew is full." }, { status: 400 });
      }

      const questions = questionsOf(crew.questions);
      const answers = questions.map((_, i) => String(answersIn[i] ?? "").trim().slice(0, MAX_ANSWER_LENGTH));
      if (answers.some((a) => a.length === 0)) {
        return NextResponse.json({ error: "Please answer every question." }, { status: 400 });
      }

      const existing = await prisma.crewApplication.findUnique({
        where: { crewId_playerId: { crewId: crew.id, playerId: me.id } },
        select: { id: true }
      });
      if (existing) {
        return NextResponse.json({ error: "You have already applied to that crew." }, { status: 400 });
      }

      await prisma.crewApplication.create({
        data: { crewId: crew.id, playerId: me.id, answers: JSON.parse(JSON.stringify(answers)) }
      });
      await mail(
        crew.leaderId,
        me.username,
        `Crew application: ${me.username}`,
        `${userTag(me.username)} has applied to join ${crew.name}. Open Crew to read the answers and decide.`
      );
      message = `Your application to ${crew.name} has been sent.`;
    }

    // --------------------------------------------------------------- review
    else if (action === "review") {
      const applicationId = String(body.applicationId ?? "");
      const accept = body.accept === true;

      const crew = await manage();
      if (!crew) {
        return NextResponse.json({ error: "Only the leader or the council can do that." }, { status: 403 });
      }

      const app = await prisma.crewApplication.findUnique({
        where: { id: applicationId },
        select: { id: true, crewId: true, playerId: true, player: { select: { username: true, crewId: true } } }
      });
      if (!app || app.crewId !== crew.id) {
        return NextResponse.json({ error: "That application is no longer there." }, { status: 404 });
      }

      if (!accept) {
        await prisma.crewApplication.delete({ where: { id: app.id } });
        await mail(app.playerId, crew.name, `${crew.name}: application declined`, `${crew.name} has turned down your application.`);
        message = `${app.player.username}'s application was declined.`;
      } else {
        await prisma.$transaction(async (tx) => {
          if (app.player.crewId) throw new Refuse("That player has already joined another crew.");
          if ((await tx.player.count({ where: { crewId: crew.id } })) >= MAX_MEMBERS) {
            throw new Refuse("Your crew is full.");
          }
          // A new recruit does not count towards the layers for 24 hours.
          await tx.player.update({ where: { id: app.playerId }, data: { crewId: crew.id, crewRole: "member", crewRevivedAt: new Date() } });
          // Their other applications fall away.
          await tx.crewApplication.deleteMany({ where: { playerId: app.playerId } });
        });
        await mail(app.playerId, crew.name, `Welcome to ${crew.name}`, `${crew.name} has accepted you. You are now a member.`);
        message = `${app.player.username} has joined the crew.`;
      }
    }
    // --------------------------------------------------------------- donate
    else if (action === "donate") {
      const amount = Number(body.amount);
      if (!Number.isSafeInteger(amount) || amount < 1) {
        return NextResponse.json({ error: "Enter a whole number of pounds." }, { status: 400 });
      }
      if (!me.crewId) return NextResponse.json({ error: "You are not in a crew." }, { status: 400 });
      const crewId = me.crewId;

      await prisma.$transaction(async (tx) => {
        const paid = await tx.player.updateMany({
          where: { id: me.id, money: { gte: amount } },
          data: { money: { decrement: amount } }
        });
        if (paid.count !== 1) throw new Refuse("You don't have that much cash.");
        // Donations go in whole. The 10% fee is taken when the leader withdraws.
        await tx.crew.update({ where: { id: crewId }, data: { bank: { increment: amount } } });
        await tx.crewDonation.create({ data: { crewId, playerId: me.id, amount } });
        await crewLog(tx, { crewId, kind: "donate", actor: me.username, amount });
      });
      message = `You put ${gbp(amount)} into the crew bank.`;
    }

    // ------------------------------------------------------------- withdraw
    else if (action === "withdraw") {
      const amount = Number(body.amount);
      if (!Number.isSafeInteger(amount) || amount < 1) {
        return NextResponse.json({ error: "Enter a whole number of pounds." }, { status: 400 });
      }
      const crew = await manage();
      if (!crew) {
        return NextResponse.json({ error: "Only the leader or the council can take money out of the crew bank." }, { status: 403 });
      }

      await prisma.$transaction(async (tx) => {
        const taken = await tx.crew.updateMany({
          where: { id: crew.id, bank: { gte: amount } },
          data: { bank: { decrement: amount } }
        });
        if (taken.count !== 1) throw new Refuse("The crew bank doesn't hold that much.");
        // Whoever takes the money out gets it less the 10% fee.
        const { received, fee } = splitTransfer(amount);
        await tx.player.update({ where: { id: me.id }, data: { money: { increment: received } } });
        await crewLog(tx, { crewId: crew.id, kind: "withdraw", actor: me.username, amount, note: `received ${gbp(received)} after the ${gbp(fee)} fee` });
      });
      const { received: landed, fee } = splitTransfer(amount);
      message = `You took ${gbp(amount)} out of the crew bank. ${gbp(fee)} was taken as the 10% fee, so you received ${gbp(landed)}.`;
    }

    // ----------------------------------------------------------------- edit
        else if (action === "edit") {
      const crew = await manage();
      if (!crew) {
        return NextResponse.json({ error: "Only the leader or the council can change the crew." }, { status: 403 });
      }

      const data: { motto?: string | null; questions?: Prisma.InputJsonValue } = {};
      if (body.motto !== undefined) {
        const motto = String(body.motto ?? "").trim();
        if (motto.length > MAX_MOTTO_LENGTH) {
          return NextResponse.json({ error: `The crew description can be up to ${MAX_MOTTO_LENGTH} characters.` }, { status: 400 });
        }
        data.motto = motto || null;
      }
      if (body.questions !== undefined) {
        data.questions = JSON.parse(JSON.stringify(cleanQuestions(body.questions)));
      }
      await prisma.crew.update({ where: { id: crew.id }, data });
      message = "Saved.";
    }

    // ------------------------------------------------------------------ tax
    else if (action === "tax") {
      const crew = await manage();
      if (!crew || !crew.leader) {
        return NextResponse.json({ error: "Only the leader can set the crew tax." }, { status: 403 });
      }
      const pct = Number(body.tax);
      if (!(CREW_TAX_OPTIONS as readonly number[]).includes(pct)) {
        return NextResponse.json({ error: "The tax can be off, 5%, 10% or 15%." }, { status: 400 });
      }
      await prisma.crew.update({ where: { id: crew.id }, data: { tax: pct } });
      message = pct === 0 ? "Crew tax switched off." : `Crew tax set to ${pct}%.`;
    }

    // --------------------------------------------------------------- rename
    else if (action === "rename") {
      const crew = await manage();
      if (!crew || !crew.leader) {
        return NextResponse.json({ error: "Only the leader can rename the crew." }, { status: 403 });
      }
      const name = cleanCrewName(body.name);
      if (!name) {
        return NextResponse.json(
          { error: "Pick a name of 3 to 24 characters: letters, numbers, spaces and . ' & -" },
          { status: 400 }
        );
      }
      if (name === crew.name) return NextResponse.json({ error: "That is already the crew's name." }, { status: 400 });
      await prisma.$transaction(async (tx) => {
        const taken = await tx.crew.findFirst({
          where: { name: { equals: name, mode: "insensitive" }, id: { not: crew.id } },
          select: { id: true }
        });
        if (taken) throw new Refuse("A crew with that name already exists.");
        const paid = await tx.player.updateMany({
          where: { id: me.id, money: { gte: CREW_CHANGE_COST } },
          data: { money: { decrement: CREW_CHANGE_COST } }
        });
        if (paid.count !== 1) throw new Refuse(`Changing the name costs ${gbp(CREW_CHANGE_COST)}. You don't have enough cash.`);
        await tx.crew.update({ where: { id: crew.id }, data: { name } });
      });
      const others = await prisma.player.findMany({ where: { crewId: crew.id, NOT: { id: me.id } }, select: { id: true } });
      for (const o of others) {
        await mail(o.id, name, `${crew.name} is now ${name}`, `${userTag(me.username)} has renamed the crew. It is now called ${name}.`);
      }
      message = `The crew is now called ${name}. That cost ${gbp(CREW_CHANGE_COST)}.`;
    }

    // -------------------------------------------------------------- recolour
    else if (action === "recolour") {
      const crew = await manage();
      if (!crew || !crew.leader) {
        return NextResponse.json({ error: "Only the leader can change the crew colour." }, { status: 403 });
      }
      if (!isCrewColour(body.color)) return NextResponse.json({ error: "Choose one of the colours." }, { status: 400 });
      const color = body.color;
      await prisma.$transaction(async (tx) => {
        const current = await tx.crew.findUnique({ where: { id: crew.id }, select: { color: true } });
        if (current?.color === color) throw new Refuse("That is already the crew's colour.");
        const colourTaken = await tx.crew.findFirst({ where: { color, id: { not: crew.id } }, select: { id: true } });
        if (colourTaken) throw new Refuse("Another crew is already using that colour.");
        const paid = await tx.player.updateMany({
          where: { id: me.id, money: { gte: CREW_CHANGE_COST } },
          data: { money: { decrement: CREW_CHANGE_COST } }
        });
        if (paid.count !== 1) throw new Refuse(`Changing the colour costs ${gbp(CREW_CHANGE_COST)}. You don't have enough cash.`);
        await tx.crew.update({ where: { id: crew.id }, data: { color } });
      });
      message = `The crew has a new colour. That cost ${gbp(CREW_CHANGE_COST)}.`;
    }

    // ------------------------------------------------------------------- pay
    else if (action === "pay") {
      const amount = Number(body.amount);
      if (!Number.isSafeInteger(amount) || amount < 1) {
        return NextResponse.json({ error: "Enter a whole number of pounds." }, { status: 400 });
      }
      const crew = await manage();
      if (!crew || !crew.leader) {
        return NextResponse.json({ error: "Only the leader can send crew money to members." }, { status: 403 });
      }
      const target = await prisma.player.findFirst({
        where: { username: { equals: String(body.username ?? ""), mode: "insensitive" }, crewId: crew.id },
        select: { id: true, username: true }
      });
      if (!target) return NextResponse.json({ error: "That player isn't in your crew." }, { status: 404 });
      if (target.id === me.id) {
        return NextResponse.json({ error: "To take money for yourself, use Withdraw." }, { status: 400 });
      }
      const { received, fee } = splitTransfer(amount);
      await prisma.$transaction(async (tx) => {
        await lockPlayerId(tx, target.id);
        const taken = await tx.crew.updateMany({
          where: { id: crew.id, bank: { gte: amount } },
          data: { bank: { decrement: amount } }
        });
        if (taken.count !== 1) throw new Refuse("The crew bank doesn't hold that much.");
        await tx.player.update({ where: { id: target.id }, data: { money: { increment: received } } });
        await crewLog(tx, {
          crewId: crew.id,
          kind: "pay",
          actor: me.username,
          target: target.username,
          amount,
          note: `received ${gbp(received)} after the ${gbp(fee)} fee`
        });
      });
      await mail(target.id, crew.name, `${crew.name} sent you ${gbp(received)}`, `${userTag(me.username)} sent you ${gbp(received)} from the crew bank.`);
      message = `You sent ${target.username} ${gbp(amount)} from the crew bank. ${gbp(fee)} was taken as the 10% fee, so they received ${gbp(received)}.`;
    }

    // ---------------------------------------------------------------- pay all
    else if (action === "payall") {
      const amount = Number(body.amount);
      if (!Number.isSafeInteger(amount) || amount < 1) {
        return NextResponse.json({ error: "Enter a whole number of pounds." }, { status: 400 });
      }
      const crew = await manage();
      if (!crew || !crew.leader) {
        return NextResponse.json({ error: "Only the leader can send crew money to members." }, { status: 403 });
      }
      const { received, fee } = splitTransfer(amount);
      let paid: { id: string; username: string }[] = [];
      await prisma.$transaction(async (tx) => {
        // Everyone alive in the crew except the leader. The dead are skipped.
        const people = await tx.player.findMany({
          where: { crewId: crew.id, NOT: { id: me.id }, health: { gt: 0 } },
          select: { id: true, username: true },
          orderBy: { id: "asc" }
        });
        if (people.length === 0) throw new Refuse("There's nobody else alive in the crew to pay.");
        for (const person of people) await lockPlayerId(tx, person.id);
        const total = amount * people.length;
        // All or nothing: if the bank can't cover every member, nobody is paid.
        const taken = await tx.crew.updateMany({
          where: { id: crew.id, bank: { gte: total } },
          data: { bank: { decrement: total } }
        });
        if (taken.count !== 1) {
          throw new Refuse(`${gbp(amount)} each to ${people.length} members needs ${gbp(total)} and the crew bank doesn't hold that, so nothing was sent.`);
        }
        await tx.player.updateMany({ where: { id: { in: people.map((x) => x.id) } }, data: { money: { increment: received } } });
        await crewLog(tx, {
          crewId: crew.id,
          kind: "pay",
          actor: me.username,
          target: `All members (${people.length})`,
          amount: total,
          note: `${people.length} × ${gbp(amount)}; each received ${gbp(received)} after the ${gbp(fee)} fee`
        });
        paid = people;
      });
      for (const person of paid) {
        await mail(person.id, crew.name, `${crew.name} sent you ${gbp(received)}`, `${userTag(me.username)} sent every member ${gbp(amount)} from the crew bank. You received ${gbp(received)}.`);
      }
      message = `You sent ${gbp(amount)} to each of ${paid.length} members from the crew bank (${gbp(amount * paid.length)} in all). The 10% fee was taken, so each received ${gbp(received)}. Dead members are skipped.`;
    }

    // ---------------------------------------------------------------- layers
    else if (action === "layers") {
      const crew = await manage();
      if (!crew || !crew.leader) {
        return NextResponse.json({ error: "Only the leader can switch the layers." }, { status: 403 });
      }
      const row = await prisma.crew.findUnique({
        where: { id: crew.id },
        select: { layersOn: true, layersStartAt: true, layersPaidUntil: true }
      });
      if (!row) return NextResponse.json({ error: "Crew not found." }, { status: 404 });
      if (body.on === true) {
        if (row.layersOn) return NextResponse.json({ error: "The layers are already on." }, { status: 400 });
        await prisma.crew.update({
          where: { id: crew.id },
          data: { layersOn: true, layersStartAt: new Date(Date.now() + LAYER_WARMUP_MS), layersPaidUntil: null }
        });
        message = `Layers switched on. The walls go up in 24 hours, free until then, and you can cancel before. From then on the crew bank pays ${gbp(LAYER_FEE)} every hour. If the bank runs dry it can owe up to ${gbp(CREW_OVERDRAFT)}; past that the whole crew falls.`;
      } else {
        if (!row.layersOn) return NextResponse.json({ error: "The layers are already off." }, { status: 400 });
        const wasUp = layerState(row) === "up";
        await prisma.crew.update({
          where: { id: crew.id },
          data: { layersOn: false, layersStartAt: null, layersPaidUntil: null }
        });
        message = wasUp
          ? "Layers switched off. Everyone in the crew is open to a shot. Switching them on again takes 24 hours."
          : "Layers cancelled.";
      }
          }

    // ------------------------------------------------------------------ gear
    // ----------------------------------------------------------------- perks
    else if (action === "perk") {
      const crew = await manage();
      if (!crew) {
        return NextResponse.json({ error: "Only the leader or the council can spend the crew bank." }, { status: 403 });
      }
      const perk = PERKS.find((p) => p.key === String(body.key ?? ""));
      if (!perk) return NextResponse.json({ error: "There is no such perk." }, { status: 400 });
      let until = 0;
      await prisma.$transaction(async (tx) => {
        const taken = await tx.crew.updateMany({
          where: { id: crew.id, bank: { gte: perk.price } },
          data: { bank: { decrement: perk.price } }
        });
        if (taken.count !== 1) throw new Refuse("The crew bank doesn't hold that much.");
        // Bought again while it is still running: the 7 days are added to the end.
        const base = Math.max(Date.now(), await perkUntil(tx, crew.id, perk.key));
        until = base + PERK_MS;
        const key = perkKey(crew.id, perk.key);
        await tx.setting.upsert({ where: { key }, create: { key, value: String(until) }, update: { value: String(until) } });
        await crewLog(tx, { crewId: crew.id, kind: "perk", actor: me.username, amount: perk.price, note: `${perk.name} for 7 days` });
      });
      message = `${perk.name} is on for the crew until ${new Date(until).toLocaleString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}. ${gbp(perk.price)} came out of the crew bank.`;
    }

    // ------------------------------------------------------------------- gear
    else if (action === "gear") {
      const crew = await manage();
      if (!crew) {
        return NextResponse.json({ error: "Only the leader or the council can spend the crew bank." }, { status: 403 });
      }
      const item = findItem(String(body.kind ?? ""), String(body.key ?? ""));
      if (!item || (item.kind !== "gun" && item.kind !== "protection") || item.gold || item.price < 1) {
        return NextResponse.json({ error: "The crew can't buy that." }, { status: 400 });
      }
      const target = await prisma.player.findFirst({
        where: { username: { equals: String(body.username ?? ""), mode: "insensitive" }, crewId: crew.id },
        select: { id: true, username: true }
      });
      if (!target) return NextResponse.json({ error: "That player isn't in your crew." }, { status: 404 });

      await prisma.$transaction(async (tx) => {
        await lockPlayerId(tx, target.id);
        const t = await tx.player.findUnique({ where: { id: target.id } });
        if (!t) throw new Refuse("Player not found.");
        const type = itemKey(item);
        const already = await tx.inventoryItem.findUnique({ where: { playerId_itemType: { playerId: t.id, itemType: type } } });
        if (already && already.quantity > 0) throw new Refuse(`${t.username} already has the ${item.name}.`);
        const admin = await isAdminUser(t.userId, tx);
        if (!admin && !TESTER_GEAR && item.kind === "gun" && levelOf(t.strengthPts) < (item.strength ?? 0)) {
          throw new Refuse(`${t.username} needs Strength ${item.strength ?? 0} to hold that.`);
        }
        const taken = await tx.crew.updateMany({
          where: { id: crew.id, bank: { gte: item.price } },
          data: { bank: { decrement: item.price } }
        });
        if (taken.count !== 1) throw new Refuse("The crew bank doesn't hold that much.");
        await crewLog(tx, { crewId: crew.id, kind: "gear", actor: me.username, target: t.username, amount: item.price, note: item.name });
        await tx.inventoryItem.upsert({
          where: { playerId_itemType: { playerId: t.id, itemType: type } },
          create: { playerId: t.id, itemType: type, quantity: 1, condition: 100 },
          update: { quantity: 1, condition: 100 }
        });
        // Put it on if their slot is empty or this is better than what they have.
        const slot = slotOf(type);
        const equipped = cleanEquipped(t.equipped);
        const strong = strengthFor(admin, t.strengthPts);
        if (t.equipped !== null && slot && canWield(item, strong)) {
          const wornNow = equipped[slot] ? findByType(equipped[slot] as string) : undefined;
          if (!wornNow || item.value > wornNow.value) {
            equipped[slot] = type;
            await tx.player.update({
              where: { id: t.id },
              data: { equipped: JSON.parse(JSON.stringify(equipped)), protection: equipmentStats(equipped, strong).protection }
            });
          }
        }
      });
      await mail(target.id, crew.name, `${crew.name} bought you the ${item.name}`, `${crew.name} paid for the ${item.name} out of the crew bank. Check your Character panel.`);
      message = `You bought ${target.username} the ${item.name} for ${gbp(item.price)} from the crew bank.`;
    }

    // -------------------------------------------------------------- betray
    // An inside kill: shoot the rung next to yours for a flat BETRAY_BULLETS. It always kills, and the crew turns on
    // you in the same moment, so you die too. Walls don't apply, and there is no detective or travel.
    else if (action === "betray") {
      if (!me.crewId) return NextResponse.json({ error: "You are not in a crew." }, { status: 400 });
      const crewId = me.crewId;
      const name = String(body.username ?? "");
      let crewName = "";
      let fate: "vanished" | "locked" | null = null;
      await prisma.$transaction(async (tx) => {
        const first = await tx.player.findFirst({
          where: { username: { equals: name, mode: "insensitive" }, crewId },
          select: { id: true }
        });
        if (!first) throw new Refuse("That player isn't in your crew.");
        if (first.id === me.id) throw new Refuse("You can't betray yourself.");
        // Lock both men, always in the same order, so two betrayals can't cross.
        for (const id of [me.id, first.id].sort()) await lockPlayerId(tx, id);
        const now = new Date();
        const crew = await tx.crew.findUnique({ where: { id: crewId }, select: { id: true, name: true, leaderId: true } });
        const shooter = await tx.player.findUnique({ where: { id: me.id } });
        const victim = await tx.player.findUnique({ where: { id: first.id } });
        if (!crew || !shooter || !victim || shooter.crewId !== crewId || victim.crewId !== crewId) {
          throw new Refuse("That player isn't in your crew.");
        }
        crewName = crew.name;
        if (shooter.health <= 0) throw new Refuse("You are dead.");
        if (victim.health <= 0) throw new Refuse("He is already dead.");
        // A new recruit, or someone just back from the dead, has to wait 24 hours before they can turn on the crew.
        const wait = wallInSeconds(shooter, now);
        if (wait > 0) {
          const h = Math.floor(wait / 3600);
          const m = Math.ceil((wait % 3600) / 60);
          throw new Refuse(`You are too new to the crew to betray anyone. You can in ${h > 0 ? `${h}h ` : ""}${m}m.`);
        }
        // Someone still under new-player protection can't use it to take out a boss: no betraying until it is over.
        if (isShielded(shooter, now)) throw new Refuse("You are under new-player protection, so you can't betray anyone until it ends.");
        const rung = (p: { id: string; crewRole: string }) =>
          p.id === crew.leaderId ? 3 : p.crewRole === "council" ? 2 : p.crewRole === "enforcer" ? 1 : 0;
        // The nearest rung above or below. An empty rung doesn't count: with no enforcers or council, a member can reach the boss.
        // A rung only stands in the way if someone on it can actually be shot (alive, not shielded, not just back, not in a safe house).
        const rs = rung(shooter);
        const rv = rung(victim);
        if (rs === rv) throw new Refuse("You can only betray someone on a different rung: member, enforcer, council, boss.");
        const everyone = await tx.player.findMany({ where: { crewId }, select: WALL_SELECT });
        const between = everyone.some((m) => {
          const r = rung(m);
          return r > Math.min(rs, rv) && r < Math.max(rs, rv) && counts(m, now);
        });
        if (between) throw new Refuse("There are still men standing between you. You can only reach the nearest rung that is manned.");
        if (isShielded(victim, now)) throw new Refuse("That player is under new-player protection.");
        if (inSafeHouse(victim, now.getTime())) throw new Refuse(`${victim.username} is lying low in a safe house.`);

        const spent = await tx.player.updateMany({
          where: { id: shooter.id, bullets: { gte: BETRAY_BULLETS } },
          data: { bullets: { decrement: BETRAY_BULLETS } }
        });
        if (spent.count !== 1) throw new Refuse(`An inside kill costs ${BETRAY_BULLETS} bullets and you don't have them.`);

        // Both die. The victim by the shot, the shooter by his own crew.
        await tx.player.update({
          where: { id: victim.id },
          data: { health: 0, healthAt: null, diedAt: now, killedBy: `${shooter.username}, his own crew`, lastShotAt: now }
        });
        await tx.player.update({
          where: { id: shooter.id },
          data: { health: 0, healthAt: null, diedAt: now, killedBy: `${crew.name}, his own crew` }
        });
        for (const p of [victim, shooter]) {
          await tx.hunt.updateMany({ where: { hunterId: p.id, status: { in: ["searching", "found"] } }, data: { status: "cancelled" } });
          await tx.hunt.updateMany({ where: { targetId: p.id, status: { in: ["searching", "found"] } }, data: { status: "lost" } });
          await cancelLedOc(tx, p.id, p.username);
          await dropCasinosOf(tx, p.id);
        }
        // The crew: locked down for 2 hours from the first death, or gone altogether if the boss is one of the two.
        fate = await crewOnDeath(tx, { id: victim.id, username: victim.username, crewId }, now);
        const second = await crewOnDeath(tx, { id: shooter.id, username: shooter.username, crewId }, now);
        if (second === "vanished") fate = "vanished";
        await tx.message.create({
          data: {
            toId: victim.id,
            fromName: crew.name,
            subject: "You were betrayed",
            body: `${userTag(shooter.username)} turned on you and shot you dead from inside ${crew.name}. The crew turned on him in return, and he is dead too.`
          }
        });
        if (fate !== "vanished") {
          const watchers = await tx.player.findMany({
            where: { crewId, health: { gt: 0 }, OR: [{ id: crew.leaderId }, { crewRole: "council" }] },
            select: { id: true }
          });
          for (const w of watchers) {
            await tx.message.create({
              data: {
                toId: w.id,
                                fromName: crew.name,
                subject: "Blood inside the crew",
                body: `${userTag(shooter.username)} shot ${userTag(victim.username)} dead from inside ${crew.name}, and the crew shot him down for it. Both are dead.`
              }
            });
          }
        }
        message = `You shot ${victim.username} dead from inside ${crew.name}. The crew turned on you and you are dead too.${fate === "vanished" ? " With the boss gone, the crew is finished." : ""}`;
      });
    }

    // ----------------------------------------------------------------- kick
    else if (action === "kick") {
      const name = String(body.username ?? "");
      const crew = await manage();
      if (!crew) {
        return NextResponse.json({ error: "Only the leader or the council can remove members." }, { status: 403 });
      }
      const target = await prisma.player.findFirst({
        where: { username: { equals: name, mode: "insensitive" }, crewId: crew.id },
        select: { id: true, username: true, crewRole: true }
      });
      if (!target) return NextResponse.json({ error: "That player isn't in your crew." }, { status: 404 });
      if (target.id === me.id) {
        return NextResponse.json({ error: "You can't remove yourself. Disband the crew instead." }, { status: 400 });
      }
      // Council can remove members only. The leader can remove anyone.
      if (!crew.leader && target.crewRole === "council") {
        return NextResponse.json({ error: "Only the leader can remove a council member." }, { status: 403 });
      }
      await prisma.crewApplication.deleteMany({ where: { playerId: target.id, crewId: crew.id } });
      await prisma.player.update({ where: { id: target.id }, data: { crewId: null, crewRole: "member" } });
      await mail(target.id, crew.name, `Removed from ${crew.name}`, `You have been removed from ${crew.name}.`);
      message = `${target.username} has been removed.`;
    }

    // ------------------------------------------- hard kick: thrown out and stripped (leader only)
    else if (action === "hardkick") {
      const crew = await manage();
      if (!crew || !crew.leader) {
        return NextResponse.json({ error: "Only the leader can throw a man out the hard way." }, { status: 403 });
      }
      const target = await prisma.player.findFirst({
        where: { username: { equals: String(body.username ?? ""), mode: "insensitive" }, crewId: crew.id },
        select: { id: true, username: true }
      });
      if (!target) return NextResponse.json({ error: "That player isn't in your crew." }, { status: 404 });
      if (target.id === me.id) return NextResponse.json({ error: "You can't throw yourself out." }, { status: 400 });
      await prisma.$transaction(async (tx) => {
        await stripOnExit(tx, target.id);
        await tx.crewApplication.deleteMany({ where: { playerId: target.id, crewId: crew.id } });
        await tx.player.update({ where: { id: target.id }, data: { crewId: null, crewRole: "member" } });
      });
      await mail(
        target.id,
        crew.name,
        `Thrown out of ${crew.name}`,
        `${crew.name} threw you out. They beat you, stripped you of every gun and every piece of protection you owned, and left you at 1% health in the street.`
      );
      message = `${target.username} was thrown out the hard way. He has 1% health and no guns or protection.`;
    }

    // ------------------------------------- ask to be let go: a clean exit, if the boss or council agree
    else if (action === "askleave") {
      if (!me.crewId) return NextResponse.json({ error: "You are not in a crew." }, { status: 400 });
      const crew = await prisma.crew.findUnique({ where: { id: me.crewId }, select: { leaderId: true, name: true } });
      if (crew && crew.leaderId === me.id) {
        return NextResponse.json({ error: "A leader can't leave. Disband the crew instead." }, { status: 400 });
      }
      const existing = await prisma.crewApplication.findUnique({ where: { crewId_playerId: { crewId: me.crewId, playerId: me.id } } });
      if (!existing) {
        await prisma.crewApplication.create({ data: { crewId: me.crewId, playerId: me.id, answers: { leave: true } } });
      }
      message = "You have asked to be let go. If the boss or council agree, you walk out clean. If you would rather not wait, you can still leave the hard way.";
    } else if (action === "cancelleave") {
      if (!me.crewId) return NextResponse.json({ error: "You are not in a crew." }, { status: 400 });
      await prisma.crewApplication.deleteMany({ where: { playerId: me.id, crewId: me.crewId } });
      message = "You took back your request.";
    }

    // ------------------------------------------------ release: grant a man's request, no penalty
    else if (action === "release") {
      const crew = await manage();
      if (!crew) {
        return NextResponse.json({ error: "Only the leader or the council can let a man go." }, { status: 403 });
      }
      const target = await prisma.player.findFirst({
        where: { username: { equals: String(body.username ?? ""), mode: "insensitive" }, crewId: crew.id },
        select: { id: true, username: true, crewRole: true }
      });
      if (!target) return NextResponse.json({ error: "That player isn't in your crew." }, { status: 404 });
      if (target.id === me.id) return NextResponse.json({ error: "You can't let yourself go." }, { status: 400 });
      if (!crew.leader && target.crewRole === "council") {
        return NextResponse.json({ error: "Only the leader can let a council member go." }, { status: 403 });
      }
      const ask = await prisma.crewApplication.findUnique({ where: { crewId_playerId: { crewId: crew.id, playerId: target.id } } });
      if (!ask || !isLeaveAsk(ask.answers)) {
        return NextResponse.json({ error: "He hasn't asked to leave." }, { status: 400 });
      }
      await prisma.crewApplication.deleteMany({ where: { playerId: target.id, crewId: crew.id } });
      await prisma.player.update({ where: { id: target.id }, data: { crewId: null, crewRole: "member" } });
      await mail(target.id, crew.name, `${crew.name} let you go`, `${crew.name} agreed to let you go. You walked out clean, with everything you had.`);
      message = `${target.username} has been let go, clean.`;
    }

    // ------------------------------------------------------- promote / demote
    else if (action === "promote" || action === "demote") {
      const crew = await manage();
      if (!crew || !crew.leader) {
        return NextResponse.json({ error: "Only the leader can promote or demote." }, { status: 403 });
      }
      const target = await prisma.player.findFirst({
        where: { username: { equals: String(body.username ?? ""), mode: "insensitive" }, crewId: crew.id },
        select: { id: true, username: true, crewRole: true }
      });
      if (!target) return NextResponse.json({ error: "That player isn't in your crew." }, { status: 404 });
      if (target.id === me.id) return NextResponse.json({ error: "You are already the leader." }, { status: 400 });
      const up = action === "promote";
      // The ladder: member, enforcer, council. Promote climbs one rung, demote drops one.
      const rung = target.crewRole === "council" ? 2 : target.crewRole === "enforcer" ? 1 : 0;
      const next = up ? rung + 1 : rung - 1;
      if (next > 2) return NextResponse.json({ error: "They are already on the council." }, { status: 400 });
      if (next < 0) return NextResponse.json({ error: "They are already a member." }, { status: 400 });
      const newRole = next === 2 ? "council" : next === 1 ? "enforcer" : "member";
      if (newRole === "council" && (await prisma.player.count({ where: { crewId: crew.id, crewRole: "council" } })) >= MAX_COUNCIL) {
        return NextResponse.json({ error: `The council is full: ${MAX_COUNCIL} members at most.` }, { status: 400 });
      }
      if (newRole === "enforcer" && (await prisma.player.count({ where: { crewId: crew.id, crewRole: "enforcer" } })) >= MAX_ENFORCERS) {
        return NextResponse.json({ error: `The enforcers are full: ${MAX_ENFORCERS} at most.` }, { status: 400 });
      }
      await prisma.player.update({ where: { id: target.id }, data: { crewRole: newRole } });
      const place = newRole === "council" ? "on the council" : newRole === "enforcer" ? "an enforcer" : "a member";
      await mail(
        target.id,
        crew.name,
        up ? `Promoted in ${crew.name}` : `Demoted in ${crew.name}`,
        `You are now ${place} of ${crew.name}.`
      );
      message = `${target.username} is now ${place}.`;
    }

    // ---------------------------------------------------------------- leave
    else if (action === "leave") {
      if (!me.crewId) return NextResponse.json({ error: "You are not in a crew." }, { status: 400 });
      const crew = await prisma.crew.findUnique({ where: { id: me.crewId }, select: { leaderId: true, name: true } });
      if (crew && crew.leaderId === me.id) {
        return NextResponse.json({ error: "A leader can't leave. Disband the crew instead." }, { status: 400 });
      }
      const crewIdNow = me.crewId;
      await prisma.$transaction(async (tx) => {
        await stripOnExit(tx, me.id);
        await tx.crewApplication.deleteMany({ where: { playerId: me.id, crewId: crewIdNow } });
        await tx.player.update({ where: { id: me.id }, data: { crewId: null, crewRole: "member" } });
      });
      message = `You walked out on ${crew?.name ?? "the crew"}. They stripped you of every gun and every piece of protection you owned, and you are left at 1% health.`;
    }

    // ------------------------------------------------------------- transfer
    else if (action === "transfer") {
      const crew = await manage();
      if (!crew || !crew.leader) {
        return NextResponse.json({ error: "Only the leader can hand over the crew." }, { status: 403 });
      }
      const target = await prisma.player.findFirst({
        where: { username: { equals: String(body.username ?? ""), mode: "insensitive" }, crewId: crew.id },
        select: { id: true, username: true, crewRole: true }
      });
      if (!target) return NextResponse.json({ error: "That player isn't in your crew." }, { status: 404 });
      if (target.id === me.id) return NextResponse.json({ error: "You already lead this crew." }, { status: 400 });
      if (target.crewRole !== "council") return NextResponse.json({ error: "Promote them to the council first." }, { status: 400 });
      await prisma.$transaction([
        prisma.crew.update({ where: { id: crew.id }, data: { leaderId: target.id } }),
        prisma.player.update({ where: { id: target.id }, data: { crewRole: "member" } }),
        prisma.player.update({ where: { id: me.id }, data: { crewRole: "council" } })
      ]);
      await mail(target.id, crew.name, `You now lead ${crew.name}`, `${userTag(me.username)} has handed you leadership of ${crew.name}.`);
      message = `${target.username} now leads ${crew.name}. You are on the council.`;
    }

    // -------------------------------------------------------------- disband
    else if (action === "disband") {
      const crew = me.crewId
        ? await prisma.crew.findUnique({ where: { id: me.crewId }, select: { id: true, name: true, leaderId: true, bank: true } })
        : null;
      if (!crew || crew.leaderId !== me.id) {
        return NextResponse.json({ error: "Only the leader can disband the crew." }, { status: 403 });
      }
      const others = await prisma.player.findMany({
        where: { crewId: crew.id, NOT: { id: me.id } },
        select: { id: true }
      });
      await prisma.$transaction(async (tx) => {
        // Whatever is left in the crew bank goes to the leader.
        const fresh = await tx.crew.findUnique({ where: { id: crew.id }, select: { bank: true } });
        if (fresh && fresh.bank > 0) {
          await tx.player.update({ where: { id: me.id }, data: { money: { increment: fresh.bank } } });
        }
        await tx.player.update({ where: { id: me.id }, data: { crewId: null } });
        // The crew's private forum goes with it.
        await tx.forumTopic.deleteMany({ where: { category: `CREW:${crew.id}` } });
        await tx.crew.delete({ where: { id: crew.id } });
      });
      for (const o of others) {
        await mail(o.id, crew.name, `${crew.name} has been disbanded`, `${crew.name} was disbanded by its leader.`);
      }
      message = `${crew.name} has been disbanded.`;
    } else {
      return NextResponse.json({ error: "Unknown action." }, { status: 400 });
    }

    return NextResponse.json({ ok: true, message, ...(await view(me.id)) });
  } catch (error) {
    if (error instanceof Refuse) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Crew action failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
