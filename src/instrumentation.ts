// Runs once when the server starts (Next.js calls register() by itself).
// It keeps the game statistics up to date: they are counted again on the hour, every hour,
// whether or not anyone opens the Statistics page.
export async function register() {
  // Only on the real server, not in the edge runtime or during a build.
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  // Never start two clocks (the dev server can load this file more than once).
  const flag = globalThis as unknown as { __rrStatsClock?: boolean };
  if (flag.__rrStatsClock) return;
  flag.__rrStatsClock = true;

  const { getGameStats } = await import("@/lib/gamestats");
  const HOUR = 60 * 60 * 1000;

  const update = () => {
    getGameStats(true).catch((error) => console.error("Hourly statistics update failed:", error));
  };

  // One count a minute after the server starts, so the figures are fresh after every deploy or restart.
  setTimeout(update, 60 * 1000);

  // Then on the hour, every hour.
  const toNextHour = HOUR - (Date.now() % HOUR);
  setTimeout(() => {
    update();
    setInterval(update, HOUR);
  }, toNextHour);
}
