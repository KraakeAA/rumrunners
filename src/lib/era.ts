// Period detail for Rumrunners: Britain, 1933. Pure data, safe for server and browser.
// Speeds and boot sizes are game ratings loosely based on period figures,
// not exact specifications. One crate = one case of spirits.

export type CarModel = {
  key: string;
  name: string;
  maker: string;
  year: string; // years on sale
  speed: number; // top speed in mph
  boot: number; // crates of spirits it can carry
  price: number; // what it is worth, £
  tier: 1 | 2 | 3 | 4 | 5; // how hard it is to steal (5 = the supercars, hardest)
  scrap: number; // bullets from melting it down (worked out from its price)
  event?: boolean; // event car: never stolen, only handed out by an admin
  police?: boolean; // the police car: never in the normal theft pool, turns up very rarely
  bound?: boolean; // a Racket Pass car: tied to the account, always starred, never traded, comes back after a death or reset
  birthday?: boolean; // the birthday car: one guaranteed organised crime, then it's gone (see lib/cars.ts)
  note: string;
};

const CAR_DATA: (Omit<CarModel, "scrap"> & { scrapPct?: number; finalPrice?: number })[] = [
  // Tier 1: the cheap cars everyone starts with. Small boots, slow, but easy to steal.
  { key: "austin_seven", name: "Austin Seven", maker: "Austin", year: "1922-39", speed: 50, boot: 60, price: 150, tier: 1, scrapPct: 5, note: "Britain's people's car. Slow, tiny and everywhere." },
  { key: "ford_model_y", name: "Ford Model Y", maker: "Ford (Dagenham)", year: "1932-37", speed: 58, boot: 110, price: 250, tier: 1, scrapPct: 5, note: "Cheap, tidy and built in England." },
  { key: "morris_eight", name: "Morris Eight", maker: "Morris", year: "1935-39", speed: 60, boot: 135, price: 350, tier: 1, scrapPct: 5, note: "The family saloon nobody looks at twice." },
  { key: "morris_commercial_van", name: "Morris-Commercial Van", maker: "Morris-Commercial", year: "1924-39", speed: 45, boot: 400, price: 550, tier: 1, scrapPct: 5, note: "A baker's van with a false floor." },
  // Tier 2: quicker cars with a decent boot, and the big lorry.
  { key: "wolseley_hornet", name: "Wolseley Hornet", maker: "Wolseley", year: "1930-36", speed: 68, boot: 120, price: 600, tier: 2, scrapPct: 5.5, note: "A small six that punches above its weight." },
  { key: "riley_nine", name: "Riley Nine", maker: "Riley", year: "1926-38", speed: 70, boot: 135, price: 700, tier: 2, scrapPct: 5.5, note: "Light, quick and handles beautifully." },
  { key: "bedford_wlg", name: "Bedford WLG Lorry", maker: "Bedford (Vauxhall)", year: "1931-39", speed: 38, boot: 900, price: 900, tier: 2, scrapPct: 5.5, note: "Two tons of crates. Not built for getting away." },
  // Tier 3: the fast saloons and the flashy coupe.
  { key: "ss1", name: "SS1 Coupé", maker: "SS Cars (Swallow)", year: "1932-36", speed: 75, boot: 45, price: 1_200, tier: 3, scrapPct: 6, note: "Long, low and flashy. Hardly any room for cargo." },
  { key: "humber_snipe", name: "Humber Snipe", maker: "Humber", year: "1930-39", speed: 75, boot: 270, price: 1_400, tier: 3, scrapPct: 6, note: "Big, solid saloon favoured by the well-to-do." },
  { key: "ford_v8", name: "Ford V8 Saloon", maker: "Ford", year: "1932-39", speed: 80, boot: 225, price: 1_800, tier: 3, scrapPct: 6, note: "The fast, roomy car the gangs on both sides of the Atlantic love." },
  // Tier 4: the fine cars. A rare find on the top two jobs.
  { key: "bentley_35", name: "Bentley 3½ Litre", maker: "Bentley (Rolls-Royce)", year: "1933-39", speed: 90, boot: 180, price: 6_000, tier: 4, scrapPct: 6.5, note: "The Silent Sports Car. Quick and quiet." },
  { key: "bentley_blower", name: "Bentley 4½ Litre Supercharged", maker: "Bentley", year: "1929-31", speed: 100, boot: 60, price: 8_000, tier: 4, scrapPct: 6.5, note: "The Blower. Fastest thing on the road, with room for little else." },
  { key: "aston_ulster", name: "Aston Martin Ulster", maker: "Aston Martin", year: "1934-36", speed: 100, boot: 50, price: 9_000, tier: 4, scrapPct: 6.5, note: "A racing two-seater with the number plate screwed on. Hardly any room to carry anything." },
  { key: "alfa_8c", name: "Alfa Romeo 8C 2300", maker: "Alfa Romeo", year: "1931-34", speed: 110, boot: 40, price: 10_500, tier: 4, scrapPct: 6.5, note: "Italian Grand Prix winner for the road. Barely a crate fits." },
  // Tier 5: the supercars. Only the Special Cars job can turn one up, and very rarely.
  { key: "bugatti_57", name: "Bugatti Type 57", maker: "Bugatti", year: "1934-40", speed: 110, boot: 100, price: 13_000, finalPrice: 72_000, tier: 5, scrapPct: 6.5, note: "Fast, beautiful and French. Room for a little more than the others." },
  { key: "bentley_8l", name: "Bentley 8 Litre", maker: "Bentley", year: "1930-31", speed: 100, boot: 300, price: 12_500, finalPrice: 70_000, tier: 5, scrapPct: 6.5, note: "The biggest and last of the real Bentleys. Fast and enormous." },
  { key: "rolls_phantom_ii", name: "Rolls-Royce Phantom II", maker: "Rolls-Royce", year: "1929-35", speed: 90, boot: 450, price: 12_000, finalPrice: 65_000, tier: 5, scrapPct: 6.5, note: "Fast, enormous and nobody dares stop it." },
  { key: "mercedes_ssk", name: "Mercedes-Benz SSK", maker: "Mercedes-Benz", year: "1928-32", speed: 120, boot: 40, price: 14_000, finalPrice: 78_000, tier: 5, scrapPct: 6.5, note: "A German racing machine. Brutally quick and there is nowhere to put anything." },
  { key: "duesenberg_sj", name: "Duesenberg SJ", maker: "Duesenberg", year: "1932-37", speed: 130, boot: 90, price: 18_000, finalPrice: 90_000, tier: 5, scrapPct: 6.5, note: "The fastest road car in the world, from America. Only a few ever came to Britain." },
  // Event cars. Never stolen: an admin hands them out as prizes.
  { key: "penny_duesy", name: "Penny Duesy", maker: "Duesenberg", year: "1932-37", speed: 125, boot: 150, price: 30_000, finalPrice: 100_000, tier: 5, scrapPct: 6.5, event: true, note: "An American tourer in dark red with a cream roof. A prize car: you can't steal one." },
  { key: "beuford", name: "Beuford", maker: "American coachbuilt", year: "1930-37", speed: 115, boot: 350, price: 28_000, finalPrice: 95_000, tier: 5, scrapPct: 6.5, event: true, note: "A huge American tourer in dark cream. A prize car: you can't steal one." },
  // The reward for finishing all 13 missions.
  { key: "dons_lincoln", name: "The Don's Lincoln", maker: "Lincoln", year: "1932-34", speed: 125, boot: 250, price: 35_000, finalPrice: 120_000, tier: 5, scrapPct: 6.5, event: true, note: "Arthur Blackwood's black Lincoln V12, with armoured doors and bulletproof glass. Only given to those who finish every mission." },
  // Racket Pass cars (Gold track, tiers 20 and 50). Never stolen. They come back after every reset.
  { key: "racket_packard", name: "Packard Twelve 'The Racket'", maker: "Packard", year: "1933-39", speed: 100, boot: 400, price: 40_000, finalPrice: 90_000, tier: 5, scrapPct: 6.5, event: true, bound: true, note: "A Racket Pass car. Black, long and quiet, with a boot built for business. It comes back to you after every reset." },
  { key: "racket_golden_sj", name: "Golden Duesenberg SJ", maker: "Duesenberg", year: "1935", speed: 135, boot: 200, price: 60_000, finalPrice: 100_000, tier: 5, scrapPct: 6.5, event: true, bound: true, note: "The Racket Pass's top prize: a supercharged Duesenberg finished in gold leaf. The fastest car in the game. It comes back to you after every reset." },
  // The birthday car, from the boss's birthday present. One organised crime that can't fail and pays a set vault,
  // then the car is gone. It can't be sold, traded, melted, dropped or found by the police.
  { key: "birthday_bentley", name: "Lawyer's Birthday Bentley", maker: "Bentley", year: "1933", speed: 105, boot: 300, price: 50_000, finalPrice: 50_000, tier: 5, scrapPct: 6.5, event: true, birthday: true, note: "Lawyer's birthday present to the city, with his name painted down the side. Drive it on one organised crime: the job can't fail and the vault holds £3,000,000. The car is gone after the job. It can't be sold, traded or melted." },
  // The police car. Never in the normal pool: a very rare find on any Auto Theft job.
  { key: "police_wolseley", name: "Wolseley Police Car", maker: "Wolseley (Metropolitan Police)", year: "1930-39", speed: 90, boot: 600, price: 25_000, finalPrice: 80_000, tier: 4, scrapPct: 6.5, police: true, note: "A police car. Nobody searches it and nobody stops it. As the driver it never fails, the rest of the crew slip half as often, and the job pays 1.6 times the vault. Incredibly rare." }
];

// Prices follow how hard a car is to steal. The prices written in the list above are the
// real prices for tiers 1 to 4. The supercars (tier 5, about one a fortnight for a player who does
// nothing else) and the prize and police cars carry a finalPrice instead. The dearest car in the
// game is £100,000, and selling any car gives half.
const TIER_PRICE_MULT: Record<number, number> = { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1 };

// Melting a car gives bullets in proportion to its price, so cheap cars give very few and the
// dearest gives the most. No car ever gives more than MAX_SCRAP. Never fewer than 7.
export const MIN_SCRAP = 7;
export const MAX_SCRAP = 1_500;
const TOP_CAR_PRICE = 100_000; // the price that gives the full MAX_SCRAP
export const CARS: CarModel[] = CAR_DATA.map((c) => {
  const price = c.finalPrice ?? c.price * (TIER_PRICE_MULT[c.tier] ?? 1);
  return {
    ...c,
    price,
    scrap: Math.min(MAX_SCRAP, Math.max(MIN_SCRAP, Math.floor((price * MAX_SCRAP) / TOP_CAR_PRICE)))
  };
});

export function scrapFor(car: CarModel, damage: number): number {
  const d = Math.max(0, Math.min(100, damage));
  return Math.max(MIN_SCRAP, Math.floor((car.scrap * (100 - d)) / 100));
}

export function carModel(key: string): CarModel | undefined {
  return CARS.find((c) => c.key === key);
}

// Travel is by railway (instant, then a RAIL_MINUTES wait) or by driving the equipped car
// (instant, then a wait that depends on the miles and the car's speed). Cars are also sold,
// melted down for bullets, or used by a driver in a crew job.
export const RAIL_MINUTES = 60;
export const BASE_GARAGE_SLOTS = 0; // safe garage places a player starts with: none, a garage has to be bought in the Store
export const MAX_HELD_CARS = 256; // cars you can hold outside the garage: these can be found by the police

// Heat: how much the police want a car.
export const MAX_HEAT = 100;
// Heat only ever rises with time. From green it reaches amber after one day and red after
// three days. (Plating resets a car to green; shipping a car back to where it was stolen
// makes it red at once.)
export const AMBER_AFTER_MINUTES = 24 * 60;
export const RED_AFTER_MINUTES = 3 * 24 * 60;
const AMBER_AT = 34;
const RED_AT = 67;

function heatToMinutes(heat: number): number {
  if (heat <= 0) return 0;
  if (heat < AMBER_AT) return (heat / AMBER_AT) * AMBER_AFTER_MINUTES;
  if (heat < RED_AT) {
    return AMBER_AFTER_MINUTES + ((heat - AMBER_AT) / (RED_AT - AMBER_AT)) * (RED_AFTER_MINUTES - AMBER_AFTER_MINUTES);
  }
    return RED_AFTER_MINUTES + ((heat - RED_AT) / (MAX_HEAT - RED_AT)) * (RED_AFTER_MINUTES - AMBER_AFTER_MINUTES);
}
function minutesToHeat(m: number): number {
  if (m <= 0) return 0;
  if (m < AMBER_AFTER_MINUTES) return (m / AMBER_AFTER_MINUTES) * AMBER_AT;
  if (m < RED_AFTER_MINUTES) {
    return AMBER_AT + ((m - AMBER_AFTER_MINUTES) / (RED_AFTER_MINUTES - AMBER_AFTER_MINUTES)) * (RED_AT - AMBER_AT);
  }
  return Math.min(
    MAX_HEAT,
    RED_AT + ((m - RED_AFTER_MINUTES) / (RED_AFTER_MINUTES - AMBER_AFTER_MINUTES)) * (MAX_HEAT - RED_AT)
  );
}

export function currentHeat(heat: number, heatAt: Date | string, now = Date.now()): number {
  const elapsed = Math.max(0, (now - new Date(heatAt).getTime()) / 60_000);
  return Math.round(minutesToHeat(heatToMinutes(heat) + elapsed));
}

// Three heat zones: green is quiet, amber is watched, red is hunted.
export type HeatZone = "green" | "amber" | "red";
export function heatZone(heat: number): HeatZone {
  return heat >= 67 ? "red" : heat >= 34 ? "amber" : "green";
}
export const STOLEN_HEAT = 100; // every stolen car starts red
export const EXPOSURE_MINUTES = 5; // how long a car can sit on its original plates
export const SWEEP_MINUTES = 120; // police check the streets this often
export const MAX_SWEEPS = 100;
export const HEAT_RULES_FROM = Date.parse("2026-11-28T00:00:00Z"); // cars older than this keep the old rules

// Chance per police check that a car is found. Shipped cars are harder to trace.
export function sweepChance(heat: number, shipped: boolean): number {
  const z = heatZone(heat);
  const base = z === "red" ? 0.12 : z === "amber" ? 0.05 : 0;
  return shipped ? base / 2 : base;
}

// Auto theft: four jobs, each unlocked at a certain rank. The better the job, the better
// the cars, and the special cars job opens at rank 9.
export type TheftLevel = {
  level: 1 | 2 | 3 | 4;
  name: string;
  minRank: number;
  blurb: string;
  energy: number;
  weights: [number, number, number, number, number]; // chance (out of 100) that a car of tier 1..5 turns up
  xp: number; // XP for a successful theft (plus a little more for harder cars)
  fine: number; // paid if you are caught
  heat: [number, number, number, number, number]; // heat on a stolen car by tier
};

export const GODFATHER_RANK = 13; // top rank: Legendary Crime Baron

// Each job reaches a little higher than the one before. The supercars (tier 5) are only on the
// last job and are very rare. Within a tier, every car is equally likely.
export const THEFT_LEVELS: TheftLevel[] = [
  { level: 1, name: "Back-Street Opportunist", minRank: 3, blurb: "Try the doors of motors left on the street.", energy: 20, weights: [85, 15, 0, 0, 0], xp: 35, fine: 3, heat: [25, 35, 50, 65, 75] },
  { level: 2, name: "Hot-Wire Job", minRank: 5, blurb: "Work the ignition on cars parked outside pubs and shops.", energy: 30, weights: [40, 45, 15, 0, 0], xp: 93, fine: 8, heat: [30, 40, 55, 70, 80] },
  { level: 3, name: "Garage Break-In", minRank: 7, blurb: "Break into lock-ups and private garages after dark.", energy: 40, weights: [15, 40, 42, 3, 0], xp: 364, fine: 20, heat: [35, 45, 60, 75, 85] },
  { level: 4, name: "Special Cars", minRank: 9, blurb: "The grandest motors in Britain, from outside the finest houses and hotels.", energy: 50, weights: [0, 35, 50, 14, 1], xp: 1023, fine: 50, heat: [40, 50, 65, 80, 90] }
];
// Number plates: two letters and up to four digits, in the style of the 1930s.
const PLATE_CODES: Record<string, string[]> = {
  London: ["LC", "LD", "LF", "YX"],
  Birmingham: ["OA", "OC", "OF"],
  Manchester: ["NA", "NB", "NC"],
  Liverpool: ["KA", "KB", "KD"],
  Glasgow: ["GA", "GB", "GE"]
};

export function makePlate(city: string): string {
  const codes = PLATE_CODES[city] ?? PLATE_CODES.London;
  const code = codes[Math.floor(Math.random() * codes.length)];
  const digits = 100 + Math.floor(Math.random() * 9900);
  return `${code} ${digits}`;
}

// Which city a plate belongs to, read from its two letters.
export function plateCity(plate: string): string | null {
  const code = plate.slice(0, 2);
  for (const [city, codes] of Object.entries(PLATE_CODES)) {
    if (codes.includes(code)) return city;
  }
  return null;
}

// A false plate: from any city except the one the car was stolen in.
export function makeFalsePlate(originCity: string, current: string): string {
  const cities = Object.keys(PLATE_CODES).filter((c) => c !== originCity);
  for (let i = 0; i < 20; i++) {
    const plate = makePlate(cities[Math.floor(Math.random() * cities.length)]);
    if (plate !== current) return plate;
  }
  return makePlate(cities[0]);
}

// Shipping a car to another city by rail freight.
export const SHIP_CITIES = ["London", "Birmingham", "Manchester", "Liverpool", "Glasgow"];
export function shipCost(price: number): number {
  return Math.max(25, Math.round(price * 0.05));
}

export const SHIP_MINUTES = 10; // how long rail freight takes to arrive
// Plates and repairs can only be done away from the city the car was stolen in, with the
// player standing in the car's city, once any rail journey has finished.
export type WorkBlock = "IN_TRANSIT" | "AT_ORIGIN" | "NOT_HERE" | null;

// A stolen car still needs shipping while it sits in the city it was stolen in. Once it has been shipped
// and given a false plate the police no longer know it, so it can come home and carry on as normal.
export function needsShipping(car: { city: string; originCity: string; hasShipped?: boolean; plateChanged?: boolean }): boolean {
  return car.city === car.originCity && !(car.hasShipped && car.plateChanged);
}

export function workBlock(
  car: { city: string; originCity: string; shipArrivesAt: Date | string | null; hasShipped?: boolean; plateChanged?: boolean },
  playerCity: string,
  now = Date.now()
): WorkBlock {
  if (car.shipArrivesAt && new Date(car.shipArrivesAt).getTime() > now) return "IN_TRANSIT";
  if (needsShipping(car)) return "AT_ORIGIN";
  if (car.city !== playerCity) return "NOT_HERE";
  return null;
}

export const AMBER_HEAT = 50; // a car that has just been shipped is amber

export const PLATE_COST = 20; // £ to fit a new plate
export const PLATE_HEAT_DROP = 50; // heat removed by a new plate
export const MAX_DAMAGE = 50; // worst damage on a freshly stolen car

// Repairs cost more for finer cars.
export function repairCost(damage: number, tier: number): number {
  return Math.round(damage * (10 + tier * 5) * 0.1);
}

// ---- Driving distances ----
// Road miles between the five cities (rough 1930s figures). A drive takes miles divided by the
// car's speed, scaled so a few hours on the road is a few game minutes. A knocked-about car is
// slower: up to +50% on the journey. Never under MIN_DRIVE_MINUTES.
const ROAD_MILES: Record<string, number> = {
  "Birmingham|London": 120,
  "London|Manchester": 185,
  "Liverpool|London": 200,
  "Glasgow|London": 405,
  "Birmingham|Manchester": 85,
  "Birmingham|Liverpool": 95,
  "Birmingham|Glasgow": 290,
  "Liverpool|Manchester": 35,
  "Glasgow|Manchester": 215,
  "Glasgow|Liverpool": 220
};
export function milesBetween(a: string, b: string): number {
  const key = [a, b].sort().join("|");
  return ROAD_MILES[key] ?? 150;
}
export const DRIVE_MINUTES_PER_HOUR = 15; // game minutes for one hour on the road
export const MIN_DRIVE_MINUTES = 5;
export function driveMinutes(car: CarModel, miles: number, damage: number): number {
  const hours = miles / Math.max(1, car.speed);
  return Math.max(MIN_DRIVE_MINUTES, Math.round(hours * DRIVE_MINUTES_PER_HOUR * (1 + Math.max(0, damage) / 100)));
}

// The police car turns up on any Auto Theft job, but only ever by this tiny chance (1 in 2,000).
export const POLICE_CAR_CHANCE = 0.0005;

// Each level has its own wait, and the harder the job the longer it is.
export const THEFT_COOLDOWNS: Record<number, number> = {
  1: 180, // 3 minutes
  2: 1200, // 20 minutes
  3: 3600, // 1 hour
  4: 7200 // 2 hours
};

export const MAX_THEFT_CHANCE = 0.5; // no job is ever better than 50%

// Your chance on a job starts at 0% and rises with every attempt you make at it, up to the
// 50% cap. This is how many attempts it takes to reach the cap: the better the cars, the more.
export const THEFT_ATTEMPTS_TO_CAP: Record<number, number> = {
  1: 100,
  2: 60,
  3: 40,
  4: 25
};

export function theftChance(level: TheftLevel, attempts: number): number {
  const need = THEFT_ATTEMPTS_TO_CAP[level.level] ?? 100;
  return MAX_THEFT_CHANCE * Math.min(1, Math.max(0, attempts) / need);
}

export type CityStory = { welcome: string; history: string };

export const CITY_STORIES: Record<string, CityStory> = {
  London: {
    welcome: "Welcome to London",
    history:
      "The capital of the Empire. Soho clubs, the docks at Wapping and Limehouse, and racecourse gangs run by Italian and Jewish bosses. The Metropolitan Police are always watching."
  },
  Birmingham: {
    welcome: "Welcome to Birmingham",
    history:
      "The city of a thousand trades. Gun makers like Webley & Scott and BSA work here, and the Brummagem Boys have long fought London's gangs for the racecourses."
  },
  Manchester: {
    welcome: "Welcome to Manchester",
    history:
      "Cotton mills, the Ship Canal docks at Salford and crowded back-to-back streets. Dockside warehouses make good hiding places for spirits."
  },
  Liverpool: {
    welcome: "Welcome to Liverpool",
    history:
      "Britain's great Atlantic port. Liners sail from the Mersey to New York, and spirits bound for America's Prohibition sail with them."
  },
  Glasgow: {
    welcome: "Welcome to Glasgow",
    history:
      "Shipyards on the Clyde, the Gorbals tenements and razor-wielding gangs such as the Billy Boys and the Beehive Boys. Rough, loyal and quick to anger."
  }
};

// Weapons in circulation in 1930s Britain. Calibres of the bullets made at the factories.
export type Arm = { name: string; maker: string; calibre: string; note: string };

export const ARMS: Arm[] = [
  { name: "Webley Mk VI Revolver", maker: "Webley & Scott", calibre: ".455", note: "The old army sidearm, still carried by many." },
  { name: "Enfield No. 2 Mk I Revolver", maker: "Royal Small Arms Factory", calibre: ".38", note: "Adopted by the army in 1932." },
  { name: "Colt M1911", maker: "Colt", calibre: ".45 ACP", note: "American automatic pistol, smuggled in from across the Atlantic." },
  { name: "Mauser C96 'Broomhandle'", maker: "Mauser", calibre: "7.63mm", note: "The long-barrelled German pistol with a wooden holster stock." },
  { name: "Greener Police Shotgun", maker: "W.W. Greener", calibre: "12-bore", note: "A Birmingham-made shotgun, used by police and gangs alike." },
  { name: "Short Magazine Lee-Enfield", maker: "Enfield", calibre: ".303", note: "The army rifle of two wars." },
  { name: "Thompson Submachine Gun", maker: "Auto-Ordnance", calibre: ".45 ACP", note: "The 'Tommy gun'. Rare and feared, and the IRA bought some." }
];
