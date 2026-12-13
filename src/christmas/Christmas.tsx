"use client";

import OrnamentHunt from "@/christmas/OrnamentHunt";
import SnowToggle from "@/christmas/SnowToggle";

// The whole Christmas event on the game screen: snow, and ornaments that turn up while you play.
// It does nothing outside December.
export default function Christmas() {
  return (
    <>
      <SnowToggle />
      <OrnamentHunt />
    </>
  );
}
