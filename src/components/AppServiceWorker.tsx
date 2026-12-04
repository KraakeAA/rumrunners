"use client";

// Registers the small offline helper, but only inside the installed home screen app.

import { useEffect } from "react";

export default function AppServiceWorker() {
  useEffect(() => {
    try {
      const installed =
        window.matchMedia("(display-mode: standalone)").matches ||
        (navigator as unknown as { standalone?: boolean }).standalone === true;
      if (installed && "serviceWorker" in navigator) {
        navigator.serviceWorker.register("/sw.js").catch(() => {});
      }
    } catch {
      /* ignore */
    }
  }, []);

  return null;
}
