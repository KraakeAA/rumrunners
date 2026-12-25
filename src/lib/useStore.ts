"use client";

import { useSyncExternalStore } from "react";

// Which store the app came from, set on <html> as data-store by the root layout:
//   "apple"  = the iPhone/iPad App Store app (its browser name contains "RumrunnersApp")
//   "google" = the Android app
//   "other"  = some other build of the app
//   "web"    = a normal browser, or the home-screen web app. Cards (Stripe) are allowed here.
// Apple and Google require their own in-app purchase for digital goods inside their apps.
export type Store = "web" | "apple" | "google" | "other";

const subscribe = () => () => {};
const read = (): Store => {
  if (typeof document === "undefined") return "web";
  const v = document.documentElement.getAttribute("data-store");
  return v === "apple" || v === "google" || v === "other" ? v : "web";
};

export function useStore(): Store {
  return useSyncExternalStore(subscribe, read, () => "web" as Store);
}
