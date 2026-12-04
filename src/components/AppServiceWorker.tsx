"use client";

// Registers the small offline helper, but only inside the installed home screen app
// and in Android browsers (where Chrome wants it before it offers to install the game).

import { useEffect } from "react";

export default function AppServiceWorker() {
  useEffect(() => {
    try {
      const installed =
        window.matchMedia("(display-mode: standalone)").matches ||
        (navigator as unknown as { standalone?: boolean }).standalone === true;
      const android = /Android/i.test(navigator.userAgent);
      if ((installed || android) && "serviceWorker" in navigator) {
        navigator.serviceWorker.register("/sw.js").catch(() => {});
      }
    } catch {
      /* ignore */
    }
  }, []);

  return null;
}
