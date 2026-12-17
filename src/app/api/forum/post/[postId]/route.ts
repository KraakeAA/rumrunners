import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { staffLevel } from "@/lib/staff";

type Context = {
  params: Promise<{ postId: string }>;
};

// Delete one reply. Allowed for mods and admins, for the leader of a crew board, and for whoever wrote it.
// Mods and admins can add ?all=1 to also wipe every other forum post and topic by the same player (for spammers).
export async function DELETE(request: NextRequest, context: Context) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  try {
    const { postId } = await context.params;

    const [user, post] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { isAdmin: true, staffRole: true, player: { select: { id: true } } }
      }),
      prisma.forumPost.findUnique({
        where: { id: postId },
        select: { id: true, authorId: true, topic: { select: { category: true } } }
      })
    ]);

    if (!user?.player || !post) {
      return NextResponse.json({ error: "Post not found." }, { status: 404 });
    }

    // Every staff member (help desk operators included) runs the forums.
    const isStaff = staffLevel(user) >= 1;
    let crewLeader = false;
    if (post.topic.category.startsWith("CREW:")) {
      const crew = await prisma.crew.findUnique({
        where: { id: post.topic.category.slice(5) },
        select: { leaderId: true }
      });
      crewLeader = !!crew && crew.leaderId === user.player.id;
    }

    if (!isStaff && !crewLeader && post.authorId !== user.player.id) {
      return NextResponse.json({ error: "You cannot delete this post." }, { status: 403 });
    }

    const wipeAll = request.nextUrl.searchParams.get("all") === "1";
    if (wipeAll) {
      if (!isStaff) return NextResponse.json({ error: "Only staff can do that." }, { status: 403 });
      const posts = await prisma.forumPost.deleteMany({ where: { authorId: post.authorId } });
      // Deleting a topic takes its replies with it.
      const topics = await prisma.forumTopic.deleteMany({ where: { authorId: post.authorId } });
      return NextResponse.json({ ok: true, removed: posts.count + topics.count });
    }

    await prisma.forumPost.delete({ where: { id: postId } });
    return NextResponse.json({ ok: true, removed: 1 });
  } catch (error) {
    console.error("Forum post deletion error:", error);
    return NextResponse.json({ error: "Unable to delete that post." }, { status: 400 });
  }
}
