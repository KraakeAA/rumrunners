"use client";

import type { ReactNode } from "react";

type Tab = { key: string; label: string; icon: ReactNode; badge?: number; dim?: boolean };

const icon = (d: ReactNode) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);

const ICONS: Record<string, ReactNode> = {
  Crimes: icon(<><path d="M12 3l8 3v6c0 4.5-3.3 7.6-8 9-4.7-1.4-8-4.5-8-9V6l8-3z" /><path d="M9 12l2 2 4-4" /></>),
  "Auto Theft": icon(<><path d="M4 15l1.6-5A2 2 0 0 1 7.5 8.6h9a2 2 0 0 1 1.9 1.4L20 15" /><rect x="3" y="15" width="18" height="4" rx="1.5" /><circle cx="7.5" cy="17" r="0.6" /><circle cx="16.5" cy="17" r="0.6" /></>),
  Bootlegging: icon(<><path d="M10 3h4v4c0 1.5 3 2.5 3 6v6a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-6c0-3.5 3-4.5 3-6V3z" /><path d="M8 14h8" /></>),
  Mailbox: icon(<><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></>),
  Jail: icon(<><rect x="4" y="4" width="16" height="16" rx="1" /><path d="M9 4v16M15 4v16" /></>),
  Menu: icon(<><path d="M4 7h16M4 12h16M4 17h16" /></>)
};

export default function BottomBar({
  section,
  menuOpen,
  jailed,
  unread,
  onGo,
  onMenu,
  fab,
  onFab
}: {
  section: string;
  menuOpen: boolean;
  jailed: boolean;
  unread: number;
  onGo: (name: string) => void;
  onMenu: () => void;
  fab: ReactNode;
  onFab: () => void;
}) {
  // While you are in jail the action pages are shut, so Jail takes the Bootlegging place.
  const tabs: Tab[] = [
    { key: "Crimes", label: "Crimes", icon: ICONS.Crimes, dim: jailed },
    { key: "Auto Theft", label: "Auto theft", icon: ICONS["Auto Theft"], dim: jailed },
    jailed
      ? { key: "Jail", label: "Jail", icon: ICONS.Jail }
      : { key: "Bootlegging", label: "Bootlegging", icon: ICONS.Bootlegging },
    { key: "Mailbox", label: "Mail", icon: ICONS.Mailbox, badge: unread },
    { key: "Menu", label: "Menu", icon: ICONS.Menu }
  ];

  const activeKey = menuOpen ? "Menu" : section;
  const activeIndex = tabs.findIndex((t) => t.key === activeKey);

  return (
    <>
      <style>{`
        .bb-wrap, .bb-fab { display: none; }
        @media (max-width: 900px) {
          .bb-wrap { display: block; }
          .bb-fab { display: block; }
          .game { padding-bottom: calc(84px + env(safe-area-inset-bottom)); }
          .top-mail, .mobile-menu-toggle { display: none !important; }
        }
      `}</style>

      <button
        type="button"
        className="bb-fab"
        aria-label="Character"
        title="Character"
        onClick={onFab}
        style={{
          position: "fixed",
          right: 14,
          bottom: "calc(76px + env(safe-area-inset-bottom))",
          width: 46,
          height: 46,
          padding: 0,
          overflow: "hidden",
          borderRadius: "50%",
          border: "1px solid rgba(255, 235, 190, 0.3)",
          background: "rgba(36, 31, 24, 0.6)",
          backdropFilter: "blur(14px) saturate(1.4)",
          WebkitBackdropFilter: "blur(14px) saturate(1.4)",
          boxShadow: "0 4px 14px rgba(0, 0, 0, 0.5)",
          zIndex: 900,
          cursor: "pointer"
        }}
      >
        {fab}
      </button>

      <nav
        className="bb-wrap"
        aria-label="Main"
        style={{
          position: "fixed",
          left: 10,
          right: 10,
          bottom: "calc(10px + env(safe-area-inset-bottom))",
          height: 54,
          zIndex: 900,
          borderRadius: 28,
          border: "1px solid rgba(255, 235, 190, 0.2)",
          background: "rgba(30, 26, 20, 0.55)",
          backdropFilter: "blur(18px) saturate(1.5)",
          WebkitBackdropFilter: "blur(18px) saturate(1.5)",
          boxShadow: "0 6px 20px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 245, 220, 0.12)"
        }}
      >
        {activeIndex >= 0 && (
          <span
            aria-hidden="true"
            style={{
              position: "absolute",
              top: 4,
              bottom: 4,
              left: 4,
              width: "calc((100% - 8px) / 5)",
              transform: `translateX(${activeIndex * 100}%)`,
              transition: "transform 0.28s cubic-bezier(0.3, 1.3, 0.5, 1)",
              borderRadius: 24,
              background: "linear-gradient(180deg, rgba(228, 192, 77, 0.32), rgba(201, 164, 58, 0.18))",
              border: "1px solid rgba(228, 192, 77, 0.55)",
              boxShadow: "inset 0 1px 0 rgba(255, 245, 220, 0.25)"
            }}
          />
        )}

        <div style={{ position: "relative", display: "grid", gridTemplateColumns: "repeat(5, 1fr)", height: "100%", padding: "0 4px" }}>
          {tabs.map((t) => {
            const active = t.key === activeKey;
            return (
              <button
                key={t.key}
                type="button"
                aria-label={t.label}
                aria-current={active ? "page" : undefined}
                onClick={() => (t.key === "Menu" ? onMenu() : onGo(t.key))}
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
                  color: active ? "#f7efdb" : "#bdb39a",
                  opacity: t.dim && !active ? 0.45 : 1,
                  fontSize: 10,
                  lineHeight: 1.1,
                  cursor: "pointer"
                }}
              >
                {t.icon}
                <span>{t.label}</span>
                {!!t.badge && t.badge > 0 && (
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
                    {t.badge > 99 ? "99+" : t.badge}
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
