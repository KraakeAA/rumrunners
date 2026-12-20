// Cities whose casinos are staff-only: admins and moderators gamble here and nowhere else, and players are turned away.
// Because they are staff-run, these casinos are left out of every statistic and money total, and their wealth isn't shown.
export const STAFF_ONLY_CASINO_CITIES = ["Glasgow"];

// Staff levels: 0 player, 1 helper (tickets), 2 moderator (tickets, bans, reports), 3 admin (everything).
export function staffLevel(user: { isAdmin: boolean; staffRole?: string | null } | null | undefined): number {
  if (!user) return 0;
  if (user.isAdmin) return 3;
  if (user.staffRole === "MODERATOR") return 2;
  if (user.staffRole === "HELPER") return 1;
  return 0;
}

// The head administrator is an admin (level 3) with staffRole "HEAD_ADMIN". Only they can hand out gold,
// make other head administrators, or change one, and only their crew uses the separate Staff slot.
// Only this player can ever be the head administrator.
export const HEAD_ADMIN_USERNAME = "Lawyer";

export function isHeadAdmin(user: { isAdmin: boolean; staffRole?: string | null } | null | undefined): boolean {
  return !!user && user.isAdmin && user.staffRole === "HEAD_ADMIN";
}

export const STAFF_NAMES = ["", "Helper", "Moderator", "Admin"];

// Help ticket categories. minLevel is the lowest staff level that can see tickets in it.
export const TICKET_CATEGORIES: { key: string; label: string; minLevel: number }[] = [
  { key: "auto_theft", label: "Auto Theft", minLevel: 1 },
  { key: "bank", label: "Bank", minLevel: 1 },
  { key: "bootlegging", label: "Bootlegging / Booze Runs", minLevel: 1 },
  { key: "smuggling", label: "Smuggling", minLevel: 1 },
  { key: "casino", label: "Casino", minLevel: 1 },
  { key: "crimes", label: "Crimes", minLevel: 1 },
  { key: "escrow", label: "Escrow", minLevel: 1 },
  { key: "gold", label: "Gold / Marketplace", minLevel: 2 },
  { key: "oc", label: "Organised Crime", minLevel: 1 },
  { key: "crew", label: "Crew Issues", minLevel: 2 },
  { key: "report", label: "Report a Player", minLevel: 2 },
  { key: "bug", label: "Bug or Exploit", minLevel: 3 },
  { key: "other", label: "Other", minLevel: 1 }
];

// Admins and moderators can't be searched for, hunted, or put on the hitlist, and so can't be killed.
export function isHiddenStaff(user: { isAdmin: boolean; staffRole?: string | null } | null | undefined): boolean {
  return staffLevel(user) >= 2;
}

// Prisma filter for player queries that should leave admins and moderators out.
// The test accounts from the tester kit (see api/testkit) are never listed either: their email ends in this.
export const TEST_ACCOUNT_DOMAIN = "@dummy.invalid";
export const NOT_TEST_ACCOUNT = { email: { not: { endsWith: TEST_ACCOUNT_DOMAIN } } };

export const NOT_HIDDEN_STAFF = {
  isAdmin: false,
  ...NOT_TEST_ACCOUNT,
  OR: [{ staffRole: null }, { staffRole: { not: "MODERATOR" } }]
};
