"use client";

// The bottom tab bar for the installed home screen app only.
// It lives on its own, so the normal website and the game screens are not touched:
// it only appears when the game is opened from the home screen icon.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";

const icon = (d: ReactNode) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);

type Tab = { key: string; label: string; href: string; icon: ReactNode };

// Every page a player can put on the bar. Hold a tab to swap it for another.
const CHOICES: Tab[] = [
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
    key: "organisedcrime",
    label: "Org. crime",
    href: "/organisedcrime",
    icon: icon(<><circle cx="9" cy="8" r="3" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" /><circle cx="17" cy="9" r="2.3" /><path d="M16 14.2c2.9-.4 5 1.7 5 4.8" /></>)
  },
  {
    key: "mailbox",
    label: "Mail",
    href: "/mailbox",
    icon: icon(<><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></>)
  },
  {
    key: "travel",
    label: "Travel",
    href: "/travel",
    icon: icon(<><circle cx="12" cy="12" r="9" /><path d="M3 12h18" /><path d="M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3z" /></>)
  },
  {
    key: "gymnasium",
    label: "Gym",
    href: "/gymnasium",
    icon: icon(<path d="M3 9v6M6 7v10M18 7v10M21 9v6M6 12h12" />)
  },
  {
    key: "missions",
    label: "Missions",
    href: "/missions",
    icon: icon(<><path d="M6 21V4" /><path d="M6 5h11l-2 3.5L17 12H6" /></>)
  },
  {
    key: "localbank",
    label: "Bank",
    href: "/localbank",
    icon: icon(<><path d="M3 9l9-5 9 5" /><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8" /><path d="M3 20h18" /></>)
  },
  {
    key: "crew",
    label: "Crew",
    href: "/crew",
    icon: icon(<><path d="M12 3l8 3v6c0 4.5-3.3 7.6-8 9-4.7-1.4-8-4.5-8-9V6l8-3z" /><path d="M12 9v5M9.5 11.5h5" /></>)
  },
  {
    key: "cars",
    label: "Garage",
    href: "/cars",
    icon: icon(<><path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /><path d="M9 20v-5h6v5" /></>)
  },
  {
    key: "hospital",
    label: "Hospital",
    href: "/hospital",
    icon: icon(<><rect x="4" y="4" width="16" height="16" rx="3" /><path d="M12 8v8M8 12h8" /></>)
  }
];

const MENU_TAB: Tab = {
  key: "menu",
  label: "Menu",
  href: "",
  icon: icon(<path d="M4 7h16M4 12h16M4 17h16" />)
};

// The five slots a new player sees. Menu always stays last.
const DEFAULT_SLOTS = ["crimes", "autotheft", "bootlegging", "organisedcrime", "mailbox"];
const SLOTS_KEY = "rr-app-tabs";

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
  const [slots, setSlots] = useState<string[]>(DEFAULT_SLOTS);
  const [editing, setEditing] = useState<number | null>(null);
  const holdTimer = useRef<number | undefined>(undefined);
  const held = useRef(false);

  const show = signedIn && !NO_BAR.test(pathname);

  // The tabs this player chose (kept on this phone).
  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(SLOTS_KEY) || "null");
      if (Array.isArray(raw) && raw.length === DEFAULT_SLOTS.length && raw.every((k) => CHOICES.some((c) => c.key === k)) && new Set(raw).size === raw.length) setSlots(raw);
    } catch {}
  }, []);

  // Moving to another page closes the picker.
  useEffect(() => {
    setEditing(null);
  }, [pathname]);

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
  const TABS: Tab[] = [...slots.map((k) => CHOICES.find((c) => c.key === k) ?? CHOICES[0]), MENU_TAB];
  const activeKey = menuOpen ? "menu" : (TABS.find((t) => t.href === pathname)?.key ?? "menu");
  const activeIndex = TABS.findIndex((t) => t.key === activeKey);

  function saveSlots(next: string[]) {
    setSlots(next);
    try {
      localStorage.setItem(SLOTS_KEY, JSON.stringify(next));
    } catch {}
  }

  // Put a page in the slot being edited. If it is already on the bar, the two swap places.
  function choose(key: string) {
    if (editing === null) return;
    const next = [...slots];
    const from = next.indexOf(key);
    if (from >= 0) next[from] = next[editing];
    next[editing] = key;
    saveSlots(next);
    setEditing(null);
  }

  function startHold(i: number) {
    held.current = false;
    window.clearTimeout(holdTimer.current);
    holdTimer.current = window.setTimeout(() => {
      held.current = true;
      setEditing(i);
    }, 500);
  }
  function endHold() {
    window.clearTimeout(holdTimer.current);
  }

  function tap(key: string, href: string) {
    if (held.current) {
      held.current = false;
      return;
    }
    if (editing !== null) {
      setEditing(null);
      return;
    }
    if (key === "menu") {
      pressMenuButton();
      return;
    }
    if (menuIsOpen()) pressMenuButton();
    // Tapping the mailbox tab while already in the mailbox (say, writing a reply) takes you back to the list.
    if (key === "mailbox") window.dispatchEvent(new Event("rr-mailbox-home"));
    if (href !== pathname) router.push(href);
  }
    return (
    <>
      <style>{`
        .rr-app-bar { display: none; }
        @keyframes rr-tab-glow-spike {
          0%, 100% { filter: drop-shadow(0 0 1px rgba(240, 200, 100, 0.5)); }
          50% { filter: drop-shadow(0 0 8px rgba(240, 200, 100, 1)); }
        }
        .rr-tab-spike svg { animation: rr-tab-glow-spike 1.3s ease-in-out infinite; }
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
                className={t.key === "bootlegging" && spikeTab ? "rr-tab-spike" : undefined}
                onClick={() => tap(t.key, t.href)}
                onPointerDown={() => {
                  if (t.key !== "menu") startHold(slots.indexOf(t.key));
                }}
                onPointerUp={endHold}
                onPointerLeave={endHold}
                onPointerCancel={endHold}
                onContextMenu={(e) => e.preventDefault()}
                style={{
                  WebkitTouchCallout: "none",
                  WebkitUserSelect: "none",
                  userSelect: "none",
                  position: "relative",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 1,
                  padding: 0,
                  border: 0,
                  background: "transparent",
                  color: t.key === "bootlegging" && spikeTab ? "#f0c864" : active ? "#f4d77a" : "#b7ad93",
                  fontSize: 9.5,
                  lineHeight: 1.1,
                  cursor: "pointer"
                }}
              >
                {t.icon}
                <span>{t.label}</span>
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

      {editing !== null && (
        <>
          <div onClick={() => setEditing(null)} aria-hidden="true" style={{ position: "fixed", inset: 0, zIndex: 899, background: "rgba(0, 0, 0, 0.4)" }} />
          <div
            role="dialog"
            aria-label="Choose a tab"
            style={{
              position: "fixed",
              left: 8,
              right: 8,
              bottom: "calc(max(26px, calc(8px + env(safe-area-inset-bottom))) + 64px)",
              zIndex: 901,
              padding: "8px 8px 6px",
              borderRadius: 14,
              border: "1px solid #a08340",
              background: "linear-gradient(180deg, #1f2f26, #131c17)",
              boxShadow: "0 4px 14px rgba(0, 0, 0, 0.6)",
              fontFamily: "Georgia, serif"
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6, color: "#f4d77a", fontSize: 12 }}>
              <span>Replace {TABS[editing]?.label}</span>
              <button
                type="button"
                onClick={() => {
                  saveSlots(DEFAULT_SLOTS);
                  setEditing(null);
                }}
                style={{ padding: "2px 8px", border: "1px solid #a08340", borderRadius: 6, background: "transparent", color: "#b7ad93", fontFamily: "inherit", fontSize: 10, cursor: "pointer" }}
              >
                Reset
              </button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 4 }}>
              {CHOICES.map((c) => {
                const here = slots.indexOf(c.key) === editing;
                const used = !here && slots.includes(c.key);
                return (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => choose(c.key)}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: 1,
                      padding: "5px 0",
                      border: here ? "1px solid rgba(228, 192, 77, 0.6)" : "1px solid transparent",
                      borderRadius: 9,
                      background: here ? "rgba(228, 192, 77, 0.2)" : "transparent",
                      color: here ? "#f4d77a" : used ? "#8a8470" : "#d6cdb4",
                      fontFamily: "inherit",
                      fontSize: 9.5,
                      lineHeight: 1.1,
                      cursor: "pointer"
                    }}
                  >
                    {c.icon}
                    <span>{c.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </>
  );
}
