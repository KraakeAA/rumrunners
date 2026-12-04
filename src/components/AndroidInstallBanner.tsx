"use client";

// A small "Install Rumrunners" banner for Android Chrome. Chrome decides when an install
// is allowed and tells us; we then show this once, with a button that opens its install box.
// It never shows on iPhone (InstallHint covers that) or inside the installed app.

import { useEffect, useState } from "react";

const KEY = "rr-android-install-hint";

type InstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export default function AndroidInstallBanner() {
  const [promptEvent, setPromptEvent] = useState<InstallPrompt | null>(null);

  useEffect(() => {
    try {
      if (!/Android/i.test(navigator.userAgent)) return;
      if (window.matchMedia("(display-mode: standalone)").matches) return;
      if (localStorage.getItem(KEY)) return;
    } catch {
      return;
    }

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPromptEvent(e as InstallPrompt);
    };
    const onInstalled = () => setPromptEvent(null);

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!promptEvent) return null;

  function hide() {
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      /* ignore */
    }
    setPromptEvent(null);
  }

  async function install() {
    const ev = promptEvent;
    if (!ev) return;
    try {
      await ev.prompt();
      await ev.userChoice;
    } catch {
      /* ignore */
    }
    hide();
  }

  return (
    <div
      style={{
        position: "fixed",
        left: 8,
        right: 8,
        bottom: 8,
        zIndex: 900,
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "8px 10px",
        background: "#17201c",
        border: "1px solid #a08340",
        borderRadius: 6,
        boxShadow: "0 2px 10px rgba(0,0,0,0.6)",
        color: "#f1e8d3",
        fontSize: 12,
        lineHeight: 1.4
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icons/icon-192.png" alt="" width={34} height={34} style={{ borderRadius: 8, flexShrink: 0 }} />
      <span style={{ flex: 1 }}>Play full screen: install Rumrunners on your phone.</span>
      <button
        type="button"
        onClick={install}
        style={{
          flexShrink: 0,
          padding: "6px 12px",
          fontSize: 12,
          fontWeight: 700,
          color: "#1a1306",
          background: "linear-gradient(180deg, #f4d77a, #c9a23c)",
          border: "1px solid #a08340",
          borderRadius: 4,
          cursor: "pointer"
        }}
      >
        Install
      </button>
      <button
        type="button"
        aria-label="Close"
        onClick={hide}
        style={{ flexShrink: 0, background: "none", border: 0, color: "#b7ad93", fontSize: 18, lineHeight: 1, cursor: "pointer" }}
      >
        ×
      </button>
    </div>
  );
}
