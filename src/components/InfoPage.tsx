"use client";

import type { CSSProperties } from "react";
import Guide from "@/components/Guide";

const bar: CSSProperties = {
  padding: "6px 8px",
  textAlign: "center",
  fontFamily: "Georgia, serif",
  fontSize: 15,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  borderTop: "1px solid #b0904a",
  borderBottom: "1px solid #b0904a",
  textShadow: "0 1px 2px #000"
};
const head: CSSProperties = { ...bar, fontSize: 13, padding: "4px 8px", marginTop: 6 };
const box: CSSProperties = {
  border: "1px solid #6b5d3a",
  borderTop: 0,
  background: "#1f2a25",
  padding: "8px 10px",
  fontSize: 13,
  lineHeight: 1.5
};

type Section = { title: string; lines: string[]; numbered?: boolean; link?: { text: string; href: string } };

const TERMS: Section[] = [
  {
    title: "Playing fair",
    lines: [
      "One account per person. Do not create extra accounts to help your main account, to dodge a ban, or to hold money, gold or property for yourself.",
      "Do not use bots, scripts, macros or anything else that plays the game for you.",
      "Do not exploit bugs. If you find one, report it in the Help Desk. Using a bug for gain can lead to the gain being removed and the account being banned."
    ]
  },
  {
    title: "Behaviour",
    lines: [
      "Be civil on the forums and in letters. No harassment, threats, hate speech, or sexual or illegal content.",
      "Do not share other people's personal details.",
      "Do not impersonate the admins."
    ]
  },
  {
    title: "Trading",
    lines: [
      "Game money, gold and property have no real-world value. Do not sell them for real money or buy them with real money.",
      "Do not ask other players for their password. Admins will never ask for yours."
    ]
  },
  {
    title: "Privacy",
    numbered: true,
    lines: [
      "We keep the details you give us (username, email address, password in scrambled form) and what you do in the game, so the game can run and be kept fair.",
      "We use one sign-in cookie. We do not use advertising or tracking cookies.",
      "We do not sell your information. It is stored with our hosting provider and is shown to other players only where the game displays it, such as your profile and forum posts.",
      "You can delete your account at any time in Settings. This erases your account and the game records attached to it.",
      "You must be 17 or over to play."
    ],
    link: { text: "Read the full Privacy Policy", href: "/privacy" }
  },
  {
    title: "Admins",
    lines: [
      "Admins may remove content, adjust an account, jail, or ban an account if these rules are broken. A banned account sees the reason when it tries to sign in.",
      "Admin decisions are final, but you can appeal through the Help Desk.",
      "These rules may change. Big changes will be posted on the Updates page."
    ]
  }
];

export default function InfoPage({ kind }: { kind: "terms" | "guide" }) {
  if (kind === "guide") return <Guide />;
  const sections = TERMS;
  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <div style={bar}>Terms of Service</div>
      <div style={{ ...box, color: "#b7ad93", fontSize: 12 }}>
        By playing Rumrunners you agree to the rules below.
      </div>
      {sections.map((s) => (
        <div key={s.title}>
          <div style={head}>{s.title}</div>
          <div style={box}>
            {s.lines.map((l, i) => (
              <p key={i} style={{ margin: i === 0 ? 0 : "6px 0 0" }}>
                {s.numbered ? `${i + 1}. ` : ""}
                {l}
              </p>
            ))}
            {s.link && (
              <p style={{ margin: "6px 0 0" }}>
                <a href={s.link.href} style={{ color: "#e4c04d" }}>
                  {s.link.text}
                </a>
              </p>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
