import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { tooMany } from "@/lib/ratelimit";

const MAX_BYTES = 1_500_000; // the phone shrinks photos first, so this is generous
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

// Your own pictures, newest first.
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const rows = await prisma.userImage.findMany({
    where: { ownerId: userId },
    orderBy: { createdAt: "desc" },
    take: MAX_IMAGES,
    select: { id: true, size: true, createdAt: true }
  });
  return NextResponse.json({ images: rows.map((r) => ({ id: r.id, size: r.size, createdAt: r.createdAt.toISOString() })) });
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
    return NextResponse.json({ error: "That picture is too big. The limit is 1.5 MB." }, { status: 400 });
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const mime = sniff(bytes);
  if (!mime) {
    return NextResponse.json({ error: "Only JPG, PNG, GIF and WEBP pictures are allowed." }, { status: 400 });
  }

  const count = await prisma.userImage.count({ where: { ownerId: userId } });
  if (count >= MAX_IMAGES) {
    return NextResponse.json({ error: `You can keep ${MAX_IMAGES} pictures. Delete one first.` }, { status: 400 });
  }

  const row = await prisma.userImage.create({
    data: { ownerId: userId, mime, size: bytes.length, data: bytes },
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
  await prisma.userImage.deleteMany({ where: { id, ownerId: userId } });
  return NextResponse.json({ ok: true });
}
