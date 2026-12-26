import Link from "next/link";
import { notFound } from "next/navigation";
import type { CSSProperties } from "react";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { renderBB } from "@/lib/bbcode";
import { MAX_MEMBERS } from "@/lib/crew";

const bar: CSSProperties = {
  padding: "3px 8px",
  textAlign: "center",
  fontFamily: "Georgia, serif",
  fontSize: 14,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  borderTop: "1px solid #b0904a",
  borderBottom: "1px solid #b0904a",
  textShadow: "0 1px 2px #000"
};
const ONLINE_MS = 5 * 60 * 1000;
const panel: CSSProperties = { border: "1px solid #6b5d3a", borderTop: 0, background: "#1f2a25", fontSize: 12, boxSizing: "border-box" };
const gold: CSSProperties = { color: "#e4c04d" };

function Crest({ name, color, size }: { name: string; color: string; size: number }) {
  return (
    <span
      title={name}
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: "50%",
        display: "inline-block",
        background: `radial-gradient(circle at 35% 30%, ${color}, #14110a 135%)`,
        border: "2px solid #b0904a"
      }}
    />
  );
}

export default async function CrewProfile({
  params,
  searchParams
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { id } = await params;
  const { tab } = await searchParams;
  const showMembers = tab === "members";
  const userId = await getSessionUserId();

  if (!userId) {
    return (
      <main className="landing">
        <h1>Rumrunners</h1>
        <p>You must be logged in to view crews.</p>
        <Link href="/login" className="button">
          Log in
        </Link>
      </main>
    );
  }

  const crew = await prisma.crew.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      color: true,
      motto: true,
      createdAt: true,
      leader: { select: { username: true } },
      members: { select: { username: true, rank: true, crewRole: true, updatedAt: true, health: true }, orderBy: { username: "asc" } }
    }
  });
  if (!crew) notFound();

  const viewer = await prisma.player.findUnique({
    where: { userId },
    select: { crewId: true }
  });
  const canApply = viewer !== null && viewer.crewId === null;

  // Who stands in which layer is secret from outsiders: only the crew's own members see it.
  const isMine = viewer !== null && viewer.crewId === crew.id;
  const council = crew.members.filter((m) => m.crewRole === "council" && m.username !== crew.leader.username).length;
  const alive = crew.members.filter((m) => m.health > 0).length;
  const roleOf = (m: { username: string; crewRole: string }) =>
    m.username === crew.leader.username ? 0 : !isMine ? 3 : m.crewRole === "council" ? 1 : m.crewRole === "enforcer" ? 2 : 3;
  const members = [...crew.members].sort((a, b) => roleOf(a) - roleOf(b) || a.username.localeCompare(b.username));

  const created = crew.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const tabStyle = (active: boolean): CSSProperties => ({
    flex: "0 0 auto",
    padding: "4px 16px",
    fontSize: 12,
    textDecoration: active ? "underline" : "none",
    textUnderlineOffset: 3,
    color: active ? "#fff" : "#b7ad93",
    background: active ? "#2f3a34" : "#18211d",
    border: "1px solid #6b5d3a",
    borderBottom: active ? "1px solid #2f3a34" : "1px solid #6b5d3a",
    borderRadius: "9px 9px 0 0",
    marginRight: 4,
    marginBottom: -1,
    position: "relative"
  });

  return (
    <div style={{ fontSize: 12 }}>
      <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
        <div style={{ borderRadius: 9, overflow: "hidden" }}>
        <div style={bar}>Crew Profile For {crew.name}</div>

        <div
          style={{
            ...panel,
            textAlign: "center",
            padding: "14px 10px 10px",
            background: `linear-gradient(180deg, ${crew.color}33, #1b2520 70%)`,
            color: "#f7efdb",
            textShadow: "0 1px 3px #000"
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10 }}>
            <Crest name={crew.name} color={crew.color} size={48} />
            <span style={{ fontFamily: "Georgia, serif", fontSize: 24, overflowWrap: "anywhere" }}>{crew.name}</span>
          </div>
          <div style={{ fontSize: 12, color: "#d4cab2", marginTop: 6 }}>Created {created}</div>
          <div style={{ fontSize: 11, color: "#b7ad93", letterSpacing: 2, textTransform: "uppercase", marginTop: 2 }}>Crew</div>
        </div>

        <div style={{ ...panel, display: "flex", textAlign: "center", background: "#17201c" }}>
          <div style={{ flex: 1, minWidth: 0, padding: "6px 4px", borderRight: "1px solid #2f3b34" }}>
            <div style={{ fontSize: 13, overflowWrap: "anywhere" }}>
              <Link href={`/profile/${encodeURIComponent(crew.leader.username)}`} style={gold}>
                {crew.leader.username}
              </Link>
            </div>
            <div style={{ fontSize: 11, color: "#b7ad93" }}>Leader</div>
          </div>
          <div style={{ flex: 1, minWidth: 0, padding: "6px 4px", borderRight: "1px solid #2f3b34" }}>
            <div style={{ fontSize: 13, color: "#f7efdb" }}>
              {crew.members.length}/{MAX_MEMBERS}
            </div>
            <div style={{ fontSize: 11, color: "#b7ad93" }}>Members</div>
          </div>
          <div style={{ flex: 1, minWidth: 0, padding: "6px 4px" }}>
            <div style={{ fontSize: 13, color: "#f7efdb" }}>{isMine ? council : alive}</div>
            <div style={{ fontSize: 11, color: "#b7ad93" }}>{isMine ? "Council" : "Alive"}</div>
          </div>
        </div>
        </div>

        <div style={{ display: "flex", marginTop: 8, paddingLeft: 2 }}>
          <Link href={`/crew/${crew.id}`} style={tabStyle(!showMembers)}>
            Profile
          </Link>
          <Link href={`/crew/${crew.id}?tab=members`} style={tabStyle(showMembers)}>
            Members
          </Link>
        </div>
                {!showMembers ? (
          <div style={{ ...panel, borderTop: "1px solid #6b5d3a", borderRadius: "0 0 9px 9px", padding: "10px 10px", textAlign: "center" }}>
            <div style={{ fontWeight: 700, color: "#f7efdb", fontSize: 13, marginBottom: 6, overflowWrap: "anywhere" }}>{crew.name}</div>
            <div style={{ overflowWrap: "anywhere", lineHeight: 1.45, color: "#e4dac3" }}>
              {crew.motto ? renderBB(crew.motto) : <span style={{ color: "#8f8873" }}>No description yet.</span>}
            </div>
            {canApply && (
              <div style={{ marginTop: 10, color: "#d4cab2" }}>
                Interested in becoming a member?{" "}
                <Link href="/?go=Crew" style={{ ...gold, textDecoration: "underline" }}>
                  Fill out an application form.
                </Link>
              </div>
            )}
          </div>
        ) : (
          <div
            style={{
              ...panel,
              borderTop: "1px solid #6b5d3a",
              borderRadius: "0 0 9px 9px",
              padding: "10px 8px",
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "center",
              gap: "10px 10px"
            }}
          >
            {members.map((m) => {
              const online = Date.now() - m.updatedAt.getTime() < ONLINE_MS;
              const dead = m.health <= 0;
              const role = m.username === crew.leader.username ? "Leader" : !isMine ? null : m.crewRole === "council" ? "Council" : m.crewRole === "enforcer" ? "Enforcer" : null;
              return (
                <div key={m.username} style={{ display: "grid", justifyItems: "center", gap: 2, minWidth: 0, maxWidth: "100%" }}>
                  <Link
                    href={`/profile/${encodeURIComponent(m.username)}`}
                    title={m.rank}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      maxWidth: "100%",
                      padding: "3px 6px 3px 8px",
                      border: dead ? "1px solid #b3403a" : "1px solid #6b5d3a",
                      borderRadius: 8,
                      background: dead ? "#4a1f1a" : "#2a3630",
                      boxShadow: "0 1px 3px #000",
                      color: dead ? "#ff9a8c" : "#f7efdb",
                      fontSize: 13,
                      overflowWrap: "anywhere"
                    }}
                  >
                    {m.username}
                    <span
                      title={crew.name}
                      aria-hidden="true"
                      style={{ width: 16, height: 16, flexShrink: 0, borderRadius: 2, display: "inline-block", background: crew.color }}
                    />
                  </Link>
                  <div style={{ fontSize: 11 }}>
                    {role && <span style={gold}>{role} &middot; </span>}
                     <span style={{ color: dead ? "#e5483b" : online ? "#4cd964" : "#e4c04d" }}>{dead ? "Dead" : online ? "Online" : "Idle"}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
