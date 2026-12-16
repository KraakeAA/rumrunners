import type { Prisma } from "@prisma/client";
import { rankForLevel, TOP_RANK_LEVEL } from "@/lib/ranks";
import { carModel, makePlate } from "@/lib/era";

type Db = Prisma.TransactionClient;

// What each rank pays the moment you reach it. Level 1 (Scum) is where everyone starts, so it has none.
// The top rank also gets the Wolseley Police Car. No gold: gold stays rare.
type Reward = { cash: number; bullets: number; car?: string };

export const PROMOTION_REWARDS: Record<number, Reward> = {
  2: { cash: 2_500, bullets: 50 },
  3: { cash: 5_000, bullets: 100 },
  4: { cash: 10_000, bullets: 200 },
  5: { cash: 20_000, bullets: 300 },
  6: { cash: 40_000, bullets: 500 },
  7: { cash: 75_000, bullets: 750 },
  8: { cash: 125_000, bullets: 1_000 },
  9: { cash: 200_000, bullets: 1_500 },
  10: { cash: 350_000, bullets: 2_000 },
  11: { cash: 500_000, bullets: 3_000 },
  12: { cash: 750_000, bullets: 4_000 },
  [TOP_RANK_LEVEL]: { cash: 1_000_000, bullets: 5_000, car: "police_wolseley" }
};

const n = (x: number) => x.toLocaleString("en-GB");

// Pays the rewards for every rank gained (a big XP jump can pass more than one)
// and sends the player a letter listing what they received.
export async function notifyPromotion(
  tx: Db,
  playerId: string,
  oldLevel: number,
  newLevel: number
) {
  if (newLevel <= oldLevel) return;

  const player = await tx.player.findUnique({ where: { id: playerId }, select: { currentCity: true } });
  if (!player) return;

  let cash = 0;
  let bullets = 0;
  const cars: string[] = [];
  const lines: string[] = [];

  for (let level = oldLevel + 1; level <= newLevel; level++) {
    const r = PROMOTION_REWARDS[level];
    if (!r) continue;
    cash += r.cash;
    bullets += r.bullets;
    const parts = [`£${n(r.cash)}`, `${n(r.bullets)} bullets`];
    if (r.car) {
      const model = carModel(r.car);
      const name = model?.name ?? r.car;
      cars.push(r.car);
      parts.push(`a ${name}`);
    }
    lines.push(`${rankForLevel(level)}: ${parts.join(", ")}`);
  }

  if (cash || bullets) {
    await tx.player.update({
      where: { id: playerId },
      data: {
        money: { increment: cash },
        bullets: { increment: bullets }
      }
    });
  }

  const now = new Date();
  for (const key of cars) {
    await tx.car.create({
      data: {
        ownerId: playerId,
        model: key,
        originCity: player.currentCity,
        city: player.currentCity,
        heat: 0,
        plate: makePlate(player.currentCity),
        damage: 0,
        heatAt: now,
        sweptAt: now,
        plateChanged: true,
        hasShipped: true
      }
    });
  }

  const rank = rankForLevel(newLevel);
  const rewards = lines.length
    ? `\n\nYou've received:\n${lines.map((l) => `• ${l}`).join("\n")}${cars.length ? "\n\nThe car is waiting for you on the Cars page." : ""}`
    : "";

  await tx.message.create({
    data: {
      toId: playerId,
      fromName: "The Underworld",
      subject: "You were promoted",
      body: `You were promoted to ${rank}. Harder jobs and bigger rewards are open to you now, and your energy tank has grown.${rewards}`
    }
  });
}
