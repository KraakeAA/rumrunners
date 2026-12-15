// A browser fingerprint: a code made from details the browser gives away (screen, graphics chip, fonts, timezone and so on).
// It stays the same when cookies are cleared or a private tab is used, so it can link accounts the device cookie misses.
// It is evidence, not proof: two identical phones on the same software can give the same code. Runs in the browser only.

let cached: Promise<string> | null = null;

function fnv(text: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619);
    h2 = Math.imul(h2 ^ c, 2246822519);
  }
  return ((h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0")).repeat(4);
}

async function hash(text: string): Promise<string> {
  try {
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch {
    return fnv(text);
  }
}

function canvasPrint(): string {
  try {
    const c = document.createElement("canvas");
    c.width = 240;
    c.height = 60;
    const g = c.getContext("2d");
    if (!g) return "";
    g.textBaseline = "top";
    g.font = "16px 'Arial'";
    g.fillStyle = "#f60";
    g.fillRect(100, 1, 62, 20);
    g.fillStyle = "#069";
    g.fillText("Rumrunners 1932 £$€ 🥃", 2, 15);
    g.fillStyle = "rgba(102, 204, 0, 0.7)";
    g.font = "18px 'Times New Roman'";
    g.fillText("Rumrunners 1932 £$€ 🥃", 4, 35);
    g.globalCompositeOperation = "multiply";
    g.fillStyle = "rgb(255,0,255)";
    g.beginPath();
    g.arc(50, 30, 25, 0, Math.PI * 2);
    g.fill();
    return c.toDataURL();
  } catch {
    return "";
  }
}

function webglPrint(): string {
  try {
    const c = document.createElement("canvas");
    const gl = (c.getContext("webgl") ?? c.getContext("experimental-webgl")) as WebGLRenderingContext | null;
    if (!gl) return "";
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const vendor = info ? gl.getParameter(info.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR);
    const renderer = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    return [vendor, renderer, gl.getParameter(gl.MAX_TEXTURE_SIZE), gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), (gl.getSupportedExtensions() ?? []).length].join("|");
  } catch {
    return "";
  }
}

const FONTS = [
  "Arial Black", "Calibri", "Cambria", "Candara", "Comic Sans MS", "Consolas", "Courier New", "Franklin Gothic Medium",
  "Futura", "Geneva", "Georgia", "Gill Sans", "Helvetica Neue", "Impact", "Lucida Console", "Menlo", "Monaco",
  "Optima", "Palatino", "Roboto", "Segoe UI", "Tahoma", "Trebuchet MS", "Verdana", "Noto Sans", "Ubuntu", "SamsungOne"
];

function fontPrint(): string {
  try {
    const c = document.createElement("canvas");
    const g = c.getContext("2d");
    if (!g) return "";
    const text = "mmmmmmmmmmlli1WQ";
    const base: Record<string, number> = {};
    for (const b of ["monospace", "serif", "sans-serif"]) {
      g.font = `72px ${b}`;
      base[b] = g.measureText(text).width;
    }
    return FONTS.filter((f) =>
      ["monospace", "serif", "sans-serif"].some((b) => {
        g.font = `72px '${f}', ${b}`;
        return g.measureText(text).width !== base[b];
      })
    ).join(",");
  } catch {
    return "";
  }
}

// The fingerprint for this browser, worked out once per page load. It leaves out the browser's version number and
// anything that changes with the clocks or turning the phone, so it stays the same through updates.
export function browserFingerprint(): Promise<string> {
  if (typeof window === "undefined") return Promise.resolve("");
  if (!cached) {
    cached = (async () => {
      const n = navigator as Navigator & { deviceMemory?: number };
      const parts = [
        n.language,
        (n.languages ?? []).join(","),
        n.platform,
        n.hardwareConcurrency ?? "",
        n.deviceMemory ?? "",
        n.maxTouchPoints ?? "",
        `${Math.max(screen.width, screen.height)}x${Math.min(screen.width, screen.height)}x${screen.colorDepth}`,
        window.devicePixelRatio,
        Intl.DateTimeFormat().resolvedOptions().timeZone,
        webglPrint(),
        fontPrint(),
        canvasPrint()
      ];
      return hash(parts.join("§"));
    })().catch(() => "");
  }
  return cached;
}
