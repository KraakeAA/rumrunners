"use client";

import { useEffect, useState } from "react";

const KEY = "rr-install-hint";

// Shows once on iPhone/iPad Safari, telling players how to add the game to the home screen.
export default function InstallHint() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    try {
      const ua = navigator.userAgent;
      const ios = /iPhone|iPad|iPod/.test(ua);
      const standalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        (navigator as unknown as { standalone?: boolean }).standalone === true;
      if (ios && !standalone && !localStorage.getItem(KEY)) setShow(true);
    } catch {
      /* ignore */
    }
  }, []);

  if (!show) return null;

  function close() {
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      /* ignore */
    }
    setShow(false);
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
      <span style={{ flex: 1 }}>
        Play full screen: tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.
      </span>
      <button
        type="button"
        onClick={close}
        aria-label="Close"
        style={{ background: "none", border: 0, color: "#e4c04d", fontSize: 18, padding: 4, cursor: "pointer" }}
      >
        ×
      </button>
    </div>
  );
}
