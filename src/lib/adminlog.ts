import { prisma } from "@/lib/prisma";

// Writes one line to the staff activity log. Never lets a logging problem break the action itself.
export async function logAdmin(
  adminId: string,
  adminName: string,
  action: string,
  targetName: string,
  detail: string,
  kind = "",
  amount = 0
) {
  try {
    await prisma.adminLog.create({
      data: { adminId, adminName, action, targetName, detail: detail.slice(0, 1000), kind, amount }
    });
  } catch (error) {
    console.error("Admin log failed:", error);
  }
}

// How the log is grouped in the head administrator's filter.
export const LOG_GROUPS: Record<string, string[]> = {
  money: ["adjust", "wipemoney", "wipeall", "plinko", "givecar", "removecar", "giveproperty", "removeproperty", "referral-pay"],
  player: ["addxp", "setrank", "setgym", "refillenergy", "removeshield", "clearheat", "resetoc", "setstaff", "setcaps", "renameplayer", "renamecrew"],
  moderation: ["deleteplayer", "disbandcrew", "crewremove", "ban", "unban", "removeemail", "verifyemail", "revive", "release", "letter", "referral-reject", "referral-claims", "viewletters"]
};

// What an admin below the head administrator can hand out in any 24 hours. The head administrator has no limit
// and can change these numbers from the Admin page. They are kept in the Setting table.
export type AdminCaps = { cash: number; bullets: number; cars: number; properties: number };
export const DEFAULT_ADMIN_CAPS: AdminCaps = { cash: 100_000_000, bullets: 1_000_000, cars: 3, properties: 1 };

const cleanCap = (v: unknown, fallback: number) => {
  const x = Number(v);
  return Number.isFinite(x) && x >= 0 ? Math.min(1_000_000_000_000_000, Math.floor(x)) : fallback;
};

export async function getAdminCaps(): Promise<AdminCaps> {
  const row = await prisma.setting.findUnique({ where: { key: "adminCaps" } });
  let saved: Partial<Record<keyof AdminCaps, unknown>> = {};
  try {
    saved = row ? JSON.parse(row.value) : {};
  } catch {
    saved = {};
  }
  return {
    cash: cleanCap(saved.cash, DEFAULT_ADMIN_CAPS.cash),
    bullets: cleanCap(saved.bullets, DEFAULT_ADMIN_CAPS.bullets),
    cars: cleanCap(saved.cars, DEFAULT_ADMIN_CAPS.cars),
    properties: cleanCap(saved.properties, DEFAULT_ADMIN_CAPS.properties)
  };
}

export async function saveAdminCaps(input: Partial<Record<keyof AdminCaps, unknown>>): Promise<AdminCaps> {
  const current = await getAdminCaps();
  const next: AdminCaps = {
    cash: cleanCap(input.cash, current.cash),
    bullets: cleanCap(input.bullets, current.bullets),
    cars: cleanCap(input.cars, current.cars),
    properties: cleanCap(input.properties, current.properties)
  };
  const value = JSON.stringify(next);
  await prisma.setting.upsert({ where: { key: "adminCaps" }, update: { value }, create: { key: "adminCaps", value } });
  return next;
}

// How much of a kind of value this admin has handed out in the last 24 hours.
export async function givenInLastDay(adminId: string, kind: string): Promise<number> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const sum = await prisma.adminLog.aggregate({ where: { adminId, kind, createdAt: { gte: since } }, _sum: { amount: true } });
  return sum._sum.amount ?? 0;
}
