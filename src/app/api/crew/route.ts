import { denyIfDead } from "@/lib/alive";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { splitTransfer } from "@/lib/fees";
import { getSessionUserId } from "@/lib/session";
import {
  CREW_COST,
  MAX_ANSWER_LENGTH,
  MAX_CREWS,
  MAX_MEMBERS,
  MAX_MOTTO_LENGTH,
  cleanCrewName,
  cleanQuestions,
  isCrewColour,
  questionsOf
} from "@/lib/crew";

class Refuse extends Error {}

const ROLE_ORDER: Record<string, number> = { leader: 0, council: 1, member: 2 };

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;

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
    select: { id: true, username: true, money: true, crewId: true, crewRole: true }
  });
  if (!me) return null;

  const crews = await prisma.crew.findMany({
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, color: true, _count: { select: { members: true } } }
  });

  let mine = null;
  if (me.crewId) {
    const crew = await prisma.crew.findUnique({
      where: { id: me.crewId },
      select: {
        id: true,
        name: true,
        color: true,
        motto: true,
        questions: true,
        bank: true,
        leaderId: true,
        createdAt: true,
        leader: { select: { username: true } },
        members: { select: { id: true, username: true, rank: true, rankLevel: true, crewRole: true } }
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
        applications = rows.map((r) => ({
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
        isLeader,
        isCouncil,
        canManage,
        leaderName: crew.leader.username,
        createdAt: crew.createdAt.toISOString(),
        members: crew.members
          .map((m) => ({
            username: m.username,
            rank: m.rank,
            isLeader: m.id === crew.leaderId,
            role: m.id === crew.leaderId ? "leader" : m.crewRole === "council" ? "council" : "member",
            donated: givenBy.get(m.id) ?? 0
          }))
          .sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || a.username.localeCompare(b.username)),
        applications
      };
    }
  }

  return {
    money: me.money,
    cost: CREW_COST,
    maxCrews: MAX_CREWS,
    maxMembers: MAX_MEMBERS,
    crewCount: crews.length,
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

    // The questionnaire for one crew, shown when you press Apply.
    const apply = new URL(req.url).searchParams.get("apply");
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
      select: { id: true, username: true, money: true, crewId: true, crewRole: true }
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
        if ((await tx.crew.count()) >= MAX_CREWS) {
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
        `${me.username} has applied to join ${crew.name}. Open Crew to read the answers and decide.`
      );
      message = `Your application to ${crew.name} has been sent.`;
    }
