"use client";

// A small tab that opens the chat over the page, for the normal website (phone browser and desktop).
// On a phone it is a tab on the right edge and the chat slides across the whole screen.
// On a desktop it is a tab at the bottom right and the chat opens as a small window you can see the page through.
// The installed home screen app has a Chat tab in its bottom bar instead, so the tab stays hidden there.

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import ChatSection from "@/components/Chat";

// Pages that are not part of the game itself (and the chat's own page), so no tab there.
const NO_TAB = /^\/(login|register|lost-password|logout|contact|privacy|terms|reviews|screenshots|chat)(\/|$)/;

export default function ChatDrawer() {
  const pathname = usePathname() ?? "/";
  const [signedIn, setSignedIn] = useState(false);
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const timer = useRef<number | undefined>(undefined);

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
    if (open) setMounted(true);
    else timer.current = window.setTimeout(() => setMounted(false), 300);
    return () => window.clearTimeout(timer.current);
  }, [open]);

  // Moving to another page closes it.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  if (!signedIn || NO_TAB.test(pathname)) return null;

  return (
    <>
      <style>{`
        /* Phone browser: tab on the right edge, chat slides across the whole screen. */
        .rr-chat-tab {
          position: fixed; right: 0; top: 42%; z-index: 950;
          width: 24px; height: 70px; padding: 0;
          border: 1px solid #b0904a; border-right: 0; border-radius: 8px 0 0 8px;
          background: linear-gradient(180deg, #8a7038, #4d3d1c);
          color: #f7efdb; font-family: Georgia, serif; font-size: 11px; letter-spacing: 1px;
          writing-mode: vertical-rl; text-shadow: 0 1px 2px #000;
          box-shadow: -2px 2px 8px rgba(0, 0, 0, 0.5); cursor: pointer;
        }
        .rr-chat-back { position: fixed; inset: 0; z-index: 960; background: rgba(0, 0, 0, 0.45); }
        .rr-chat-panel {
          --rr-chat-h: calc(100dvh - 150px);
          position: fixed; top: 0; bottom: 0; right: 0; width: 100%; z-index: 970;
          box-sizing: border-box; overflow: hidden;
          padding: max(8px, env(safe-area-inset-top)) 8px max(8px, env(safe-area-inset-bottom));
          background: rgba(10, 22, 15, 0.7);
          -webkit-backdrop-filter: blur(12px) saturate(1.3); backdrop-filter: blur(12px) saturate(1.3);
          transform: translateX(105%); transition: transform 0.28s ease;
        }
        .rr-chat-panel.open { transform: translateX(0); }

        /* Desktop: tab at the bottom right, chat opens as a small window you can see the page through. */
        @media (min-width: 900px) {
          .rr-chat-tab {
            right: 18px; top: auto; bottom: 0; width: 96px; height: 28px;
            border: 1px solid #b0904a; border-bottom: 0; border-radius: 8px 8px 0 0;
            writing-mode: horizontal-tb; font-size: 12px;
            box-shadow: 0 -2px 8px rgba(0, 0, 0, 0.45);
          }
          .rr-chat-back { display: none; }
          .rr-chat-panel {
            --rr-chat-h: 330px;
            top: auto; bottom: 0; right: 18px; width: 360px; height: 490px;
            padding: 0; border: 1px solid #a08340; border-bottom: 0; border-radius: 10px 10px 0 0;
            background: rgba(10, 24, 16, 0.6);
            box-shadow: 0 0 24px rgba(0, 0, 0, 0.55);
            transform: translateY(105%);
          }
          .rr-chat-panel.open { transform: translateY(0); }
        }
        @media (display-mode: standalone) and (max-width: 900px) {
          .rr-chat-tab { display: none !important; }
        }
      `}</style>

      {!open && (
        <button type="button" className="rr-chat-tab" aria-label="Open chat" title="Chat" onClick={() => setOpen(true)}>
          CHAT
        </button>
      )}

      {open && <div className="rr-chat-back" onClick={() => setOpen(false)} aria-hidden="true" />}

      <aside className={open ? "rr-chat-panel open" : "rr-chat-panel"} aria-label="Chat" aria-hidden={!open}>
        {mounted && <ChatSection height="var(--rr-chat-h)" glass onClose={() => setOpen(false)} />}
      </aside>
    </>
  );
}
