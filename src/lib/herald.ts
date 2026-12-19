// The Daily Herald: a newspaper written from what happened in the game on one UK day.
// Server only. Everything here comes from records the game already keeps; nothing private is printed
// (killers are named only once the game has made it public, and fortunes are given as wealth titles, never sums).
// From STAFF_HIDDEN_FROM on, admins and moderators are never reported: nothing they do, win, own or suffer makes the paper.
// Editions for earlier days are left as they were printed.
import { prisma } from "@/lib/prisma";
import { STORY_NAMES } from "@/lib/storynames";
import { NOT_HIDDEN_STAFF } from "@/lib/staff";
import { wealthStatus } from "@/lib/wealth";
import { carModel } from "@/lib/era";
import { activeSpike, boozeByKey } from "@/lib/booze";
import { activeSmokeSpike, smokeByKey } from "@/lib/smokes";

export type Story = { kicker: string; headline: string; deck?: string; body: string[]; image?: string; caption?: string };
export type Edition = {
  day: string; // 2026-12-16
  dateLine: string; // WEDNESDAY, 16 DECEMBER 1932
  number: number;
  edition: string; // "Late Edition" for today, "Final Edition" for a past day
  today: boolean;
  weather: string;
  lead: Story;
  stories: Story[];
  stopPress: string[];
  obituaries: { name: string; rank: string; city: string; words: string | null; killer: string | null }[];
  blotter: { crimes: number; won: number; jailed: number | null; busts: { name: string; number: number; freed: string }[] };
  wanted: { name: string; amount: number }[];
  bountiesPaid: { hunter: string; target: string; amount: number }[];
  rich: { name: string; status: string }[];
  dons: { city: string; name: string }[];
  market: { gold: number | null; goldSales: number; casinoTake: number; spikes: string[] };
  bigWins: { name: string; game: string; bet: number; payout: number }[];
  auctions: { what: string; price: number; currency: string; buyer: string }[];
  football: { home: string; away: string; hg: number; ag: number; comp: string }[];
  lottery: { winner: string | null; prize: number; tickets: number } | null;
  promotions: { name: string; rank: string }[];
  arrivals: { names: string[]; count: number };
  missions: { name: string; n: number; title: string }[];
  classifieds: { title: string; by: string }[];
  ads: { head: string; body: string }[];
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];
// The first UK day on which admins and moderators are kept out of the paper.
const STAFF_HIDDEN_FROM = "2026-12-16";
// The paper's first issue: edition numbers count from here.
const FIRST_ISSUE = Date.UTC(2026, 11, 16);
const gbp = (n: number) => `£${Math.round(n).toLocaleString("en-GB")}`;
const tag = (name: string) => `[[${name}]]`;

// Today's date in the UK, like "2026-12-16".
export function ukDay(d = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

// The first moment of a UK day, as a real time (handles GMT and BST).
function ukDayStart(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  const guess = new Date(Date.UTC(y, m - 1, d, 12));
  const london = new Date(guess.toLocaleString("en-US", { timeZone: "Europe/London" }));
  const utc = new Date(guess.toLocaleString("en-US", { timeZone: "UTC" }));
  const offset = london.getTime() - utc.getTime();
  return new Date(Date.UTC(y, m - 1, d) - offset);
}

// A small seeded random, so the same day always reads the same way.
function rngFor(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

const WEATHER = [
  "Fog thick on the river by dusk. Gas lamps lit at four.",
  "Rain, then more rain. Umbrellas advised in all five cities.",
  "A bitter wind off the North Sea. Coal merchants rejoice.",
  "Bright but cold. Frost on the cobbles before dawn.",
  "Drizzle in Manchester, as is customary.",
  "Grey skies over the Clyde. Showers spreading south.",
  "A pea-souper expected in London tonight. Mind your pockets.",
  "Mild and damp. Good weather for hiding things."
];

const ADS = [
  { head: "THE CROOKED ANCHOR, WAPPING", body: "Ales, stouts and no questions. Ask for Nell. Snug available for private business." },
  { head: "BRANDT & CO., TURF ACCOUNTANTS", body: "Fair odds on every meeting in the land. Digbeth, Birmingham. Credit for gentlemen of good character." },
  { head: "WEBLEY & SCOTT REVOLVERS", body: "The choice of officers and sensible citizens alike. Now at the Store in all five cities." },
  { head: "DR. FAIRBANKS' NERVE TONIC", body: "For shaken hands and sleepless nights. Steadies the nerve before any undertaking." },
  { head: "SAFE DEPOSIT AT THE LOCAL BANK", body: "Three per cent a day on every deposit. What the coppers can't see, they can't seize." },
  { head: "SPEAKEASY? WHAT SPEAKEASY?", body: "There is no bar in the cellar. It does not open at six. Eddie does not know you." },
  { head: "MOTOR CARS WANTED", body: "Any make, any condition, no paperwork required. Cash paid. Enquire at the Auction House." },
  { head: "THE BLUE PARROT, MANCHESTER", body: "Miss Ruby Lark sings nightly. Two sets. Dress smartly; keep your voice down." },
  { head: "HOSPITAL CARE, REASONABLE RATES", body: "Bullet wounds, razor cuts, unfortunate falls. One pound per point. Discretion assured." },
  { head: "LOST: ONE CONSCIENCE", body: "Last seen in Clerkenwell. No reward offered. Finder may keep it." }
];

function pick<T>(r: () => number, list: T[]): T {
  return list[Math.floor(r() * list.length)];
}

export async function buildEdition(day: string): Promise<Edition> {
  const now = new Date();
  const today = day === ukDay(now);
  const from = ukDayStart(day);
  const nextDay = new Date(from.getTime() + 36 * 3_600_000);
  const to = today ? now : ukDayStart(ukDay(nextDay));
  const when = { gte: from, lt: to };
  const r = rngFor(`herald:${day}`);
  const hideStaff = day >= STAFF_HIDDEN_FROM;
  // Who may be named in the rich list. Before STAFF_HIDDEN_FROM only admins were left off it.
  const richUser = hideStaff ? NOT_HIDDEN_STAFF : { isAdmin: false };

  const [
    deathsAll,
    ocRows,
    bigWinsAll,
    casinoSum,
    wantedAll,
    paidAll,
    bustsAll,
    promosAll,
    missionMailAll,
    arrivalsAll,
    arrivalCount,
    richCash,
    richBank,
    goldSale,
    goldSales,
    lots,
    lotteryAll,
    matches,
    crimes,
    crimesWon,
    jailed,
    titlesAll,
    classifiedsAll
  ] = await Promise.all([
    prisma.pastLife.findMany({ where: { diedAt: when }, orderBy: { diedAt: "desc" }, take: 8 }),
    prisma.ocRecord.findMany({ where: { createdAt: when, amount: { gt: 0 } }, orderBy: { vault: "desc" }, take: 40, include: { player: { select: { username: true } } } }),
    prisma.casinoLog.findMany({ where: { createdAt: when, payout: { gt: 0 } }, orderBy: { payout: "desc" }, take: 5, include: { player: { select: { username: true, isNpc: true } } } }),
    // The casinos' takings. From STAFF_HIDDEN_FROM on, staff bets (only ever placed in the staff-run casinos) are left out.
    prisma.casinoLog.aggregate({ where: { createdAt: when, ...(hideStaff ? { player: { user: NOT_HIDDEN_STAFF } } : {}) }, _sum: { bet: true, payout: true } }),
    prisma.bounty.groupBy({ by: ["targetName"], where: { status: "active" }, _sum: { amount: true }, orderBy: { _sum: { amount: "desc" } }, take: 3 }),
    prisma.bounty.findMany({ where: { status: "paid", resolvedAt: when }, orderBy: { amount: "desc" }, take: 5 }),
    prisma.bustMilestone.findMany({ where: { createdAt: when, number: { gte: 10 } }, orderBy: { number: "desc" }, take: 5, include: { player: { select: { username: true } } } }),
    prisma.message.findMany({ where: { createdAt: when, fromName: "The Underworld", subject: "You were promoted", to: { isNpc: false } }, orderBy: { createdAt: "desc" }, take: 12, include: { to: { select: { username: true } } } }),
    prisma.message.findMany({ where: { createdAt: when, fromName: "Nell Hartigan", subject: { startsWith: "Mission " } }, orderBy: { createdAt: "desc" }, take: 12, include: { to: { select: { username: true } } } }),
    prisma.player.findMany({ where: { createdAt: when, isNpc: false }, orderBy: { createdAt: "desc" }, take: 8, select: { username: true } }),
    prisma.player.count({ where: { createdAt: when, isNpc: false, ...(hideStaff ? { user: NOT_HIDDEN_STAFF } : {}) } }),
    prisma.player.findMany({ where: { isNpc: false, health: { gt: 0 }, user: richUser }, orderBy: { money: "desc" }, take: 15, select: { username: true, money: true, bank: true } }),
    prisma.player.findMany({ where: { isNpc: false, health: { gt: 0 }, user: richUser }, orderBy: { bank: "desc" }, take: 15, select: { username: true, money: true, bank: true } }),
    prisma.goldSale.findFirst({ where: { createdAt: { lt: to } }, orderBy: { createdAt: "desc" }, select: { price: true } }),
    prisma.goldSale.count({ where: { createdAt: when } }),
    prisma.auctionLot.findMany({ where: { status: "sold", finishedAt: when }, orderBy: { bid: "desc" }, take: 4 }),
    prisma.lotteryDraw.findFirst({ where: { drawnAt: when } }),
    prisma.sportsMatch.findMany({ where: { status: "FINISHED", kickoff: when }, orderBy: { kickoff: "desc" }, take: 8 }),
    prisma.crimeLog.count({ where: { createdAt: when } }),
    prisma.crimeLog.count({ where: { createdAt: when, success: true } }),
    today ? prisma.player.count({ where: { jailUntil: { gt: now }, username: { notIn: STORY_NAMES } } }) : Promise.resolve(null),
    prisma.title.findMany({ where: { holderId: { not: null } }, include: { holder: { select: { username: true } } } }),
    prisma.forumTopic.findMany({ where: { category: "CLASSIFIEDS" }, orderBy: { createdAt: "desc" }, take: 4, include: { author: { select: { username: true } } } })
  ]);

  // Admins and moderators, under their current names and every name they have died under, are kept out of the paper
  // (from STAFF_HIDDEN_FROM on; earlier editions name everyone, as they always did).
  const staffUsers: { id: string; player: { username: string } | null }[] = hideStaff
    ? await prisma.user.findMany({
        where: { OR: [{ isAdmin: true }, { staffRole: "MODERATOR" }] },
        select: { id: true, player: { select: { username: true } } }
      })
    : [];
  const staffIds = staffUsers.map((u) => u.id);
  const staffPast = staffIds.length
    ? await prisma.pastLife.findMany({ where: { userId: { in: staffIds } }, select: { username: true } })
    : [];
  const hidden = new Set(
        [...staffUsers.map((u) => u.player?.username ?? ""), ...staffPast.map((p) => p.username)].filter(Boolean).map((n) => n.toLowerCase())
  );
  const isStaff = (name: string | null | undefined) => !!name && hidden.has(name.toLowerCase());

  const deaths = deathsAll
    .filter((d) => !staffIds.includes(d.userId) && !isStaff(d.username))
    .map((d) => (isStaff(d.revealedKiller) ? { ...d, revealedKiller: null, revealedHow: null } : d));
  const bigWins = bigWinsAll.filter((w) => !isStaff(w.player.username));
  const wanted = wantedAll.filter((w) => !isStaff(w.targetName));
  const paid = paidAll.filter((b) => !isStaff(b.claimedBy) && !isStaff(b.targetName));
  const busts = bustsAll.filter((b) => !isStaff(b.player.username) && !isStaff(b.freed));
  const promos = promosAll.filter((p) => !isStaff(p.to.username));
  const missionMail = missionMailAll.filter((m) => !isStaff(m.to.username));
  const arrivals = arrivalsAll.filter((a) => !isStaff(a.username));
  const lottery = lotteryAll && isStaff(lotteryAll.winnerName) ? null : lotteryAll;
  const titles = titlesAll.filter((t) => !isStaff(t.holder?.username));
  const classifieds = classifiedsAll.filter((c) => !isStaff(c.author.username));
    // Organised crimes: one row per member, so put the crews back together. A job led by staff is left out,
  // and staff who rode along on someone else's job are not named.
  const jobs = new Map<string, { leader: string; city: string; vault: number; crew: string[]; at: Date }>();
  for (const o of ocRows) {
    if (isStaff(o.leaderName)) continue;
    const key = `${o.leaderName}|${Math.floor(o.createdAt.getTime() / 60_000)}`;
    const j = jobs.get(key) ?? { leader: o.leaderName, city: o.city, vault: o.vault, crew: [], at: o.createdAt };
    if (!j.crew.includes(o.player.username) && !isStaff(o.player.username)) j.crew.push(o.player.username);
    jobs.set(key, j);
  }
  const ocs = [...jobs.values()].sort((a, b) => b.vault - a.vault);

  const wins = bigWins.filter((w) => !w.player.isNpc && w.payout > w.bet).map((w) => ({ name: w.player.username, game: w.game, bet: w.bet, payout: w.payout }));
  const richMap = new Map<string, { username: string; money: number; bank: number }>();
  for (const p of [...richCash, ...richBank]) richMap.set(p.username, p);
  const rich = [...richMap.values()]
    .sort((a, b) => b.money + b.bank - (a.money + a.bank))
    .slice(0, 5)
    .map((p) => ({ name: p.username, status: wealthStatus(p.money, p.bank) }));

  const missions = missionMail
    .map((msg) => {
      const m = /^Mission (\d+) complete: (.+)$/.exec(msg.subject);
      return m ? { name: msg.to.username, n: Number(m[1]), title: m[2] } : null;
    })
    .filter((x): x is { name: string; n: number; title: string } => x !== null);

  const promotions = promos.map((p) => ({ name: p.to.username, rank: /promoted to (.+?)\./.exec(p.body)?.[1] ?? "a new rank" }));

  const auctions = await Promise.all(
    lots.filter((l) => !isStaff(l.bidderName) && !isStaff(l.sellerName)).map(async (l) => {
      let what = l.itemType === "casino" ? "a casino" : l.itemType === "factory" ? "a bullet factory" : l.itemType === "statement" ? "a witness statement" : "a lot";
      if (l.kind === "car" && l.carId) {
        const car = await prisma.car.findUnique({ where: { id: l.carId }, select: { model: true } });
        what = car ? `a ${carModel(car.model)?.name ?? "motor car"}` : "a motor car";
      }
      return { what, price: l.bid, currency: l.currency, buyer: l.bidderName ?? "a buyer" };
    })
  );

  const spikes: string[] = [];
  if (today) {
    const b = activeSpike(now.getTime());
    if (b) spikes.push(`${boozeByKey(b.key)?.name ?? b.key} fetching double in ${b.city}`);
    const s = activeSmokeSpike(now.getTime());
    if (s) spikes.push(`${smokeByKey(s.key)?.name ?? s.key} in short supply in ${s.city}`);
  }

  // ----- The stories -----
  const stories: Story[] = [];
  const candidates: { score: number; story: Story }[] = [];

  const finale = missions.find((m) => m.n === 13);
  if (finale) {
    candidates.push({
      score: 100,
      story: {
        kicker: "WAPPING",
        headline: "CROWN WHARF OWNER BROUGHT DOWN AT WAPPING",
        deck: `Dock magnate Arthur Blackwood falls at the quay · Yard inspector in custody · ${tag(finale.name)} named in underworld whispers`,
        body: [
          `Crown Wharf fell silent at midnight when its owner, Arthur Blackwood, long known to his drivers as the Undertaker, was brought down on the original square quay at Wapping.`,
          `The dock owners met in emergency session after receiving a copy of a second set of wage books. Seven men, it is said, were paid on paper and never worked a shift. In the underworld, one name is on every tongue: ${tag(finale.name)}.`,
          `In a further twist, Inspector Albert Crane of the Flying Squad has made a signed statement and is in custody. The Yard declined to comment.`
        ],
        image: "/images/banners/whack.webp",
        caption: "The quay at Wapping this morning. Police have closed the gates."
      }
    });
  }

  if (deaths.length > 0) {
    const d = deaths[0];
    const named = d.revealedKiller;
    const city = d.diedCity ?? "the city";
    const headline =
      deaths.length >= 3
        ? `${deaths.length} DEAD IN A NIGHT OF BLOOD`
        : named
          ? `${named.toUpperCase()} NAMED IN ${city.toUpperCase()} KILLING`
          : pick(r, [`MURDER IN ${city.toUpperCase()}`, `GUNFIRE IN ${city.toUpperCase()}: ONE DEAD`, `${d.username.toUpperCase()} SHOT DEAD`, `BODY FOUND IN ${city.toUpperCase()}`]);
    candidates.push({
      score: 60 + deaths.length * 10,
      story: {
        kicker: "MURDER",
        headline,
        deck: named
          ? d.revealedHow === "confessed"
            ? `${tag(named)} admits to the deed · ${d.rank} ${tag(d.username)} laid to rest`
            : `Witness names ${tag(named)} · ${d.rank} ${tag(d.username)} laid to rest`
          : `${d.rank} ${tag(d.username)} gunned down · Police appeal for witnesses · Killer still at large`,
        body: [
          `${tag(d.username)}, a ${d.rank} well known in ${city}, was found dead ${pick(r, ["in a doorway", "beside a motor car", "on the cobbles", "behind a public house", "at the foot of a stairwell"])} in what police describe as a deliberate attack.`,
          named
            ? `The underworld has wasted no time: ${tag(named)} is now named as the one who pulled the trigger.`
            : `${pick(r, ["No one saw a thing, or so they say.", "Neighbours heard shots but saw nobody.", "Detectives are said to be baffled. They usually are."])} Anyone holding a witness statement may yet change that.`,
          ...(d.lastWords ? [`The deceased's last recorded words were: "${d.lastWords}"`] : []),
          ...(deaths.length > 1 ? [`${deaths.length - 1} more ${deaths.length - 1 === 1 ? "life was" : "lives were"} lost elsewhere in the same day. See Obituaries.`] : [])
        ],
        image: "/images/banners/graveyard.webp",
        caption: `Mourners gather in ${city}.`
      }
    });
  }

  if (ocs.length > 0) {
    const j = ocs[0];
    candidates.push({
      score: 30 + Math.min(40, j.vault / 20_000),
      story: {
        kicker: "ROBBERY",
        headline: j.vault >= 500_000 ? `${gbp(j.vault)} VANISHES IN DARING RAID` : pick(r, ["CREW STRIKES IN BROAD DAYLIGHT", `${j.city.toUpperCase()} VAULT EMPTIED`, "GANG MAKES CLEAN GETAWAY"]),
        deck: `Four-man team led by ${tag(j.leader)} · ${gbp(j.vault)} taken in ${j.city}${ocs.length > 1 ? ` · ${ocs.length - 1} more jobs pulled the same day` : ""}`,
        body: [
          `A well-drilled crew of four struck in ${j.city}, making off with ${gbp(j.vault)} before the first police whistle was blown.`,
          `Our correspondent understands the job was planned by ${tag(j.leader)}, with ${j.crew.filter((c) => c !== j.leader).map(tag).join(", ") || "persons unknown"} completing the team.`,
          pick(r, ["The getaway car has not been found.", "The Flying Squad arrived to find only tyre marks.", "Bank officials are said to be 'most upset'."])
        ],
        image: "/images/banners/organised-crime.webp",
        caption: `The scene of the ${j.city} raid.`
      }
    });
  }

  if (wins.length > 0) {
    const w = wins[0];
    const times = w.bet > 0 ? Math.round(w.payout / w.bet) : 0;
    candidates.push({
      score: 20 + Math.min(40, times / 10) + Math.min(20, w.payout / 50_000),
      story: {
        kicker: "THE TABLES",
        headline: times >= 100 ? `${times} TIMES THE STAKE AT ${w.game.toUpperCase()}` : pick(r, ["LUCKY NIGHT AT THE TABLES", "FORTUNE SMILES AT THE CASINO", "THE HOUSE TAKES A BEATING"]),
        deck: `${tag(w.name)} walks away with ${gbp(w.payout)} from a ${gbp(w.bet)} stake`,
        body: [
          `It was ${tag(w.name)}'s night. A ${gbp(w.bet)} bet at ${w.game} turned into ${gbp(w.payout)}, to the dismay of the house and the delight of onlookers.`,
          pick(r, ["The croupier is said to have needed a stiff drink.", "Casino owners across the land will be counting their chips.", "Luck, our readers are reminded, runs in streaks."])
        ],
        image: "/images/casino/blackjack-table.webp",
        caption: "The tables, where fortunes are made and lost."
      }
    });
  }

  if (paid.length > 0) {
    const b = paid[0];
    candidates.push({
      score: 55,
      story: {
        kicker: "THE HITLIST",
        headline: `BOUNTY ON ${b.targetName.toUpperCase()} COLLECTED`,
        deck: `${tag(b.claimedBy ?? "A gunman")} claims ${gbp(b.amount)} for the job`,
        body: [`The price on ${tag(b.targetName)}'s head has been paid in full. ${tag(b.claimedBy ?? "The killer")} collected ${gbp(b.amount)}, and the Hitlist has one name fewer.`],
        image: "/images/banners/hitlist.webp",
        caption: "The Hitlist, pinned in every back room in the country."
      }
    });
  }

  if (missions.length > 0 && !finale) {
    const top = missions.reduce((a, b) => (b.n > a.n ? b : a));
    candidates.push({
      score: 25 + top.n * 2,
      story: {
        kicker: "THE UNDERWORLD",
        headline: pick(r, ["NELL'S RUNNERS ON THE MOVE", "WAPPING'S NEW BREED", "WHISPERS FROM THE CROOKED ANCHOR"]),
        deck: `${missions.length} job${missions.length === 1 ? "" : "s"} finished for Nell Hartigan · ${tag(top.name)} reaches "${top.title}"`,
        body: [
          `The landlady of the Crooked Anchor has been busy. ${missions.map((m) => `${tag(m.name)} (${m.title})`).slice(0, 5).join(", ")} all reported back to Wapping with the job done.`,
          "Clerkenwell is said to be watching closely."
        ],
        image: "/images/banners/railway.webp",
        caption: "Wapping, where the river keeps its secrets."
      }
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  const lead: Story =
    candidates[0]?.story ?? {
      kicker: "CITY DESK",
            headline: pick(r, ["A QUIET DAY IN THE UNDERWORLD", "CALM BEFORE THE STORM?", "NOTHING TO REPORT, SAYS THE YARD"]),
      deck: "Police claim the streets are safe · Nobody believes them",
      body: [
        "The Yard reports a quiet day across all five cities. Our readers will draw their own conclusions.",
        "In the pubs of Wapping and the clubs of Soho, the talk is of what comes next."
      ],
      image: "/images/banners/railway.webp",
      caption: "London, waiting."
    };
  for (const c of candidates.slice(1)) stories.push(c.story);

  // A Stop Press box for the latest few things today.
  const stopPress: string[] = [];
  if (today) {
    if (deaths[0]) stopPress.push(`${tag(deaths[0].username)} found dead in ${deaths[0].diedCity ?? "the city"}.`);
    if (promotions[0]) stopPress.push(`${tag(promotions[0].name)} promoted to ${promotions[0].rank}.`);
    if (missions[0]) stopPress.push(`${tag(missions[0].name)} finishes "${missions[0].title}" for Nell.`);
    if (arrivals[0]) stopPress.push(`New face in town: ${tag(arrivals[0].username)}.`);
    if (spikes[0]) stopPress.push(`Prices: ${spikes[0]}.`);
  }

  const [y, mo, dd] = day.split("-").map(Number);
  const weekday = DAYS[new Date(Date.UTC(y, mo - 1, dd)).getUTCDay()];
  const shuffled = [...ADS].sort(() => r() - 0.5).slice(0, 4);

  return {
    day,
    dateLine: `${weekday}, ${dd} ${MONTHS[mo - 1].toUpperCase()} 1932`,
    number: Math.max(1, Math.floor((Date.UTC(y, mo - 1, dd) - FIRST_ISSUE) / 86_400_000) + 1),
    edition: today ? "Late Edition" : "Final Edition",
    today,
    weather: pick(r, WEATHER),
    lead,
    stories,
    stopPress,
    obituaries: deaths.map((d) => ({ name: d.username, rank: d.rank, city: d.diedCity ?? "Unknown", words: d.lastWords, killer: d.revealedKiller })),
    blotter: { crimes, won: crimesWon, jailed, busts: busts.map((b) => ({ name: b.player.username, number: b.number, freed: b.freed })) },
    wanted: wanted.map((w) => ({ name: w.targetName, amount: w._sum.amount ?? 0 })),
    bountiesPaid: paid.map((b) => ({ hunter: b.claimedBy ?? "Unknown", target: b.targetName, amount: b.amount })),
    rich,
    dons: titles
      .filter((t) => t.holder)
      .map((t) => ({ city: t.kind === "nation" ? "The Nation" : t.city, name: t.holder!.username }))
      .sort((a, b) => (a.city === "The Nation" ? -1 : b.city === "The Nation" ? 1 : a.city.localeCompare(b.city))),
    market: {
      gold: goldSale?.price ?? null,
      goldSales,
      casinoTake: (casinoSum._sum.bet ?? 0) - (casinoSum._sum.payout ?? 0),
      spikes
    },
    bigWins: wins,
    auctions,
    football: matches.map((m) => ({ home: m.home, away: m.away, hg: m.homeGoals ?? 0, ag: m.awayGoals ?? 0, comp: m.compName })),
    lottery: lottery ? { winner: lottery.winnerName, prize: lottery.prize, tickets: lottery.tickets } : null,
    promotions,
    arrivals: { names: arrivals.map((a) => a.username), count: arrivalCount },
    missions,
    classifieds: classifieds.map((c) => ({ title: c.title, by: c.author.username })),
    ads: shuffled
  };
}

// Editions are cached for a few minutes (today) or hours (past days), so the paper is cheap to read.
const cache = new Map<string, { at: number; ed: Edition }>();
export async function editionFor(day: string): Promise<Edition> {
  const hit = cache.get(day);
  const ttl = day === ukDay() ? 5 * 60_000 : 6 * 3_600_000;
  if (hit && Date.now() - hit.at < ttl) return hit.ed;
  const ed = await buildEdition(day);
  cache.set(day, { at: Date.now(), ed });
  if (cache.size > 20) cache.delete(cache.keys().next().value as string);
  return ed;
}
