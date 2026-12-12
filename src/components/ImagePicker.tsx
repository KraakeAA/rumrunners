"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { imgTag } from "@/lib/imgtags";

type Img = { id: string; size: number; createdAt: string };

// Pictures uploaded since this page was opened. A refresh empties it, so "Existing" never piles up.
const thisVisit = new Set<string>();

const btn: CSSProperties = {
  padding: "3px 10px",
  fontSize: 12,
  fontFamily: "Arial, Helvetica, sans-serif",
  color: "#fff",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  border: "1px solid #b0904a",
  cursor: "pointer"
};

// Shrinks a phone photo before it is sent, so it is small and quick. GIFs are left alone.
async function shrink(file: File): Promise<Blob> {
  if (file.type === "image/gif" || !file.type.startsWith("image/")) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bmp, 0, 0, w, h);
    const out = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.82));
    return out && out.size < file.size ? out : file;
  } catch {
    return file;
  }
}

// An "Images" button that opens Upload / Existing. Choosing a picture puts its tag into the text box.
export default function ImagePicker({ onInsert, right }: { onInsert: (tag: string) => void; right?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"upload" | "existing">("upload");
  const [list, setList] = useState<Img[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [lastTag, setLastTag] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    const r = await fetch("/api/img", { cache: "no-store" }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setList(Array.isArray(d.images) ? (d.images as Img[]).filter((im) => thisVisit.has(im.id)) : []);
  };

  useEffect(() => {
    if (open && tab === "existing") void load();
  }, [open, tab]);

  const upload = async (file: File | undefined) => {
    if (!file || busy) return;
    setBusy(true);
    setNote(null);
    const blob = await shrink(file);
    const form = new FormData();
    form.append("file", blob, file.name);
    const r = await fetch("/api/img", { method: "POST", body: form }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (fileRef.current) fileRef.current.value = "";
    if (!r || !r.ok || !d.id) {
      setNote({ ok: false, text: d.error ?? "The upload failed. Try again." });
      return;
    }
    thisVisit.add(d.id);
    const tag = imgTag(d.id);
    setLastTag(tag);
    setNote({ ok: true, text: "Your image was successfully uploaded!" });
    onInsert(tag);
  };

  const remove = async (id: string) => {
    await fetch("/api/img", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => null);
    void load();
  };

  const copy = (tag: string) => {
    void navigator.clipboard?.writeText(tag).catch(() => null);
    setNote({ ok: true, text: "Link copied." });
  };

  return (
    <div style={{ margin: "6px 0 4px", fontFamily: "Arial, Helvetica, sans-serif" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "2px 4px", background: "none", border: 0, color: "#cfcfcf", fontSize: 16, fontFamily: "inherit", cursor: "pointer" }}
        >
          <svg viewBox="0 0 34 30" width={34} height={30} aria-hidden="true">
            <rect x="1.5" y="1.5" width="26" height="22" rx="2" fill="#e6e6e6" stroke="#bdbdbd" />
            <path d="M3 21 L10 12 L15 18 L19 14 L26 21 Z" fill="#7a7a7a" />
            <circle cx="21" cy="7" r="2.6" fill="#9a9a9a" />
            <circle cx="26" cy="22" r="6.5" fill="#8a8a8a" stroke="#4a4a4a" />
            <path d="M26 26 V18.5 M22.8 21.5 L26 18.3 L29.2 21.5" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Images
        </button>
        {right}
      </div>
      {open && (
        <div style={{ marginTop: 4, border: "1px solid #6b5d3a", background: "#1f2a25", padding: 6, color: "#e0d7c0", fontSize: 12 }}>
          <div style={{ display: "flex", gap: 6, marginBottom: 6 }}>
            <button type="button" style={{ ...btn, opacity: tab === "upload" ? 1 : 0.6 }} onClick={() => setTab("upload")}>Upload New</button>
            <button type="button" style={{ ...btn, opacity: tab === "existing" ? 1 : 0.6 }} onClick={() => setTab("existing")}>Existing</button>
          </div>

          {tab === "upload" && (
            <div>
              <input ref={fileRef} type="file" accept="image/*" onChange={(e) => void upload(e.target.files?.[0])} style={{ fontSize: 12, maxWidth: "100%" }} />
              <div style={{ marginTop: 4, color: "#b7ad94" }}>JPG, PNG, GIF or WEBP. The link is added to your text for you.</div>
              {busy && <div style={{ marginTop: 4 }}>Uploading…</div>}
              {lastTag && (
                <div style={{ marginTop: 4, overflowWrap: "anywhere", color: "#ffe08a" }}>
                  {lastTag} <button type="button" style={btn} onClick={() => copy(lastTag)}>Copy</button>
                </div>
              )}
            </div>
          )}

          {tab === "existing" && (
            <div style={{ display: "grid", gap: 6 }}>
              {list.length === 0 && <div style={{ color: "#b7ad94" }}>No pictures yet.</div>}
              {list.map((im) => (
                <div key={im.id} style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/img/${im.id}`} alt="" style={{ width: 48, height: 48, objectFit: "cover", border: "1px solid #6b5d3a" }} />
                  <button type="button" style={btn} onClick={() => onInsert(imgTag(im.id))}>Use</button>
                  <button type="button" style={btn} onClick={() => copy(imgTag(im.id))}>Copy</button>
                  <button type="button" style={{ ...btn, background: "#7a2f26", borderColor: "#b0463c", marginLeft: "auto" }} onClick={() => void remove(im.id)}>Delete!</button>
                </div>
              ))}
            </div>
          )}

          {note && <div style={{ marginTop: 6, color: note.ok ? "#9fd39a" : "#f09a8c" }}>{note.text}</div>}
        </div>
      )}
    </div>
  );
}
