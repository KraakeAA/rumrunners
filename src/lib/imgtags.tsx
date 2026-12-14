import type { ReactNode } from "react";

// [img]https://rumrunners.uk/api/img/ID[/img] shows one of our own uploaded pictures.
// Only our own picture links work, so nobody can point a post at another website.
export const IMG_TAG = /\[img\](?:https?:\/\/[^\s[\]]*)?\/api\/img\/([a-z0-9]{10,40})\[\/img\]/gi;

export function imgTag(id: string): string {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return `[img]${origin}/api/img/${id}[/img]`;
}

// Splits text around picture tags. Text pieces go through `text`; pictures become <img>.
// "square" (forums and letters): a 300 x 300 square. "full" (profile quotes): the whole picture, as wide as the box, centred.
export function withImages(
  input: string,
  text: (chunk: string, key: string) => ReactNode[] | ReactNode,
  keyBase: string,
  mode: "square" | "full" = "square"
): ReactNode[] {
  const out: ReactNode[] = [];
  const re = new RegExp(IMG_TAG.source, "gi");
  let last = 0;
  let k = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(input))) {
    if (m.index > last) out.push(text(input.slice(last, m.index), `${keyBase}-i${k++}`));
    if (mode === "full") {
      out.push(
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={`${keyBase}-p${k++}`}
          src={`/api/img/${m[1]}`}
          alt=""
          loading="lazy"
          style={{ display: "block", maxWidth: "100%", height: "auto", margin: "6px auto" }}
        />
      );
      last = m.index + m[0].length;
      continue;
    }
    out.push(
      // Every picture shows as a 300 x 300 square, filled edge to edge (the middle of the picture is kept).
      // Tapping it opens the whole picture.
      <a key={`${keyBase}-p${k++}`} href={`/api/img/${m[1]}`} target="_blank" rel="noreferrer" style={{ display: "block", margin: "4px 0", width: 300, maxWidth: "100%" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`/api/img/${m[1]}`}
          alt="Uploaded picture"
          loading="lazy"
          width={300}
          height={300}
          style={{ width: "100%", height: "auto", aspectRatio: "1 / 1", objectFit: "cover", display: "block", border: "1px solid #6b5d3a", background: "#0e1411" }}
        />
      </a>
    );
    last = m.index + m[0].length;
  }
  if (last < input.length) out.push(text(input.slice(last), `${keyBase}-i${k++}`));
  return out;
}
