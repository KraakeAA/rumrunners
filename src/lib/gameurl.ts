// The Game Room keeps its place in the web address, so a refresh (or a shared link) comes back to the same game:
//   /gameroom?game=roulette            the Russian roulette list
//   /gameroom?game=roulette&id=<id>    one Russian roulette game
//   /gameroom?game=heist&id=<id>       one Heist Vault game
// Only the part after the ? changes, so nothing reloads.

export type GameKind = "roulette" | "heist";

export function readGameUrl(): { game: "" | GameKind; id: string } {
  try {
    const p = new URL(window.location.href).searchParams;
    const g = p.get("game");
    return { game: g === "roulette" || g === "heist" ? g : "", id: (p.get("id") ?? "").slice(0, 60) };
  } catch {
    return { game: "", id: "" };
  }
}

export function setGameUrl(game: "" | GameKind, id = "") {
  try {
    const u = new URL(window.location.href);
    if (game) u.searchParams.set("game", game);
    else u.searchParams.delete("game");
    if (game && id) u.searchParams.set("id", id);
    else u.searchParams.delete("id");
    window.history.replaceState(window.history.state, "", u.pathname + u.search + u.hash);
  } catch {
    /* the address can't be changed here */
  }
}
