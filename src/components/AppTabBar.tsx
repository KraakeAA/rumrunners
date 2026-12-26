"use client";

// The bottom tab bar for the installed home screen app only.
// It lives on its own, so the normal website and the game screens are not touched:
// it only appears when the game is opened from the home screen icon.

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { setChatOpen, useChatMentions, useChatUnread, useCrewMentions } from "@/components/useChatUnread";

const icon = (d: ReactNode) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);

const TABS: { key: string; label: string; href: string; icon: ReactNode }[] = [
  {
    key: "crimes",
    label: "Crimes",
    href: "/crimes",
    icon: icon(<><path d="M12 3l8 3v6c0 4.5-3.3 7.6-8 9-4.7-1.4-8-4.5-8-9V6l8-3z" /><path d="M9 12l2 2 4-4" /></>)
  },
  {
    key: "autotheft",
    label: "Auto theft",
    href: "/autotheft",
    icon: icon(<><path d="M4 15l1.6-5A2 2 0 0 1 7.5 8.6h9a2 2 0 0 1 1.9 1.4L20 15" /><rect x="3" y="15" width="18" height="4" rx="1.5" /><circle cx="7.5" cy="17" r="0.6" /><circle cx="16.5" cy="17" r="0.6" /></>)
  },
  {
    key: "bootlegging",
    label: "Bootlegging",
    href: "/bootlegging",
    icon: icon(<><path d="M10 3h4v4c0 1.5 3 2.5 3 6v6a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-6c0-3.5 3-4.5 3-6V3z" /><path d="M8 14h8" /></>)
  },
  {
    key: "chat",
    label: "Chat",
    href: "/chat",
    icon: icon(<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.2A8 8 0 1 1 21 12z" />)
  },
  {
    key: "mailbox",
    label: "Mail",
    href: "/mailbox",
    icon: icon(<><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></>)
  },
  {
    key: "menu",
    label: "Menu",
    href: "",
    icon: icon(<path d="M4 7h16M4 12h16M4 17h16" />)
  }
];

// Pages that are not part of the game itself, so they get no tab bar.
const NO_BAR = /^\/(login|register|lost-password|logout|contact|privacy|terms|reviews|screenshots)(\/|$)/;

// The bar only exists in the installed home screen app. In Safari none of the code
// below should run, so the normal website is untouched.
const isInstalled = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as unknown as { standalone?: boolean }).standalone === true;

const menuIsOpen = () => !!document.querySelector(".menu-screen");
const pressMenuButton = () => document.querySelector<HTMLButtonElement>(".mobile-menu-toggle")?.click();

export default function AppTabBar() {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const [signedIn, setSignedIn] = useState(false);
  const [unread, setUnread] = useState(0);
  const [bootSpike, setBootSpike] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const show = signedIn && !NO_BAR.test(pathname);
  const chatCount = useChatUnread(show);
  const chatNew = pathname === "/chat" ? 0 : chatCount;
  const chatMention = useChatMentions(show);
  const chatAt = pathname === "/chat" ? 0 : chatMention;
  // Tagged in the crew room (shown in blue, so it can't be mistaken for the global one).
  const crewMention = useCrewMentions(show);
  const crewAt = pathname === "/chat" || chatAt > 0 ? 0 : crewMention;

  // Mail count, and whether the player is signed in at all.
  useEffect(() => {
    if (!isInstalled()) return;
    let alive = true;
    async function check() {
      if (document.hidden) return;
      try {
        const r = await fetch("/api/balance", { cache: "no-store" });
        if (!alive) return;
        if (!r.ok) {
          setSignedIn(false);
          return;
        }
        const d = await r.json();
        setSignedIn(true);
        setUnread(Number(d.unreadMail) || 0);
        setBootSpike(!!d.bootSpike);
      } catch {
        /* try again next time */
      }
    }
    check();
    const t = window.setInterval(check, 15000);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [pathname]);

  // Tell the page's own styles that the bar is there (they hide the top Menu button).
  useEffect(() => {
    if (!isInstalled()) return;
    document.body.classList.toggle("rr-app-bar-on", show);
    return () => document.body.classList.remove("rr-app-bar-on");
  }, [show]);

  // Notice when the full menu screen opens and closes.
  useEffect(() => {
    if (!isInstalled()) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      setMenuOpen(menuIsOpen());
    };
    const mo = new MutationObserver(() => {
      if (!frame) frame = window.requestAnimationFrame(update);
    });
    mo.observe(document.body, { childList: true, subtree: true });
    update();
    return () => {
      mo.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  // A booze is spiking where you stand: the Bootlegging tab glows gold until you open it.
  const spikeTab = bootSpike && pathname !== "/bootlegging";
  const activeKey = menuOpen ? "menu" : (TABS.find((t) => t.href === pathname)?.key ?? "menu");
  const activeIndex = TABS.findIndex((t) => t.key === activeKey);

  function tap(key: string, href: string) {
    if (key === "menu") {
      pressMenuButton();
      return;
    }
    // Chat opens over the page you are on, like the tab in the phone browser, so you can keep playing underneath.
    if (key === "chat" && pathname !== "/chat") {
      window.dispatchEvent(new Event("rr-open-chat"));
      return;
    }
    if (menuIsOpen()) pressMenuButton();
    if (key === "chat") setChatOpen(true); // clear the glow straight away
    // Tapping the mailbox tab while already in the mailbox (say, writing a reply) takes you back to the list.
    if (key === "mailbox") window.dispatchEvent(new Event("rr-mailbox-home"));
    if (href !== pathname) router.push(href);
  }
      return (
    <>
      <style>{`
        .rr-app-bar { display: none; }
        @keyframes rr-tab-glow {
                  0%, 100% { filter: drop-shadow(0 0 1px rgba(255, 224, 138, 0.5)); }
          50% { filter: drop-shadow(0 0 7px rgba(255, 224, 138, 1)); }
        }
        .rr-tab-chat-new svg { animation: rr-tab-glow 1.5s ease-in-out infinite; }
        @keyframes rr-tab-glow-at {
          0%, 100% { filter: drop-shadow(0 0 1px rgba(255, 110, 90, 0.5)); }
          50% { filter: drop-shadow(0 0 8px rgba(255, 110, 90, 1)); }
        }
        .rr-tab-chat-at svg { animation: rr-tab-glow-at 1.1s ease-in-out infinite; }
        @keyframes rr-tab-glow-crew {
          0%, 100% { filter: drop-shadow(0 0 1px rgba(90, 170, 255, 0.5)); }
          50% { filter: drop-shadow(0 0 8px rgba(90, 170, 255, 1)); }
        }
        @keyframes rr-tab-glow-spike {
          0%, 100% { filter: drop-shadow(0 0 1px rgba(240, 200, 100, 0.5)); }
          50% { filter: drop-shadow(0 0 8px rgba(240, 200, 100, 1)); }
        }
        .rr-tab-spike svg { animation: rr-tab-glow-spike 1.3s ease-in-out infinite; }
        .rr-tab-chat-crew svg { animation: rr-tab-glow-crew 1.1s ease-in-out infinite; }
        @media (display-mode: standalone) and (max-width: 900px) {
          body.rr-app-bar-on .rr-app-bar { display: block; }
          body.rr-app-bar-on .game { padding-bottom: calc(100px + env(safe-area-inset-bottom)); }
          body.rr-app-bar-on .top-mail,
          body.rr-app-bar-on .mobile-menu-toggle { display: none !important; }
        }
      `}</style>

      <nav
        className="rr-app-bar"
        aria-label="Main"
        style={{
          position: "fixed",
          left: 8,
          right: 8,
          bottom: "max(26px, calc(8px + env(safe-area-inset-bottom)))",
          height: 56,
          zIndex: 900,
          borderRadius: 14,
          border: "1px solid #a08340",
          background: "linear-gradient(180deg, #1f2f26, #131c17)",
          boxShadow: "0 4px 14px rgba(0, 0, 0, 0.6), inset 0 1px 0 rgba(255, 245, 220, 0.1)"
        }}
      >
        <span
          aria-hidden="true"
          style={{
            position: "absolute",
            top: 4,
            bottom: 4,
            left: 4,
            width: "calc((100% - 8px) / 6)",
            transform: `translateX(${activeIndex * 100}%)`,
            transition: "transform 0.28s cubic-bezier(0.3, 1.3, 0.5, 1)",
            borderRadius: 11,
            background: "linear-gradient(180deg, rgba(228, 192, 77, 0.3), rgba(160, 131, 64, 0.16))",
            border: "1px solid rgba(228, 192, 77, 0.6)",
            boxShadow: "inset 0 1px 0 rgba(255, 245, 220, 0.2)"
          }}
        />

        <div style={{ position: "relative", display: "grid", gridTemplateColumns: "repeat(6, 1fr)", height: "100%", padding: "0 4px" }}>
          {TABS.map((t) => {
            const active = t.key === activeKey;
            return (
              <button
                key={t.key}
                type="button"
                aria-label={t.label}
                aria-current={active ? "page" : undefined}
                className={t.key === "chat" && crewAt > 0 ? "rr-tab-chat-new rr-tab-chat-crew" : t.key === "chat" && chatAt > 0 ? "rr-tab-chat-new rr-tab-chat-at" : t.key === "chat" && chatNew > 0 ? "rr-tab-chat-new" : t.key === "bootlegging" && spikeTab ? "rr-tab-spike" : undefined}
                onClick={() => tap(t.key, t.href)}
                style={{
                  position: "relative",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 1,
                  padding: 0,
                  border: 0,
                  background: "transparent",
                  color: t.key === "chat" && crewAt > 0 ? "#8cc8ff" : t.key === "chat" && chatAt > 0 ? "#ff8a78" : t.key === "chat" && chatNew > 0 ? "#ffe08a" : t.key === "bootlegging" && spikeTab ? "#f0c864" : active ? "#f4d77a" : "#b7ad93",
                  fontSize: 9.5,
                  lineHeight: 1.1,
                  cursor: "pointer"
                }}
              >
                {t.icon}
                <span>{t.label}</span>
                {t.key === "chat" && (chatNew > 0 || chatAt > 0 || crewAt > 0) && (
                  <span
                    aria-hidden="true"
                    style={{
                      position: "absolute",
                      top: 4,
                      left: "calc(50% + 4px)",
                      minWidth: 15,
                      height: 15,
                      padding: "0 3px",
                      boxSizing: "border-box",
                      borderRadius: 8,
                      background: crewAt > 0 ? "#2f7fd1" : chatAt > 0 ? "#e5483a" : "#e6c460",
                      color: crewAt > 0 || chatAt > 0 ? "#fff" : "#1d1606",
                      fontSize: 9,
                      lineHeight: "15px",
                      fontWeight: 700,
                      textAlign: "center",
                      boxShadow: crewAt > 0 ? "0 0 7px rgba(90, 170, 255, 0.95)" : chatAt > 0 ? "0 0 7px rgba(255, 110, 90, 0.95)" : "0 0 7px rgba(255, 224, 138, 0.9)"
                    }}
                  >
                    {crewAt > 0 || chatAt > 0 ? "@" : chatNew > 9 ? "9+" : chatNew}
                  </span>
                )}
                {t.key === "bootlegging" && spikeTab && (
                  <span
                    aria-hidden="true"
                    style={{ position: "absolute", top: 5, left: "calc(50% + 7px)", width: 9, height: 9, borderRadius: "50%", background: "#f0c864", boxShadow: "0 0 7px rgba(240, 200, 100, 0.95)" }}
                  />
                )}
                {t.key === "mailbox" && unread > 0 && (
                  <span
                    aria-hidden="true"
                    style={{
                      position: "absolute",
                      top: 4,
                      left: "calc(50% + 4px)",
                      minWidth: 15,
                      height: 15,
                      padding: "0 3px",
                      boxSizing: "border-box",
                      borderRadius: 8,
                      background: "#c0392b",
                      color: "#fff",
                      fontSize: 9,
                      lineHeight: "15px",
                      fontWeight: 700,
                      textAlign: "center"
                    }}
                  >
                    {unread > 99 ? "99+" : unread}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
