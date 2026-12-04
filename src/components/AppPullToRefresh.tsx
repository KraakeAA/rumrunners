"use client";

// Pull down at the top of a page to reload it. Only works in the installed home
// screen app, where there is no browser refresh button.

import { useEffect, useRef, useState } from "react";

const TRIGGER = 56; // how far to pull before it counts
const MAX = 84;

// True when the finger started inside a box that is itself scrolled down.
function insideScrolledBox(target: EventTarget | null) {
  let n = target instanceof Element ? target : null;
  while (n && n !== document.body) {
    const s = getComputedStyle(n);
    if ((s.overflowY === "auto" || s.overflowY === "scroll") && n.scrollHeight > n.clientHeight && n.scrollTop > 0) return true;
    n = n.parentElement;
  }
  return false;
}

export default function AppPullToRefresh() {
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const pullRef = useRef(0);
  const startY = useRef(0);
  const active = useRef(false);

  useEffect(() => {
    const installed =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as unknown as { standalone?: boolean }).standalone === true;
    if (!installed) return;

    const set = (v: number) => {
      pullRef.current = v;
      setPull(v);
    };

    const onStart = (e: TouchEvent) => {
      active.current = e.touches.length === 1 && window.scrollY <= 0 && !insideScrolledBox(e.target);
      if (active.current) startY.current = e.touches[0].clientY;
    };

    const onMove = (e: TouchEvent) => {
      if (!active.current) return;
      if (window.scrollY > 0 || e.touches.length !== 1) {
        active.current = false;
        set(0);
        return;
      }
      const dy = e.touches[0].clientY - startY.current;
      set(dy > 0 ? Math.min(MAX, dy * 0.5) : 0);
    };

    const onEnd = () => {
      if (!active.current) return;
      active.current = false;
      if (pullRef.current >= TRIGGER) {
        setRefreshing(true);
        set(TRIGGER);
        try {
          sessionStorage.setItem("rr-skip-splash", "1");
        } catch {
          /* ignore */
        }
        window.location.reload();
      } else {
        set(0);
      }
    };

    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd, { passive: true });
    window.addEventListener("touchcancel", onEnd, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, []);

  if (pull === 0 && !refreshing) return null;

  const ready = pull >= TRIGGER;

  return (
    <>
      <style>{`@keyframes rr-spin { to { transform: rotate(360deg); } }`}</style>
      <div
        aria-hidden="true"
        style={{
          position: "fixed",
          left: "50%",
          top: 44 + pull * 0.6,
          marginLeft: -17,
          width: 34,
          height: 34,
          zIndex: 1500,
          display: "grid",
          placeItems: "center",
          borderRadius: "50%",
          background: "linear-gradient(180deg, #2b4136, #16221b)",
          border: "1px solid #a08340",
          boxShadow: "0 2px 8px rgba(0,0,0,0.6)",
          opacity: refreshing ? 1 : Math.min(1, pull / TRIGGER),
          pointerEvents: "none"
        }}
      >
        {refreshing ? (
          <span
            style={{
              width: 16,
              height: 16,
              borderRadius: "50%",
              border: "2px solid rgba(228, 192, 77, 0.3)",
              borderTopColor: "#e4c04d",
              animation: "rr-spin 0.7s linear infinite"
            }}
          />
        ) : (
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#e4c04d"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ transform: ready ? "rotate(180deg)" : "none", transition: "transform 0.15s" }}
          >
            <path d="M12 5v14M6 13l6 6 6-6" />
          </svg>
        )}
      </div>
    </>
  );
}
