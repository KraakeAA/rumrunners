"use client";

// Counts chat lines from other people that you have not seen yet, so the chat tab can glow.
// One shared check runs for the whole page (every 15 seconds, only while the page is showing and
// the chat is shut). The newest line you have seen is kept on your device.

import { useEffect, useState } from "react";

const KEY = "rr-chat-seen";
const CREW_KEY = "rr-crew-chat-seen";
const EVERY_MS = 15_000;

let count = 0;
let mentions = 0;
let crewMentions = 0;
let crewCount = 0;
let friendsCount = 0;
let chatOpen = false;
let users = 0;
let running = false;
let timer: number | undefined;
const subs = new Set<(n: number) => void>();
const msubs = new Set<(n: number) => void>();
const csubs = new Set<(n: number) => void>();
const ccsubs = new Set<(n: number) => void>();
const fsubs = new Set<(n: number) => void>();
const FRIENDS_KEY = "rr-friends-seen";

function emit(n: number) {
  if (n === count) return;
  count = n;
  subs.forEach((f) => f(n));
}

function emitMentions(n: number) {
  if (n === mentions) return;
  mentions = n;
  msubs.forEach((f) => f(n));
}

function emitCrew(n: number) {
  if (n === crewMentions) return;
  crewMentions = n;
  csubs.forEach((f) => f(n));
}

function emitCrewCount(n: number) {
  if (n === crewCount) return;
  crewCount = n;
  ccsubs.forEach((f) => f(n));
}

function emitFriendsCount(n: number) {
  if (n === friendsCount) return;
  friendsCount = n;
  fsubs.forEach((f) => f(n));
}

function readSeen() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

// The "last seen" moments for both rooms, for the chat's own room tabs.
export function seenMoments() {
  try {
    return { since: localStorage.getItem(KEY) ?? "", crewSince: localStorage.getItem(CREW_KEY) ?? "" };
  } catch {
    return { since: "", crewSince: "" };
  }
}

// Called by the chat itself: everything up to this moment has been seen.
export function markChatSeen(iso?: string) {
  try {
    localStorage.setItem(KEY, iso ?? new Date().toISOString());
  } catch {}
  emit(0);
  emitMentions(0);
}

// Called by the crew room: everything in it up to now has been seen.
export function markCrewSeen(iso?: string) {
  try {
    localStorage.setItem(CREW_KEY, iso ?? new Date().toISOString());
  } catch {}
  emitCrew(0);
  emitCrewCount(0);
}

// Called by the chat when it opens and shuts.
export function setChatOpen(open: boolean) {
  chatOpen = open;
  if (open) {
    emit(0);
    emitMentions(0);
    emitCrew(0);
    emitCrewCount(0);
    emitFriendsCount(0);
  }
}

async function check() {
  if (chatOpen || document.visibilityState !== "visible") return;
  const since = readSeen();
  if (!since) {
    markChatSeen(); // first time here: start counting from now
    return;
  }
  try {
    let crewSince = "";
    try {
      crewSince = localStorage.getItem(CREW_KEY) ?? "";
    } catch {}
    if (!crewSince) {
      markCrewSeen(); // first time: start counting from now
      crewSince = new Date().toISOString();
    }
    let friendsSince = "";
    try {
      friendsSince = localStorage.getItem(FRIENDS_KEY) ?? "";
      if (!friendsSince) {
        friendsSince = new Date().toISOString(); // first time: start counting from now
        localStorage.setItem(FRIENDS_KEY, friendsSince);
      }
    } catch {}
    // A reply that never comes must not stall the checks for good, so give up after 8 seconds.
    const ctl = new AbortController();
    const cut = window.setTimeout(() => ctl.abort(), 8000);
    let r: Response;
    try {
      r = await fetch(`/api/chat/peek?since=${encodeURIComponent(since)}&crewSince=${encodeURIComponent(crewSince)}&friendsSince=${encodeURIComponent(friendsSince)}`, { cache: "no-store", signal: ctl.signal });
    } finally {
      window.clearTimeout(cut);
    }
    if (!r.ok) return;
    const d = await r.json();
    if (!chatOpen) {
      emit(Math.max(0, Number(d.count) || 0));
      emitMentions(Math.max(0, Number(d.mentions) || 0));
      emitCrew(Math.max(0, Number(d.crewMentions) || 0));
      emitCrewCount(Math.max(0, Number(d.crewCount) || 0));
      emitFriendsCount(Math.max(0, Number(d.friendsCount) || 0));
    }
  } catch {
    // Try again next time.
  }
}

function start() {
  if (running) return;
  running = true;
  const loop = async () => {
    await check();
    if (running) timer = window.setTimeout(loop, EVERY_MS);
  };
  loop();
  document.addEventListener("visibilitychange", check);
}

function stop() {
  running = false;
  window.clearTimeout(timer);
  document.removeEventListener("visibilitychange", check);
}

export function useChatUnread(enabled: boolean) {
  const [n, setN] = useState(count);

  useEffect(() => {
    if (!enabled) return;
    subs.add(setN);
    users++;
    setN(count);
    start();
    return () => {
      subs.delete(setN);
      users--;
      if (users <= 0) {
        users = 0;
        stop();
      }
    };
  }, [enabled]);

  return enabled ? n : 0;
}

// How many unseen lines point at you: an @ with your name, or a reply to one of your lines.
// The check itself runs through useChatUnread, so use both hooks together.
export function useChatMentions(enabled: boolean) {
  const [n, setN] = useState(mentions);

  useEffect(() => {
    if (!enabled) return;
    msubs.add(setN);
    setN(mentions);
    return () => {
      msubs.delete(setN);
    };
  }, [enabled]);

  return enabled ? n : 0;
}

// How many unseen lines in your crew's private room point at you. Also runs through useChatUnread.
export function useCrewMentions(enabled: boolean) {
  const [n, setN] = useState(crewMentions);

  useEffect(() => {
    if (!enabled) return;
    csubs.add(setN);
    setN(crewMentions);
    return () => {
      csubs.delete(setN);
    };
  }, [enabled]);

  return enabled ? n : 0;
}

// How many unseen lines there are in your crew's private room (any line, not just tags). Also runs through useChatUnread.
export function useCrewUnread(enabled: boolean) {
  const [n, setN] = useState(crewCount);

  useEffect(() => {
    if (!enabled) return;
    ccsubs.add(setN);
    setN(crewCount);
    return () => {
      ccsubs.delete(setN);
    };
  }, [enabled]);

  return enabled ? n : 0;
}

// How many unseen private lines your friends have sent you. Also runs through useChatUnread.
export function useFriendsUnread(enabled: boolean) {
  const [n, setN] = useState(friendsCount);

  useEffect(() => {
    if (!enabled) return;
    fsubs.add(setN);
    setN(friendsCount);
    return () => {
      fsubs.delete(setN);
    };
  }, [enabled]);

  return enabled ? n : 0;
}
