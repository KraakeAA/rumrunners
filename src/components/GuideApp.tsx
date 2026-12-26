"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode, type TouchEvent } from "react";
import { useAppFit } from "@/lib/useAppFit";

// App only. The Guide as an app screen: a searchable list of chapters, and a reader for one chapter at a time with
// Previous / Next buttons and a swipe left or right. The chapters themselves live in Guide.tsx and are passed in.

type Block = { p: string } | { list: string[] } | { rows: [string, string][] } | { tip: string };
type Chapter = { id: string; title: string; blocks: Block[] };

const CSS = `
.ga{display:flex;flex-direction:column;gap:8px;box-sizing:border-box;font-family:Georgia,'Times New Roman',serif;color:#e8e0d4;min-height:0}
.ga *{box-sizing:border-box}
.ga-hd{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:6px 12px 7px;border:1.5px solid #a08340;border-radius:14px;background:linear-gradient(180deg,#34291a,#14110a);box-shadow:0 0 12px rgba(176,144,74,.25);flex:0 0 auto;min-height:44px}
.ga-hd:after{content:"";position:absolute;left:16px;right:16px;bottom:0;height:1px;background:linear-gradient(90deg,transparent,#d9b95f 20%,#f3e0a0 50%,#d9b95f 80%,transparent)}
.ga-hd .t{font-size:16px;letter-spacing:5px;color:#f3e6bd;text-transform:uppercase;text-shadow:0 1px 3px #000;line-height:1.1}
.ga-hd .s{font-size:10px;letter-spacing:1px;color:#b0904a;margin-top:2px}
.ga-hd .b{position:absolute;left:12px;top:50%;transform:translateY(-50%);background:none;border:0;padding:4px 2px;font-size:14px;color:#e4c482;cursor:pointer;font-family:inherit}
.ga-search{flex:0 0 auto;display:flex;align-items:center;gap:9px;padding:0 14px;height:40px;border:1px solid #6b5a30;border-radius:999px;background:#0b110d;color:#8f8873}
.ga-search input{flex:1;min-width:0;background:none;border:0;outline:0;color:#f1e8d3;font:14px Georgia,serif}
.ga-search input::placeholder{color:#8f8873}
.ga-search button{background:none;border:0;color:#b0904a;font-size:18px;line-height:1;padding:0 2px;cursor:pointer}
.ga-acts{flex:0 0 auto;display:flex;gap:8px}
.ga-act{flex:1;display:flex;align-items:center;justify-content:center;gap:7px;padding:9px 6px;border-radius:14px;border:1px solid #8a7038;background:linear-gradient(180deg,#2a2414,#17140b);color:#e4c482;font:12.5px Georgia,serif;letter-spacing:.3px;cursor:pointer}
.ga-list{flex:1 1 0;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:6px}
.ga-row{flex:0 0 auto;display:flex;align-items:center;gap:12px;width:100%;text-align:left;padding:10px 12px;border:1px solid #2c3a31;border-radius:14px;background:linear-gradient(180deg,#16211b,#0f1813);color:#f7efdb;font:14px Georgia,serif;line-height:1.25;cursor:pointer}
.ga-row .no{flex:0 0 auto;width:28px;height:28px;border-radius:8px;border:1px solid #6b5a30;background:rgba(176,144,74,.12);color:#e4c482;font:700 12px/26px Arial,sans-serif;text-align:center}
.ga-row .tt{flex:1;min-width:0}
.ga-row svg{flex:0 0 auto;color:#8a7038}
.ga-none{padding:28px 10px;text-align:center;font-size:13px;color:#b7ad93}
.ga-prog{flex:0 0 auto;height:3px;border-radius:2px;background:#26302a;overflow:hidden}
.ga-prog i{display:block;height:100%;background:linear-gradient(90deg,#a8822f,#ffe39a);border-radius:2px;transition:width .25s}
.ga-read{flex:1 1 0;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;border:1px solid #2c3a31;border-radius:18px;background:linear-gradient(180deg,#17231c,#0f1813);padding:16px 15px 10px;font-size:14px;line-height:1.6;color:#d9d0b8}
.ga-read h2{margin:0 0 12px;font-weight:400;font-size:21px;line-height:1.2;color:#ffe08a;text-shadow:0 0 12px rgba(228,192,77,.2)}
.ga-read p{margin:0 0 11px}
.ga-read ul{margin:0 0 11px;padding-left:19px}
.ga-read li{margin:0 0 6px}
.ga-rows{margin:0 0 11px;border:1px solid #2c3a31;border-radius:12px;background:#0d1511;overflow:hidden}
.ga-rows div{padding:8px 11px;border-top:1px solid #1f2b24;font-size:13px;line-height:1.45}
.ga-rows div:first-child{border-top:0}
.ga-rows b{font-weight:700;color:#f0dfa8}
.ga-rows span{color:#b7ad93}
.ga-tip{margin:0 0 11px;padding:9px 11px;border-left:3px solid #e4c04d;border-radius:0 10px 10px 0;background:#232b21;font-size:13px;line-height:1.5}
.ga-tip b{color:#e4c04d}
.ga-nav{flex:0 0 auto;display:flex;gap:8px;align-items:center}
.ga-nav button{flex:1;min-width:0;padding:11px 8px;border-radius:14px;border:1.5px solid #6b5a30;background:#0f1813;color:#d9cfae;font:13px Georgia,serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer}
.ga-nav button.g{border-color:#f3d37a;background:linear-gradient(180deg,#e0bd62,#9a7b34);color:#1a1405;font-weight:700}
.ga-nav button:disabled{opacity:.35;cursor:default}
.ga-nav .c{flex:0 0 auto;width:52px;text-align:center;font-size:12px;color:#8f8873}
`;

const Chevron = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6 3l5 5-5 5" />
  </svg>
);

function BlockView({ b }: { b: Block }): ReactNode {
  if ("p" in b) return <p>{b.p}</p>;
  if ("list" in b) {
    return (
      <ul>
        {b.list.map((t, i) => (
          <li key={i}>{t}</li>
        ))}
      </ul>
    );
  }
  if ("rows" in b) {
    return (
      <div className="ga-rows">
        {b.rows.map(([k, v], i) => (
          <div key={i}>
            <b>{k}</b>
            <span> — {v}</span>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="ga-tip">
      <b>Tip: </b>
      {b.tip}
    </div>
  );
}

// All the words in a chapter, for the search box.
function textOf(c: Chapter): string {
  const parts: string[] = [c.title];
  for (const b of c.blocks) {
    if ("p" in b) parts.push(b.p);
    else if ("list" in b) parts.push(...b.list);
    else if ("rows" in b) b.rows.forEach(([k, v]) => parts.push(k, v));
    else parts.push(b.tip);
  }
  return parts.join(" ").toLowerCase();
}

export default function GuideApp({ chapters, onBack }: { chapters: Chapter[]; onBack?: () => void }) {
  const { ref, h } = useAppFit();
  const [open, setOpen] = useState<number | null>(null);
  const [q, setQ] = useState("");
  const readRef = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const texts = useMemo(() => chapters.map(textOf), [chapters]);

  // Each new chapter starts at the top.
  useEffect(() => {
    if (open !== null) readRef.current?.scrollTo({ top: 0 });
  }, [open]);

  const go = (i: number) => {
    if (i >= 0 && i < chapters.length) setOpen(i);
  };
  const swipe = {
    onTouchStart: (e: TouchEvent) => {
      const t = e.touches[0];
      touch.current = { x: t.clientX, y: t.clientY };
    },
    onTouchEnd: (e: TouchEvent) => {
      const from = touch.current;
      touch.current = null;
      if (!from || open === null) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - from.x;
      const dy = t.clientY - from.y;
      if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      go(open + (dx < 0 ? 1 : -1));
    }
  };

  const Header = ({ sub, back, backLabel }: { sub: string; back?: () => void; backLabel: string }) => (
    <div className="ga-hd">
      {back && (
        <button type="button" className="b" onClick={back}>
          ‹ {backLabel}
        </button>
      )}
      <span className="t">Guide</span>
      <span className="s">{sub}</span>
    </div>
  );

  // ---------- Reading one chapter ----------
  if (open !== null) {
    const c = chapters[open];
    return (
      <div className="ga" ref={ref} style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
        <style>{CSS}</style>
        <Header sub={`Chapter ${open + 1} of ${chapters.length}`} back={() => setOpen(null)} backLabel="Chapters" />
        <div className="ga-prog">
          <i style={{ width: `${((open + 1) / chapters.length) * 100}%` }} />
        </div>
        <div className="ga-read" ref={readRef} {...swipe}>
          <h2>{c.title}</h2>
          {c.blocks.map((b, i) => (
            <BlockView key={i} b={b} />
          ))}
        </div>
        <div className="ga-nav">
          <button type="button" disabled={open === 0} onClick={() => go(open - 1)}>
            ‹ {open > 0 ? chapters[open - 1].title : "Previous"}
          </button>
          <span className="c">
            {open + 1} / {chapters.length}
          </span>
          <button type="button" className="g" disabled={open === chapters.length - 1} onClick={() => go(open + 1)}>
            {open < chapters.length - 1 ? chapters[open + 1].title : "Next"} ›
          </button>
        </div>
      </div>
    );
  }

  // ---------- The chapter list ----------
  const term = q.trim().toLowerCase();
  const shown = chapters.map((c, i) => ({ c, i })).filter(({ i }) => !term || texts[i].includes(term));
  return (
    <div className="ga" ref={ref} style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
      <style>{CSS}</style>
      <Header sub={`${chapters.length} chapters`} back={onBack} backLabel="Home" />
      <label className="ga-search">
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <circle cx="7" cy="7" r="5" />
          <path d="M11 11l3.5 3.5" />
        </svg>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the guide" enterKeyHint="search" />
        {q && (
          <button type="button" aria-label="Clear" onClick={() => setQ("")}>
            ×
          </button>
        )}
      </label>
      {!term && (
        <div className="ga-acts">
          <button type="button" className="ga-act" onClick={() => window.dispatchEvent(new Event("rr:opening"))}>
            <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
              <path d="M2 1l9 5-9 5z" />
            </svg>
            Opening scene
          </button>
          <button type="button" className="ga-act" onClick={() => window.dispatchEvent(new Event("rr:trailer"))}>
            <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
              <path d="M2 1l9 5-9 5z" />
            </svg>
            Racket Pass trailer
          </button>
        </div>
      )}
      <div className="ga-list">
        {shown.length === 0 ? (
          <div className="ga-none">Nothing in the guide matches that.</div>
        ) : (
          shown.map(({ c, i }) => (
            <button key={c.id} type="button" className="ga-row" onClick={() => setOpen(i)}>
              <span className="no">{i + 1}</span>
              <span className="tt">{c.title}</span>
              <Chevron />
            </button>
          ))
        )}
      </div>
    </div>
  );
}
