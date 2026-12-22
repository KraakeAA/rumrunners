import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { tooMany } from "@/lib/ratelimit";

const MAX_BYTES = 3_000_000; // the phone shrinks photos first, then the server turns them into a smaller WebP
const MAX_IMAGES = 40; // per player

// Work out what a file really is from its first bytes, not from what it says it is.
function sniff(b: Buffer): string | null {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.subarray(0, 4).toString("latin1") === "GIF8") return "image/gif";
  if (b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  return null;
}

type Row = { id: string; size: number; createdAt: Date };

// Of these pictures, the ones not used in any post, topic, letter or chat line of this player's.
async function unused(userId: string, rows: Row[], ignoreChat = false): Promise<Row[]> {
  if (rows.length === 0) return [];
  const me = await prisma.player.findUnique({ where: { userId }, select: { id: true, username: true, profilePictureUrl: true, profileQuote: true } });
  if (!me) return rows;
  const any = rows.map((r) => ({ body: { contains: `/api/img/${r.id}` } }));
  const [posts, topics, mails, chats] = await Promise.all([
    prisma.forumPost.findMany({ where: { authorId: me.id, OR: any }, select: { body: true } }),
    prisma.forumTopic.findMany({ where: { authorId: me.id, OR: any }, select: { body: true } }),
    prisma.message.findMany({ where: { fromName: me.username, OR: any }, select: { body: true } }),
    prisma.chatMessage.findMany({ where: { authorId: me.id, OR: any }, select: { body: true } })
  ]);
  // A picture set as the profile picture, or shown in the profile quote, counts as used too.
  const used = [...posts, ...topics, ...mails, ...(ignoreChat ? [] : chats)].map((x) => x.body).join("\n") + "\n" + (me.profilePictureUrl ?? "") + "\n" + (me.profileQuote ?? "");
  return rows.filter((r) => !used.includes(`/api/img/${r.id}`));
}

// Your own pictures that are not in any post or letter yet, newest first. The picker only shows the
// ones uploaded since the page was opened, so after a refresh the list starts empty again.
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const rows = await prisma.userImage.findMany({
    where: { ownerId: userId },
    orderBy: { createdAt: "desc" },
    take: MAX_IMAGES,
    select: { id: true, size: true, createdAt: true }
  });
  const free = await unused(userId, rows);
  return NextResponse.json({ images: free.map((r) => ({ id: r.id, size: r.size, createdAt: r.createdAt.toISOString() })) });
}

export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  if (tooMany(`img:${userId}`, 10, 60_000)) {
    return NextResponse.json({ error: "Slow down. Try again in a minute." }, { status: 429 });
  }

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!file || typeof file === "string") {
    return NextResponse.json({ error: "Choose a picture first." }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "That picture is too big. The limit is 3 MB." }, { status: 400 });
  }

  let bytes: Buffer = Buffer.from(await file.arrayBuffer());
  let mime = sniff(bytes);
  if (!mime) {
    return NextResponse.json({ error: "Only JPG, PNG, GIF and WEBP pictures are allowed." }, { status: 400 });
  }

  // Everything is turned into a WebP (at most 1600px across) before it is kept, which is much smaller
  // in the database. If the converter is not available the original is kept as it is.
  try {
    const sharp = (await import("sharp")).default;
    const webp = await sharp(bytes, { animated: true })
      .rotate()
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer();
    if (webp.length > 0 && (mime === "image/webp" ? webp.length < bytes.length : true)) {
      bytes = webp;
      mime = "image/webp";
    }
  } catch {
    /* keep the original */
  }

  // Tidy up: pictures that were uploaded over a day ago and never used are thrown away.
  // A picture that was only ever sent in chat is thrown away after a day too, so chat pictures do not pile up.
  const old = await prisma.userImage.findMany({
    where: { ownerId: userId, createdAt: { lt: new Date(Date.now() - 24 * 3600 * 1000) } },
    select: { id: true, size: true, createdAt: true }
  });
  const stale = await unused(userId, old, true);
  if (stale.length) await prisma.userImage.deleteMany({ where: { id: { in: stale.map((r) => r.id) }, ownerId: userId } });

  // Only pictures kept in a post, letter or profile count towards the limit. Chat-only pictures do not.
  const all = await prisma.userImage.findMany({ where: { ownerId: userId }, select: { id: true, size: true, createdAt: true } });
  const chatOnly = await unused(userId, all, true);
  const count = all.length - chatOnly.length;
  if (count >= MAX_IMAGES) {
    return NextResponse.json({ error: `You can keep ${MAX_IMAGES} pictures. Delete one first.` }, { status: 400 });
  }

  const row = await prisma.userImage.create({
    data: { ownerId: userId, mime, size: bytes.length, data: new Uint8Array(bytes) },
    select: { id: true }
  });
  return NextResponse.json({ id: row.id });
}

export async function DELETE(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const id = String(body.id ?? "");
  if (!id) return NextResponse.json({ error: "Missing picture." }, { status: 400 });
  const mine = await prisma.userImage.findMany({ where: { id, ownerId: userId }, select: { id: true, size: true, createdAt: true } });
  // A picture already in a post or letter stays, so the post doesn't break.
  const free = await unused(userId, mine);
  if (free.length) await prisma.userImage.deleteMany({ where: { id, ownerId: userId } });
  return NextResponse.json({ ok: true });
}
