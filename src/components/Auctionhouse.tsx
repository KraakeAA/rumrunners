"use client";

// The Auction House: players sell cars and items to each other. This one file holds the page, the
// Cars tab and the Items tab. Cars are put up from the Cars tab of the Character panel; items are
// put up from the Items tab here.

import { GameImage } from "@/components/GameImage";
import { useCallback, useEffect, useState, type CSSProperties } from "react";

// The look shared by the Auction House tabs: the same dark-green cards and gold pills as the Bullet Factory.
const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;
const MUTED = "#c9bfa6";
const GOLD = "#e4c04d";

const card: CSSProperties = {
  marginTop: 6,
  padding: 8,
  borderRadius: 10,
  border: "1px solid #3d4a41",
  background: "linear-gradient(180deg, #1d2823, #151d19)",
  boxShadow: "0 2px 6px rgba(0,0,0,0.35)",
  color: "#f1e8d3",
  fontSize: 12
};

const pill: CSSProperties = {
  height: 24,
  padding: "0 12px",
  borderRadius: 999,
  border: "1px solid #b0904a",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  color: "#f7efdb",
  fontFamily: "Georgia, serif",
  fontSize: 12,
  cursor: "pointer",
  flexShrink: 0
};
const pillQuiet: CSSProperties = { ...pill, border: "1px solid #3d4a41", background: "#1a221e", color: MUTED };
const pillOff: CSSProperties = {
