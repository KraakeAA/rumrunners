"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { imgTag } from "@/lib/imgtags";

type Img = { id: string; size: number; createdAt: string };

// Pictures uploaded since this page was opened. A refresh empties it, so "Existing" never piles up.
const thisVisit = new Set<string>();

const btn: CSSProperties = {
  padding: "4px 11px",
  fontSize: 12,
  fontFamily: "inherit",
  color: "#f3e6c4",
  background: "rgba(255,255,255,0.07)",
  border: "1px solid rgba(214,178,94,0.35)",
  borderRadius: 999,
  cursor: "pointer"
};

const tabOn: CSSProperties = {
  ...btn,
  color: "#1b1608",
  background: "linear-gradient(180deg, #f0cf7a, #c79a3a)",
  border: "1px solid #f0cf7a",
  fontWeight: 700,
  boxShadow: "0 0 10px rgba(240,207,122,0.35)"
};

// Shrinks a phone photo before it is sent, so it is small and quick. GIFs are left alone.
async function shrink(file: File): Promise<Blob> {
  if (file.type === "image/gif" || !file.type.startsWith("image/")) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bmp, 0, 0, w, h);
    const out = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.9));
    return out && out.size < file.size ? out : file;
  } catch {
    return file;
  }
}

// The message box this picker belongs to: the nearest text box before it on the page (the forum, letter and
// reply boxes all have the picker just under the text box).
function findBox(from: HTMLElement | null): HTMLTextAreaElement | null {
  let node: Element | null = from;
  for (let depth = 0; node && depth < 3; depth++) {
    let sib = node.previousElementSibling;
    while (sib) {
      if (sib instanceof HTMLTextAreaElement) return sib;
      const inside = sib.querySelectorAll("textarea");
      if (inside.length > 0) return inside[inside.length - 1];
      sib = sib.previousElementSibling;
    }
    node = node.parentElement;
  }
  return null;
}

// The first picture in a paste, if there is one.
function pastedImage(e: ClipboardEvent): File | null {
  const items = e.clipboardData?.items;
  if (!items) return null;
  for (const it of Array.from(items)) {
    if (it.kind === "file" && it.type.startsWith("image/")) {
      const f = it.getAsFile();
      if (f) return f;
    }
  }
  return null;
}

// An "Images" button that opens Upload / Existing. Choosing a picture puts its tag into the text box.
// Pasting a picture into the message box above it uploads it the same way (turn off with paste={false}).
export default function ImagePicker({ onInsert, right, paste = true }: { onInsert: (tag: string) => void; right?: ReactNode; paste?: boolean }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"upload" | "existing">("upload");
  const [list, setList] = useState<Img[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [lastTag, setLastTag] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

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
    form.append("file", blob, file.name || "pasted-picture.png");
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

  // Pasting a picture (a screenshot, or "Copy" on a photo) into the message box uploads it.
  const uploadRef = useRef(upload);
  uploadRef.current = upload;
  useEffect(() => {
    if (!paste) return;
    const box = findBox(rootRef.current);
    if (!box) return;
    const onPaste = (e: ClipboardEvent) => {
      const file = pastedImage(e);
      if (!file) return; // ordinary text pastes as normal
      e.preventDefault();
      setOpen(true);
      setTab("upload");
      void uploadRef.current(file);
    };
    box.addEventListener("paste", onPaste);
    return () => box.removeEventListener("paste", onPaste);
  }, [paste]);

  const remove = async (id: string) => {
    await fetch("/api/img", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => null);
    void load();
  };

  const copy = (tag: string) => {
    void navigator.clipboard?.writeText(tag).catch(() => null);
    setNote({ ok: true, text: "Link copied." });
  };

  return (
    <div ref={rootRef} style={{ margin: "3px 0 2px", fontFamily: "Arial, Helvetica, sans-serif" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "1px 4px", background: "none", border: 0, color: "#cfcfcf", fontSize: 13, fontFamily: "inherit", cursor: "pointer" }}
        >
          <svg viewBox="0 0 34 30" width={22} height={19} aria-hidden="true">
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
        <div style={{ marginTop: 6, border: "1px solid rgba(214,178,94,0.25)", borderRadius: 12, background: "rgba(10,14,12,0.55)", boxShadow: "0 4px 18px rgba(0,0,0,0.4)", padding: 8, color: "#e0d7c0", fontSize: 12 }}>
          <div style={{ display: "inline-flex", gap: 2, padding: 2, marginBottom: 8, borderRadius: 999, background: "rgba(255,255,255,0.06)" }}>
            <button type="button" style={tab === "upload" ? tabOn : { ...btn, border: "1px solid transparent", background: "none" }} onClick={() => setTab("upload")}>Upload New</button>
            <button type="button" style={tab === "existing" ? tabOn : { ...btn, border: "1px solid transparent", background: "none" }} onClick={() => setTab("existing")}>Existing</button>
          </div>

          {tab === "upload" && (
            <div>
              <input ref={fileRef} type="file" accept="image/*" onChange={(e) => void upload(e.target.files?.[0])} style={{ display: "none" }} />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={busy}
                style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, width: "100%", padding: "12px 8px", fontSize: 13, fontFamily: "inherit", color: "#f3e6c4", background: "rgba(240,207,122,0.07)", border: "1.5px dashed rgba(240,207,122,0.55)", borderRadius: 12, cursor: "pointer" }}
              >
                <svg viewBox="0 0 24 24" width={18} height={18} aria-hidden="true" fill="none" stroke="#f0cf7a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 16V5M7.5 9.5 12 5l4.5 4.5M4 17v2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2" /></svg>
                {busy ? "Uploading…" : "Choose a picture"}
              </button>
              <div style={{ marginTop: 6, color: "#9d9479", fontSize: 11 }}>JPG, PNG, GIF or WEBP. You can also paste a picture straight into the message box. It shows as a 300 × 300 square.</div>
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
                  <img src={`/api/img/${im.id}`} alt="" style={{ width: 44, height: 44, objectFit: "cover", borderRadius: 8, border: "1px solid rgba(214,178,94,0.35)" }} />
                  <button type="button" style={btn} onClick={() => onInsert(imgTag(im.id))}>Use</button>
                  <button type="button" style={btn} onClick={() => copy(imgTag(im.id))}>Copy</button>
                  <button type="button" style={{ ...btn, color: "#ffb4a8", background: "rgba(176,70,60,0.18)", borderColor: "rgba(240,120,104,0.5)", marginLeft: "auto" }} onClick={() => void remove(im.id)}>Delete!</button>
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
