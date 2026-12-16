import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";

// The look of the login page, for every page you can reach from it (sign up, lost password, contact,
// screenshots, reviews, privacy...): the RumRunners logo and the two characters at the top, a framed panel
// with the London skyline, parchment fields and buttons, and the same row of links at the bottom.
// The pictures are cropped with CSS from the login artwork (public/images/login/rumrunners-login-iphone.png,
// 426 x 749), so there is nothing extra to upload.

const ART = "/images/login/rumrunners-login-iphone.png";
const ART_W = 426;
const ART_H = 749;
const HEAD_H = 268; // the logo and the characters
const SKY = { x: 26, y: 282, w: 374, h: 112 }; // the skyline at the top of the painted panel

// The login page's lettering: a heavy old-style book serif (Crimson Text, free to use: SIL Open Font License),
// served from public/fonts so every phone shows the same letters.
export const TIMES = "'RR Serif', 'Crimson Text', Georgia, serif";
// The painted letters on the login page are heavier than any bold font, so bold text gets a hairline outline.
const HEAVY = "0.35px";
export const CREAM = "#ecdcb8";
export const GOLD = "#c9a35a";
export const MUTED = "#b3a283";

export const fieldLabel: CSSProperties = {
  display: "block",
  margin: "0 0 4px",
  fontFamily: TIMES,
  fontSize: 20,
  fontWeight: 700,
  color: CREAM,
  textShadow: "0 1px 2px #000"
};
export const fieldHint: CSSProperties = { fontFamily: TIMES, fontSize: 15, fontWeight: 400, WebkitTextStroke: 0, color: MUTED, marginLeft: 6 };
export const parchmentField: CSSProperties = {
  display: "block",
  width: "100%",
  boxSizing: "border-box",
  height: 44,
  margin: 0,
  padding: "0 12px",
  border: "1px solid #5d4527",
  borderRadius: 2,
  background: "linear-gradient(180deg, #e6d3ae, #d8c095)",
  boxShadow: "inset 0 2px 4px rgba(60,40,15,.35)",
  color: "#1a120a",
  caretColor: "#1a120a",
  fontFamily: TIMES,
  fontSize: 18, // 16px or more stops the iPhone zooming in on tap
  outline: "none"
};
export const parchmentButton: CSSProperties = {
  width: "100%",
  height: 52,
  border: "1px solid #6b5232",
  borderRadius: 3,
  background: "linear-gradient(180deg, #efdfbd 0%, #dcc394 55%, #c6a76d 100%)",
  boxShadow: "0 3px 0 #4a3820, 0 6px 14px rgba(0,0,0,.6), inset 0 1px 0 rgba(255,255,255,.5)",
  color: "#140d06",
  fontFamily: TIMES,
  fontSize: 30,
  fontWeight: 700,
  letterSpacing: 0.2,
  cursor: "pointer"
};
export const errorBox: CSSProperties = {
  padding: "8px 10px",
  border: "1px solid #8a3a2e",
  background: "rgba(90,20,14,.55)",
  color: "#f5c9bd",
  fontFamily: TIMES,
  fontSize: 16,
  textAlign: "center",
  lineHeight: 1.35
};

// A thin gold rule that fades out at both ends, like the ones between the links on the login page.
const RULE = "linear-gradient(90deg, rgba(201,163,90,0) 0%, rgba(201,163,90,.75) 18%, rgba(201,163,90,.75) 82%, rgba(201,163,90,0) 100%)";

const LINKS: [string, string][][] = [
  [
    ["Sign In", "/login"],
    ["Register", "/register"]
  ],
  [
    ["Screenshots", "/screenshots"],
    ["Reviews", "/reviews"]
  ],
  [
    ["Contact", "/contact"],
    ["Lost Password", "/lost-password"]
  ]
];

export default function LoginTheme({
  title,
  eyebrow = "BRITAIN · 1933",
  children,
  wide = false
}: {
  title: string;
  eyebrow?: string;
  children: ReactNode;
  // Long pages (the privacy policy) get a little more room for their text.
  wide?: boolean;
}) {
  const skyScale = ART_W / SKY.w;
  return (
    <main
      style={{
        minHeight: "100dvh",
        background: "radial-gradient(ellipse at 50% 20%, #1b140d 0%, #070605 70%)",
        display: "flex",
        justifyContent: "center",
        padding: "0 0 22px",
        color: CREAM,
        fontFamily: TIMES
      }}
    >
      <style>{`
        @font-face { font-family: 'RR Serif'; src: url('/fonts/rr-serif.woff') format('woff'); font-weight: 400; font-display: swap; }
        @font-face { font-family: 'RR Serif'; src: url('/fonts/rr-serif-bold.woff') format('woff'); font-weight: 700; font-display: swap; }
        .rr-theme label > span:first-child, .rr-theme h1, .rr-theme button, .rr-theme-links a { -webkit-text-stroke: ${HEAVY} currentColor; }
        .rr-theme input:focus, .rr-theme textarea:focus { border-color: ${GOLD} !important; box-shadow: inset 0 2px 4px rgba(60,40,15,.35), 0 0 0 2px rgba(201,163,90,.45) !important; }
        .rr-theme button:active { transform: translateY(1px); }
        .rr-theme a { color: ${GOLD}; }
        .rr-theme-links a { color: #d8c7a3; text-decoration: none; }
        .rr-theme-links a:active { color: ${GOLD}; }
      `}</style>
      <div className="rr-theme" style={{ width: "100%", maxWidth: wide ? 560 : 440 }}>
        {/* Logo and characters */}
        <Link href="/login" aria-label="RumRunners" style={{ display: "block", maxWidth: 440, margin: "0 auto" }}>
          <div
            role="img"
            aria-label="RumRunners: a city with its own rules"
            style={{
              width: "100%",
              aspectRatio: `${ART_W} / ${HEAD_H}`,
              backgroundImage: `url(${ART})`,
              backgroundSize: "100% auto",
              backgroundPosition: "50% 0%",
              backgroundRepeat: "no-repeat"
            }}
          />
        </Link>

        {/* The framed panel */}
        <section
          style={{
            margin: "0 5%",
            border: "1px solid #8a6a3a",
            outline: "1px solid #3a2a16",
            outlineOffset: 3,
            borderRadius: 2,
            background: "linear-gradient(180deg, #261c12 0%, #18120b 60%, #110c07 100%)",
            boxShadow: "0 10px 30px rgba(0,0,0,.8), inset 0 0 40px rgba(0,0,0,.6)",
            overflow: "hidden"
          }}
        >
          <div
            aria-hidden="true"
            style={{
              position: "relative",
              width: "100%",
              aspectRatio: `${SKY.w} / ${SKY.h}`,
              backgroundImage: `url(${ART})`,
              backgroundSize: `${skyScale * 100}% auto`,
              backgroundPosition: `${(SKY.x / (ART_W - SKY.w)) * 100}% ${(SKY.y / (ART_H - SKY.h)) * 100}%`,
              backgroundRepeat: "no-repeat",
              borderBottom: "1px solid #5d4527"
            }}
          >
            <div
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                bottom: 0,
                padding: "26px 12px 8px",
                textAlign: "center",
                background: "linear-gradient(180deg, rgba(17,12,7,0) 0%, rgba(17,12,7,.85) 70%)"
              }}
            >
              <div style={{ fontSize: 12, letterSpacing: 4, color: GOLD }}>{eyebrow}</div>
              <h1 style={{ margin: 0, fontSize: 29, fontWeight: 700, color: CREAM, textShadow: "0 2px 4px #000", lineHeight: 1.1 }}>{title}</h1>
            </div>
          </div>

          <div style={{ padding: "16px 8% 18px", fontSize: 17, lineHeight: 1.5 }}>{children}</div>
        </section>

        {/* The same links as the login page */}
        <nav className="rr-theme-links" style={{ margin: "12px 7% 0", fontSize: 20, fontWeight: 700 }}>
          {LINKS.map((row, i) => (
            <div key={i}>
              <div style={{ display: "flex", padding: "8px 0", textShadow: "0 1px 2px #000" }}>
                {row.map(([text, href]) => (
                  <Link key={href} href={href} style={{ flex: 1, textAlign: "center" }}>
                    {text}
                  </Link>
                ))}
              </div>
              <div aria-hidden="true" style={{ height: 1, background: RULE }} />
            </div>
          ))}
        </nav>
      </div>
    </main>
  );
}
