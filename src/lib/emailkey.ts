import { prisma } from "@/lib/prisma";
import { emailKeyOf } from "@/lib/disposable";

let done = false;

// Gives every older account its emailKey, once each time the server starts.
// If two old accounts turn out to share a key, the later one is simply left without one.
export async function ensureEmailKeys(): Promise<void> {
  if (done) return;
  done = true;
  try {
    const rows = await prisma.user.findMany({ where: { emailKey: null }, select: { id: true, email: true }, take: 5000 });
    for (const u of rows) {
      await prisma.user.update({ where: { id: u.id }, data: { emailKey: emailKeyOf(u.email) } }).catch(() => {});
    }
  } catch {
    done = false;
  }
}
