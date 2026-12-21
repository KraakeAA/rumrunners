import type { CSSProperties } from "react";
import CopyLink from "@/components/CopyLink";

const DISCORD_URL = "https://discord.gg/ZDpvepyQAE";

const bar: CSSProperties = {
  padding: "6px 8px",
  textAlign: "center",
  fontFamily: "Georgia, serif",
  fontSize: 15,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  border: "1px solid #b0904a",
  borderRadius: "9px 9px 0 0",
  textShadow: "0 1px 2px #000"
};

const box: CSSProperties = {
  border: "1px solid #6b5d3a",
  borderTop: 0,
  borderRadius: "0 0 9px 9px",
  background: "#1f2a25",
  padding: "14px 12px",
  textAlign: "center",
  fontSize: 13,
  lineHeight: 1.5,
  color: "#f1e8d3"
};

export default function DiscordPage() {
  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <div style={bar}>Join our Discord</div>
      <div style={box}>
        <a href={DISCORD_URL} target="_blank" rel="noopener noreferrer" aria-label="Join the Discord" style={{ display: "inline-block", marginBottom: 10 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/discord.webp" alt="Discord" width={72} height={55} style={{ display: "block", width: 72, height: "auto" }} />
        </a>
        <p style={{ margin: "0 0 12px" }}>
          Chat with other players, swap routes and tips, get news first and talk to the team. Everyone is welcome.
        </p>
        <a
          href={DISCORD_URL}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: "inline-block",
            padding: "8px 22px",
            fontSize: 14,
            fontWeight: 700,
            color: "#1a1306",
            textDecoration: "none",
            background: "linear-gradient(180deg, #f4d77a, #c9a23c)",
            border: "1px solid #a08340",
            borderRadius: 8,
            boxShadow: "0 1px 4px rgba(0,0,0,0.5)"
          }}
        >
          Join the Discord
        </a>
        <p style={{ margin: "14px 0 6px", fontSize: 11, color: "#b7ad93" }}>Or copy the invite link:</p>
        <CopyLink link={DISCORD_URL} />
      </div>
    </div>
  );
}
