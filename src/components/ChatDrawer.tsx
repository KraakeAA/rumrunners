"use client";

// A small tab that opens the chat over the page, for the normal website (phone browser and desktop).
// On a phone it is a thin handle on the right edge that you can drag up or down out of the way
// (or swipe in from the right edge), and the chat slides across the whole screen.
// On a desktop it is a tab at the bottom right and the chat opens as a small window you can see the page through.
// The installed home screen app has a Chat tab in its bottom bar instead, so the tab stays hidden there.

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { usePathname } from "next/navigation";
import ChatSection from "@/components/Chat";
import { setChatOpen, useChatMentions, useChatUnread, useCrewMentions, useCrewUnread, useFriendsUnread } from "@/components/useChatUnread";

// Pages that are not part of the game itself (and the chat's own page), so no tab there.
const NO_TAB = /^\/(login|register|lost-password|logout|contact|privacy|terms|reviews|screenshots|chat)(\/|$)/;

export default function ChatDrawer() {
  const pathname = usePathname() ?? "/";
  const [signedIn, setSignedIn] = useState(false);
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const panelRef = useRef<HTMLElement>(null);
  const swipe = useRef({ x: 0, y: 0 });
  const [tabTop, setTabTop] = useState<number | null>(null);
  const fresh = useChatUnread(signedIn);
  const at = useChatMentions(signedIn);
  // Tagged in the crew room: blue, so it is never mistaken for the global red one.
  const crewMention = useCrewMentions(signedIn);
  const crewAt = at > 0 ? 0 : crewMention;
  const crewFresh = useCrewUnread(signedIn);
  const friendsFresh = useFriendsUnread(signedIn);
  const drag = useRef({ startY: 0, startTop: 0, moved: false });
  const openedAt = useRef(0); // when the chat last opened, so the tap that opened it cannot also close it

  // Where the player last left the handle.
  useEffect(() => {
    try {
      const v = Number(localStorage.getItem("rr-chat-tab-y"));
      if (v > 0) setTabTop(Math.min(Math.max(v, 80), window.innerHeight - 140));
    } catch {}
  }, []);

  // Only show the tab to someone who is signed in.
  useEffect(() => {
    let alive = true;
    fetch("/api/balance", { cache: "no-store" })
      .then((r) => {
        if (alive) setSignedIn(r.ok);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [pathname]);

  // The chat only loads (and only polls) while it is open, and is dropped just after it slides shut.
  useEffect(() => {
    window.clearTimeout(timer.current);
    if (open) {
      setChatOpen(true); // clear the glow at once, without waiting for the chat to load
      setMounted(true);
    } else timer.current = window.setTimeout(() => setMounted(false), 300);
    return () => window.clearTimeout(timer.current);
  }, [open]);

  // On a phone the panel fills the screen (100dvh, which Safari keeps right as its bars come and go).
  // Only while the keyboard is up is it sized to the visible area, and the moment the keyboard goes
  // it goes straight back, so it can never get stuck part way. The page behind stops scrolling while it is open.
  useEffect(() => {
    if (!open) return;
    const vv = window.visualViewport;
    const phone = window.innerWidth < 900;
    const typing = () => {
      const a = document.activeElement;
      return !!a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA") && !!panelRef.current?.contains(a);
    };
    // Only ever write a size when it has really changed, and at most once a frame. Writing on every keyboard
    // event could set off a loop between the panel resizing and Safari moving the page, which froze the chat.
    let lastH = -1;
    let lastT = -1;
    let raf = 0;
    const run = () => {
      raf = 0;
      const el = panelRef.current;
      if (!el) return;
      if (!phone || !vv || !typing()) {
        if (lastH !== -1 || lastT !== -1) {
          lastH = -1;
          lastT = -1;
          el.style.removeProperty("--rr-vh");
          el.style.removeProperty("--rr-vt");
          // Safari can leave the view shifted after the keyboard goes, so taps land in the wrong place and
          // nothing responds (the chat could not be closed and the box could not be tapped). Put the view back.
          if (phone) {
            const reset = () => window.scrollTo(0, 0);
            reset();
            window.setTimeout(reset, 120);
            window.setTimeout(reset, 400);
          }
        } else if (phone && vv && Math.abs(vv.offsetTop) > 1) {
          window.scrollTo(0, 0);
        }
        return;
      }
      const h = Math.round(vv.height);
      const tp = Math.round(vv.offsetTop);
      if (h === lastH && tp === lastT) return;
      lastH = h;
      lastT = tp;
      el.style.setProperty("--rr-vh", `${h}px`);
      el.style.setProperty("--rr-vt", `${tp}px`);
    };
    const apply = () => {
      if (!raf) raf = requestAnimationFrame(run);
    };
    // Safari reports the keyboard a moment late, so look once more shortly after the keyboard opens or shuts.
    const soon = () => {
      apply();
      window.setTimeout(apply, 250);
    };
    apply();
    vv?.addEventListener("resize", apply);
    window.addEventListener("orientationchange", soon);
    document.addEventListener("focusin", soon);
    document.addEventListener("focusout", soon);
    const prev = document.body.style.overflow;
    const prevPos = document.body.style.position;
    const prevTop = document.body.style.top;
    const prevWidth = document.body.style.width;
    const y = window.scrollY;
    // Freeze the page behind the chat. On iPhone "overflow: hidden" alone still lets the background scroll under your thumb.
    if (phone) {
      document.body.style.overflow = "hidden";
      document.body.style.position = "fixed";
      document.body.style.top = `-${y}px`;
      document.body.style.width = "100%";
    }
    return () => {
      // Put the keyboard and the page back as they were. Safari can otherwise leave the page shifted
      // (and the handle out of reach) after the chat shuts with the keyboard still up.
      const a = document.activeElement as HTMLElement | null;
      if (a && panelRef.current?.contains(a)) a.blur();
      if (phone) {
        const back = () => window.scrollTo(0, y);
        back();
        window.setTimeout(back, 80);
        window.setTimeout(back, 400);
      }
      if (raf) cancelAnimationFrame(raf);
      vv?.removeEventListener("resize", apply);
      window.removeEventListener("orientationchange", soon);
      document.removeEventListener("focusin", soon);
      document.removeEventListener("focusout", soon);
      document.body.style.overflow = prev;
      document.body.style.position = prevPos;
      document.body.style.top = prevTop;
      document.body.style.width = prevWidth;
      panelRef.current?.style.removeProperty("--rr-vh");
      panelRef.current?.style.removeProperty("--rr-vt");
    };
  }, [open]);

  // Moving to another page closes it.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // The installed app's Chat tab asks for the chat to open over the page the player is on.
  useEffect(() => {
    const openIt = () => {
      openedAt.current = Date.now();
      setOpen(true);
    };
    window.addEventListener("rr-open-chat", openIt);
    return () => window.removeEventListener("rr-open-chat", openIt);
  }, []);
    // Swipe in from the right edge of the screen to open it, on a phone.
  useEffect(() => {
    if (!signedIn || NO_TAB.test(pathname)) return;
    let sx = -1;
    let sy = 0;
    const down = (e: TouchEvent) => {
      const t = e.touches[0];
      const blocked = e.target instanceof Element && e.target.closest("[data-noedge]");
      sx = !blocked && window.innerWidth < 900 && t.clientX > window.innerWidth - 30 ? t.clientX : -1;
      sy = t.clientY;
    };
    const up = (e: TouchEvent) => {
      if (sx < 0) return;
      const t = e.changedTouches[0];
      if (sx - t.clientX > 60 && Math.abs(t.clientY - sy) < 50) {
        openedAt.current = Date.now();
        setOpen(true);
      }
      sx = -1;
    };
    window.addEventListener("touchstart", down, { passive: true });
        window.addEventListener("touchend", up, { passive: true });
    return () => {
      window.removeEventListener("touchstart", down);
      window.removeEventListener("touchend", up);
    };
  }, [signedIn, pathname]);

  if (!signedIn || NO_TAB.test(pathname)) return null;

  const onDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    drag.current = { startY: e.clientY, startTop: e.currentTarget.getBoundingClientRect().top, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const dy = e.clientY - drag.current.startY;
    if (Math.abs(dy) > 12) drag.current.moved = true;
    if (drag.current.moved) setTabTop(Math.min(Math.max(drag.current.startTop + dy, 80), window.innerHeight - 140));
  };
  const onUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    // Open on lift, not on the click that follows, which Safari sometimes drops after a touch.
    if (!drag.current.moved) {
      openedAt.current = Date.now();
      setOpen(true);
    }
    if (drag.current.moved) {
      try {
        localStorage.setItem("rr-chat-tab-y", String(Math.round(e.currentTarget.getBoundingClientRect().top)));
      } catch {}
    }
  };

  return (
    <>
      <style>{`
        /* Phone browser: tab on the right edge, chat slides across the whole screen. */
        .rr-chat-tab {
          position: fixed; right: 0; top: var(--rr-tab-top, 42%); z-index: 950;
          width: 20px; height: 78px; padding: 0; opacity: 0.8; display: flex; flex-direction: column; overflow: hidden;
          border: 1px solid #b0904a; border-right: 0; border-radius: 7px 0 0 7px;
          background: linear-gradient(180deg, #8a7038, #4d3d1c);
          color: #f7efdb; font-family: Georgia, serif; font-size: 15px; line-height: 1; text-align: center;
          touch-action: none; box-shadow: -1px 1px 5px rgba(0, 0, 0, 0.5); cursor: pointer;
        }
        /* A bigger invisible touch area around the thin handle, so a thumb can find it. */
        .rr-chat-tab::before { content: ""; position: absolute; top: -12px; bottom: -12px; left: -16px; right: 0; }
        .rr-chat-tab .rr-tab-word { display: none; }
        .rr-chat-tab .rr-tab-arrow { display: inline; }
        /* The tab is two halves: the top one counts new lines in Global (red), the other in your Crew room (blue). */
        .rr-seg { flex: 1; display: flex; align-items: center; justify-content: center; gap: 4px; min-height: 0; font: 700 10px Arial, sans-serif; }
        .rr-seg + .rr-seg { border-top: 1px solid rgba(0, 0, 0, 0.6); }
        .rr-seg .rr-seg-arrow { font: 400 15px Georgia, serif; }
        /* The tab stays gold. Each half only gets a little number: red for Global, blue for Crew. */
        .rr-seg-n { min-width: 14px; height: 14px; padding: 0 2px; box-sizing: border-box; border-radius: 7px; color: #fff; font: 700 9px/14px Arial, sans-serif; text-align: center; text-shadow: none; }
        .rr-seg-n.g { background: #e5483a; box-shadow: 0 0 5px rgba(255, 110, 90, 0.95); }
        .rr-seg-n.f { background: #e07a1f; box-shadow: 0 0 5px rgba(255, 160, 70, 0.95); }
        .rr-seg-n.c { background: #2f7fd1; box-shadow: 0 0 5px rgba(90, 170, 255, 0.95); }
        .rr-chat-tab.glow {
          opacity: 1; border-color: #ffe08a;
          background: linear-gradient(180deg, #e6c460, #a98228);
          color: #1d1606;
          animation: rr-chat-glow 1.5s ease-in-out infinite;
        }
        .rr-chat-tab.glow.at {
          border-color: #ff9d8e;
          animation: rr-chat-glow-at 1.1s ease-in-out infinite;
        }
        .rr-chat-tab.glow.crew {
          border-color: #9bd0ff;
          animation: rr-chat-glow-crew 1.1s ease-in-out infinite;
        }
        .rr-tab-count.crew { background: #2f7fd1; color: #fff; border-color: #9bd0ff; box-shadow: 0 0 8px rgba(90, 170, 255, 0.9); }
        @keyframes rr-chat-glow-crew {
          0%, 100% { box-shadow: 0 0 4px 1px rgba(90, 170, 255, 0.45); }
          50% { box-shadow: 0 0 16px 5px rgba(90, 170, 255, 0.95); }
        }
        .rr-tab-count.at { background: #e5483a; color: #fff; border-color: #ff9d8e; box-shadow: 0 0 8px rgba(255, 110, 90, 0.9); }
        @keyframes rr-chat-glow-at {
          0%, 100% { box-shadow: 0 0 4px 1px rgba(255, 110, 90, 0.45); }
          50% { box-shadow: 0 0 16px 5px rgba(255, 110, 90, 0.95); }
        }
        .rr-tab-count {
          position: absolute; right: 100%; top: 50%; margin-right: 3px; transform: translateY(-50%);
          min-width: 18px; height: 18px; padding: 0 4px; box-sizing: border-box; border-radius: 9px;
          background: #e6c460; color: #1d1606; border: 1px solid #ffe08a;
          font: 700 10px/16px Arial, sans-serif; text-align: center; box-shadow: 0 0 8px rgba(255, 224, 138, 0.8);
        }
        @keyframes rr-chat-glow {
          0%, 100% { box-shadow: 0 0 4px 1px rgba(255, 224, 138, 0.45); }
          50% { box-shadow: 0 0 16px 5px rgba(255, 224, 138, 0.95); }
        }
        .rr-chat-back { position: fixed; inset: 0; z-index: 960; background: rgba(0, 0, 0, 0.45); touch-action: none; }
        .rr-chat-panel {
          --rr-chat-h: calc(var(--rr-vh, 100dvh) - 180px);
          position: fixed; top: var(--rr-vt, 0px); bottom: auto; height: var(--rr-vh, 100dvh); right: 0; width: 100%; z-index: 970;
          box-sizing: border-box; overflow: hidden; overscroll-behavior: contain; visibility: hidden;
          padding: max(8px, env(safe-area-inset-top)) 8px max(8px, env(safe-area-inset-bottom));
          background: rgba(10, 22, 15, 0.8);
          transform: translateX(105%); transition: transform 0.28s ease, visibility 0s linear 0.28s;
        }
        .rr-chat-panel.open { transform: translateX(0); visibility: visible; transition: transform 0.28s ease, visibility 0s; }
        /* Older phones without dvh units: use vh so the panel still gets a height. */
        @supports not (height: 100dvh) {
          .rr-chat-panel { --rr-chat-h: calc(var(--rr-vh, 100vh) - 180px); height: var(--rr-vh, 100vh); }
        }

        /* Desktop: tab at the bottom right, chat opens as a small window you can see the page through. */
        @media (min-width: 900px) {
          .rr-chat-tab {
            right: 18px; top: auto; bottom: 0; width: 160px; height: 28px; opacity: 1; flex-direction: row;
            border: 1px solid #b0904a; border-bottom: 0; border-radius: 8px 8px 0 0;
            font-size: 12px; letter-spacing: 1px; text-shadow: 0 1px 2px #000;
            box-shadow: 0 -2px 8px rgba(0, 0, 0, 0.45);
          }
          .rr-chat-tab .rr-tab-word { display: inline; }
          .rr-chat-tab .rr-tab-arrow { display: none; }
          .rr-seg + .rr-seg { border-top: 0; border-left: 1px solid rgba(0, 0, 0, 0.6); }
          .rr-seg .rr-tab-word { font: 700 11px Georgia, serif; letter-spacing: 1px; }
          .rr-chat-back { display: none; }
          .rr-chat-panel {
            --rr-chat-h: 302px;
            top: auto; bottom: 0; right: 18px; width: 360px; height: 490px;
            padding: 0; border: 1px solid #a08340; border-bottom: 0; border-radius: 10px 10px 0 0;
            background: rgba(10, 24, 16, 0.6);
            box-shadow: 0 0 24px rgba(0, 0, 0, 0.55);
            transform: translateY(105%);
          }
          .rr-chat-panel.open { transform: translateY(0); }
        }
              `}</style>

      {!open && (
        <button
          type="button"
          className={fresh > 0 || crewFresh > 0 || friendsFresh > 0 || at > 0 || crewAt > 0 ? "rr-chat-tab glow" : "rr-chat-tab"}
          aria-label={at > 0 || crewAt > 0 ? "Open chat, someone mentioned you" : fresh > 0 || crewFresh > 0 || friendsFresh > 0 ? `Open chat, ${fresh} new in Global, ${crewFresh} new in Crew, ${friendsFresh} new from Friends` : "Open chat"}
          title="Chat"
          style={tabTop !== null ? ({ "--rr-tab-top": `${tabTop}px` } as CSSProperties) : undefined}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onClick={() => {
            if (!drag.current.moved) {
              openedAt.current = Date.now();
              setOpen(true);
            }
            drag.current.moved = false;
          }}
        >
          <span className="rr-seg g" aria-hidden="true">
            {fresh > 0 ? <span className="rr-seg-n g">{fresh > 9 ? "9+" : fresh}</span> : <span className="rr-tab-arrow rr-seg-arrow">‹</span>}
            <span className="rr-tab-word">CHAT</span>
          </span>
          <span className="rr-seg c" aria-hidden="true">
            {crewFresh > 0 ? <span className="rr-seg-n c">{crewFresh > 9 ? "9+" : crewFresh}</span> : <span className="rr-tab-arrow rr-seg-arrow">‹</span>}
            <span className="rr-tab-word">CREW</span>
          </span>
          <span className="rr-seg f" aria-hidden="true">
            {friendsFresh > 0 ? <span className="rr-seg-n f">{friendsFresh > 9 ? "9+" : friendsFresh}</span> : <span className="rr-tab-arrow rr-seg-arrow">‹</span>}
            <span className="rr-tab-word">FRIENDS</span>
          </span>
        </button>
      )}

      {open && <div className="rr-chat-back" onClick={() => { if (Date.now() - openedAt.current > 600) setOpen(false); }} aria-hidden="true" />}

      <aside
        ref={panelRef}
        className={open ? "rr-chat-panel open" : "rr-chat-panel"}
        aria-label="Chat"
        aria-hidden={!open}
        onTouchStart={(e) => {
          swipe.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }}
        onTouchEnd={(e) => {
          const t = e.changedTouches[0];
          if (window.innerWidth < 900 && t.clientX - swipe.current.x > 90 && Math.abs(t.clientY - swipe.current.y) < 50 + 0 - 5) setOpen(false);
        }}
      >
        {mounted && <ChatSection height="var(--rr-chat-h)" glass onClose={() => setOpen(false)} />}
      </aside>
    </>
  );
}
