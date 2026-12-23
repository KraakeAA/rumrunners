"use client";

import { useState, type ReactNode } from "react";

// Item pictures live in public/images/items/guns/ and public/images/items/protection/
// (or loose in public/images/items/), and garages in public/images/items/garages/.
// Small copies (128 pixels) of each go in an sm folder next to them, e.g. public/images/items/guns/sm/.
const GUN_ART: Record<string, string> = {
  webley: "webley-mk-vi",
  enfield: "enfield-no-2-mk-i",
  colt: "colt-m1911",
  mauser: "mauser-c96",
  greener: "greener-police-shotgun",
  lee_enfield: "short-magazine-lee-enfield",
  thompson: "thompson-submachine-gun",
  browning: "browning-automatic-rifle",
  hit_squad: "the-hit-squad"
};

const PROTECTION_ART: Record<string, string> = {
  guard_dog: "guard-dog",
  leather_coat: "padded-leather-coat",
  plated_jacket: "steel-plated-jacket",
  iron_door: "reinforced-front-door",
  bodyguard: "hired-heavy",
  vest: "experimental-bulletproof-vest",
  limousine: "armoured-limousine"
};

const GARAGE_ART: Record<string, string> = {
  lockup: "lockup-under-the-arches",
  yard: "scrapyard",
  warehouse: "dockside-warehouse",
  depot: "old-tram-depot"
};

// Small icons (64 pixels or less) try the small copy in the sm folder first, so they load quickly.
function itemPaths(kind: string, key: string, small: boolean): string[] {
  const slug = kind === "gun" ? GUN_ART[key] : kind === "protection" ? PROTECTION_ART[key] : kind === "garage" ? GARAGE_ART[key] : undefined;
  if (!slug) return [];
  const folder = kind === "gun" ? "guns" : kind === "protection" ? "protection" : "garages";
  const base = [
    `/images/items/${folder}/${slug}.webp`,
    `/images/items/${folder}/${slug}.png`,
    `/images/items/${slug}.webp`,
    `/images/items/${slug}.png`
  ];
  return small ? [`/images/items/${folder}/sm/${slug}.webp`, ...base] : base;
}

// A small picture of a store item. Pass either kind + itemKey ("gun", "webley")
// or a full type key like "gun:webley". Shows `fallback` if there is no picture.
export default function ItemIcon({
  kind,
  itemKey,
  typeKey,
  size,
  fill = false,
  fallback = null
}: {
  kind?: string;
  itemKey?: string;
  typeKey?: string;
  size: number;
  // Fill the space it is put in (keeping its shape) instead of a fixed size.
  fill?: boolean;
  fallback?: ReactNode;
}) {
  let k = kind ?? "";
  let key = itemKey ?? "";
  if (typeKey) {
    const at = typeKey.indexOf(":");
    k = typeKey.slice(0, at);
    key = typeKey.slice(at + 1);
  }
  const paths = itemPaths(k, key, !fill && size <= 64);
  const id = `${k}:${key}`;
  const [state, setState] = useState({ id, attempt: 0 });
  const attempt = state.id === id ? state.attempt : 0;

  if (attempt >= paths.length) return <>{fallback}</>;

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={paths[attempt]}
      alt=""
      width={size}
      height={size}
      onError={() => setState({ id, attempt: attempt + 1 })}
      style={fill ? { display: "block", width: "100%", height: "100%", objectFit: "contain" } : { display: "block", width: size, height: size, flexShrink: 0, objectFit: "contain", borderRadius: 3 }}
    />
  );
}
