import type { CSSProperties, ReactNode } from "react";

// A small, safe BB code renderer. Anything it doesn't know is shown as plain text.
//   [b]bold[/b]  [i]italic[/i]  [u]underline[/u]  [s]struck out[/s]
//   [center]centred[/center]  [right]to the right[/right]
//   [color=red]coloured[/color]  (a colour name from the list below, or a code like #c9a35a)
//   [size=1] to [size=7]  (1 is tiny, 3 is normal, 7 is huge)
//   [hr]  a gold line across
// Tags can sit inside each other. A tag left open just runs to the end of the text.

const NAMED: Record<string, string> = {
  red: "#e0544a",
  darkred: "#a3261e",
  orange: "#f0943a",
  yellow: "#f2d64b",
  gold: "#e4c04d",
  green: "#6fcf6f",
  darkgreen: "#2f8f5f",
  blue: "#5aa9f0",
  darkblue: "#2f5fae",
  purple: "#b37ae0",
  pink: "#f08ac0",
  white: "#ffffff",
  cream: "#efe0bf",
  silver: "#c9c9c9",
  grey: "#9a9a9a",
  gray: "#9a9a9a",
  brown: "#a8743a",
  black: "#000000"
};
const SIZES = [10, 12, 14, 17, 20, 24, 30]; // [size=1] to [size=7], in pixels

function colourOf(raw: string): string | null {
  const v = raw.trim().toLowerCase();
  if (NAMED[v]) return NAMED[v];
  if (/^#[0-9a-f]{3}([0-9a-f]{3})?$/.test(v)) return v;
  return null;
}

type Leaf = (text: string, key: string) => ReactNode | ReactNode[];

const OPEN = /^\[(b|i|u|s|center|right|color|size)(?:=([^\]\n]{1,20}))?\]/i;
const CLOSE = /^\[\/(b|i|u|s|center|right|color|size)\]/i;
const HR = /^\[hr\]/i;

function parse(text: string, pos: { i: number }, closing: string | null, key: { n: number }, leaf: Leaf): ReactNode[] {
  const out: ReactNode[] = [];
  let buf = "";

  const flush = () => {
    if (buf) {
      const k = `bb${key.n++}`;
      const r = leaf(buf, k);
      if (Array.isArray(r)) out.push(...r);
      else out.push(r);
      buf = "";
    }
  };

  while (pos.i < text.length) {
    if (text[pos.i] !== "[") {
      buf += text[pos.i];
      pos.i++;
      continue;
    }
    const rest = text.slice(pos.i);

    const close = CLOSE.exec(rest);
    if (close) {
      if (closing && close[1].toLowerCase() === closing) {
        flush();
        pos.i += close[0].length;
        return out;
      }
      // A stray closing tag: show nothing.
      pos.i += close[0].length;
      continue;
    }

    if (HR.test(rest)) {
      flush();
      pos.i += 4;
      // A line break straight after the line is already shown by the line itself.
      if (text[pos.i] === "\n") pos.i++;
      out.push(
        <span
          key={`hr${key.n++}`}
          style={{ display: "block", height: 1, margin: "8px 0", background: "linear-gradient(90deg, rgba(201,163,90,0), rgba(201,163,90,.8), rgba(201,163,90,0))" }}
        />
      );
      continue;
    }

    const open = OPEN.exec(rest);
    if (open) {
      const tag = open[1].toLowerCase();
      const arg = open[2] ?? "";
      let style: CSSProperties | null = null;
      if (tag === "color") {
        const c = colourOf(arg);
        if (c) style = { color: c };
      } else if (tag === "size") {
        const n = Math.floor(Number(arg));
        if (n >= 1 && n <= 7) style = { fontSize: SIZES[n - 1], lineHeight: 1.25 };
      }
      // A colour or size that isn't allowed: show the tag as plain text.
      if ((tag === "color" || tag === "size") && !style) {
        buf += text[pos.i];
        pos.i++;
        continue;
      }
      flush();
      pos.i += open[0].length;
      const inner = parse(text, pos, tag, key, leaf);
      // A centred or right-hand block is its own line, so a line break straight after it isn't doubled.
      if ((tag === "center" || tag === "right") && text[pos.i] === "\n") pos.i++;
      const k = `t${key.n++}`;
      if (tag === "b") out.push(<strong key={k}>{inner}</strong>);
      else if (tag === "i") out.push(<em key={k}>{inner}</em>);
      else if (tag === "u") out.push(<u key={k}>{inner}</u>);
      else if (tag === "s") out.push(<s key={k}>{inner}</s>);
      else if (tag === "center") out.push(<span key={k} style={{ display: "block", textAlign: "center" }}>{inner}</span>);
      else if (tag === "right") out.push(<span key={k} style={{ display: "block", textAlign: "right" }}>{inner}</span>);
      else out.push(<span key={k} style={style ?? undefined}>{inner}</span>);
      continue;
    }

    buf += text[pos.i];
    pos.i++;
  }

  flush();
  return out;
}

// BB code with each plain-text piece passed through `leaf` (the forum uses it for smileys and **bold**).
export function bbNodes(text: string, leaf: Leaf, keyBase = "bb"): ReactNode[] {
  return [<span key={keyBase}>{parse(text, { i: 0 }, null, { n: 0 }, leaf)}</span>];
}

export function renderBB(text: string): ReactNode {
  return (
    <span style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
      {parse(text, { i: 0 }, null, { n: 0 }, (t) => t)}
    </span>
  );
}

// The same text with every BB code taken out, for short previews.
export function stripBB(text: string): string {
  return text.replace(/\[\/?(b|i|u|s|center|right|color|size)(=[^\]\n]{1,20})?\]/gi, "").replace(/\[hr\]/gi, "");
}
