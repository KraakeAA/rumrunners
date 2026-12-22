"use client";

import { useSyncExternalStore } from "react";

// True only inside the real App Store app (its browser name contains "RumrunnersApp"), or when the page was
// opened once with ?app=1 to preview the app look (?app=0 turns the preview off). The root layout sets
// data-app on <html> before the page is drawn. Desktop and ordinary phone browsers never get it.
const subscribe = () => () => {};
const read = () => typeof document !== "undefined" && document.documentElement.getAttribute("data-app") === "1";

export function useIsApp(): boolean {
  return useSyncExternalStore(subscribe, read, () => false);
}
