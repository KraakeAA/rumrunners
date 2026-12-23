"use client";

import { useRef, useState } from "react";
import { useAppFit } from "@/lib/useAppFit";
import ImagePicker from "@/components/ImagePicker";
import AchievementBadge from "@/components/AchievementBadge";
import AchTip from "@/components/AchTip";
import type { Tier } from "@/lib/achievements";

// The app-only Profile tab of Edit Profile: picture banner, status, top 5 achievements and quote on one screen,
// with one Save button. Mounted by ProfileEditor only inside the app, so the website editor is not touched.

export type EditSaved = { quote: string; pic: string; status: string; mins: number; picks: string };
export type EditAch = { key: string; name: string; desc: string; file: string; tier: Tier; earned: boolean };

type Props = {
  username: string;
  achievements: EditAch[];
  quote: string;
  setQuote: (v: string) => void;
  pic: string;
  setPic: (v: string) => void;
  status: string;
  setStatus: (v: string) => void;
  mins: number;
  setMins: (v: number) => void;
  picks: string[];
  setPicks: (v: string[]) => void;
  // What is already saved on the server (kept by the parent so it survives switching tabs).
  saved: EditSaved;
  setSaved: (fn: (s: EditSaved) => EditSaved) => void;
};

const DURATIONS = [
  { label: "Until removed", minutes: 0 },
  { label: "1 hour", minutes: 60 },
  { label: "1 day", minutes: 1440 },
  { label: "1 week", minutes: 10080 }
];

export default function ProfileEditApp(p: Props) {
  const { ref, h } = useAppFit();
  const { saved, setSaved } = p;
  const [sheet, setSheet] = useState<"" | "badges" | "pic" | "img">("");
  const [peek, setPeek] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);

  const picksKey = p.picks.join(",");
  const dirty = p.quote !== saved.quote || p.pic !== saved.pic || p.status !== saved.status || p.mins !== saved.mins || picksKey !== saved.picks;
  const shownPic = p.pic && /^https:\/\//i.test(p.pic) ? p.pic : "";
  const byKey = new Map(p.achievements.map((a) => [a.key, a]));

  function flash(ok: boolean, text: string) {
    setNote({ ok, text });
    window.setTimeout(() => setNote(null), 3200);
  }

  async function send(payload: Record<string, unknown>) {
    const r = await fetch("/api/profile", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(String(j.error ?? "That did not work."));
  }

  async function saveAll() {
    if (busy || !dirty) return;
    setBusy(true);
    setNote(null);
    const next = { ...saved };
    try {
      if (p.status !== saved.status || p.mins !== saved.mins) {
        await send({ action: "status", message: p.status, minutes: p.mins });
        next.status = p.status;
        next.mins = p.mins;
      }
      if (p.quote !== saved.quote) {
        await send({ action: "quote", quote: p.quote });
        next.quote = p.quote;
      }
      if (p.pic !== saved.pic) {
        await send({ action: "picture", url: p.pic });
        next.pic = p.pic;
      }
      if (picksKey !== saved.picks) {
        await send({ action: "achievements", picks: p.picks });
        next.picks = picksKey;
      }
      setSaved(() => next);
      flash(true, "Saved.");
    } catch (e) {
      setSaved(() => next);
      flash(false, e instanceof Error ? e.message : "Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  // Wraps the selected words in the quote box, e.g. [b]…[/b].
  function wrap(tag: string) {
    const el = boxRef.current;
    const v = p.quote;
    const a = el ? el.selectionStart : v.length;
    const b = el ? el.selectionEnd : v.length;
    p.setQuote(`${v.slice(0, a)}[${tag}]${v.slice(a, b)}[/${tag}]${v.slice(b)}`.slice(0, 2000));
    window.setTimeout(() => el?.focus(), 0);
  }

  function togglePick(a: EditAch) {
    setPeek("");
    if (!a.earned) return;
    if (p.picks.includes(a.key)) p.setPicks(p.picks.filter((k) => k !== a.key));
    else if (p.picks.length >= 5) setPeek("You already have 5. Tap one of yours to remove it first.");
    else p.setPicks([...p.picks, a.key]);
  }

  // A picture uploaded in the picker becomes the profile picture straight away.
  async function usePicture(url: string) {
    p.setPic(url);
    setSheet("");
    setBusy(true);
    try {
      await send({ action: "picture", url });
      setSaved((s) => ({ ...s, pic: url }));
      flash(true, "Picture updated.");
    } catch (e) {
      flash(false, e instanceof Error ? e.message : "Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  const slots = [0, 1, 2, 3, 4].map((i) => (p.picks[i] ? byKey.get(p.picks[i]) : undefined));

  return (
    <div ref={ref} className="pe" style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
      <style>{CSS}</style>

      <div className="pe-hero">
        {shownPic ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shownPic} alt="" className="pe-pic" />
        ) : (
          <div className="pe-none">{p.username.slice(0, 1).toUpperCase()}</div>
        )}
        <div className="pe-fade" />
        {p.pic && (
          <button type="button" className="pe-rm" aria-label="Remove picture" onClick={() => p.setPic("")}>
            ✕
          </button>
        )}
        <div className="pe-nm">{p.username}</div>
        <button type="button" className="pe-cam" onClick={() => setSheet("pic")}>
          ▣ Change picture
        </button>
      </div>

      <div className="pe-st">
        <input maxLength={140} placeholder="Status message (empty to clear)" value={p.status} onChange={(e) => p.setStatus(e.target.value)} />
        <select value={p.mins} onChange={(e) => p.setMins(Number(e.target.value))}>
          {DURATIONS.map((x) => (
                  <option key={x.minutes} value={x.minutes}>
              {x.label}
            </option>
          ))}
        </select>
      </div>

      <div className="pe-card">
        <div className="pe-hd">
          <span className="pe-cap">Top 5 achievements</span>
          <span className="pe-hint">{p.picks.length} of 5</span>
        </div>
        <div className="pe-slots">
          {slots.map((a, i) => (
            <button key={i} type="button" className="pe-sl" onClick={() => setSheet("badges")}>
              <span className="pe-num">{i + 1}</span>
              {a ? (
                <AchievementBadge file={a.file} tier={a.tier} size={50} />
              ) : (
                <span className="pe-emp">+</span>
              )}
              <small>{a ? a.name : "Add"}</small>
            </button>
          ))}
        </div>
      </div>

      <div className="pe-card pe-q">
        <div className="pe-hd">
          <span className="pe-cap">Quote</span>
          <span className="pe-tb">
            <button type="button" onClick={() => wrap("b")}>
              <b>B</b>
            </button>
            <button type="button" onClick={() => wrap("i")}>
              <i>I</i>
            </button>
            <button type="button" onClick={() => wrap("u")}>
              <u>U</u>
            </button>
            <button type="button" onClick={() => setSheet("img")}>
              ▣
            </button>
          </span>
        </div>
        <textarea ref={boxRef} maxLength={2000} value={p.quote} onChange={(e) => p.setQuote(e.target.value)} placeholder="Write your quote…" />
        <div className="pe-cnt">{p.quote.length} / 2000</div>
      </div>

      {note && <div className={`pe-note ${note.ok ? "ok" : "no"}`}>{note.text}</div>}

      <button type="button" className="pe-save" disabled={busy || !dirty} onClick={saveAll}>
        {busy ? "Saving…" : dirty ? "Save changes" : "No changes to save"}
      </button>

      {sheet && (
        <div className="pe-back" onClick={() => setSheet("")}>
          <div className="pe-sheet" onClick={(e) => e.stopPropagation()}>
            {sheet === "badges" && (
              <>
                <div className="pe-sh-t">Choose your top 5</div>
                <div className="pe-sh-p">{peek || `Tap to pick or remove (${p.picks.length} of 5). Faded ones are still to earn.`}</div>
                <div className="pe-grid">
                  {p.achievements.map((a) => (
                    <AchTip key={a.key} name={a.name} desc={a.desc} file={a.file} tier={a.tier} earned={a.earned}>
                      <button type="button" className={`pe-gi${p.picks.includes(a.key) ? " pk" : ""}`} style={{ width: "100%" }} onClick={() => togglePick(a)}>
                        <AchievementBadge file={a.file} tier={a.tier} size={46} dim={!a.earned} />
                        <small>{a.name}</small>
                        {p.picks.includes(a.key) && <span className="pe-ck">✓</span>}
                      </button>
                    </AchTip>
                  ))}
                </div>
                <button type="button" className="pe-done" onClick={() => setSheet("")}>
                  Done
                </button>
              </>
            )}
            {sheet === "pic" && (
              <>
                <div className="pe-sh-t">Profile picture</div>
                <ImagePicker
                  paste={false}
                  onInsert={(tag) => {
                    // The picker hands back an [img] tag; the profile only needs the address inside it.
                    const m = tag.match(/https?:\/\/[^\[\s]+\/api\/img\/[A-Za-z0-9_-]+/);
                    if (m) void usePicture(m[0]);
                  }}
                />
                <div className="pe-sh-p">Or paste the web address of a picture hosted elsewhere, then tap Save changes.</div>
                <input className="pe-url" inputMode="url" placeholder="https://… address of your picture" value={p.pic} onChange={(e) => p.setPic(e.target.value)} />
                <button type="button" className="pe-done" onClick={() => setSheet("")}>
                  Done
                </button>
              </>
            )}
            {sheet === "img" && (
              <>
                <div className="pe-sh-t">Add a picture to your quote</div>
                <ImagePicker
                  paste={false}
                  onInsert={(tag) => {
                    p.setQuote(`${p.quote}${p.quote && !p.quote.endsWith("\n") ? "\n" : ""}${tag}\n`.slice(0, 2000));
                    setSheet("");
                  }}
                />
                <div className="pe-sh-p">Pictures show full size under your details on your profile.</div>
                <button type="button" className="pe-done" onClick={() => setSheet("")}>
                  Cancel
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const CSS = `
.pe{position:relative;display:flex;flex-direction:column;gap:8px;box-sizing:border-box;overflow:hidden;font-family:Georgia,"Times New Roman",serif;color:#f1e8d3;transition:opacity .15s ease-out;max-width:520px;margin:0 auto}
.pe-hero{position:relative;flex:0 1 190px;min-height:110px;border:2px solid #b0904a;border-radius:16px;overflow:hidden;background:radial-gradient(ellipse at 50% 30%,#4a3f22,#0e1411);box-shadow:0 0 14px rgba(176,144,74,.2)}
.pe-pic{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center 25%;display:block}
.pe-none{position:absolute;inset:0;display:grid;place-items:center;font-size:84px;color:#d2b783;background:repeating-linear-gradient(0deg,rgba(255,255,255,.03) 0 1px,transparent 1px 36px),radial-gradient(ellipse at 50% 35%,#4a3f22,#0e1411 75%)}
.pe-fade{position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg,rgba(0,0,0,.2),rgba(10,13,11,0) 40%,rgba(10,13,11,.95))}
.pe-nm{position:absolute;left:14px;bottom:10px;font-size:24px;color:#fbf3dc;text-shadow:0 2px 10px #000;max-width:55%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pe-cam{position:absolute;right:10px;bottom:10px;font:700 12px Arial;color:#f3e6bd;background:rgba(10,13,11,.72);border:1px solid #b0904a;border-radius:99px;padding:7px 12px;cursor:pointer}
.pe-rm{position:absolute;right:10px;top:10px;width:30px;height:30px;border-radius:50%;background:rgba(10,13,11,.62);border:1px solid #6b5d3a;color:#d4cab2;font-size:12px;padding:0;cursor:pointer}
.pe-st{display:flex;gap:8px;flex:0 0 auto}
.pe-st input,.pe-st select,.pe-url{box-sizing:border-box;border:1px solid #6b5d3a;border-radius:10px;background:#1a1f1c;color:#f1e8d3;padding:8px 10px;font:16px Arial}
.pe-st input{flex:1;min-width:0}.pe-st select{flex:0 0 118px;width:118px;font-size:13px}
.pe-card{border:1px solid #a08340;border-radius:14px;background:radial-gradient(ellipse at 0 0,#2a3a2c,#141c17);padding:9px 10px;flex:0 0 auto}
.pe-hd{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px}
.pe-cap{font:700 10.5px Arial;letter-spacing:1.6px;text-transform:uppercase;color:#e4c482}
.pe-hint{font:11px Arial;color:#8f8873}
.pe-slots{display:flex;justify-content:space-between}
.pe-sl{position:relative;width:58px;display:grid;justify-items:center;gap:3px;background:transparent;border:0;padding:0;color:#d4cab2;cursor:pointer;-webkit-tap-highlight-color:transparent}
.pe-sl small{font:9.5px Arial;line-height:1.1;text-align:center;overflow-wrap:anywhere}
.pe-num{position:absolute;top:-4px;left:2px;z-index:2;width:17px;height:17px;border-radius:50%;background:#0d110f;border:1px solid #a08340;color:#e4c482;font:700 10px Arial;display:grid;place-items:center}
.pe-emp{width:50px;height:50px;border-radius:50%;border:1.5px dashed #6b5d3a;color:#8f8873;display:grid;place-items:center;font-size:22px;box-sizing:border-box}
.pe-q{flex:1;min-height:90px;display:flex;flex-direction:column}
.pe-tb{display:flex;gap:6px}
.pe-tb button{font:700 12px Arial;border:1px solid #6b5d3a;border-radius:8px;padding:4px 10px;color:#d4cab2;background:#17201c;cursor:pointer}
.pe-q textarea{flex:1;min-height:0;width:100%;box-sizing:border-box;resize:none;border:1px solid #6b5d3a;border-radius:10px;background:#1a1f1c;color:#eadfc3;padding:9px 10px;font:italic 16px/1.4 Georgia,serif}
.pe-cnt{font:11px Arial;color:#8f8873;text-align:right;margin-top:4px}
.pe-note{flex:0 0 auto;text-align:center;font:12.5px Arial}.pe-note.ok{color:#9fd6a8}.pe-note.no{color:#f0988a}
.pe-save{flex:0 0 auto;padding:12px;border-radius:14px;border:1.5px solid #a08340;background:linear-gradient(180deg,#2c4034,#1a2a21);color:#f3e6bd;font:700 14px Arial;letter-spacing:1px;cursor:pointer}
.pe-save:disabled{opacity:.5}
.pe-back{position:fixed;inset:0;z-index:9000;background:rgba(3,5,4,.82);display:flex;align-items:flex-end;justify-content:center}
.pe-sheet{width:100%;max-width:460px;max-height:78%;box-sizing:border-box;overflow-y:auto;-webkit-overflow-scrolling:touch;border:2px solid #a08340;border-bottom:0;border-radius:20px 20px 0 0;background:#121a15;padding:14px 12px calc(16px + env(safe-area-inset-bottom));display:grid;gap:8px;align-content:start}
.pe-sh-t{text-align:center;font-size:16px;letter-spacing:2px;text-transform:uppercase;color:#f3e6bd}
.pe-sh-p{text-align:center;font:12px Arial;color:#a9a08a}
.pe-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:8px 4px}
.pe-gi{position:relative;display:grid;justify-items:center;gap:2px;background:transparent;border:0;padding:2px 0;color:#d4cab2;cursor:pointer;-webkit-tap-highlight-color:transparent;border-radius:10px}
.pe-gi small{font:9px Arial;line-height:1.1;text-align:center;overflow-wrap:anywhere}
.pe-gi.pk{background:#2c4034;box-shadow:0 0 0 1px #e4c482}
.pe-ck{position:absolute;top:0;right:4px;width:16px;height:16px;border-radius:50%;background:#e4c482;color:#1a1a12;font:700 10px Arial;display:grid;place-items:center}
.pe-done{padding:11px 0;border-radius:12px;border:1px solid #a08340;background:linear-gradient(180deg,#2c4034,#1a2a21);color:#f3e6bd;font:700 14px Arial;cursor:pointer}
.pe-url{width:100%}
`;
