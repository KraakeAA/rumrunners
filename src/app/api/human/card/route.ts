import { readFile } from "fs/promises";
import path from "path";
import { getRawSessionUserId } from "@/lib/session";
import { puzzleCard } from "@/lib/humanstore";

// One picture for the card puzzle. The page asks for "card number 3 of puzzle X", never for a card by name, so the
// address gives nothing away. The picture itself is read from the game's own card pictures.
export async function GET(req: Request) {
  const userId = await getRawSessionUserId();
  if (!userId) return new Response("Sign in first.", { status: 401 });
  const url = new URL(req.url);
  const code = puzzleCard(userId, url.searchParams.get("id") ?? "", Number(url.searchParams.get("i")));
  if (!code || !/^(A|10|[2-9]|J|Q|K)[SHDC]$/.test(code)) return new Response("Not found.", { status: 404 });
  try {
    const bytes = await readFile(path.join(process.cwd(), "public", "images", "cards", `${code}.webp`));
    return new Response(new Uint8Array(bytes), { headers: { "Content-Type": "image/webp", "Cache-Control": "no-store" } });
  } catch {
    return new Response("Not found.", { status: 404 });
  }
}
