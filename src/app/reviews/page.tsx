import SimplePage from "@/components/SimplePage";
import { CREAM, GOLD, MUTED } from "@/components/LoginTheme";

export default function Reviews() {
  return (
    <SimplePage title="Reviews">
      <div style={{ textAlign: "center", padding: "6px 0" }}>
        <div aria-hidden="true" style={{ fontSize: 26, letterSpacing: 6, color: GOLD }}>★★★★★</div>
        <p style={{ margin: "8px 0 4px", fontSize: 20, fontWeight: 700, color: CREAM }}>The word on the street</p>
        <p style={{ margin: 0, fontSize: 16, color: MUTED }}>
          No player reviews yet. Make your name in the city and yours could be the first one here.
        </p>
        <p style={{ margin: "14px 0 0", fontSize: 18, fontWeight: 700 }}>
          <a href="/register">Join the game →</a>
        </p>
      </div>
    </SimplePage>
  );
}
