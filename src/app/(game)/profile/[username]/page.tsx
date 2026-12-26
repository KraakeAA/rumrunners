import Link from "next/link";
import { notFound } from "next/navigation";
import type { CSSProperties } from "react";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { renderBB } from "@/lib/bbcode";
import { IMG_TAG, withImages } from "@/lib/imgtags";
import { staffLevel } from "@/lib/staff";
import { ocWaitLeft } from "@/lib/oc";
import { ocShaveMs } from "@/lib/brothel-server";
import { presenceState } from "@/lib/presence";
import ProfileActions from "@/components/ProfileActions";
import ProfileApp from "@/components/ProfileApp";
import { countryName, flagUrl } from "@/lib/countries";
import { TITLE_OF, type UnlockKey } from "@/lib/racketpass";
import { shownBadges } from "@/lib/achievements";
import { syncAchievements } from "@/lib/achievements-server";
import AchievementRow from "@/components/AchievementRow";

const bar: CSSProperties = {
  padding: "6px 8px",
  textAlign: "center",
  fontFamily: "Georgia, serif",
  fontSize: 15,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  borderTop: "1px solid #b0904a",
  borderBottom: "1px solid #b0904a",
  textShadow: "0 1px 2px #000"
};
const row: CSSProperties = {
  display: "flex",
  border: "1px solid #6b5d3a",
  borderTop: 0,
  background: "#1f2a25",
  fontSize: 13,
  boxSizing: "border-box"
};
const label: CSSProperties = {
  width: "34%",
  flexShrink: 0,
  padding: "4px 8px",
  fontWeight: 700,
  color: "#d4cab2",
  borderRight: "1px solid #6b5d3a",
  background: "#17201c"
};
const value: CSSProperties = { flex: 1, minWidth: 0, padding: "4px 8px", overflowWrap: "anywhere" };

function lastSeen(at: Date, online: boolean) {
  if (online) return "Now";
  const mins = Math.floor((Date.now() - at.getTime()) / 60000);
  if (mins < 60) return `${mins} minute${mins === 1 ? "" : "s"} ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

export default async function PlayerProfile({
  params
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  const userId = await getSessionUserId();

  if (!userId) {
    return (
      <main className="landing">
        <h1>Rumrunners</h1>
        <p>You must be logged in to view player profiles.</p>
        <Link href="/login" className="button">
          Log in
        </Link>
      </main>
    );
  }

  const player = await prisma.player.findUnique({
    where: { username },
    select: {
      id: true,
      ocResetAt: true,
      username: true,
      rank: true,
      rankLevel: true,
      experience: true,
      health: true,
      protection: true,
      updatedAt: true,
      lastActive: true,
      incognito: true,
      profileQuote: true,
      profilePictureUrl: true,
      profileStatus: true,
      statusExpiresAt: true,
      profileViews: true,
      achievementPicks: true,
      showProfileViews: true,
      showOcStatus: true,
      showOrganization: true,
      country: true,
      crew: { select: { id: true, name: true, color: true } },
      user: { select: { isAdmin: true, staffRole: true, banned: true, banUntil: true } },
      jailUntil: true,
      isNpc: true
    }
  });

    if (!player) {
    // A name that is gone (the man died and the name was changed, or the account was wiped) keeps a short page saying so.
    const past = await prisma.pastLife.findFirst({
      where: { username: { equals: username, mode: "insensitive" } },
      orderBy: { diedAt: "desc" },
      select: { username: true, rank: true, diedAt: true, diedCity: true, killedBy: true, crewName: true }
    });
    if (!past) notFound();
    return (
      <main style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
        <div style={bar}>{past.username}</div>
        <div style={{ ...row, justifyContent: "center", padding: "14px 10px", textAlign: "center", fontFamily: "Georgia, serif", color: "#f1e8d3", flexDirection: "column", gap: 6 }}>
          <div style={{ fontSize: 20, letterSpacing: 4, color: "#e4c04d" }}>DEAD</div>
          <div style={{ fontStyle: "italic" }}>{past.rank}</div>
          <div style={{ fontSize: 12, color: "#c9bfa6" }}>
            Died {past.diedAt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" })}
            {past.diedCity ? ` in ${past.diedCity}` : ""}
            {past.crewName ? `, of ${past.crewName}` : ""}.
          </div>
          <div style={{ fontSize: 12, color: "#c9bfa6" }}>This man is no longer with us. You can find his grave in the Graveyard.</div>
          <Link href="/graveyard" className="button" style={{ alignSelf: "center", marginTop: 6 }}>
            Graveyard
          </Link>
        </div>
      </main>
    );
  }

  const viewer = await prisma.player.findUnique({
    where: { userId },
    select: { id: true, allowProfileImages: true, user: { select: { isAdmin: true, staffRole: true } } }
  });
  // Only admins can see that a player is computer-run.
  const seeNpc = staffLevel(viewer?.user) >= 3 && player.isNpc;
  const isMe = viewer?.id === player.id;

  let views = player.profileViews;
  if (!isMe) {
    const updated = await prisma.player.update({
      where: { id: player.id },
      // Keep updatedAt as it was: it is what shows a player as online, and a view is not them being active.
      data: { profileViews: { increment: 1 }, updatedAt: player.updatedAt },
      select: { profileViews: true }
    });
    views = updated.profileViews;
  }

  // Crew status.
  const [led, slot] = await Promise.all([
    prisma.organisedCrime.findUnique({ where: { leaderId: player.id }, select: { id: true } }),
    prisma.ocSlot.findFirst({
      where: { playerId: player.id, state: { in: ["selecting", "ready"] } },
      select: { id: true }
    })
  ]);
  const inCrew = Boolean(led || slot);
  const lastOc = await prisma.ocRecord.findFirst({
    where: { playerId: player.id },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true }
  });
  // Same sum as the Organised Crime page, so clearing the wait (Gold Shop or an admin) or a Brothel shave shows here straight away.
  const ocWaitMs = lastOc ? ocWaitLeft(lastOc.createdAt, player.ocResetAt, new Date(), await ocShaveMs(prisma, player.id, lastOc.createdAt)) * 1000 : 0;
  const ocMins = Math.ceil(ocWaitMs / 60000);
  const ocWait = `${Math.floor(ocMins / 60) > 0 ? `${Math.floor(ocMins / 60)} hour${Math.floor(ocMins / 60) === 1 ? "" : "s"} ` : ""}${ocMins % 60} minute${ocMins % 60 === 1 ? "" : "s"}`;

  const level = staffLevel(player.user);
  const headAdmin = player.user.isAdmin && player.user.staffRole === "HEAD_ADMIN";
  // Racket Pass titles (permanent). Racketeer outranks Made Man, so only the best one is shown.
  const passTitles = (await prisma.passUnlock.findMany({ where: { playerId: player.id, key: { in: ["title_racketeer", "title_mademan"] } }, select: { key: true } })).map(
    (t) => t.key as UnlockKey
  );
  const passTitle = passTitles.includes("title_racketeer") ? TITLE_OF.title_racketeer : passTitles.includes("title_mademan") ? TITLE_OF.title_mademan : null;
  const staffTitle = headAdmin ? "Head Admin" : level === 3 ? "Admin" : level === 2 ? "Mod" : level === 1 ? "Help Desk" : "";
    // A sitting Nation Don or City Don shows that as their rank. Their real level and XP don't change.
  const seat = await prisma.title.findFirst({ where: { holderId: player.id }, orderBy: { kind: "desc" }, select: { kind: true } });
  const donRank = seat ? (seat.kind === "nation" ? "Nation Don" : "City Don") : "";
  const shownRank = level >= 2 ? staffTitle : donRank || player.rank;
  // An admin who is incognito looks idle to everyone but other admins (and themselves). Nobody ever shows as offline.
  const hidden = player.incognito && !isMe && staffLevel(viewer?.user) < 3;
  const status = hidden ? "idle" : presenceState(player.updatedAt, player.lastActive, Date.now(), true);
  const online = status === "online";
  const jailed = player.jailUntil ? player.jailUntil.getTime() > Date.now() : false;
  const alive = player.health > 0;
  const grave = alive
    ? null
    : await prisma.pastLife.findFirst({ where: { username: player.username }, orderBy: { diedAt: "desc" }, select: { diedAt: true } });
  const diedOn = alive ? null : (grave?.diedAt ?? player.updatedAt).toLocaleDateString("en-CA", { timeZone: "Europe/London" });
  // Letters this player has sent (never ones they received, and not the game's own mail), whether or not they have since deleted them.
  const mailSent = await prisma.message.count({
    where: { fromName: { equals: player.username, mode: "insensitive" }, ocId: null, toId: { not: player.id } }
  });
  const messages = mailSent;
  const statusLive =
    player.profileStatus && (!player.statusExpiresAt || player.statusExpiresAt.getTime() > Date.now());
  const showPicture = Boolean(player.profilePictureUrl) && (isMe || viewer?.allowProfileImages !== false);
  // The flag: where they connect from (found automatically). Computer players are given a British one so they don't stand out.
  const flag = player.country ?? (player.isNpc ? "gb" : null);

  const banned = player.user.banned && !(player.user.banUntil && player.user.banUntil.getTime() <= Date.now());
  const quoteNode = player.profileQuote ? (
    isMe || viewer?.allowProfileImages !== false ? (
      withImages(player.profileQuote, (chunk, key) => <span key={key}>{renderBB(chunk)}</span>, "quote", "full")
    ) : (
      renderBB(player.profileQuote.replace(new RegExp(IMG_TAG.source, "gi"), "").trim())
    )
  ) : null;
  const badges = shownBadges(await syncAchievements(player.id), player.achievementPicks);
  const ocText = !player.showOcStatus ? null : inCrew ? "In OC" : ocWaitMs > 0 ? ocWait : "Available";

  return (
    <>
    <style>{`html[data-app="1"] .pf-web{display:none}html:not([data-app="1"]) .pf-app{display:none}`}</style>
    <div className="pf-app">
      <ProfileApp
        username={player.username}
        isMe={isMe}
        picture={showPicture ? (player.profilePictureUrl as string) : null}
        rank={shownRank}
        presence={status as "online" | "idle" | "offline"}
        state={banned ? "banned" : alive ? "alive" : "dead"}
        jailed={jailed}
        diedOn={diedOn}
        lastSeen={hidden ? "Some time ago" : lastSeen(status === "idle" ? (player.lastActive ?? player.updatedAt) : player.updatedAt, online)}
        org={player.crew && player.showOrganization ? { id: player.crew.id, name: player.crew.name } : null}
        flag={flag && countryName(flag) ? { url: flagUrl(flag), name: countryName(flag) } : null}
        staffLabel={headAdmin ? "Head Admin" : level === 3 ? "Admin" : level === 2 ? "Moderator" : "Help Desk"}
        staffLevel={level}
        passTitle={passTitle ?? null}
        badges={badges}
        oc={ocText ? { text: ocText, available: !inCrew && ocWaitMs <= 0, inCrew, href: isMe ? "/organisedcrime" : `/organisedcrime?invite=${encodeURIComponent(player.username)}` } : null}
        messages={messages.toLocaleString("en-GB")}
        views={player.showProfileViews ? views.toLocaleString("en-GB") : null}
        npc={seeNpc}
        quote={quoteNode}
        hasQuote={Boolean(player.profileQuote)}
      />
    </div>
    <div className="pf-web" style={{ fontSize: 13 }}>
      {/* zoom shrinks the whole page a little without changing any of the real sizes */}
      <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0, zoom: 0.82 }}>
        <div style={{ borderRadius: 9, overflow: "hidden" }}>
        <div style={bar}>Profile For {player.username}:</div>

        {statusLive && (
          <div style={{ ...row, justifyContent: "center", padding: "5px 8px", background: "#4d3d1c", color: "#ffe3b0", textAlign: "center" }}>
            {player.profileStatus}
          </div>
        )}

        <div
          style={{
            background: "#17201c",
            border: "1px solid #6b5d3a",
            borderTop: 0,
            padding: 6,
            boxSizing: "border-box"
          }}
        >
          {showPicture ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={player.profilePictureUrl as string}
              alt={`${player.username}'s picture`}
              style={{ width: "100%", aspectRatio: "1 / 1", objectFit: "cover", display: "block" }}
            />
          ) : (
            <div
              style={{
                width: "100%",
                aspectRatio: "1 / 1",
                display: "grid",
                placeItems: "center",
                background: "#0e1411",
                fontFamily: "Georgia, serif",
                fontSize: 90,
                color: "#d2b783"
              }}
            >
              {player.username.slice(0, 1).toUpperCase()}
            </div>
          )}
        </div>

        {level > 0 && (
          <div
            style={{
              ...row,
              justifyContent: "center",
              padding: "4px 8px",
              background: level === 3 ? "#8a0f14" : level === 2 ? "#1e4a6b" : "#3d3a5a",
              color: "#fff",
              fontWeight: 700
            }}
          >
            {headAdmin ? "Head Administrator" : level === 3 ? "Game Administrator" : level === 2 ? "Game Moderator" : "Help Desk Operator"}
          </div>
        )}

        {passTitle && (
          <div
            style={{
              ...row,
              justifyContent: "center",
              padding: "4px 8px",
              background: "linear-gradient(180deg, #3a2c0c, #1d1606)",
              color: "#ffdd7a",
              fontWeight: 700,
              letterSpacing: 1.5,
              textShadow: "0 0 6px rgba(255, 196, 60, 0.6)"
            }}
          >
            ★ {passTitle.toUpperCase()} ★
          </div>
        )}
                  {player.showOcStatus && (
          <div
            style={{
              ...row,
              justifyContent: "center",
              padding: "6px 8px",
              background: inCrew ? "#4d3d1c" : ocWaitMs > 0 ? "#5a4444" : "#1e3a22"
            }}
          >
            <span>
              OC status:&nbsp;
              {!inCrew && ocWaitMs <= 0 ? (
                // Only the word is a link, so a stray tap on the bar does nothing.
                <a
                  href={isMe ? "/organisedcrime" : `/organisedcrime?invite=${encodeURIComponent(player.username)}`}
                  style={{ color: "inherit", textDecoration: "none", WebkitTapHighlightColor: "transparent" }}
                >
                  <strong>Available</strong>
                </a>
              ) : (
                <strong>{inCrew ? "In OC" : ocWait}</strong>
              )}
            </span>
          </div>
        )}

        <ProfileActions username={player.username} isMe={isMe} />

        {player.showProfileViews && (
          <div style={{ ...row, display: "grid", justifyItems: "center", padding: "6px 8px", textAlign: "center" }}>
            <div style={{ fontSize: 13, color: "#d4cab2" }}>Profile views:</div>
            <div style={{ fontSize: 22, fontWeight: 700, color: "#f7efdb" }}>{views.toLocaleString("en-GB")}</div>
          </div>
        )}

        <div>
          <div style={row}>
            <div style={label}>Name:</div>
            <div style={{ ...value, display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ flex: 1, minWidth: 0 }}>
              {isMe ? (
                player.username
              ) : (
                <a href={`/?to=${encodeURIComponent(player.username)}`} style={{ color: "inherit", textDecoration: "none" }}>
                  {player.username}
                </a>
              )}
                {seeNpc && <span style={{ marginLeft: 6, fontSize: 11, fontStyle: "italic", color: "#7fb3d5" }}>(NPC)</span>}
              </span>
              {flag && countryName(flag) && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={flagUrl(flag)}
                  alt={countryName(flag)}
                  title={countryName(flag)}
                  width={26}
                  height={17}
                  style={{ flexShrink: 0, objectFit: "cover", border: "1px solid rgba(0,0,0,0.5)" }}
                />
              )}
            </div>
          </div>
          <div style={row}>
            <div style={label}>Organization:</div>
            <div style={value}>
              {player.crew && player.showOrganization ? (
                <Link href={`/crew/${player.crew.id}`} style={{ color: "#e4c04d" }}>
                  {player.crew.name}
                </Link>
              ) : (
                "Not a part of any organization"
              )}
            </div>
          </div>
          <div style={row}>
            <div style={label}>Status:</div>
            <div style={value}>
              {player.user.banned && !(player.user.banUntil && player.user.banUntil.getTime() <= Date.now()) ? (
                <span style={{ color: "#2f5fc4", fontWeight: 700 }}>Banned</span>
              ) : alive ? (
                <>
                  Alive
                  {jailed ? " - In jail" : ""} -{" "}
                  <span style={{ color: status === "online" ? "#00ff00" : status === "idle" ? "#e4c04d" : "#b7ad93" }}>
                    {status === "online" ? "Online" : status === "idle" ? "Idle" : "Offline"}
                  </span>
                </>
              ) : (
                <>
                  Dead -{" "}
                  <Link href="/graveyard" style={{ color: "#c0392b", textDecoration: "underline" }}>
                    {diedOn}
                  </Link>
                </>
              )}
            </div>
          </div>
          <div style={row}>
            <div style={label}>Rank:</div>
            <div style={value}>{shownRank}</div>
          </div>
          <div style={row}>
            <div style={label}>Last Seen:</div>
            <div style={value}>{hidden ? "Some time ago" : lastSeen(status === "idle" ? (player.lastActive ?? player.updatedAt) : player.updatedAt, online)}</div>
          </div>
          <div style={row}>
            <div style={label}>Messages:</div>
            <div style={value}>{messages.toLocaleString("en-GB")}</div>
          </div>
        </div>
        </div>

        <div style={{ marginTop: 6, borderRadius: 9, overflow: "hidden" }}>
        <div style={{ ...bar, fontSize: 13, padding: "6px 8px" }}>Achievements:</div>
        <div style={{ ...row, display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 10, padding: "10px 6px" }}>
          <AchievementRow badges={badges} />
        </div>
        </div>

        <div style={{ marginTop: 6, borderRadius: 9, overflow: "hidden" }}>
        <div style={{ ...bar, fontSize: 13, padding: "6px 8px" }}>Quote:</div>
        <div
          style={{
            ...row,
            display: "block",
            padding: "8px 10px",
            minHeight: 36,
            overflowWrap: "anywhere",
            lineHeight: 1.4
          }}
        >
          {player.profileQuote ? (
                      // Pictures in the quote show full width. Anyone who turned off "See pictures in other players' profiles?" sees the words only.
            isMe || viewer?.allowProfileImages !== false ? (
              withImages(player.profileQuote, (chunk, key) => <span key={key}>{renderBB(chunk)}</span>, "quote", "full")
            ) : (
              renderBB(player.profileQuote.replace(new RegExp(IMG_TAG.source, "gi"), "").trim())
            )
          ) : (
            <span style={{ color: "#8f8873" }}>No quote yet.</span>
          )}
        </div>
        </div>
      </div>
    </div>
    </>
  );
}
