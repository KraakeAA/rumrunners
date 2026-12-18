"use client";

import { useState } from "react";
import type { CSSProperties } from "react";
import Guide from "@/components/Guide";

const GOLD = "#e4c04d";

const card: CSSProperties = {
  border: "1px solid #3d4a40",
  borderRadius: 14,
  background: "linear-gradient(180deg, #202c26, #18211c)",
  overflow: "hidden",
  boxShadow: "0 2px 8px rgba(0,0,0,0.35)"
};

type Section = { icon: string; short: string; title: string; lines: string[]; numbered?: boolean; link?: { text: string; href: string } };

const TERMS: Section[] = [
  {
    icon: "🎲",
    short: "One account, no bots, no bug abuse",
    title: "Playing fair",
    lines: [
      "One account per person. Do not create extra accounts to help your main account, to dodge a ban, or to hold money, gold or property for yourself.",
      "Do not use bots, scripts, macros or anything else that plays the game for you.",
      "Do not exploit bugs. If you find one, report it in the Help Desk. Using a bug for gain can lead to the gain being removed and the account being banned."
    ]
  },
  {
    icon: "🤝",
    short: "Be civil, protect other people's details",
    title: "Behaviour",
    lines: [
      "Be civil on the forums and in letters. No harassment, threats, hate speech, or sexual or illegal content.",
      "Do not share other people's personal details.",
      "Do not impersonate the admins."
    ]
  },
  {
    icon: "💷",
    short: "Game money has no real-world value",
    title: "Trading",
    lines: [
      "Game money, gold and property have no real-world value. Do not sell them for real money or buy them with real money.",
      "Do not ask other players for their password. Admins will never ask for yours."
    ]
  },
  {
    icon: "🔒",
    short: "What we keep and how to delete it",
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
    icon: "🛡️",
    short: "Enforcement, appeals and changes",
    title: "Admins",
    lines: [
      "Admins may remove content, adjust an account, jail, or ban an account if these rules are broken. A banned account sees the reason when it tries to sign in.",
      "Admin decisions are final, but you can appeal through the Help Desk.",
      "These rules may change. Big changes will be posted on the Updates page."
    ]
  }
];

const QUICK = [
  "One account each, no bots or scripts",
  "Report bugs, don't use them",
  "Game money isn't real money",
  "Be civil, no harassment",
  "17 or over to play"
];

export default function InfoPage({ kind }: { kind: "terms" | "guide" }) {
  if (kind === "guide") return <Guide />;
  return <TermsView />;
}

function TermsView() {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const shown = TERMS.map((s) => {
    if (!needle) return { s, lines: s.lines };
    const titleHit = s.title.toLowerCase().includes(needle);
    const lines = titleHit ? s.lines : s.lines.filter((l) => l.toLowerCase().includes(needle));
    return { s, lines };
  }).filter((x) => x.lines.length > 0);
  const allOpen = TERMS.every((s) => open[s.title]);

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0, display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ ...card, padding: "14px 14px 12px", textAlign: "center", background: "linear-gradient(180deg, #3a2f16, #1d1809)", borderColor: "#8a7038" }}>
        <div style={{ fontFamily: "Georgia, serif", fontSize: 20, color: "#f7efdb", textShadow: "0 1px 2px #000" }}>Terms of Service</div>
        <div style={{ fontSize: 12, color: "#b7ad93", marginTop: 3 }}>By playing Rumrunners you agree to the rules below.</div>
      </div>

      <div style={{ ...card, padding: "10px 12px" }}>
        <div style={{ fontSize: 11, letterSpacing: 1, textTransform: "uppercase", color: GOLD, marginBottom: 6 }}>The short version</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {QUICK.map((t) => (
            <span key={t} style={{ fontSize: 11.5, color: "#f1e8d3", background: "#111a15", border: "1px solid #3d4a40", borderRadius: 999, padding: "4px 9px" }}>
              {t}
            </span>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", gap: 8 }}>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search the rules"
          aria-label="Search the rules"
          style={{ flex: 1, minWidth: 0, fontSize: 16, padding: "8px 12px", borderRadius: 12, border: "1px solid #3d4a40", background: "#111a15", color: "#f1e8d3", outline: "none" }}
        />
        <button
          type="button"
          onClick={() => setOpen(Object.fromEntries(TERMS.map((s) => [s.title, !allOpen])))}
          style={{ fontSize: 12, padding: "0 12px", borderRadius: 12, border: "1px solid #8a7038", background: "#2a2210", color: GOLD, cursor: "pointer", whiteSpace: "nowrap" }}
        >
          {allOpen ? "Close all" : "Open all"}
        </button>
      </div>

      {shown.length === 0 && (
        <div style={{ ...card, padding: 14, textAlign: "center", fontSize: 13, color: "#b7ad93" }}>No rule matches that.</div>
      )}

      {shown.map(({ s, lines }) => {
        const isOpen = !!needle || !!open[s.title];
        return (
          <div key={s.title} style={card}>
            <button
              type="button"
              onClick={() => setOpen((o) => ({ ...o, [s.title]: !o[s.title] }))}
              aria-expanded={isOpen}
              style={{ all: "unset", boxSizing: "border-box", width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "11px 12px", cursor: "pointer" }}
            >
              <span style={{ width: 34, height: 34, borderRadius: 10, background: "#111a15", border: "1px solid #6b5d3a", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 17, flexShrink: 0 }}>
                {s.icon}
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontFamily: "Georgia, serif", fontSize: 15, color: "#f7efdb" }}>{s.title}</span>
                <span style={{ display: "block", fontSize: 11.5, color: "#b7ad93", marginTop: 1 }}>{s.short}</span>
              </span>
              <span style={{ color: GOLD, fontSize: 16, transition: "transform 0.2s", transform: isOpen ? "rotate(90deg)" : "none" }}>›</span>
            </button>
            {isOpen && (
              <div style={{ padding: "2px 14px 12px 14px", fontSize: 13, lineHeight: 1.55, color: "#e6dcc4", borderTop: "1px solid #2c372f" }}>
                {lines.map((l, i) => (
                  <p key={i} style={{ margin: i === 0 ? "10px 0 0" : "8px 0 0" }}>
                    {s.numbered ? `${i + 1}. ` : ""}
                    {l}
                  </p>
                ))}
                {s.link && (
                  <p style={{ margin: "10px 0 0" }}>
                    <a href={s.link.href} style={{ color: GOLD }}>
                      {s.link.text} ›
                    </a>
                  </p>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
