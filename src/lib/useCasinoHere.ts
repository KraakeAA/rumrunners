"use client";

import { useEffect, useState } from "react";

// Live count of players at casinos. Counts come back as "City|Game" to number.
// With ping set, this page also tells the server the player is at that casino (every 15 seconds, while the page is showing).
// Without it, it only reads the counts (every 8 seconds).
export function useCasinoHere(ping?: { city: string; game: string } | null): Record<string, number> {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const city = ping?.city ?? "";
  const game = ping?.game ?? "";
  const pinging = Boolean(city && game);

  useEffect(() => {
    let stopped = false;
    const run = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const r = pinging
          ? await fetch("/api/venues/casino/here", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ city, game })
            })
          : await fetch("/api/venues/casino/here", { cache: "no-store" });
        if (!r.ok) return;
        const j = await r.json();
        if (!stopped && j && typeof j.counts === "object") setCounts(j.counts);
      } catch {
        /* keep the last count */
      }
    };
    run();
    const id = window.setInterval(run, pinging ? 15000 : 8000);
    const onShow = () => {
      if (document.visibilityState === "visible") run();
    };
    document.addEventListener("visibilitychange", onShow);
    return () => {
      stopped = true;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [pinging, city, game]);

  return counts;
}
