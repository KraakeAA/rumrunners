import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { subscribeCasino } from "@/lib/casino-live";

// A live line to the owner's casino page: it says "update" whenever someone plays there. Owners only.
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return new Response("Sign in first.", { status: 401 });

  const url = new URL(req.url);
  const city = (url.searchParams.get("city") ?? "").slice(0, 60);
  const game = (url.searchParams.get("game") ?? "").slice(0, 30);
  if (!city || !game) return new Response("Missing casino.", { status: 400 });

  const me = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
  const casino = me ? await prisma.casino.findUnique({ where: { city_game: { city, game } }, select: { ownerId: true } }) : null;
  if (!me || !casino || casino.ownerId !== me.id) return new Response("That casino is not yours.", { status: 403 });

  const enc = new TextEncoder();
  let off: () => void = () => {};
  let beat: ReturnType<typeof setInterval> | undefined;
  const stop = () => {
    off();
    if (beat) clearInterval(beat);
  };

  const stream = new ReadableStream({
    start(controller) {
      const send = (text: string) => {
        try {
          controller.enqueue(enc.encode(text));
        } catch {
          stop();
        }
      };
      send("retry: 3000\n\n");
      off = subscribeCasino(city, game, () => send("data: update\n\n"));
      // A small note every 20 seconds keeps the line open through the proxies.
      beat = setInterval(() => send(": ping\n\n"), 20_000);
      req.signal.addEventListener("abort", () => {
        stop();
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      });
    },
    cancel() {
      stop();
    }
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no"
    }
  });
}
