"use client";

import { useEffect, useRef, useState } from "react";
import type { HTMLAttributes, ReactNode } from "react";

// Card pictures live in public/images/cards2/: AS.webp, 2S.webp ... 10S.webp, JS, QS, KS, then H, D, C, plus back.webp.
// If a picture is missing the old code-drawn card (the children) is shown instead, so nothing ever goes blank.
const LETTERS = ["S", "H", "D", "C"]; // same order as the suit index: spades, hearts, diamonds, clubs
const RANK_NAMES = ["", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];

export function cardSrc(r: number, s: number): string {
  return `/images/cards2/${RANK_NAMES[r]}${LETTERS[s]}.webp?v=4`;
}
export const CARD_BACK_SRC = "/images/cards2/back.webp?v=4";

type Props = HTMLAttributes<HTMLDivElement> & { src: string; children?: ReactNode };

export default function PlayingCard({ src, className = "", children, ...rest }: Props) {
  const [state, setState] = useState<"load" | "ok" | "bad">("load");
  const ref = useRef<HTMLImageElement>(null);
  // A cached picture can finish loading before React attaches onLoad, so check it once on mount.
  useEffect(() => {
    const im = ref.current;
    if (im && im.complete) setState(im.naturalWidth > 0 ? "ok" : "bad");
  }, []);
  return (
    <div className={`${className}${state === "ok" ? " img" : ""}`} {...rest}>
      {state !== "ok" && children}
      {state !== "bad" && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={ref}
          src={src}
          alt=""
          draggable={false}
          onLoad={() => setState("ok")}
          onError={() => setState("bad")}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block", opacity: state === "ok" ? 1 : 0, pointerEvents: "none", filter: "drop-shadow(0 1px 2px rgba(0,0,0,.55))" }}
        />
      )}
    </div>
  );
}
