"use client";

import MissionsSection from "@/components/MissionsSection";
import MissionsApp from "@/components/MissionsApp";
import { useIsApp } from "@/lib/useIsApp";

// The app gets its own Missions screen; the website keeps the original.
export default function MissionsRoute() {
  const isApp = useIsApp();
  return isApp ? <MissionsApp /> : <MissionsSection />;
}
