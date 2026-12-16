import SimplePage from "@/components/SimplePage";
import { CREAM, MUTED } from "@/components/LoginTheme";

// A look around the city, using the game's own page pictures (public/images/banners/).
const SHOTS: [string, string, string][] = [
  ["bootlegging", "Bootlegging", "Buy cheap, run it across the country, sell dear."],
  ["organised-crime", "Organised Crime", "Pull a crew together for the big jobs."],
  ["speakeasy", "The Speakeasy", "Eddie pours a drink and hears everything."],
  ["smuggling", "Smuggling", "Cigarettes and cigars, past the customs men."],
  ["hitlist", "The Hitlist", "Put a price on a rival's head."],
  ["jail", "Pentonville Prison", "Get caught and you'll do your time here."],
  ["railway", "The Railway", "Five cities, from London to Glasgow."],
  ["auction-house", "The Auction House", "Bid live on cars and casinos."]
];

export default function Screenshots() {
  return (
    <SimplePage title="Screenshots">
      <div style={{ display: "grid", gap: 12 }}>
        {SHOTS.map(([file, name, line]) => (
          <figure key={file} style={{ margin: 0, border: "1px solid #5d4527", background: "rgba(0,0,0,.3)" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/images/banners/${file}.webp`} alt={name} loading="lazy" style={{ display: "block", width: "100%", height: "auto" }} />
            <figcaption style={{ padding: "6px 10px 8px" }}>
              <div style={{ fontSize: 18, fontWeight: 700, color: CREAM }}>{name}</div>
              <div style={{ fontSize: 15, color: MUTED }}>{line}</div>
            </figcaption>
          </figure>
        ))}
      </div>
    </SimplePage>
  );
}
