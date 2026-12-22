"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { markChatSeen, markCrewSeen, seenMoments, setChatOpen } from "@/components/useChatUnread";
import { IMG_TAG, imgTag } from "@/lib/imgtags";
import { useIsApp } from "@/lib/useIsApp";

type Line = { id: string; name: string; rank: string; crew?: string; crewColor?: string; role: string; body: string; mine: boolean; alive?: boolean; reply?: { id: string; name: string; body: string; mine: boolean } | null; reports: number; reacts?: { e: string; n: number; mine: boolean }[]; at: string };

const BORDER = "#3d4a41";
const GOLD = "#d9c48f";
const POLL_MS = 3000;
const GROUP_MS = 2 * 60_000; // lines from one person this close together share a name
const MAX_LEN = 300;

const REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "👎"];

const tiny: CSSProperties = {
  padding: "3px 11px",
  fontSize: 11,
  borderRadius: 999,
  border: `1px solid ${BORDER}`,
  background: "rgba(29, 40, 35, 0.9)",
  color: "#e4dac3",
  cursor: "pointer",
  fontFamily: "inherit"
};

// When the Friends tab (and each friend's chat) was last looked at, kept on this device.
const FRIENDS_SEEN = "rr-friends-seen";
const friendsSeenAt = () => {
  try {
    let v = localStorage.getItem(FRIENDS_SEEN);
    if (!v) {
      v = new Date().toISOString();
      localStorage.setItem(FRIENDS_SEEN, v);
    }
    return v;
  } catch {
    return new Date().toISOString();
  }
};
const markFriendsSeen = () => {
  try {
    localStorage.setItem(FRIENDS_SEEN, new Date().toISOString());
  } catch {}
};
const friendSeenAt = (name: string) => {
  try {
    return localStorage.getItem(`rr-friend-seen:${name.toLowerCase()}`) ?? "";
  } catch {
    return "";
  }
};
const markFriendSeen = (name: string, iso: string) => {
  try {
    localStorage.setItem(`rr-friend-seen:${name.toLowerCase()}`, iso);
  } catch {}
};

const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });

const dayKey = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { timeZone: "Europe/London" });

function dayLabel(iso: string) {
  const key = dayKey(iso);
  const now = Date.now();
  if (key === dayKey(new Date(now).toISOString())) return "Today";
  if (key === dayKey(new Date(now - 86_400_000).toISOString())) return "Yesterday";
  return new Date(iso).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/London" });
}

// A steady colour for each name, so people are easy to tell apart.
const HUES = [8, 28, 48, 95, 150, 185, 215, 265, 300, 335];
function hueOf(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return HUES[h % HUES.length];
}

function Avatar({ name, role }: { name: string; role: string }) {
  const hue = hueOf(name);
  return (
    <span
      aria-hidden="true"
      style={{
        flexShrink: 0,
        width: 28,
        height: 28,
        borderRadius: "50%",
        display: "grid",
        placeItems: "center",
        fontSize: 12,
        fontWeight: 700,
        fontFamily: "Georgia, serif",
        color: "#fff",
        background: `radial-gradient(circle at 30% 25%, hsl(${hue} 45% 48%), hsl(${hue} 42% 22%))`,
        border: `1.5px solid ${role ? "#e7c76a" : `hsl(${hue} 35% 55%)`}`,
        boxShadow: role ? "0 0 6px rgba(231,199,106,0.55)" : "0 1px 3px rgba(0,0,0,0.5)",
        textShadow: "0 1px 2px #000"
      }}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

const MENTION = /(@[A-Za-z0-9_]+)/g;
const MENTION_END = /(^|\s)@([A-Za-z0-9_]*)$/;

// A line with its picture (if it has one) shown under the words. Tapping the picture opens it full size.
function renderLine(body: string, meLower: string, known: Set<string>, onPic?: (id: string) => void) {
  const re = new RegExp(IMG_TAG.source, "gi");
  const out: ReactNode[] = [];
  let last = 0;
  let k = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body))) {
    const before = body.slice(last, m.index).trim();
    if (before) out.push(<Fragment key={`t${k++}`}>{renderBody(before, meLower, known)}</Fragment>);
    const picId = m[1];
    out.push(
      <a
        key={`p${k++}`}
        href={`/api/img/${picId}`}
        target={onPic ? undefined : "_blank"}
        rel="noreferrer"
        style={{ display: "block", margin: "4px 0 2px" }}
        onClick={(e) => {
          e.stopPropagation();
          if (onPic) {
            e.preventDefault();
            onPic(picId);
          }
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`/api/img/${m[1]}`}
          alt="Picture"
          loading="lazy"
          style={{ display: "block", maxWidth: "min(220px, 100%)", maxHeight: 240, borderRadius: 8, border: "1px solid rgba(214,178,94,0.35)", background: "#0e1411" }}
        />
      </a>
    );
    last = m.index + m[0].length;
  }
  const after = body.slice(last).trim();
  if (after) out.push(<Fragment key={`t${k++}`}>{renderBody(after, meLower, known)}</Fragment>);
  return out;
}

// A picture written out as words, for the little reply preview.
const picWords = (body: string) => body.replace(new RegExp(IMG_TAG.source, "gi"), "📷 Picture").trim();

// Shrinks a phone photo before it is sent, so it uploads quickly. GIFs are left alone so they keep moving.
async function shrinkPicture(file: File): Promise<Blob> {
  if (file.type === "image/gif" || !file.type.startsWith("image/")) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bmp.width * scale));
    canvas.height = Math.max(1, Math.round(bmp.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const out = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.9));
    return out && out.size < file.size ? out : file;
  } catch {
    return file;
  }
}

// Draws @names in gold. An @ that points at you is brighter.
function renderBody(body: string, meLower: string, known: Set<string>) {
  return body.split(MENTION).map((part, i) => {
    if (part.length > 1 && part.startsWith("@")) {
      const n = part.slice(1).toLowerCase();
      if (n === meLower) {
        return (
          <span key={i} style={{ color: "#ffe9a8", fontWeight: 700, background: "rgba(217,185,95,0.25)", borderRadius: 8, padding: "0 3px" }}>
            {part}
          </span>
        );
      }
      if (known.has(n)) {
        return (
          <span key={i} style={{ color: GOLD, fontWeight: 700 }}>
            {part}
          </span>
        );
      }
    }
    return part;
  });
}

const CSS = `
  .rr-cv { width: 100%; max-width: 560px; margin: 0 auto; }
  .rr-cv-head {
    position: relative; display: flex; align-items: center; justify-content: center; gap: 8px;
    padding: 8px 12px 9px; border-radius: 12px 12px 0 0; border: 1px solid #b0904a; border-bottom: 0;
    background: linear-gradient(180deg, #2a2417 0%, #15130c 100%);
    color: #f3e6bd; font-family: Georgia, serif; text-align: center;
  }
  .rr-cv-head::after {
    content: ""; position: absolute; left: 14px; right: 14px; bottom: 0; height: 1px;
    background: linear-gradient(90deg, transparent, #d9b95f 20%, #f3e0a0 50%, #d9b95f 80%, transparent);
  }
  .rr-cv-title { font-size: 14px; letter-spacing: 3px; text-transform: uppercase; text-shadow: 0 1px 3px #000; }
  .rr-cv-sub { display: flex; align-items: center; gap: 4px; font-size: 9px; letter-spacing: 1px; color: #bfae7c; text-transform: uppercase; }
  .rr-cv-dot { width: 6px; height: 6px; border-radius: 50%; background: #5fd37a; box-shadow: 0 0 6px #5fd37a; }
  .rr-cv-orn { color: #b0904a; font-size: 10px; }
  .rr-cv-tabs { display: flex; border-left: 1px solid #b0904a; border-right: 1px solid #b0904a; background: #15130c; }
  .rr-cv-tabs button { flex: 1; padding: 5px 0 4px; font-family: Georgia, serif; font-size: 12px; letter-spacing: 1.5px; text-transform: uppercase; color: #a89a6d; background: transparent; border: 0; border-bottom: 2px solid transparent; cursor: pointer; }
  .rr-cv-tabs button { display: flex; align-items: center; justify-content: center; gap: 5px; }
  .rr-cv-tabs button + button { border-left: 1px solid rgba(176,144,74,0.55); }
    .rr-cv-badge { min-width: 15px; height: 15px; padding: 0 4px; box-sizing: border-box; border-radius: 8px; background: #c0392b; color: #fff; font-family: system-ui, sans-serif; font-size: 9px; font-weight: 700; letter-spacing: 0; line-height: 15px; text-align: center; box-shadow: 0 0 6px rgba(192,57,43,0.7); }
  .rr-cv-badge.crew { background: #2f7fd1; box-shadow: 0 0 6px rgba(47,127,209,0.7); }
  .rr-cv-tabs button.glow { color: #ffe9a6; animation: rr-cv-pulse 1.6s ease-in-out infinite; --g: 228, 192, 77; }
  .rr-cv-tabs button.glow.tag { color: #ffb4a8; --g: 224, 80, 60; }
  .rr-cv-tabs button.glow.crewtag { color: #bfe0ff; --g: 100, 175, 255; }
  .rr-cv-tabs button.glow.friendtag { color: #ffd2a0; --g: 240, 144, 58; }
  .rr-cv-badge.friend { background: #e07a1f; box-shadow: 0 0 6px rgba(224,122,31,0.7); }
  .rr-cv-flist button { display: flex; align-items: center; gap: 9px; width: 100%; padding: 9px 12px; text-align: left; font-family: inherit; font-size: 14px; color: #f1e8d3; background: transparent; border: 0; border-bottom: 1px solid rgba(176,144,74,0.22); cursor: pointer; }
  .rr-cv-flist button:active { background: rgba(217,185,95,0.15); }
  .rr-cv-back { display: flex; align-items: center; gap: 6px; width: 100%; padding: 6px 12px; font-size: 12px; font-family: inherit; color: #e4c76f; background: rgba(0,0,0,0.25); border: 0; border-bottom: 1px solid rgba(176,144,74,0.3); cursor: pointer; text-align: left; }
  @keyframes rr-cv-pulse { 0%, 100% { box-shadow: inset 0 -10px 12px -8px rgba(var(--g), 0.15); } 50% { box-shadow: inset 0 -12px 14px -6px rgba(var(--g), 0.75), 0 0 8px rgba(var(--g), 0.5); } }
  .rr-cv-tabs button.on { color: #f3e6bd; background: linear-gradient(180deg, #4a3d1c, #2a2314); border-bottom-color: #e4c04d; }
  .rr-cv-body { position: relative; border: 1px solid #b0904a; border-top: 0; border-radius: 0 0 12px 12px; overflow: hidden; color: #f1e8d3; }
  .rr-cv-body.solid {
    background:
      radial-gradient(ellipse at 50% 0%, rgba(176,144,74,0.10), transparent 60%),
      linear-gradient(180deg, #1b2621, #121915);
  }
  .rr-cv-list { overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; padding: 6px 9px 6px; font-size: 13px; line-height: 1.38; scrollbar-width: thin; scrollbar-color: #4d5a50 transparent; }
  .rr-cv-list::-webkit-scrollbar { width: 5px; }
  .rr-cv-list::-webkit-scrollbar-thumb { background: #4d5a50; border-radius: 4px; }
  .rr-cv-row { display: flex; gap: 7px; align-items: flex-start; }
  .rr-cv-bubble { padding: 6px 11px; word-break: break-word; box-shadow: 0 1px 3px rgba(0,0,0,0.35); transition: filter 0.15s; }
  .rr-cv-bubble.tap { cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
  .rr-cv-bubble.tap:active { filter: brightness(1.2); }
  .rr-cv-day { display: flex; align-items: center; gap: 8px; margin: 12px 4px 4px; font-size: 9px; letter-spacing: 2px; text-transform: uppercase; color: #a89a6d; }
  .rr-cv-day::before, .rr-cv-day::after { content: ""; flex: 1; height: 1px; background: linear-gradient(90deg, transparent, rgba(176,144,74,0.5)); }
  .rr-cv-day::after { transform: scaleX(-1); }
  .rr-cv-opts { display: flex; gap: 5px; margin: 4px 2px 0; }
  .rr-cv-quote { display: block; margin: -2px -5px 5px; padding: 3px 8px; border-left: 3px solid #d9b95f; border-radius: 6px; background: rgba(0,0,0,0.28); font-size: 11px; line-height: 1.3; cursor: pointer; }
  .rr-cv-quote b { display: block; color: #e4c76f; font-size: 10.5px; }
  .rr-cv-quote span { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; color: #cfc6ad; }
  .rr-cv-replying { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; padding: 4px 4px 4px 8px; border-left: 3px solid #d9b95f; border-radius: 8px; background: rgba(0,0,0,0.3); font-size: 11px; line-height: 1.3; }
  .rr-cv-replying div { flex: 1; min-width: 0; }
  .rr-cv-replying b { display: block; color: #e4c76f; font-size: 10.5px; }
  .rr-cv-replying span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #cfc6ad; }
  .rr-cv-replying button { flex-shrink: 0; width: 26px; height: 26px; padding: 0; border: 0; border-radius: 50%; background: transparent; color: #cfc6ad; font-size: 13px; cursor: pointer; }
  .rr-cv-row.flash .rr-cv-bubble { animation: rr-flash 0.9s ease-out; }
  @keyframes rr-flash { 0% { filter: brightness(1.9); } 100% { filter: none; } }
  .rr-cv-row.pop { animation: rr-pop 0.16s ease-out; }
  @keyframes rr-pop { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
      .rr-cv-ment { position: absolute; left: 0; right: 0; bottom: 42px; z-index: 5; border: 1px solid #b0904a; border-radius: 10px; overflow: hidden; background: #141b17; box-shadow: 0 4px 14px rgba(0,0,0,0.6); }
  .rr-cv-ment button { display: block; width: 100%; text-align: left; padding: 8px 12px; font-size: 13px; font-family: inherit; color: #f1e8d3; background: transparent; border: 0; border-top: 1px solid rgba(176,144,74,0.25); cursor: pointer; }
  .rr-cv-ment button:first-child { border-top: 0; }
  .rr-cv-ment button:active { background: rgba(217,185,95,0.2); }
  .rr-cv-empty { text-align: center; padding-top: 44px; color: #8f8670; }
  .rr-cv-empty b { display: block; font-family: Georgia, serif; font-weight: 400; font-size: 15px; letter-spacing: 2px; color: #cdbb85; margin: 6px 0 3px; text-transform: uppercase; }
  .rr-cv-foot { border-top: 1px solid rgba(176,144,74,0.45); padding: 8px 9px 6px; }
  .rr-cv-page { height: calc(100dvh - 298px); min-height: 280px; }
  @supports not (height: 100dvh) { .rr-cv-page { height: calc(100vh - 298px); } }
  @media (display-mode: standalone) and (max-width: 900px) {
    .rr-cv-page { height: calc(100dvh - 373px); }
  }
  .rr-cv-input { flex: 1; min-width: 0; height: 36px; padding: 0 15px; font-size: 16px; border-radius: 999px; color: #f6eedb; font-family: inherit; outline: none; border: 1px solid #46534a; transition: border-color 0.15s, box-shadow 0.15s; }
  .rr-cv-input::placeholder { color: #8b8470; }
  .rr-cv-input:focus { border-color: #d9b95f; box-shadow: 0 0 0 2px rgba(217,185,95,0.22); }
  .rr-cv-send { flex-shrink: 0; width: 36px; height: 36px; padding: 0; display: grid; place-items: center; border-radius: 50%; border: 1px solid #e0c46e; cursor: pointer; background: linear-gradient(180deg, #d9b95f, #8a6c26); color: #1a1405; box-shadow: 0 2px 6px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.35); transition: transform 0.1s, opacity 0.15s; }
  .rr-cv-send:active:not(:disabled) { transform: scale(0.92); }
  .rr-cv-send:disabled { opacity: 0.4; cursor: default; }
  .rr-cv-pic { flex-shrink: 0; width: 36px; height: 36px; padding: 0; display: grid; place-items: center; border-radius: 50%; border: 1px solid #b0904a; cursor: pointer; background: rgba(0,0,0,0.35); color: #f3e6bd; font-size: 16px; -webkit-tap-highlight-color: transparent; }
  .rr-cv-pic:disabled { opacity: 0.5; cursor: default; }
  .rr-cv-new { position: absolute; left: 50%; transform: translateX(-50%); bottom: 96px; padding: 4px 13px; font-size: 11px; border-radius: 999px; border: 1px solid #e0c46e; background: linear-gradient(180deg, #d9b95f, #8a6c26); color: #1a1405; font-weight: 700; cursor: pointer; box-shadow: 0 3px 10px rgba(0,0,0,0.55); }
  .rr-cv-close { position: absolute; right: 6px; top: 50%; transform: translateY(-50%); width: 34px; height: 34px; padding: 0; border-radius: 50%; border: 0; background: transparent; color: #f3e6bd; font-size: 14px; cursor: pointer; display: grid; place-items: center; -webkit-tap-highlight-color: transparent; }
  .rr-cv.app { max-width: none; }
  .rr-cv.app .rr-cv-head { border-radius: 14px; border-bottom: 1px solid #b0904a; margin-bottom: 4px; padding: 5px 12px 7px; box-shadow: 0 0 12px rgba(176,144,74,0.25); }
  .rr-cv.app .rr-cv-title { font-size: 13px; letter-spacing: 3.5px; }
  .rr-cv.app .rr-cv-tabs { border: 1px solid #a08340; border-radius: 99px; background: #101713; padding: 2px; gap: 2px; margin-bottom: 4px; }
  .rr-cv.app .rr-cv-tabs button { border: 1px solid transparent; border-radius: 99px; padding: 4px 0; font-family: Arial, Helvetica, sans-serif; font-size: 12px; letter-spacing: 0; text-transform: none; color: #b7ad93; }
  .rr-cv.app .rr-cv-tabs button + button { border-left: 1px solid transparent; }
  .rr-cv.app .rr-cv-tabs button.on { background: linear-gradient(180deg, #9a7f3e, #5a4620); color: #fff8e0; border-color: #e4c482; font-weight: 700; }
  .rr-cv.app .rr-cv-body { border: 1px solid rgba(176,144,74,0.45); border-radius: 16px; }
  .rr-cv.app .rr-cv-list { font-size: 13.5px; line-height: 1.3; padding: 4px 8px; }
  .rr-cv.app .rr-cv-row { gap: 5px; }
  .rr-cv.app .rr-cv-row > div:first-child { width: 22px !important; }
  .rr-cv.app .rr-cv-row > div:first-child > span { width: 22px !important; height: 22px !important; font-size: 10px !important; }
  .rr-cv.app .rr-cv-day { margin: 8px 4px 2px; }
  .rr-cv.app .rr-cv-row { align-items: flex-end; }
  .rr-cv.app .rr-cv-bubble { padding: 5px 10px; }
  .rr-cv.app .rr-cv-foot { border-top: 0; padding: 4px 8px 6px; }
  .rr-cv.app .rr-cv-input, .rr-cv.app .rr-cv-pic, .rr-cv.app .rr-cv-send { height: 36px; }
  .rr-cv.app .rr-cv-pic, .rr-cv.app .rr-cv-send { width: 36px; }
  .rr-cv.app .rr-cv-pic { font-size: 16px; border-color: #a08340; background: #1a221e; }
  .rr-cv.app .rr-cv-send { transition: width 0.15s, opacity 0.15s, margin 0.15s, transform 0.1s; }
  .rr-cv.app .rr-cv-send:disabled { width: 0; opacity: 0; border-width: 0; margin-left: -7px; overflow: hidden; pointer-events: none; }
  .rr-cv.app .rr-cv-new { bottom: 64px; }
  .rr-cv-online { display: flex; align-items: center; gap: 8px; margin: 0 4px 6px; overflow: hidden; }
  .rr-cv-ou { position: relative; display: block; flex-shrink: 0; line-height: 0; }
  .rr-cv-ou::after { content: ""; position: absolute; right: -1px; bottom: -1px; width: 9px; height: 9px; border-radius: 50%; background: #4fd37a; border: 2px solid #0a0d0b; }
  .rr-cv-online .more { font-family: Arial, Helvetica, sans-serif; font-size: 11.5px; color: #a89a6d; white-space: nowrap; margin-left: 2px; }
  .rr-cv-pin { display: flex; align-items: center; gap: 8px; margin: 0 0 6px; padding: 5px 6px 5px 10px; border: 1px solid #6b5d3a; border-left: 3px solid #d9b95f; border-radius: 10px; background: rgba(42,36,23,0.8); font-family: Arial, Helvetica, sans-serif; font-size: 12px; color: #e8dcb8; }
  .rr-cv-pin b { flex-shrink: 0; color: #e4c76f; font-size: 10px; letter-spacing: 1px; text-transform: uppercase; }
  .rr-cv-pin span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rr-cv-pin button { flex-shrink: 0; width: 24px; height: 24px; padding: 0; border: 0; border-radius: 50%; background: transparent; color: #cfc6ad; font-size: 12px; cursor: pointer; }
  .rr-cv-typing { display: flex; align-items: center; gap: 7px; height: 20px; padding: 0 12px; font-family: Arial, Helvetica, sans-serif; font-size: 11.5px; color: #a89a6d; }
  .rr-cv-typing i { display: inline-flex; gap: 3px; background: #1e2a24; border: 1px solid #3a4a41; border-radius: 99px; padding: 4px 7px; }
  .rr-cv-typing i b { width: 4px; height: 4px; border-radius: 50%; background: #a89a6d; animation: rr-cv-dots 1.2s infinite; }
  .rr-cv-typing i b:nth-child(2) { animation-delay: 0.2s; }
  .rr-cv-typing i b:nth-child(3) { animation-delay: 0.4s; }
  @keyframes rr-cv-dots { 0%, 60%, 100% { opacity: 0.3; } 30% { opacity: 1; } }
  .rr-cv-tos { margin: 0 4px 6px; padding: 7px 11px; border: 1px solid #6b5d3a; border-radius: 10px; background: rgba(42,36,23,0.85); font-size: 11px; line-height: 1.4; color: #cfc6ad; font-family: Arial, Helvetica, sans-serif; }
  .rr-cv-tos a { color: #e4c76f; }
  .rr-cv-sheet { position: fixed; inset: 0; z-index: 3000; background: rgba(0,0,0,0.65); display: flex; align-items: center; justify-content: center; padding: 18px; }
  .rr-cv-sheet-in { width: 100%; max-width: 340px; display: flex; flex-direction: column; gap: 10px; animation: rr-pop 0.16s ease-out; }
  .rr-cv-rx { display: flex; justify-content: center; gap: 2px; background: #15201a; border: 1px solid #b0904a; border-radius: 99px; padding: 6px 8px; box-shadow: 0 6px 18px rgba(0,0,0,0.8); }
  .rr-cv-rx button { font-size: 26px; line-height: 1; border: 0; background: none; padding: 2px 5px; cursor: pointer; }
  .rr-cv-sheet-msg { background: #1e2a24; border: 1px solid #3a4a41; border-radius: 16px; padding: 9px 13px; font-size: 14px; line-height: 1.35; color: #f1e8d3; max-height: 110px; overflow: hidden; font-family: Arial, Helvetica, sans-serif; }
  .rr-cv-sheet-msg b { display: block; color: #e4c76f; font-size: 11.5px; }
  .rr-cv-act { background: #15201a; border: 1px solid #b0904a; border-radius: 14px; overflow: hidden; box-shadow: 0 6px 18px rgba(0,0,0,0.8); }
  .rr-cv-act button { display: block; width: 100%; text-align: left; padding: 12px 16px; font: 15px Arial, Helvetica, sans-serif; color: #f1e8d3; background: none; border: 0; border-top: 1px solid rgba(176,144,74,0.25); cursor: pointer; }
  .rr-cv-act button:first-child { border-top: 0; }
  .rr-cv-act button.danger { color: #f09a8c; }
  .rr-cv-close span { width: 22px; height: 22px; border-radius: 50%; border: 1px solid #b0904a; background: rgba(0,0,0,0.35); display: grid; place-items: center; font-size: 11px; }
`;

// The global chat: everyone in the game, one room. Lines are fetched every few seconds while the page is open.
export default function ChatSection({ height, onClose, glass = false }: { height?: string; onClose?: () => void; glass?: boolean } = {}) {
  const [lines, setLines] = useState<Line[]>([]);
  const [canPost, setCanPost] = useState(true);
  const [staff, setStaff] = useState(0);
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const [open, setOpen] = useState("");
  // The line whose emoji picker is showing.
  const [picker, setPicker] = useState("");
  // A tap only counts if the finger stayed put on the same line and the list was not just moving.
  // Otherwise a tap that stops a scroll, or a line that slides under your thumb, opened menus you never touched.
  const tapStart = useRef<{ x: number; y: number; id: string } | null>(null);
  const lastScroll = useRef(0);
  // When the player last put a finger (or wheel) on the list. Only scrolling by hand can mean "I'm reading older lines".
  const lastTouch = useRef(0);
  const [me, setMe] = useState("");
  const [pending, setPending] = useState<Line[]>([]);
  const [fresh, setFresh] = useState(0);
  const [found, setFound] = useState<string[]>([]);
  const [replying, setReplying] = useState<{ id: string; name: string; body: string } | null>(null);
  const [extra, setExtra] = useState<string[]>([]);
  // Two rooms: everyone, or only your own crew.
  const [channel, setChannel] = useState<"global" | "crew" | "friends">("global");
  // Friends room: the friend whose private chat is open (empty shows the list of friends).
  const [friend, setFriend] = useState("");
  const friendRef = useRef("");
  friendRef.current = friend;
  const [friendList, setFriendList] = useState<{ username: string; dead: boolean; online: boolean; last: string; lastMine: boolean }[]>([]);
  const [friendsLoaded, setFriendsLoaded] = useState(false);
  const [noCrew, setNoCrew] = useState(false);
  const [crewName, setCrewName] = useState("");
  const channelRef = useRef<"global" | "crew" | "friends">("global");
  channelRef.current = channel;
  // What is waiting in each room since you last looked: new lines, and lines that tag you.
  const [waiting, setWaiting] = useState({ g: 0, gTag: 0, c: 0, cTag: 0, f: 0 });
  const listRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  // App only: a picture opened full screen (with a close button), and a list height worked out to fit the screen.
  const isApp = useIsApp();
  const [bigPic, setBigPic] = useState("");
  // App only, on the Chat page itself: the Speakeasy look. Tapping a line opens a sheet (reactions and actions) instead of the little inline buttons.
  const appUi = isApp && !height;
  const [sheet, setSheet] = useState<Line | null>(null);
  const [showTos, setShowTos] = useState(false);
  // App only: who is online, the line staff have pinned, and who is typing in this room right now.
  const [extras, setExtras] = useState<{ online: { count: number; people: string[] }; pinned: string; typing: string[] }>({ online: { count: 0, people: [] }, pinned: "", typing: [] });
  const lastTyped = useRef(0);
  const [fit, setFit] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const picRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const autoUntil = useRef(0);
  const prevLen = useRef(0);
  const stick = useRef(true);
  const lastCount = useRef(0);
  const lastSig = useRef("");

  const loading = useRef(false);
  // Asked for while one was still running (a room or friend was just opened): run again the moment it ends, so a switch never waits for the next tick.
  const again = useRef(false);
  const loadRef = useRef<() => void>(() => {});
  const load = useCallback(async () => {
    // Never run two at once: waking the page fires several events together, and slow replies used to pile up.
    if (loading.current) {
      again.current = true;
      return;
    }
    loading.current = true;
    const ctl = new AbortController();
    const timeout = window.setTimeout(() => ctl.abort(), 8000);
    try {
      const asked = channel;
      const askedFriend = asked === "friends" ? friendRef.current : "";
      const withFriend = askedFriend ? `&with=${encodeURIComponent(askedFriend)}` : "";
      const res = await fetch(`/api/chat?channel=${asked}${withFriend}&t=${Date.now()}`, { cache: "no-store", signal: ctl.signal });
      if (!res.ok) return;
      const d = await res.json();
      // The player switched rooms while this was on its way: drop it.
      if (asked !== channelRef.current) return;
      // Same for a friend's chat: a reply meant for the list, or for another friend, is dropped.
      if (asked === "friends" && askedFriend !== friendRef.current) return;
      if (asked === "friends") {
        setFriendsLoaded(true);
        if (Array.isArray(d.friends)) setFriendList(d.friends);
      }
      const next: Line[] = d.messages ?? [];
      // Only redraw the list when something in it has actually changed.
      const sig = next.map((m) => `${m.id}:${m.reports}:${(m.reacts ?? []).map((r) => `${r.e}${r.n}${r.mine ? "*" : ""}`).join("")}`).join("|");
      if (sig !== lastSig.current) {
        lastSig.current = sig;
        setLines(next);
      }
      setCanPost(Boolean(d.canPost));
      setStaff(Number(d.staff) || 0);
      if (typeof d.me === "string") setMe(d.me);
      if (asked === "friends" && d.noFriend) setFriend("");
      setNoCrew(Boolean(d.noCrew));
      if (typeof d.crewName === "string") setCrewName(d.crewName);
      if (next.length > 0 && document.visibilityState === "visible") {
        if (asked === "global") markChatSeen(next[next.length - 1].at);
        else if (asked === "crew") markCrewSeen(next[next.length - 1].at);
        else if (friendRef.current) {
          markFriendSeen(friendRef.current, next[next.length - 1].at);
          markFriendsSeen();
        }
      }
      if (!stick.current && next.length > lastCount.current) setFresh((n) => n + (next.length - lastCount.current));
      lastCount.current = next.length;
    } catch {
      // Try again on the next tick.
    } finally {
            window.clearTimeout(timeout);
      loading.current = false;
      if (again.current) {
        again.current = false;
        window.setTimeout(() => loadRef.current(), 0);
      }
    }
  }, [channel]);
  loadRef.current = load;

  // Changing room starts from a clean list, so lines from one room never show in the other.
  const switchTo = (next: "global" | "crew" | "friends", withFriend = "") => {
    if (next === channel && withFriend === friend) return;
    channelRef.current = next;
    friendRef.current = withFriend;
    setFriend(withFriend);
    if (next === "friends" && !withFriend) markFriendsSeen();
    lastSig.current = "";
    lastCount.current = 0;
    prevLen.current = 0;
    stick.current = true;
    setLines([]);
    setPending([]);
    setFresh(0);
    setReplying(null);
    setOpen("");
    setPicker("");
    setNote("");
    setFound([]);
    setText("");
    setChannel(next);
    // Staying in the Friends room but opening or leaving a friend's chat: fetch straight away instead of waiting for the next tick.
    if (next === channel) window.setTimeout(() => loadRef.current(), 0);
  };

  // Makes the Global and Crew tabs glow when the room you are not looking at has something new.
  useEffect(() => {
    let live = true;
    let timer: number | undefined;
    const peek = async () => {
      if (document.visibilityState !== "visible") return;
      let { since, crewSince } = seenMoments();
      const friendsSince = friendsSeenAt();
      // Never looked at one of the rooms yet: count from now on, and remember that moment.
      if (!since) {
        markChatSeen();
        since = seenMoments().since;
      }
      if (!crewSince) {
        markCrewSeen();
        crewSince = seenMoments().crewSince;
      }
      if (!since || !crewSince) return;
      const ctl = new AbortController();
      const cut = window.setTimeout(() => ctl.abort(), 8000);
      try {
        const r = await fetch(`/api/chat/peek?since=${encodeURIComponent(since)}&crewSince=${encodeURIComponent(crewSince)}&friendsSince=${encodeURIComponent(friendsSince)}`, { cache: "no-store", signal: ctl.signal });
        if (!r.ok || !live) return;
        const d = await r.json();
        setWaiting({ g: Number(d.count) || 0, gTag: Number(d.mentions) || 0, c: Number(d.crewCount) || 0, cTag: Number(d.crewMentions) || 0, f: Number(d.friendsCount) || 0 });
      } catch {
      } finally {
        window.clearTimeout(cut);
      }
    };
    // The next check only starts once the last one has finished, so a slow server never gets a queue of them.
    const loop = async () => {
      await peek();
      if (live) timer = window.setTimeout(loop, 6000);
    };
    loop();
        return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [channel]);

  // Tell the rest of the page the chat is showing, so the tab stops glowing.
  useEffect(() => {
    setChatOpen(true);
    return () => setChatOpen(false);
  }, []);

  // Fetch every few seconds, one request at a time, and straight away when the page wakes up again.
  useEffect(() => {
    let alive = true;
    let timer: number | undefined;
    const tick = async () => {
      if (document.visibilityState === "visible") await load();
      if (alive) timer = window.setTimeout(tick, POLL_MS);
    };
    const wake = () => {
      if (document.visibilityState === "visible") load();
    };
    tick();
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("focus", wake);
    window.addEventListener("online", wake);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("focus", wake);
      window.removeEventListener("online", wake);
    };
  }, [load]);

  useEffect(() => {
    if (!appUi) return;
    let alive = true;
    let timer: number | undefined;
    let n = 0;
    const tick = async () => {
      if (document.visibilityState === "visible") {
        try {
          const q = `channel=${channel}${channel === "friends" && friend ? `&with=${encodeURIComponent(friend)}` : ""}`;
          // Every tick asks who is typing (cheap); every fifth also asks who is online and what is pinned.
          const light = n++ % 5 !== 0;
          const r = await fetch(`/api/chat/extras?${q}${light ? "&light=1" : ""}`, { cache: "no-store" });
          if (r.ok && alive && light) {
            const d = await r.json();
            const typing: string[] = Array.isArray(d.typing) ? d.typing.filter((x: unknown): x is string => typeof x === "string") : [];
            setExtras((x) => (x.typing.join("|") === typing.join("|") ? x : { ...x, typing }));
          } else if (r.ok && alive) {
            const d = await r.json();
            setExtras({
              online: d.online && typeof d.online.count === "number" ? { count: d.online.count, people: Array.isArray(d.online.people) ? d.online.people : [] } : { count: 0, people: [] },
              pinned: typeof d.pinned === "string" ? d.pinned : "",
              typing: Array.isArray(d.typing) ? d.typing.filter((n: unknown): n is string => typeof n === "string") : []
            });
          }
        } catch {
          // Try again on the next tick.
        }
      }
      if (alive) timer = window.setTimeout(tick, 1200);
    };
    tick();
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [appUi, channel, friend]);

  // Tells the others you are typing (at most once every two seconds).
  const noteTyping = () => {
    if (!appUi || Date.now() - lastTyped.current < 2000) return;
    lastTyped.current = Date.now();
    fetch("/api/chat/extras", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "typing", channel, with: channel === "friends" ? friend : "" })
    }).catch(() => {});
  };

  // Staff only: pin a line to the top of the Global chat, or clear it with empty text.
  const setPin = async (text: string) => {
    try {
      const r = await fetch("/api/chat/extras", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "pin", text })
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setNote(d.error ?? "Could not pin that.");
        return;
      }
      setExtras((x) => ({ ...x, pinned: typeof d.pinned === "string" ? d.pinned : "" }));
      setNote(text ? "Pinned." : "Unpinned.");
    } catch {
      setNote("Couldn't reach the game. Try again.");
    }
  };

  const pinToBottom = () => {
    const el = listRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  };

  // Your own line shows at once while it is being sent, then the real one replaces it.
  const shown = useMemo(() => [...lines, ...pending], [lines, pending]);

  // Stay at the newest line, unless the player has scrolled up to read. The first draw jumps, later lines glide.
  useEffect(() => {
    const el = listRef.current;
    const first = prevLen.current === 0;
    prevLen.current = shown.length;
    if (!el || !stick.current) return;
    if (first) {
      pinToBottom();
      const f = requestAnimationFrame(pinToBottom);
      return () => cancelAnimationFrame(f);
    }
    // Jump straight to the newest line. A smooth glide could be cut short by the scroll listener, which then
    // decided you had scrolled up and stopped following. Pictures can change the height a moment later, so pin again.
    autoUntil.current = Date.now() + 400;
    el.scrollTop = el.scrollHeight;
    const f = requestAnimationFrame(pinToBottom);
    const t1 = window.setTimeout(pinToBottom, 120);
    const t2 = window.setTimeout(pinToBottom, 400);
    return () => {
      cancelAnimationFrame(f);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [shown]);
    // Names to offer after an @: the people who have spoken lately, newest first.
  const names = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (let i = lines.length - 1; i >= 0; i--) {
      const n = lines[i].name;
      const k = n.toLowerCase();
      if (lines[i].mine || lines[i].alive === false || seen.has(k)) continue;
      seen.add(k);
      out.push(n);
    }
    return out;
  }, [lines]);
  const known = useMemo(
    () => new Set([...lines.filter((l) => l.alive !== false).map((l) => l.name.toLowerCase()), ...extra.map((n) => n.toLowerCase())]),
    [lines, extra]
  );
  const meLower = me.toLowerCase();

  const mention = MENTION_END.exec(text);
    const query = mention ? mention[2] : null;

  // Any living player, not just the ones in the last 60 lines: ask the server once a few letters are typed.
  useEffect(() => {
    if (!query) {
      setFound([]);
      return;
    }
    const ctl = new AbortController();
    const t = window.setTimeout(async () => {
      try {
        const r = await fetch(`/api/chat/mentions?q=${encodeURIComponent(query)}&channel=${channel}`, { cache: "no-store", signal: ctl.signal });
        if (!r.ok) return;
        const d = await r.json();
        if (Array.isArray(d.names)) setFound(d.names.filter((n: unknown): n is string => typeof n === "string"));
      } catch {
        // Keep whatever is already shown.
      }
    }, 150);
    return () => {
      window.clearTimeout(t);
      ctl.abort();
    };
  }, [query, channel]);

  const suggestions = useMemo(() => {
    if (query === null) return [];
    const q = query.toLowerCase();
    const out: string[] = [];
    const seen = new Set<string>();
    for (const n of [...names.filter((x) => x.toLowerCase().startsWith(q)), ...(q ? found : [])]) {
      const k = n.toLowerCase();
      if (k === meLower || seen.has(k)) continue;
      seen.add(k);
      out.push(n);
    }
    return out.slice(0, 6);
  }, [query, names, found, meLower]);

  const pick = (name: string) => {
    setExtra((x) => (x.includes(name) ? x : [...x, name]));
    setText((t) => t.replace(MENTION_END, `$1@${name} `));
    inputRef.current?.focus();
  };

  // Reply works like a messaging app: the line being answered shows in a small box above the input.
  const startReply = (m: Line) => {
    const words = picWords(m.body);
    setReplying({ id: m.id, name: m.name, body: words.length > 90 ? `${words.slice(0, 90)}…` : words });
    setOpen("");
    inputRef.current?.focus();
  };

  // Tapping a quoted line scrolls back to the original, if it is still in the list.
  const jumpTo = (id: string) => {
    const row = listRef.current?.querySelector<HTMLElement>(`[data-mid="${id}"]`);
    if (!row) return;
    row.scrollIntoView({ block: "center", behavior: "smooth" });
    row.classList.add("flash");
    window.setTimeout(() => row.classList.remove("flash"), 900);
  };

  // When the box changes size (the keyboard opening, the window moving), stay at the newest line too.
  useEffect(() => {
    const el = listRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(pinToBottom);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const toBottom = () => {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    stick.current = true;
    setFresh(0);
  };

  const act = async (payload: Record<string, string>, done: string) => {
    setNote("");
    const ctl = new AbortController();
    const timeout = window.setTimeout(() => ctl.abort(), 10000);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: ctl.signal
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNote(d.error ?? "Something went wrong.");
        return false;
      }
      if (done) setNote(done);
      setOpen("");
      setPicker("");
      await load();
      return true;
    } catch {
      setNote("Couldn't reach the game. Try again.");
      return false;
    } finally {
      window.clearTimeout(timeout);
    }
  };

  // A picture goes out straight away, with whatever is typed in the box as its caption.
  const sendPicture = async (file: File | undefined) => {
    if (picRef.current) picRef.current.value = "";
    if (!file || uploading) return;
    setUploading(true);
    setNote("");
    try {
      const form = new FormData();
      form.append("file", await shrinkPicture(file), file.name || "picture.jpg");
      const res = await fetch("/api/img", { method: "POST", body: form });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.id) {
        setNote(d.error ?? "The picture didn't upload. Try again.");
        return;
      }
      await send(imgTag(String(d.id)));
    } catch {
      setNote("Couldn't reach the game. Try again.");
    } finally {
      setUploading(false);
    }
  };

  const send = async (pic = "") => {
    const words = text.trim();
    const t = pic ? `${words}${words ? " " : ""}${pic}` : words;
    if (!t) return;
    const tmp = `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const myName = me || lines.find((l) => l.mine)?.name || "";
    const quoted = replying;
    // Show it straight away and clear the box, so Enter feels instant. The keyboard stays up.
    setPending((p) => [
      ...p,
      { id: tmp, name: myName, rank: "", role: "", body: t, mine: true, reports: 0, at: new Date().toISOString(), reply: quoted ? { ...quoted, mine: false } : null }
    ]);
    setText("");
    setReplying(null);
    setNote("");
    stick.current = true;
    setFresh(0);
    inputRef.current?.focus();
    if (appUi) {
      lastTyped.current = 0;
      fetch("/api/chat/extras", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "stop", channel, with: channel === "friends" ? friend : "" })
      }).catch(() => {});
    }
    const extraArgs: Record<string, string> = channel === "friends" ? { with: friend } : {};
    const ok = await act(quoted ? { action: "send", body: t, channel, replyTo: quoted.id, ...extraArgs } : { action: "send", body: t, channel, ...extraArgs }, "");
    setPending((p) => p.filter((x) => x.id !== tmp));
    // If it didn't go, put the words back so nothing is lost.
    if (!ok) {
      setText((cur) => (cur ? cur : words));
      setReplying((cur) => cur ?? quoted);
    }
  };

  const panel = glass ? "rgba(6, 14, 9, 0.55)" : "rgba(10, 15, 12, 0.85)";

  // App only, on the Chat page: the chat fills the space between the top of the page and the bottom bar,
  // and the page itself does not scroll.
  useEffect(() => {
    if (!isApp || height) return;
    // The keyboard is up when the visible area is much shorter than the window.
    const keyboardUp = () => {
      const vv = window.visualViewport;
      return !!vv && vv.height < window.innerHeight - 120;
    };
    const fitNow = () => {
      if (keyboardUp()) return;
      // While a box is being typed in, the keyboard may be moving the page: wait until it has gone.
      const ae = document.activeElement as HTMLElement | null;
      if (ae && (ae.tagName === "TEXTAREA" || ae.tagName === "INPUT")) return;
      const list = listRef.current;
      const root = rootRef.current;
      if (!list || !root) return;
      const bar = document.querySelector(".rr-app-bar, .bb-wrap") as HTMLElement | null;
      const barTop = bar ? bar.getBoundingClientRect().top : window.innerHeight;
      // Measure from the top of the page, so a page that has been nudged up does not give a short answer.
      const shift = window.scrollY + (window.visualViewport?.offsetTop ?? 0);
      const below = root.getBoundingClientRect().bottom - list.getBoundingClientRect().bottom;
      const next = Math.max(160, Math.floor(barTop - 8 - (list.getBoundingClientRect().top + shift) - below));
      setFit((cur) => (Math.abs(cur - next) > 1 ? next : cur));
    };
    // When the keyboard goes away, put the page back at the top and measure again.
    let wasUp = false;
    let settle = 0;
    const onViewport = () => {
      const up = keyboardUp();
      if (wasUp && !up) {
        window.scrollTo(0, 0);
        fitNow();
        window.clearTimeout(settle);
        settle = window.setTimeout(() => {
          window.scrollTo(0, 0);
          fitNow();
        }, 300);
      }
      wasUp = up;
    };
    // The page must never stay scrolled on this screen (the photo picker and the keyboard can nudge it).
    const pageHome = () => {
      if (keyboardUp()) return;
      // While a box is being typed in, iOS moves the page itself to keep the cursor in view. Fighting it on every key made the screen bounce.
      const ae = document.activeElement as HTMLElement | null;
      if (ae && (ae.tagName === "TEXTAREA" || ae.tagName === "INPUT")) return;
      if (window.scrollY !== 0 || window.visualViewport?.offsetTop) window.scrollTo(0, 0);
    };
    const backHome = () => {
      pageHome();
      fitNow();
      window.clearTimeout(settle);
      settle = window.setTimeout(() => {
        pageHome();
        fitNow();
      }, 350);
    };
    fitNow();
    const t = window.setTimeout(fitNow, 250);
        window.addEventListener("resize", fitNow);
    window.addEventListener("scroll", pageHome, { passive: true });
    window.addEventListener("focus", backHome);
    document.addEventListener("focusout", backHome);
    window.addEventListener("pageshow", backHome);
    document.addEventListener("visibilitychange", backHome);
    window.visualViewport?.addEventListener("scroll", pageHome);
    window.visualViewport?.addEventListener("resize", onViewport);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fitNow) : null;
    if (ro && rootRef.current) ro.observe(rootRef.current);
    const html = document.documentElement;
    const prevHtml = html.style.overflow;
    const prevBody = document.body.style.overflow;
    html.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    return () => {
      window.clearTimeout(t);
      window.clearTimeout(settle);
      window.removeEventListener("resize", fitNow);
      window.removeEventListener("scroll", pageHome);
      window.removeEventListener("focus", backHome);
      document.removeEventListener("focusout", backHome);
      window.removeEventListener("pageshow", backHome);
      document.removeEventListener("visibilitychange", backHome);
      window.visualViewport?.removeEventListener("scroll", pageHome);
      window.visualViewport?.removeEventListener("resize", onViewport);
      ro?.disconnect();
      html.style.overflow = prevHtml;
      document.body.style.overflow = prevBody;
    };
  }, [isApp, height]);

  // The full-size picture closes with the Escape key too.
  useEffect(() => {
    if (!bigPic) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setBigPic("");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [bigPic]);

  return (
    <div className={appUi ? "rr-cv app" : "rr-cv"} ref={rootRef}>
      <style>{CSS}</style>
      {bigPic && (
        <div
          role="dialog"
          aria-label="Picture"
          onClick={() => setBigPic("")}
          style={{ position: "fixed", inset: 0, zIndex: 2500, background: "rgba(0,0,0,0.94)", display: "flex", alignItems: "center", justifyContent: "center", padding: 12 }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/img/${bigPic}`} alt="Picture" style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain", borderRadius: 6 }} />
          <button
            type="button"
            aria-label="Close picture"
            onClick={(e) => {
              e.stopPropagation();
              setBigPic("");
            }}
            style={{
              position: "absolute",
              top: "max(14px, env(safe-area-inset-top))",
              right: 14,
              width: 38,
              height: 38,
              padding: 0,
              borderRadius: "50%",
              border: "1px solid #b0904a",
              background: "rgba(20,20,16,0.85)",
              color: "#f3e6bd",
              fontSize: 16,
              cursor: "pointer"
            }}
          >
            ✕
          </button>
        </div>
      )}

      {appUi && sheet && (
        <div role="dialog" aria-label="Message options" className="rr-cv-sheet" onClick={() => setSheet(null)}>
          <div className="rr-cv-sheet-in" onClick={(e) => e.stopPropagation()}>
            {!sheet.mine && (
              <div className="rr-cv-rx">
                {REACTIONS.map((e) => (
                  <button
                    key={e}
                    type="button"
                    onClick={() => {
                      const id = sheet.id;
                      setSheet(null);
                      void act({ action: "react", id, emoji: e }, "");
                    }}
                  >
                    {e}
                  </button>
                ))}
              </div>
            )}
            <div className="rr-cv-sheet-msg">
              <b>{sheet.mine ? "You" : sheet.name}</b>
              {picWords(sheet.body).length > 140 ? `${picWords(sheet.body).slice(0, 140)}…` : picWords(sheet.body)}
            </div>
            <div className="rr-cv-act">
              <button
                type="button"
                onClick={() => {
                  startReply(sheet);
                  setSheet(null);
                }}
              >
                Reply
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    void navigator.clipboard?.writeText(picWords(sheet.body));
                    setNote("Copied.");
                  } catch {
                    setNote("");
                  }
                  setSheet(null);
                }}
              >
                Copy
              </button>
              {!sheet.mine && canPost && (
                <button
                  type="button"
                  onClick={() => {
                    const tag = `@${sheet.name} `;
                    setText((t) => (t && !t.endsWith(" ") ? `${t} ` : t) + tag);
                    setSheet(null);
                    inputRef.current?.focus();
                  }}
                >
                  Mention
                </button>
              )}
              {!sheet.mine && (
                <button
                  type="button"
                  className="danger"
                  onClick={() => {
                    const id = sheet.id;
                    setSheet(null);
                    void act({ action: "report", id }, "Reported. A moderator will look.");
                  }}
                >
                  Report
                </button>
              )}
              {!sheet.mine && sheet.role === "" && (
                <button
                  type="button"
                  className="danger"
                  onClick={() => {
                    const n = sheet.name;
                    setSheet(null);
                    void act({ action: "block", name: n }, `${n} is blocked. Their chat lines and letters are hidden from you.`);
                  }}
                >
                  Block
                </button>
              )}
              {staff >= 2 && channel === "global" && (
                <button
                  type="button"
                  onClick={() => {
                    const words = picWords(sheet.body);
                    setSheet(null);
                    void setPin(words);
                  }}
                >
                  Pin to top
                </button>
              )}
              {staff >= 2 && (
                <button
                  type="button"
                  className="danger"
                  onClick={() => {
                    const id = sheet.id;
                    setSheet(null);
                    void act({ action: "delete", id }, "Removed.");
                  }}
                >
                  Delete
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="rr-cv-head" style={glass ? { background: "linear-gradient(180deg, rgba(42,36,23,0.92), rgba(21,19,12,0.88))" } : undefined}>
        <span className="rr-cv-orn" aria-hidden="true">◆</span>
        <div>
          <div className="rr-cv-title">The Speakeasy</div>
          <div className="rr-cv-sub">
            <span className="rr-cv-dot" aria-hidden="true" />
            {channel === "crew" ? `Crew chat · ${crewName || "your crew"} only` : channel === "friends" ? (friend ? `Private chat · ${friend}` : "Friends · private chats") : `Global chat · everyone${appUi && extras.online.count > 0 ? ` · ${extras.online.count} online` : ""}`}
          </div>
        </div>
        <span className="rr-cv-orn" aria-hidden="true">◆</span>
        {onClose && (
          <button
            type="button"
            className="rr-cv-close"
            // Close on lift, not on the click that follows. With the keyboard up, the click can be lost when the screen
            // jumps as the keyboard goes, which is why the chat sometimes would not close after sending.
            onPointerUp={onClose}
            onClick={onClose}
            aria-label="Close chat"
          >
            <span>✕</span>
          </button>
              )}
        {appUi && (
          <button type="button" className="rr-cv-close" onClick={() => setShowTos((v) => !v)} aria-label="About this chat">
            <span>i</span>
          </button>
        )}
      </div>
      {appUi && showTos && (
        <div className="rr-cv-tos">
          By chatting you agree to the <Link href="/termsofservice">Terms of Service</Link>. No abuse, hate or spam. Reported lines are reviewed and offenders are banned.
        </div>
      )}

      <div className="rr-cv-tabs">
        <button
          type="button"
          className={channel === "global" ? "on" : waiting.gTag > 0 ? "glow tag" : waiting.g > 0 ? "glow" : ""}
          onClick={() => switchTo("global")}
        >
          Global
          {channel !== "global" && waiting.g > 0 && <span className="rr-cv-badge">{waiting.g > 9 ? "9+" : waiting.g}</span>}
        </button>
        <button
          type="button"
          className={channel === "crew" ? "on" : waiting.cTag > 0 ? "glow crewtag" : waiting.c > 0 ? "glow" : ""}
          onClick={() => switchTo("crew")}
        >
          Crew
          {channel !== "crew" && waiting.c > 0 && <span className="rr-cv-badge crew">{waiting.c > 9 ? "9+" : waiting.c}</span>}
        </button>
        <button
          type="button"
          className={channel === "friends" ? "on" : waiting.f > 0 ? "glow friendtag" : ""}
          onClick={() => switchTo("friends")}
        >
          Friends
          {channel !== "friends" && waiting.f > 0 && <span className="rr-cv-badge friend">{waiting.f > 9 ? "9+" : waiting.f}</span>}
        </button>
      </div>

      {appUi && channel === "global" && extras.online.count > 0 && (
        <div className="rr-cv-online">
          {extras.online.people.slice(0, 7).map((n) => (
            <Link key={n} href={`/profile/${encodeURIComponent(n)}`} className="rr-cv-ou" aria-label={n}>
              <Avatar name={n} role="" />
            </Link>
          ))}
          <span className="more">{extras.online.count > 7 ? `+${extras.online.count - 7} online` : `${extras.online.count} online`}</span>
        </div>
      )}
      {appUi && channel === "global" && extras.pinned && (
        <div className="rr-cv-pin">
          <b>📌 Pinned</b>
          <span>{extras.pinned}</span>
          {staff >= 2 && (
            <button type="button" aria-label="Unpin" onClick={() => void setPin("")}>
              ✕
            </button>
          )}
        </div>
      )}

      <div className={glass ? "rr-cv-body" : "rr-cv-body solid"}>
        <div
          ref={listRef}
          className={height ? "rr-cv-list" : "rr-cv-list rr-cv-page"}
          onScroll={(e) => {
            lastScroll.current = Date.now();
            if (Date.now() < autoUntil.current) return;
            const el = e.currentTarget;
            const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
            // A scroll nobody touched (new lines, pictures loading, the box resizing) never counts as reading back.
            if (atBottom) {
              stick.current = true;
              setFresh(0);
            } else if (Date.now() - lastTouch.current < 1500) {
              stick.current = false;
            }
          }}
          onTouchStart={() => (lastTouch.current = Date.now())}
          onTouchMove={() => (lastTouch.current = Date.now())}
          onTouchEnd={() => (lastTouch.current = Date.now())}
          onWheel={() => (lastTouch.current = Date.now())}
          style={height ? { height, minHeight: 120 } : isApp && fit ? { height: fit, minHeight: 160 } : undefined}
        >
          {channel === "friends" && !friend ? (
                      <div className="rr-cv-flist">
              {friendsLoaded && friendList.length === 0 && (
                <div className="rr-cv-empty">
                  <div style={{ fontSize: 26 }} aria-hidden="true">🤝</div>
                  <b>No friends yet</b>
                  Add friends from your profile, then chat with them here.
                </div>
              )}
              {friendList.map((f) => {
                const unread = f.last && !f.lastMine && f.last > friendSeenAt(f.username);
                return (
                  <button key={f.username} type="button" onClick={() => switchTo("friends", f.username)}>
                    <span style={{ width: 8, height: 8, borderRadius: "50%", flexShrink: 0, background: f.dead ? "#8b4a4a" : f.online ? "#5fd37a" : "#6b7068" }} />
                    <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", color: "#f0903a", fontWeight: 700 }}>{f.username}</span>
                    <span style={{ fontSize: 10, color: "#a89a6d" }}>{f.dead ? "dead" : f.online ? "online" : "offline"}</span>
                    {unread && <span className="rr-cv-badge friend">new</span>}
                  </button>
                );
              })}
            </div>
          ) : channel === "friends" && friend ? (
            <>
              <button type="button" className="rr-cv-back" onClick={() => switchTo("friends")}>
                ‹ Friends &nbsp;·&nbsp; <b style={{ color: "#f0903a" }}>{friend}</b>
              </button>
              {shown.length === 0 && (
                <div className="rr-cv-empty" style={{ paddingTop: 30 }}>
                  <b>Just you two</b>
                  Say hello to {friend}. Only the two of you can read this.
                </div>
              )}
            </>
          ) : channel === "crew" && noCrew ? (
            <div className="rr-cv-empty">
              <div style={{ fontSize: 26 }} aria-hidden="true">🔒</div>
              <b>Crew only</b>
              You aren&apos;t in a crew. Join or start one to use this chat.
            </div>
          ) : (
            shown.length === 0 && (
              <div className="rr-cv-empty">
                <div style={{ fontSize: 26 }} aria-hidden="true">🥃</div>
                <b>Quiet in here</b>
                {channel === "crew" ? "Only your crew can read this room. Say something." : "Be the first to say something."}
              </div>
            )
          )}

          {shown.map((m, i) => {
            const prev = shown[i - 1];
            const newDay = !prev || dayKey(prev.at) !== dayKey(m.at);
            const grouped = !newDay && prev.name === m.name && new Date(m.at).getTime() - new Date(prev.at).getTime() < GROUP_MS;
            const showOptions = open === m.id && !appUi;
            const nxt = shown[i + 1];
            const lastInGroup = !(nxt && dayKey(nxt.at) === dayKey(m.at) && nxt.name === m.name && new Date(nxt.at).getTime() - new Date(m.at).getTime() < GROUP_MS);
            const tappable = appUi ? !m.id.startsWith("tmp-") : !m.mine || staff >= 2;
            const staffLine = m.role !== "";
            const pointsAtMe =
              !m.mine && (Boolean(m.reply?.mine) || (meLower !== "" && (m.body.toLowerCase().match(/@[a-z0-9_]+/g) ?? ([] as string[])).includes(`@${meLower}`)));

            return (
              <Fragment key={m.id}>
                {newDay && <div className="rr-cv-day">{dayLabel(m.at)}</div>}

                <div data-mid={m.id} className={m.id.startsWith("tmp-") ? "rr-cv-row pop" : "rr-cv-row"} style={{ flexDirection: m.mine ? "row-reverse" : "row", marginTop: grouped ? (appUi ? 1 : 2) : newDay ? 4 : appUi ? 6 : 10 }}>
                  <div style={{ width: 28, flexShrink: 0 }}>{(appUi ? lastInGroup : !grouped) && !m.mine && <Avatar name={m.name} role={m.role} />}</div>
                                    <div style={{ maxWidth: "80%", minWidth: 0, display: "flex", flexDirection: "column", alignItems: m.mine ? "flex-end" : "flex-start" }}>
                    {!grouped && !m.mine && (
                      <div style={{ display: "flex", alignItems: "center", gap: 5, margin: "0 5px 1px", fontSize: 10.5 }}>
                        <Link
                          href={`/profile/${encodeURIComponent(m.name)}`}
                          style={{ color: staffLine ? "#f0cf74" : GOLD, fontWeight: 700, textDecoration: "none" }}
                        >
                          {m.name}
                        </Link>
                        {staffLine && (
                          <span style={{ fontSize: 8, letterSpacing: 0.8, color: "#2a2210", background: "linear-gradient(180deg, #f0d682, #c19a3a)", borderRadius: 8, padding: "1px 4px", fontWeight: 700 }}>
                            {m.role.toUpperCase()}
                          </span>
                        )}
                        {m.crew && (
                          <span
                            style={{
                              fontSize: 9,
                              fontWeight: 700,
                              letterSpacing: 0.4,
                              color: m.crewColor || GOLD,
                              border: `1px solid ${m.crewColor || "#6b6244"}`,
                              borderRadius: 8,
                              padding: "0 4px",
                              maxWidth: 110,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                              background: "rgba(0,0,0,0.25)"
                            }}
                          >
                            {m.crew}
                          </span>
                        )}
                        <span style={{ color: "#8a8268", fontSize: 10 }}>{m.rank}</span>
                      </div>
                    )}

                    <div style={{ display: "flex", alignItems: "flex-end", gap: 4, maxWidth: "100%" }}>
                        <div
                          className={tappable ? "rr-cv-bubble tap" : "rr-cv-bubble"}
                          onPointerDown={(e) => {
                            tapStart.current = { x: e.clientX, y: e.clientY, id: m.id };
                          }}
                          onClick={(e) => {
                            if (!tappable) return;
                            const t = tapStart.current;
                            tapStart.current = null;
                            if (!t || t.id !== m.id) return;
                            if (Math.abs(e.clientX - t.x) > 10 || Math.abs(e.clientY - t.y) > 10) return;
                            if (Date.now() - lastScroll.current < 250) return;
                            if (appUi) setSheet(m);
                            else setOpen((cur) => (cur === m.id ? "" : m.id));
                          }}
                          style={{
                            borderRadius: appUi
                              ? m.mine
                                ? `18px ${grouped ? 6 : 18}px ${lastInGroup ? 18 : 6}px 18px`
                                : `${grouped ? 6 : 18}px 18px 18px ${lastInGroup ? 18 : 6}px`
                              : m.mine ? (grouped ? "15px 6px 6px 15px" : "15px 15px 4px 15px") : grouped ? "6px 15px 15px 6px" : "15px 15px 15px 4px",
                            background: glass
                              ? m.mine
                                ? "linear-gradient(180deg, rgba(74,108,60,0.88), rgba(52,80,42,0.86))"
                                : "rgba(26, 42, 34, 0.8)"
                              : m.mine
                                ? "linear-gradient(180deg, #46663a, #2f4a29)"
                                : "linear-gradient(180deg, #2a3831, #222d27)",
                            border: `1px solid ${m.mine ? "#6a8c55" : pointsAtMe ? (channel === "crew" ? "#6fb7ff" : "#e0c46e") : staffLine ? "#8a7038" : "#3a4a41"}`,
                            boxShadow: pointsAtMe ? (channel === "crew" ? "0 0 8px rgba(100,175,255,0.5)" : "0 0 8px rgba(224,196,110,0.45)") : undefined,
                            color: "#f6eedb"
                          }}
                        >
                          {m.reply && (
                            <span
                              className="rr-cv-quote"
                              role="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                                                if (m.reply) jumpTo(m.reply.id);
                              }}
                            >
                              <b>{m.reply.mine ? "You" : m.reply.name}</b>
                              <span>{m.reply.body || "Message not shown"}</span>
                            </span>
                          )}
                          {renderLine(m.body, meLower, known, isApp ? setBigPic : undefined)}
                          {staff >= 2 && m.reports > 0 && <span style={{ color: "#f0988a", fontSize: 11 }}> ⚑{m.reports}</span>}
                        </div>
                      {!appUi && !m.mine && !m.id.startsWith("tmp-") && (
                        <button
                          type="button"
                          aria-label="React"
                          onClick={() => setPicker((cur) => (cur === m.id ? "" : m.id))}
                          style={{ flexShrink: 0, width: 20, height: 20, padding: 0, lineHeight: "18px", fontSize: 12, borderRadius: "50%", border: `1px solid ${BORDER}`, background: picker === m.id ? "rgba(120,98,40,0.55)" : "rgba(29,40,35,0.9)", color: "#cfc6ad", cursor: "pointer", fontFamily: "inherit" }}
                        >
                          ☺
                        </button>
                      )}
                    </div>

                    {(m.reacts ?? []).length > 0 && (
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 3, margin: appUi ? "-5px 8px 0" : "2px 4px 0", position: "relative", justifyContent: m.mine ? "flex-end" : "flex-start" }}>
                        {(m.reacts ?? []).map((r) => (
                          <button
                            key={r.e}
                            type="button"
                            onClick={() => act({ action: "react", id: m.id, emoji: r.e }, "")}
                            style={{ ...tiny, padding: "0 6px", fontSize: 11, lineHeight: "17px", borderColor: r.mine ? "#e0c46e" : BORDER, background: r.mine ? "rgba(120,98,40,0.55)" : tiny.background }}
                          >
                            {r.e} {r.n}
                          </button>
                        ))}
                      </div>
                    )}

                    {(!appUi || lastInGroup) && <div style={{ margin: "2px 6px 0", fontSize: 9, color: "#7f785f" }}>{clock(m.at)}</div>}
                    {picker === m.id && !m.mine && (
                      <div style={{ display: "flex", gap: 2, margin: "3px 2px 0", padding: "2px 4px", borderRadius: 999, border: `1px solid ${BORDER}`, background: "rgba(14,20,17,0.95)" }}>
                        {REACTIONS.map((e) => (
                          <button key={e} type="button" onClick={() => act({ action: "react", id: m.id, emoji: e }, "")} style={{ width: 28, height: 26, padding: 0, fontSize: 16, lineHeight: "26px", border: 0, background: "transparent", cursor: "pointer" }}>
                            {e}
                          </button>
                        ))}
                      </div>
                    )}

                    {showOptions && (
                      <div className="rr-cv-opts">
                        <button type="button" style={tiny} onClick={() => startReply(m)}>
                          Reply
                        </button>
                        {!m.mine && (
                          <button type="button" style={tiny} onClick={() => act({ action: "report", id: m.id }, "Reported. A moderator will look.")}>
                            Report
                          </button>
                        )}
                        {!m.mine && m.role === "" && (
                          <button
                            type="button"
                            style={tiny}
                            onClick={() => act({ action: "block", name: m.name }, `${m.name} is blocked. Their chat lines and letters are hidden from you.`)}
                          >
                            Block
                          </button>
                        )}
                        {staff >= 2 && (
                          <button type="button" style={{ ...tiny, color: "#f0988a" }} onClick={() => act({ action: "delete", id: m.id }, "Removed.")}>
                            Delete
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </Fragment>
            );
          })}
        </div>

        {fresh > 0 && (
          <button type="button" className="rr-cv-new" onClick={toBottom}>
            ↓ {fresh} new
          </button>
        )}

        {note && (
          <div style={{ padding: "5px 12px", fontSize: 11, color: GOLD, borderTop: "1px solid rgba(176,144,74,0.35)", background: panel, textAlign: "center" }}>
            {note}
          </div>
        )}

        {appUi && (
          <div className="rr-cv-typing" style={{ background: panel }}>
            {extras.typing.length > 0 && (
              <>
                <i>
                  <b />
                  <b />
                  <b />
                </i>
                {extras.typing.length === 1
                  ? `${extras.typing[0]} is typing…`
                  : extras.typing.length === 2
                    ? `${extras.typing[0]} and ${extras.typing[1]} are typing…`
                    : "Several people are typing…"}
              </>
            )}
          </div>
        )}

        <div className="rr-cv-foot" style={{ background: panel }}>
          {canPost && replying && (
            <div className="rr-cv-replying">
              <div>
                <b>Replying to {replying.name}</b>
                <span>{replying.body}</span>
              </div>
              <button type="button" aria-label="Cancel reply" onClick={() => setReplying(null)}>
                ✕
                              </button>
            </div>
          )}
          {channel === "friends" && !friend ? null : channel === "crew" && noCrew ? (
            <div style={{ fontSize: 12, color: GOLD, textAlign: "center", padding: "6px 4px", lineHeight: 1.4 }}>
              The crew chat is for crew members only.
            </div>
          ) : canPost ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send();
              }}
              style={{ display: "flex", gap: 7, alignItems: "center" }}
            >
              <input ref={picRef} type="file" accept="image/*" style={{ display: "none" }} onChange={(e) => void sendPicture(e.target.files?.[0])} />
              <button type="button" className="rr-cv-pic" disabled={uploading} onClick={() => picRef.current?.click()} aria-label="Send a picture" title="Send a picture">
                {uploading ? "…" : "📷"}
              </button>
              <div style={{ position: "relative", flex: 1, minWidth: 0, display: "flex" }}>
                {suggestions.length > 0 && (
                  <div className="rr-cv-ment">
                    {suggestions.map((n) => (
                      <button key={n} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(n)}>
                        @{n}
                      </button>
                    ))}
                  </div>
                )}
                <input
                  ref={inputRef}
                  className="rr-cv-input"
                  value={text}
                  onChange={(e) => {
                    setText(e.target.value);
                    if (e.target.value.trim()) noteTyping();
                  }}
                  maxLength={MAX_LEN}
                  placeholder={channel === "crew" ? "Message your crew..." : channel === "friends" ? `Message ${friend}...` : "Say something..."}
                  aria-label="Chat message"
                  autoComplete="off"
                  enterKeyHint="send"
                  onKeyDown={(e) => {
                    // The keyboard's Send / Return key sends the message and keeps the keyboard up.
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      void send();
                    }
                  }}
                  onFocus={() => {
                    stick.current = true;
                    window.setTimeout(pinToBottom, 300);
                  }}
                  style={{ background: glass ? "rgba(18, 30, 23, 0.82)" : "#18211c" }}
                />
                {text.length > MAX_LEN - 60 && (
                  <span style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", fontSize: 10, color: text.length >= MAX_LEN ? "#f0988a" : "#a89a6d", pointerEvents: "none" }}>
                    {MAX_LEN - text.length}
                  </span>
                )}
              </div>
              <button type="submit" className="rr-cv-send" disabled={!text.trim()} aria-label="Send">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M3.4 20.4 21 12 3.4 3.6 3.3 10.1 15 12 3.3 13.9z" />
                </svg>
              </button>
            </form>
          ) : (
            <div style={{ fontSize: 12, color: GOLD, textAlign: "center", padding: "6px 4px", lineHeight: 1.4 }}>
              You can read the chat, but you need a verified e-mail address to post. Open the Account tab in your profile to get the link.
            </div>
          )}
          {!appUi && (
            <div style={{ fontSize: 9, color: "#7f785f", textAlign: "center", marginTop: 6, lineHeight: 1.3 }}>
              By chatting you agree to the{" "}
              <Link href="/termsofservice" style={{ color: "#9d9577" }}>
                Terms of Service
              </Link>
              . No abuse, hate or spam. Reported lines are reviewed and offenders are banned.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
