"use client";

// Launch screen for the installed home screen app: the RR icon on a dark screen
// while the game opens, then it fades away. It is hidden on the normal website.

import { useEffect, useState } from "react";

export default function AppSplash() {
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setGone(true), 1400);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <div className={gone ? "rr-splash rr-splash-gone" : "rr-splash"} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icons/icon-192.png" alt="" width={112} height={112} />
      <span>RUMRUNNERS</span>
    </div>
  );
}
