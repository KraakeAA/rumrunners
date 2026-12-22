// Countries a player can pick for the flag on their profile. Safe for the browser and the server.
// Flags are small pictures from flagcdn.com, so they look the same on every phone and computer.

// The four home nations come first (the game is set in Britain), then everywhere else.
const HOME: { code: string; name: string }[] = [
  { code: "gb", name: "United Kingdom" },
  { code: "gb-eng", name: "England" },
  { code: "gb-sct", name: "Scotland" },
  { code: "gb-wls", name: "Wales" },
  { code: "gb-nir", name: "Northern Ireland" }
];

const CODES =
  "ad ae af ag ai al am ao ar as at au aw ax az ba bb bd be bf bg bh bi bj bl bm bn bo bq br bs bt bw by bz ca cc cd cf cg ch ci ck cl cm cn co cr cu cv cw cx cy cz de dj dk dm do dz ec ee eg eh er es et fi fj fk fm fo fr ga gd ge gf gg gh gi gl gm gn gp gq gr gt gu gw gy hk hn hr ht hu id ie il im in iq ir is it je jm jo jp ke kg kh ki km kn kp kr kw ky kz la lb lc li lk lr ls lt lu lv ly ma mc md me mf mg mh mk ml mm mn mo mp mq mr ms mt mu mv mw mx my mz na nc ne nf ng ni nl no np nr nu nz om pa pe pf pg ph pk pl pm pn pr ps pt pw py qa re ro rs ru rw sa sb sc sd se sg sh si sk sl sm sn so sr ss st sv sx sy sz tc td tg th tj tk tl tm tn to tr tt tv tw tz ua ug us uy uz va vc ve vg vi vn vu wf ws xk ye yt za zm zw".split(
    " "
  );

const OVERRIDES: Record<string, string> = { xk: "Kosovo" };

function nameOf(code: string): string {
  if (OVERRIDES[code]) return OVERRIDES[code];
  try {
    const dn = new Intl.DisplayNames(["en-GB"], { type: "region" });
    return dn.of(code.toUpperCase()) ?? code.toUpperCase();
  } catch {
    return code.toUpperCase();
  }
}

const REST = CODES.map((code) => ({ code, name: nameOf(code) })).sort((a, b) => a.name.localeCompare(b.name, "en-GB"));

export const COUNTRIES: { code: string; name: string }[] = [...HOME, ...REST];

const BY_CODE = new Map(COUNTRIES.map((c) => [c.code, c.name]));

// The code if it is one of ours, otherwise null.
export function cleanCountry(v: unknown): string | null {
  const code = String(v ?? "").trim().toLowerCase();
  return BY_CODE.has(code) ? code : null;
}

export const countryName = (code: string) => BY_CODE.get(code) ?? "";

// England, Scotland, Wales and Northern Ireland all show the Union Jack, so every player in Britain has the same flag.
export const flagUrl = (code: string) => `https://flagcdn.com/w40/${code.startsWith("gb-") ? "gb" : code}.png`;
