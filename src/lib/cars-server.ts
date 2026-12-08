import type { Prisma } from "@prisma/client";

type Db = Pick<Prisma.TransactionClient, "car">;
type OcDb = Pick<Prisma.TransactionClient, "ocSlot">;

// The player's equipped car, if it can be used right now: they still own it, it isn't held by the
// Escrow agent, it isn't on a freight train, and (when a city is given) it is in that city.
export async function equippedCar(
  db: Db,
  playerId: string,
  equippedCarId: string | null | undefined,
  city?: string
) {
  if (!equippedCarId) return null;
  const car = await db.car.findFirst({ where: { id: equippedCarId, ownerId: playerId, escrowId: null } });
  if (!car) return null;
  if (car.shipArrivesAt && car.shipArrivesAt.getTime() > Date.now()) return null;
  if (city !== undefined && car.city !== city) return null;
  return car;
}

// True while the car is lined up as the driver's car in an organised crime job.
export async function carInJob(db: OcDb, carId: string): Promise<boolean> {
  const slot = await db.ocSlot.findFirst({ where: { carId }, select: { id: true } });
  return !!slot;
}
