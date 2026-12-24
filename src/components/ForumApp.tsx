"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import ImagePicker from "@/components/ImagePicker";
import { GIFT_SUPPLIES, type GiftKind } from "@/lib/forumgift";
import { RULES_ID } from "@/lib/forumrules";
import { useAppFit } from "@/lib/useAppFit";
import {
  CLASSIFIED_CATEGORIES,
  GiftCard,
  RULES_TOPIC,
  SMILEYS,
  Smiley,
  renderBody,
  splitTag,
  stamp,
  type ForumCategory,
  type ForumTopic
} from "@/components/ForumBoard";

// App only. The forums: a hub of picture cards, a board with its topics, and a topic as a chat of posts with a reply bar.
// It uses the same /api/forum routes as the website boards, so topics, replies, gifts, pins, locks and reports all work the same.

const CSS = `
.fa.emb{flex:1;min-height:0;max-width:none;margin:0;width:100%}
.fa{position:relative;display:flex;flex-direction:column;gap:8px;box-sizing:border-box;overflow:hidden;font-family:Georgia,"Times New Roman",serif;color:#f1e8d3;transition:opacity .15s ease-out;max-width:520px;margin:0 auto}
.fa button,.fa textarea,.fa input,.fa select{font-family:inherit;-webkit-tap-highlight-color:transparent}
.fa-hd{position:relative;display:flex;align-items:center;justify-content:center;padding:7px 12px 8px;border:1.5px solid #a08340;border-radius:14px;background:linear-gradient(180deg,#34291a,#14110a);box-shadow:0 0 12px rgba(176,144,74,.25);flex:0 0 auto;min-height:34px;box-sizing:border-box}
.fa-hd:after{content:"";position:absolute;left:16px;right:16px;bottom:0;height:1px;background:linear-gradient(90deg,transparent,#d9b95f 20%,#f3e0a0 50%,#d9b95f 80%,transparent)}
.fa-hd .t{font-size:16px;letter-spacing:5px;color:#f3e6bd;text-transform:uppercase;text-shadow:0 1px 3px #000;max-width:60%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fa-hd .b{position:absolute;left:12px;top:50%;transform:translateY(-50%);background:none;border:0;padding:4px 2px;font-size:14px;color:#e4c482;cursor:pointer}
.fa-hd .c{position:absolute;right:10px;top:50%;transform:translateY(-50%);width:24px;height:24px;border-radius:50%;border:1px solid #8a7038;background:none;color:#e4c482;font-size:12px;cursor:pointer;display:grid;place-items:center;padding:0}
.fa-strip{flex:0 0 auto;display:flex;align-items:center;gap:10px;padding:8px 12px;border-radius:15px;background:linear-gradient(90deg,#1d2418,#0f1511);border:1px solid #2c2a1d;font-size:12px;color:#b7ad93;line-height:1.3}
.fa-strip b{color:#f6e3a1;font-weight:400;font-size:13px}
.fa-strip i{font-style:normal;font-size:18px}
.fa-list{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:7px}
.fa-card{position:relative;flex:1 0 74px;min-height:74px;border-radius:18px;overflow:hidden;border:1px solid #3a3320;background-color:#0b120e;background-size:cover;background-position:center;box-shadow:0 4px 12px rgba(0,0,0,.5);cursor:pointer;padding:0;text-align:left;color:inherit;display:block;width:100%}
.fa-card:before{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(7,10,8,.96) 0,rgba(7,10,8,.82) 45%,rgba(7,10,8,.35) 100%)}
.fa-card:active{transform:scale(.985)}
.fa-ci{position:relative;height:100%;display:flex;align-items:center;gap:11px;padding:0 11px}
.fa-ib{width:48px;height:48px;border-radius:14px;flex:0 0 auto;display:grid;place-items:center;font-size:22px;background:linear-gradient(180deg,#e8c868,#9a7a30);box-shadow:0 3px 0 #3d2f10,inset 0 1px 0 rgba(255,255,255,.5)}
.fa-cm{flex:1;min-width:0}
.fa-cn{font-size:17px;color:#f7efdb;text-shadow:0 1px 4px #000}
.fa-cs{font-size:11px;color:#c9bfa6;margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fa-cl{margin-top:5px;display:flex;align-items:center;gap:6px;font-size:10.5px;color:#a9a08a;white-space:nowrap;overflow:hidden}
.fa-cl i{width:16px;height:16px;border-radius:50%;background:#5b665f;color:#fff;font:700 9px/16px Arial;text-align:center;font-style:normal;flex:0 0 auto}
.fa-cl span{overflow:hidden;text-overflow:ellipsis}
.fa-cnt{flex:0 0 auto;text-align:center;padding:5px 10px;border-radius:12px;background:rgba(0,0,0,.55);border:1px solid #6b5a36}
.fa-cnt b{display:block;font-weight:400;font-size:16px;color:#f6e3a1;line-height:1.1}
.fa-cnt small{font:7.5px Arial;letter-spacing:1.2px;color:#b8944a;text-transform:uppercase}
.fa-new{font:700 9px Arial;letter-spacing:1px;color:#1a1405;background:linear-gradient(180deg,#f1d36e,#c99a2e);border-radius:99px;padding:2px 8px;margin-left:6px;vertical-align:3px;box-shadow:0 0 8px rgba(241,211,110,.6)}
.fa-info{font-size:10.5px;color:#7d7663;text-align:center;line-height:1.35;flex:0 0 auto}
.fa-row{display:flex;gap:10px;align-items:center;padding:7px 10px;border-radius:15px;border:1px solid #2c2a1d;background:linear-gradient(180deg,#16231c,#0d1511);flex:1 0 46px;min-height:46px;cursor:pointer;text-align:left;color:inherit;width:100%;box-sizing:border-box}
.fa-row.pin{border-color:#8a7038;background:linear-gradient(180deg,#2a2413,#15120a)}
.fa-row:active{transform:scale(.99)}
.fa-av{width:34px;height:34px;border-radius:50%;flex:0 0 auto;display:grid;place-items:center;font-size:14px;background:linear-gradient(180deg,#5b665f,#2c352f);color:#e8e2d0;border:1.5px solid #3d4a41}
.fa-av.st{background:linear-gradient(180deg,#e8c868,#9a7a30);color:#1a1405;border-color:#e4c482}
.fa-rm{flex:1;min-width:0}
.fa-rt{font-size:13.5px;color:#f7efdb;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fa-rb{font-size:10.5px;color:#8f8873;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fa-rb u{text-decoration:none;color:#b0904a}
.fa-tag{font:700 8.5px Arial;letter-spacing:1px;padding:1.5px 6px;border-radius:99px;text-transform:uppercase;background:rgba(228,192,77,.16);color:#e4c04d;border:1px solid #8a7038;margin-right:5px;vertical-align:1px}
.fa-tag.l{background:rgba(180,80,70,.15);color:#e89a90;border-color:#8a3a32}
.fa-bub{flex:0 0 auto;min-width:38px;height:28px;padding:0 8px;border-radius:14px 14px 14px 4px;background:#0a0f0c;border:1px solid #3d4a41;color:#f6e3a1;font-size:13px;display:flex;align-items:center;justify-content:center;gap:4px}
.fa-bub.hot{border-color:#b0742e;color:#f3c05a}
.fa-bub i{font-size:10px;color:#b0904a;font-style:normal}
.fa-foot{flex:0 0 auto;padding:2px 0 6px;display:flex;align-items:center;gap:8px}
.fa-pg{width:42px;height:42px;border-radius:50%;border:1px solid #3a372f;background:#101310;color:#8f8873;font-size:18px;cursor:pointer;flex:0 0 auto;padding:0}
.fa-pg.on{border:1.5px solid #b0904a;background:linear-gradient(180deg,#2b2614,#171409);color:#f3e6bd}
.fa-pg:disabled{opacity:.4;cursor:default}
.fa-go{flex:1;padding:11px;border-radius:15px;border:1.5px solid #e4c482;background:linear-gradient(180deg,#d8b45a 0,#b0904a 48%,#8a6e30 52%,#6f5624 100%);color:#1a1405;font:700 13px Georgia,serif;letter-spacing:3px;text-transform:uppercase;box-shadow:0 4px 0 #3d2f10,inset 0 1px 0 rgba(255,255,255,.45);cursor:pointer}
.fa-go:active:not(:disabled){transform:translateY(3px);box-shadow:0 1px 0 #3d2f10}
.fa-go:disabled{background:linear-gradient(180deg,#2a281c,#1a1810);border-color:#4d4426;color:#8f8873;box-shadow:0 4px 0 #0c0b08;cursor:default}
.fa-go.o{background:linear-gradient(180deg,#2b2614,#171409);border-color:#b0904a;color:#f3e6bd;box-shadow:none}
.fa-pn{text-align:center;font-size:10.5px;color:#7d7663;flex:0 0 auto;margin-top:-4px;padding-bottom:4px}
.fa-tb{flex:0 0 auto;padding:9px 12px;border-radius:15px;border:1px solid #a08340;background:linear-gradient(180deg,#2a2413,#14110a)}
.fa-tb .k{font:700 8.5px Arial;letter-spacing:2px;color:#e4c04d;text-transform:uppercase}
.fa-tb .tt{font-size:16px;color:#f7efdb;margin-top:2px;line-height:1.2;overflow-wrap:anywhere}
.fa-tb .ms{font-size:10.5px;color:#9c927a;margin-top:3px}
.fa-msg{display:flex;gap:8px;align-items:flex-start;flex:0 0 auto}
.fa-msg .fa-av{width:32px;height:32px}
.fa-c{flex:1;min-width:0;padding:7px 10px 8px;border-radius:4px 16px 16px 16px;background:linear-gradient(180deg,#16231c,#0d1511);border:1px solid #2c2a1d}
.fa-c.st{border-color:#8a7038;background:linear-gradient(180deg,#1f2616,#0f1511)}
.fa-ph{display:flex;align-items:center;gap:6px;font-size:12.5px;color:#f6e3a1;margin-bottom:3px}
.fa-ph a{color:#f6e3a1;text-decoration:none}
.fa-ph small{font-size:10px;color:#8f8873}
.fa-ph .x{margin-left:auto;display:flex;gap:2px}
.fa-ph .x button{background:none;border:0;color:#7d7663;font-size:12px;padding:3px 5px;cursor:pointer}
.fa-body{font-size:12.5px;line-height:1.4;color:#d9d0b8;white-space:pre-wrap;word-break:break-word}
.fa-cmp{flex:0 0 auto;display:flex;gap:8px;align-items:flex-end;padding:0 0 6px}
.fa-in{flex:1;display:flex;align-items:center;gap:6px;padding:4px 6px 4px 14px;border-radius:22px;border:1px solid #3d4a41;background:#0a0f0c;min-width:0}
.fa-in textarea{flex:1;min-width:0;background:none;border:0;outline:0;color:#f1e8d3;font-size:16px;resize:none;max-height:72px;padding:6px 0;line-height:1.25}
.fa-in button{background:none;border:0;color:#b0904a;font-size:18px;padding:4px;cursor:pointer}
.fa-sd{width:44px;height:44px;border-radius:50%;flex:0 0 auto;display:grid;place-items:center;font-size:17px;color:#1a1405;background:linear-gradient(180deg,#e8c868,#9a7a30);border:1.5px solid #f3e0a0;box-shadow:0 3px 0 #3d2f10;cursor:pointer;padding:0}
.fa-sd:disabled{opacity:.45;cursor:default}
.fa-tray{flex:0 0 auto;padding:7px;border-radius:14px;border:1px solid #2c2a1d;background:#0e1713}
.fa-sm{display:flex;flex-wrap:wrap;justify-content:center;gap:5px}
.fa-sm button{background:none;border:0;padding:2px;cursor:pointer}
.fa-lockd{flex:0 0 auto;text-align:center;font-size:12px;color:#b7ad93;padding:12px;border-radius:15px;border:1px dashed #3d4a41;background:#0a0f0c;margin-bottom:6px}
.fa-f{display:flex;flex-direction:column;gap:6px;flex:0 0 auto}
.fa-lab{font:9.5px Arial;letter-spacing:2px;color:#a9a08a;text-transform:uppercase;margin:3px 4px 0}
.fa-fld{padding:10px 13px;border-radius:13px;border:1px solid #a08340;background:#0a0f0c;color:#f1e8d3;font-size:16px;width:100%;box-sizing:border-box;outline:0}
.fa-fld.ta{min-height:130px;resize:none;line-height:1.35}
.fa-gift{padding:9px 12px;border-radius:13px;border:1px solid #6b5d3a;background:#0e1713;font-size:12.5px;color:#d4cab2}
.fa-gift label{display:flex;align-items:center;gap:8px;color:#f2cf5a}
.fa-sheet{position:absolute;right:6px;top:46px;z-index:30;min-width:170px;padding:6px;border-radius:14px;border:1px solid #a08340;background:#14110a;box-shadow:0 6px 20px rgba(0,0,0,.7)}
.fa-sheet button{display:block;width:100%;text-align:left;padding:10px 12px;border:0;background:none;color:#f3e6bd;font-size:14px;cursor:pointer;border-radius:9px}
.fa-sheet button:active{background:#2a2413}
.fa-sheet button.d{color:#f09a8c}
.fa-empty{padding:26px 14px;text-align:center;font-size:13px;color:#9a917b;line-height:1.45}
.fa-toast{position:absolute;left:50%;top:34%;transform:translate(-50%,-50%);z-index:40;max-width:86%;padding:8px 16px;border-radius:14px;text-align:center;font:13px/1.35 Arial,Helvetica,sans-serif;color:#fff;box-shadow:0 4px 18px rgba(0,0,0,.65);pointer-events:none}
.fh-s{flex:0 0 auto;display:flex;align-items:center;gap:9px;border:1px solid rgba(255,255,255,.14);border-radius:13px;background:rgba(0,0,0,.35);padding:0 13px}
.fh-s input{flex:1;min-width:0;background:none;border:0;outline:0;color:#f1e8d3;font-size:16px;padding:11px 0}
.fh-s i{font-style:normal;color:#8f8873;font-size:14px}
.fh-s button{background:none;border:0;color:#8f8873;font-size:15px;padding:4px;cursor:pointer}
.fh-l{flex:0 0 auto;font:10px Arial;letter-spacing:1.8px;color:#8a8f80;text-transform:uppercase;padding:0 6px;margin-bottom:-3px}
.fh-g{flex:0 0 auto;border:1px solid rgba(176,144,74,.28);border-radius:16px;background:linear-gradient(180deg,rgba(255,255,255,.035),rgba(255,255,255,.015));overflow:hidden}
.fh-r{display:flex;align-items:center;gap:12px;padding:10px 14px;border:0;border-top:1px solid rgba(255,255,255,.06);background:none;width:100%;box-sizing:border-box;color:inherit;text-align:left;cursor:pointer;font-family:inherit}
.fh-r:first-child{border-top:0}
.fh-r:active{background:rgba(176,144,74,.08)}
.fh-r.pin{background:rgba(176,144,74,.07)}
.fh-ic{width:38px;height:38px;border-radius:11px;display:grid;place-items:center;font-size:18px;background:rgba(176,144,74,.1);flex:0 0 auto}
.fh-m{flex:1;min-width:0}
.fh-n{font-size:14.5px;color:#f1e8d3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fh-sub{font:11.5px Arial;color:#80866f;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fh-dot{width:8px;height:8px;border-radius:50%;background:#e0b94a;box-shadow:0 0 6px #e0b94a;flex:0 0 auto}
.fh-c{flex:0 0 auto;font:11px Arial;color:#80866f;text-align:right;min-width:34px}
.fh-c b{display:block;font-size:14px;color:#cfc6ab;font-weight:600}
.fh-bd{font:700 9.5px Arial;letter-spacing:1px;padding:3px 8px;border-radius:99px;border:1px solid;flex:0 0 auto}
.fh-bd.live{color:#e0786b;border-color:#7a2a24;background:rgba(224,88,76,.1)}
.fh-bd.ok{color:#6fcf8a;border-color:#3f7a55}
.fh-pills{flex:0 0 auto;display:flex;gap:6px}
.fh-pills button{padding:6px 14px;border-radius:99px;border:1px solid rgba(255,255,255,.12);background:none;font:12.5px Arial;color:#8f8873;cursor:pointer}
.fh-pills button.on{color:#f3e6bd;border-color:#b0904a;background:rgba(176,144,74,.14)}
.fh-fab{position:absolute;right:6px;bottom:8px;z-index:20;width:54px;height:54px;border-radius:50%;border:0;background:linear-gradient(180deg,#d8b45a,#a98a3e);color:#1a1405;font-size:28px;line-height:1;display:grid;place-items:center;box-shadow:0 6px 16px rgba(0,0,0,.6);cursor:pointer;padding:0}
.fh-fab:active{transform:scale(.94)}
`;
function ago(value: string): string {
  const s = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d === 1) return "yesterday";
  if (d < 30) return `${d}d ago`;
  return new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

const seenKey = (c: string) => `rr-forum-seen-${c}`;

// ---------------------------------------------------------------------------------------------
// The hub: one picture card for each forum.

const HUB: { key: ForumCategory; name: string; note: string; icon: string; img: string; fallback: string }[] = [
  { key: "OFFICIAL", name: "Game", note: "News, updates and game talk", icon: "📣", img: "forum-game", fallback: "cities" },
  { key: "CLASSIFIEDS", name: "Classifieds", note: "Buy, sell and trade", icon: "⚖️", img: "forum-classifieds", fallback: "marketplace" },
  { key: "OFF_TOPIC", name: "Off Topic", note: "The public house", icon: "🍺", img: "forum-offtopic", fallback: "speakeasy" },
  { key: "CREW", name: "Crew Forum", note: "Your crew only", icon: "🕵️", img: "forum-crew", fallback: "crew" },
  { key: "SUGGESTIONS", name: "Suggestion Box", note: "What should we build next?", icon: "💡", img: "forum-suggestions", fallback: "assignments" }
];
const PAGE_OF: Record<string, string> = { OFFICIAL: "Game", CLASSIFIEDS: "Classifieds", OFF_TOPIC: "Off Topic", CREW: "Crew Forum", SUGGESTIONS: "Suggestion Box" };

type Summary = { count: number; fresh: number; who: string; title: string; locked: boolean };
type HubTopic = ForumTopic & { _cat: ForumCategory; _fresh: boolean };

// A board's topics, or a topic to open, can be handed from the hub to a board page through the session.
export const OPEN_KEY = "rr-forum-open";

export function ForumHubApp({ onGo, onBack }: { onGo: (page: string) => void; onBack: () => void }) {
  const { ref, h } = useAppFit();
  const [sums, setSums] = useState<Record<string, Summary> | null>(null);
  const [all, setAll] = useState<HubTopic[]>([]);
  const [games, setGames] = useState<{ live: number; open: number }>({ live: 0, open: 0 });
  const [q, setQ] = useState("");
  const [pick, setPick] = useState(false);

  useEffect(() => {
    let live = true;
    (async () => {
      const out: Record<string, Summary> = {};
      const topicsAll: HubTopic[] = [];
      await Promise.all(
        HUB.map(async (f) => {
          try {
            const r = await fetch(`/api/forum?category=${f.key}`, { cache: "no-store" });
            if (r.status === 403) {
              out[f.key] = { count: 0, fresh: 0, who: "", title: "", locked: true };
              return;
            }
            const d = await r.json().catch(() => ({}));
            const topics: ForumTopic[] = r.ok ? d.topics ?? [] : [];
            let seen = 0;
            try {
              seen = Number(localStorage.getItem(seenKey(f.key)) || 0);
            } catch {}
            let latest: ForumTopic | null = null;
            for (const t of topics) {
              if (!latest || t.updatedAt > latest.updatedAt) latest = t;
              topicsAll.push({ ...t, _cat: f.key, _fresh: !!seen && new Date(t.updatedAt).getTime() > seen });
            }
            out[f.key] = {
              count: topics.length,
              fresh: seen ? topics.filter((t) => new Date(t.updatedAt).getTime() > seen).length : 0,
              who: latest ? latest.posts?.[0]?.author.username ?? latest.author.username : "",
              title: latest ? splitTag(latest.title).text : "",
              locked: false
            };
          } catch {
            out[f.key] = { count: 0, fresh: 0, who: "", title: "", locked: false };
          }
        })
      );
      topicsAll.sort((x, y) => (x.updatedAt < y.updatedAt ? 1 : -1));
      if (live) {
        setSums(out);
        setAll(topicsAll);
      }
    })();
    // The Game Room: how many Russian roulette games are on or open.
    fetch("/api/russianroulette", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!live || !d?.games) return;
        const g = d.games as { status: string }[];
        setGames({ live: g.filter((x) => x.status === "live").length, open: g.filter((x) => x.status === "lobby").length });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const hand = (value: { cat: ForumCategory; id?: string; compose?: boolean }) => {
    try {
      sessionStorage.setItem(OPEN_KEY, JSON.stringify(value));
    } catch {}
    onGo(PAGE_OF[value.cat]);
  };

  const term = q.trim().toLowerCase();
  const found = term.length >= 2 ? all.filter((t) => splitTag(t.title).text.toLowerCase().includes(term)).slice(0, 40) : [];
  const recent = all.slice(0, 3);
  const nameOf = (c: string) => HUB.find((x) => x.key === c)?.name ?? "";
  const fresh = sums ? Object.values(sums).reduce((n, s) => n + s.fresh, 0) : 0;

  const topicRow = (t: HubTopic) => {
    const sp = splitTag(t.title);
    return (
      <button key={t.id} type="button" className="fh-r" onClick={() => hand({ cat: t._cat, id: t.id })}>
        <div className="fa-av">{t.author.username.slice(0, 1).toUpperCase()}</div>
        <div className="fh-m">
          <div className="fh-n">{sp.text}</div>
          <div className="fh-sub">
            {nameOf(t._cat)} · {t.author.username} · {ago(t.updatedAt)}
          </div>
        </div>
        {t._fresh ? <span className="fh-dot" /> : null}
        <div className="fh-c">
          <b>{t._count.posts}</b>replies
        </div>
      </button>
    );
  };

  return (
    <div ref={ref} className="fa" style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
      <style>{CSS}</style>
      <div className="fa-hd">
        <button type="button" className="b" onClick={onBack}>
          ‹ Home
        </button>
        <span className="t">Forums</span>
        <button type="button" className="c" aria-label="Start a new topic" onClick={() => setPick((v) => !v)}>
          ✎
        </button>
      </div>

      {pick && (
        <div className="fa-sheet">
          {HUB.filter((f) => !sums?.[f.key]?.locked).map((f) => (
            <button key={f.key} type="button" onClick={() => hand({ cat: f.key, compose: true })}>
              New topic in {f.name}
            </button>
          ))}
        </div>
      )}

      <div className="fh-s">
        <i>🔍</i>
        <input placeholder="Search every board" value={q} onChange={(e) => setQ(e.target.value)} />
        {q ? (
          <button type="button" aria-label="Clear search" onClick={() => setQ("")}>
            ✕
          </button>
        ) : null}
      </div>

      <div className="fa-list">
        {term.length >= 2 ? (
          found.length ? (
            <>
              <div className="fh-l">
                {found.length} {found.length === 1 ? "topic" : "topics"} found
              </div>
              <div className="fh-g">{found.map(topicRow)}</div>
            </>
          ) : (
            <div className="fa-empty">{sums ? "Nothing matches that search." : "Loading…"}</div>
          )
        ) : (
          <>
            {recent.length > 0 && (
              <>
                <div className="fh-l">Jump back in</div>
                <div className="fh-g">{recent.map(topicRow)}</div>
              </>
            )}
            <div className="fh-l">
              Boards{sums && fresh > 0 ? ` · ${fresh} new` : ""}
            </div>
            <div className="fh-g">
              <button type="button" className="fh-r" onClick={() => onGo("Game Room")}>
                <div className="fh-ic">🎲</div>
                <div className="fh-m">
                  <div className="fh-n">Game Room</div>
                  <div className="fh-sub">Russian roulette, hosted live</div>
                </div>
                {games.live > 0 ? <span className="fh-bd live">{games.live} LIVE</span> : games.open > 0 ? <span className="fh-bd ok">{games.open} OPEN</span> : null}
              </button>
              {HUB.map((f) => {
                const s = sums?.[f.key];
                return (
                  <button key={f.key} type="button" className="fh-r" onClick={() => onGo(PAGE_OF[f.key])}>
                    <div className="fh-ic">{f.icon}</div>
                    <div className="fh-m">
                      <div className="fh-n">{f.name}</div>
                      <div className="fh-sub">{s?.locked ? "Join a crew to use this" : f.note}</div>
                    </div>
                    {s && s.fresh > 0 ? <span className="fh-dot" /> : null}
                    {s && !s.locked ? (
                      <div className="fh-c">
                        <b>{s.count}</b>topics
                      </div>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// A board: its topics, a topic as a chat, and the new topic form.
export function ForumBoardApp({
  category,
  title,
  isAdmin,
  playerId,
  onBack,
  embedded = false
}: {
  category: ForumCategory;
  title: string;
  isAdmin: boolean;
  playerId: string;
  onBack: () => void;
  embedded?: boolean;
}) {
  const { ref, h } = useAppFit();
  const [topics, setTopics] = useState<ForumTopic[]>([]);
  const [loading, setLoading] = useState(true);
  const [noCrew, setNoCrew] = useState(false);
  const [view, setView] = useState<"list" | "thread" | "new">("list");
  const [selected, setSelected] = useState<ForumTopic | null>(null);
  const [seenAt, setSeenAt] = useState(0);
  const [filter, setFilter] = useState<"all" | "new" | "mine">("all");
  const [jump, setJump] = useState<"top" | "end">("top");
  const [search, setSearch] = useState("");
  const [filterTag, setFilterTag] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [newTag, setNewTag] = useState("");
  const [giftOn, setGiftOn] = useState(false);
  const [giftKind, setGiftKind] = useState<GiftKind>("supply");
  const [giftKey, setGiftKey] = useState("lootbox");
  const [giftAmount, setGiftAmount] = useState("1");
  const [claimNote, setClaimNote] = useState("");
  const [reply, setReply] = useState("");
  const [tray, setTray] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ t: string; good: boolean } | null>(null);
  const [staff, setStaff] = useState(isAdmin ? 3 : 0);
  const [leader, setLeader] = useState(false);
  const replyRef = useRef<HTMLTextAreaElement>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const handed = useRef(false);

  const say = useCallback((t: string, good = false) => {
    if (t) setToast({ t, good });
  }, []);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3400);
    return () => window.clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    fetch("/api/balance", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && typeof d.staff === "number") setStaff(Math.max(d.staff, isAdmin ? 3 : 0));
      })
      .catch(() => {});
    if (category === "CREW") {
      fetch("/api/crew", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => setLeader(d?.mine?.isLeader === true))
        .catch(() => {});
    }
  }, [isAdmin, category]);

  const loadTopics = useCallback(async () => {
    try {
      const r = await fetch(`/api/forum?category=${category}`, { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (r.status === 403 && category === "CREW") {
        setNoCrew(true);
        return;
      }
      if (!r.ok) throw new Error(d.error || "Could not load the forum.");
      const real: ForumTopic[] = (d.topics ?? []).filter((t: ForumTopic) => !/^forum rules\b/i.test(t.title));
      setTopics(category === "OFFICIAL" ? [RULES_TOPIC, ...real] : real);
      try {
        // Topics changed since the last visit are marked new. The first visit of this screen decides what counts.
        const before = Number(localStorage.getItem(seenKey(category)) || 0);
        setSeenAt((cur) => cur || before);
        localStorage.setItem(seenKey(category), String(Date.now()));
      } catch {}
    } catch (e) {
      say(e instanceof Error ? e.message : "Could not load the forum.");
    } finally {
      setLoading(false);
    }
  }, [category, say]);

  useEffect(() => {
    loadTopics();
  }, [loadTopics]);

  // The hub can send us straight to a topic, or to the new topic form.
  useEffect(() => {
    if (loading || handed.current) return;
    handed.current = true;
    try {
      const raw = sessionStorage.getItem(OPEN_KEY);
      if (!raw) return;
      const o = JSON.parse(raw) as { cat?: string; id?: string; compose?: boolean };
      sessionStorage.removeItem(OPEN_KEY);
      if (o.cat !== category) return;
      if (o.compose) setView("new");
      else if (o.id) openTopic(o.id);
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, category]);

  // An open topic starts at the top, or at the newest reply after you have just replied.
  useEffect(() => {
    if (view !== "thread") return;
    const el = threadRef.current;
    if (!el) return;
    const id = window.requestAnimationFrame(() => {
      el.scrollTop = jump === "end" ? el.scrollHeight : 0;
    });
    return () => window.cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, selected?.id, selected?.posts.length, jump]);

  async function openTopic(id: string, last = false) {
    if (id === RULES_ID) {
      setSelected(RULES_TOPIC);
      setJump("top");
      setView("thread");
      return;
    }
    try {
      const r = await fetch(`/api/forum/topic/${id}`, { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Could not open that topic.");
      const t: ForumTopic = d.topic;
      setSelected(t);
      setJump(last ? "end" : "top");
      setClaimNote("");
      setView("thread");
    } catch (e) {
      say(e instanceof Error ? e.message : "Could not open that topic.");
    }
  }

  async function createTopic() {
    setBusy(true);
    try {
      const r = await fetch("/api/forum", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          title: category === "CLASSIFIEDS" && newTag ? `[${newTag}] ${subject.trim()}` : subject,
          body,
          ...(giftOn ? { gift: { kind: giftKind, key: giftKind === "supply" ? giftKey : null, amount: Number(giftAmount) } } : {})
        })
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        say(d.error || "Could not add the topic.");
        return;
      }
      setSubject("");
      setBody("");
      setNewTag("");
      setGiftOn(false);
      setGiftAmount("1");
      await loadTopics();
      if (d.topic?.id) await openTopic(d.topic.id);
      else setView("list");
    } catch {
      say("Unable to connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function sendReply() {
    if (!selected || !reply.trim()) return;
    setBusy(true);
    try {
      const r = await fetch(`/api/forum/${selected.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: reply })
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        say(d.error || "Could not add the reply.");
        return;
      }
      setReply("");
      setTray(false);
      await openTopic(selected.id, true);
      loadTopics();
    } catch {
      say("Unable to connect. Please try again.");
          } finally {
      setBusy(false);
    }
  }

  async function claimGift() {
    if (!selected?.gift) return;
    setBusy(true);
    try {
      const r = await fetch(`/api/forum/gift/${selected.id}`, { method: "POST" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) say(d.error || "Could not claim this.");
      else setClaimNote(d.message || "Claimed.");
      const tr = await fetch(`/api/forum/topic/${selected.id}`, { cache: "no-store" });
      const td = await tr.json().catch(() => ({}));
      if (tr.ok && td.topic) setSelected(td.topic);
    } catch {
      say("Unable to connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function moderate(values: { pinned?: boolean; locked?: boolean }) {
    if (!selected) return;
    setSheet(false);
    try {
      const r = await fetch(`/api/forum/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values)
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        say(d.error || "That did not work.");
        return;
      }
      setSelected({ ...selected, ...d.topic });
      loadTopics();
    } catch {
      say("Unable to connect. Please try again.");
    }
  }

  async function deleteTopic() {
    if (!selected) return;
    setSheet(false);
    if (!window.confirm("Delete this topic and all its replies?")) return;
    try {
      const r = await fetch(`/api/forum/${selected.id}`, { method: "DELETE" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        say(d.error || "Could not delete the topic.");
        return;
      }
      setSelected(null);
      setView("list");
      loadTopics();
    } catch {
      say("Unable to connect. Please try again.");
    }
  }

  async function deletePost(id: string, author: string) {
    if (!window.confirm("Delete this reply?")) return;
    const wipe = staff >= 1 || isAdmin ? window.confirm(`Also delete EVERYTHING else ${author} has posted on the forums?`) : false;
    try {
      const r = await fetch(`/api/forum/post/${id}${wipe ? "?all=1" : ""}`, { method: "DELETE" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        say(d.error || "Could not delete the reply.");
        return;
      }
      if (selected) await openTopic(selected.id);
      loadTopics();
    } catch {
      say("Unable to connect. Please try again.");
    }
  }

  const quote = (author: string, text: string) => {
    // Quotes inside the quoted post are dropped, so they never nest.
    const plain = text
      .replace(/\[quote=[^\]\n]*\][\s\S]*?\[\/quote\]\n?/g, "")
      .replace(/\[[^\]\n]{1,40} wrote\]\n[\s\S]*?(?:\n\n|$)/g, "")
      .trim();
    const short = (plain.length > 300 ? plain.slice(0, 300) + "…" : plain).replace(/\n+/g, " ");
    setReply((cur) => `${cur}${cur ? "\n" : ""}[quote=${author}]${short}[/quote]\n`);
    replyRef.current?.focus();
  };

  const report = (author: string, text: string) => {
    const q = new URLSearchParams({ report: author, quote: text.slice(0, 300) });
    window.location.href = `/helpdesk?${q.toString()}`;
  };

  const canDeletePost = (authorId: string) => staff >= 1 || isAdmin || (category === "CREW" && leader) || authorId === playerId;
  const canMod = (t: ForumTopic) => t.id !== RULES_ID && (staff >= 1 || isAdmin || leader || t.authorId === playerId);

  // ----- the list -----
  const isNew = (t: ForumTopic) => t.id !== RULES_ID && seenAt > 0 && new Date(t.updatedAt).getTime() > seenAt && t.authorId !== playerId;
  const shown = topics.filter(
    (t) =>
      (search ? t.title.toLowerCase().includes(search.toLowerCase()) : true) &&
      (filter === "new" ? isNew(t) : filter === "mine" ? t.authorId === playerId : true) &&
      (category !== "CLASSIFIEDS" || !filterTag || splitTag(t.title).tag === filterTag)
  );
  const newCount = topics.filter(isNew).length;

  // ----- the open topic, as a run of posts: the opening post, then the replies, oldest first -----
  const items = selected
    ? [
        { id: "op", authorId: selected.authorId, author: selected.author.username, text: selected.body, at: selected.createdAt, isOp: true },
        ...selected.posts.map((p) => ({ id: p.id, authorId: p.authorId, author: p.author.username, text: p.body, at: p.createdAt, isOp: false }))
      ]
    : [];
  const postRows = items;

  const goBack = () => {
    setSheet(false);
    setTray(false);
    if (view === "thread" || view === "new") setView("list");
    else onBack();
  };

  if (noCrew) {
    return (
      <div ref={ref} className="fa" style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
        <style>{CSS}</style>
        <div className="fa-hd">
          <button type="button" className="b" onClick={onBack}>
            ‹ Forums
          </button>
          <span className="t">{title}</span>
        </div>
        <div className="fa-empty">You are not currently in a crew.</div>
      </div>
    );
  }

  const headTitle = view === "new" ? "New topic" : view === "thread" ? "Topic" : title;
  const backLabel = view === "list" ? "‹ Forums" : `‹ ${title}`;

  return (
    <div ref={ref} className={`fa${embedded ? " emb" : ""}`} style={embedded ? undefined : { height: h ?? undefined, opacity: h ? 1 : 0 }}>
      <style>{CSS}</style>
      <div className="fa-hd" style={embedded && view === "list" ? { display: "none" } : undefined}>
        <button type="button" className="b" onClick={goBack}>
          {backLabel}
        </button>
        <span className="t">{headTitle}</span>
        {view === "thread" && selected && canMod(selected) && (
          <button type="button" className="c" aria-label="Topic options" onClick={() => setSheet((v) => !v)}>
            ⋯
          </button>
        )}
      </div>

      {sheet && selected && (
        <div className="fa-sheet">
          {(staff >= 1 || isAdmin || (category === "CREW" && leader)) && (
            <button type="button" onClick={() => moderate({ pinned: !selected.pinned })}>
              {selected.pinned ? "Unpin topic" : "Pin topic"}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (selected.locked || window.confirm("Do you really want to lock this topic?")) moderate({ locked: !selected.locked });
            }}
          >
            {selected.locked ? "Unlock topic" : "Lock topic"}
          </button>
          <button type="button" className="d" onClick={deleteTopic}>
            Delete topic
          </button>
        </div>
      )}

      {view === "list" && (
        <>
          <div className="fh-s">
            <i>🔍</i>
            <input placeholder={`Search ${title}`} value={search} onChange={(e) => setSearch(e.target.value)} />
            {search ? (
              <button type="button" aria-label="Clear search" onClick={() => setSearch("")}>
                ✕
              </button>
            ) : null}
          </div>
          <div className="fh-pills">
            <button type="button" className={filter === "all" ? "on" : ""} onClick={() => setFilter("all")}>
              All
            </button>
            <button type="button" className={filter === "new" ? "on" : ""} onClick={() => setFilter("new")}>
              New{newCount > 0 ? ` · ${newCount}` : ""}
            </button>
            <button type="button" className={filter === "mine" ? "on" : ""} onClick={() => setFilter("mine")}>
              Mine
            </button>
          </div>
          {category === "CLASSIFIEDS" && (
            <select className="fa-fld" style={{ borderColor: "#3d4a41", flex: "0 0 auto" }} value={filterTag} onChange={(e) => setFilterTag(e.target.value)}>
              <option value="">All classifieds</option>
              {CLASSIFIED_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}
          <div className="fa-list" style={{ paddingBottom: 72 }}>
            {loading ? (
              <div className="fa-empty">Loading…</div>
            ) : shown.length === 0 ? (
              <div className="fa-empty">
                {search || filterTag || filter !== "all" ? "Nothing matches that." : "No topics yet. Be the first to start one."}
              </div>
            ) : (
              <div className="fh-g">
                                {shown.map((t) => {
                  const sp = splitTag(t.title);
                  const rules = t.id === RULES_ID;
                  const count = rules ? 0 : t._count.posts;
                  return (
                    <button key={t.id} type="button" className={`fh-r${t.pinned ? " pin" : ""}`} onClick={() => openTopic(t.id)}>
                      <div className={`fa-av${t.pinned ? " st" : ""}`}>{t.pinned ? "📌" : t.locked ? "🔒" : t.author.username.slice(0, 1).toUpperCase()}</div>
                      <div className="fh-m">
                        <div className="fh-n">
                          {t.locked && !t.pinned ? <span className="fa-tag l">Locked</span> : null}
                          {sp.tag ? <span className="fa-tag">{sp.tag}</span> : null}
                          {sp.text}
                        </div>
                        <div className="fh-sub">
                          {rules ? "Staff · pinned" : `${t.author.username} · ${ago(t.updatedAt)}`}
                        </div>
                      </div>
                      {isNew(t) ? <span className="fh-dot" /> : null}
                      {!rules && (
                        <div className="fh-c">
                          <b>{count}</b>replies
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          <button type="button" className="fh-fab" aria-label="New topic" onClick={() => setView("new")}>
            +
          </button>
        </>
      )}

      {view === "new" && (
        <>
          <div className="fa-list">
            <div className="fa-lab">Subject</div>
            <input className="fa-fld" value={subject} maxLength={50} onChange={(e) => setSubject(e.target.value)} />
            {category === "CLASSIFIEDS" && (
              <>
                <div className="fa-lab">Category</div>
                <select className="fa-fld" value={newTag} onChange={(e) => setNewTag(e.target.value)}>
                  <option value="">Choose a category</option>
                  {CLASSIFIED_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </>
            )}
            <div className="fa-lab">Message</div>
            <textarea className="fa-fld ta" value={body} maxLength={5000} onChange={(e) => setBody(e.target.value)} />
            {(staff >= 3 || isAdmin) && (
              <div className="fa-gift">
                <label>
                  <input type="checkbox" checked={giftOn} onChange={(e) => setGiftOn(e.target.checked)} />
                  Add item for players to claim
                </label>
                {giftOn && (
                  <div style={{ display: "grid", gap: 6, marginTop: 8 }}>
                    <select
                      className="fa-fld"
                      style={{ borderColor: "#3d4a41" }}
                      value={giftKind === "supply" ? `supply:${giftKey}` : giftKind}
                      onChange={(e) => {
                        const v = e.target.value;
                        if (v.startsWith("supply:")) {
                          setGiftKind("supply");
                          setGiftKey(v.slice(7));
                        } else setGiftKind(v as GiftKind);
                      }}
                    >
                      {GIFT_SUPPLIES.map((x) => (
                        <option key={x.key} value={`supply:${x.key}`}>
                          {x.name}
                        </option>
                      ))}
                      <option value="cash">Cash (£)</option>
                      <option value="bullets">Bullets</option>
                      <option value="gold">Gold (head admin only)</option>
                    </select>
                    <input
                      className="fa-fld"
                      style={{ borderColor: "#3d4a41" }}
                      inputMode="numeric"
                      placeholder={giftKind === "supply" ? "How many" : "Amount"}
                      value={giftAmount}
                      onChange={(e) => setGiftAmount(e.target.value.replace(/[^0-9]/g, ""))}
                    />
                  </div>
                )}
              </div>
            )}
            <ImagePicker onInsert={(t) => setBody((cur) => `${cur}${cur && !cur.endsWith("\n") ? "\n" : ""}${t}\n`)} />
          </div>
          <div className="fa-foot">
            <button type="button" className="fa-go o" onClick={() => setView("list")}>
              Cancel
            </button>
            <button
              type="button"
              className="fa-go"
              disabled={busy || subject.trim().length < 4 || body.trim().length < 3 || (giftOn && !Number(giftAmount))}
              onClick={createTopic}
            >
              Post
            </button>
          </div>
        </>
      )}
            {view === "thread" && selected && (
        <>
          <div className="fa-tb">
            <div className="k">
              {title}
              {splitTag(selected.title).tag ? ` · ${splitTag(selected.title).tag}` : ""}
              {selected.locked ? " · Locked" : selected.pinned ? " · Pinned" : ""}
            </div>
            <div className="tt">{splitTag(selected.title).text}</div>
            <div className="ms">
              {selected.id === RULES_ID ? "Read before you post" : `${selected._count.posts} ${selected._count.posts === 1 ? "reply" : "replies"} · started ${ago(selected.createdAt)}`}
            </div>
          </div>
          <div className="fa-list" ref={threadRef}>
            {postRows.map((p) => {
              const rules = selected.id === RULES_ID;
              const st = p.isOp && (rules || false);
              return (
                <div key={p.id} className="fa-msg">
                  <div className={`fa-av${st ? " st" : ""}`}>{(rules ? "S" : p.author).slice(0, 1).toUpperCase()}</div>
                  <div className={`fa-c${st ? " st" : ""}`}>
                    <div className="fa-ph">
                      {rules ? (
                        <span>Staff</span>
                      ) : (
                        <a href={`/profile/${encodeURIComponent(p.author)}`}>{p.author}</a>
                      )}
                      {!rules && <small>{ago(p.at)}</small>}
                      {!rules && (
                        <span className="x">
                          <button type="button" aria-label={`Quote ${p.author}`} onClick={() => quote(p.author, p.text)}>
                            ❝
                          </button>
                          {p.authorId !== playerId && (
                            <button type="button" aria-label={`Report ${p.author}`} onClick={() => report(p.author, p.text)}>
                              ⚑
                            </button>
                          )}
                          {!p.isOp && canDeletePost(p.authorId) && (
                            <button type="button" aria-label="Delete this reply" onClick={() => deletePost(p.id, p.author)}>
                              ✕
                            </button>
                          )}
                        </span>
                      )}
                    </div>
                    <div className="fa-body">{renderBody(p.text)}</div>
                    {p.isOp && selected.gift && (
                      <div style={{ marginTop: 6 }}>
                        <GiftCard gift={selected.gift} busy={busy} onClaim={claimGift} />
                      </div>
                    )}
                    {p.isOp && claimNote && <div style={{ fontSize: 12, color: "#8fdf9a", textAlign: "center", marginTop: 4 }}>{claimNote}</div>}
                    {p.isOp && !rules && <div style={{ fontSize: 9.5, color: "#7d7663", textAlign: "right", marginTop: 4 }}>{stamp(p.at)}</div>}
                  </div>
                </div>
              );
            })}
          </div>
          {tray && (
            <div className="fa-tray">
              <div className="fa-sm">
                {SMILEYS.map((e) => (
                  <button key={e} type="button" aria-label={`Add ${e}`} onClick={() => setReply((cur) => `${cur}:${e}:`)}>
                    <Smiley name={e} size={22} />
                  </button>
                ))}
              </div>
              <ImagePicker onInsert={(t) => setReply((cur) => `${cur}${cur && !cur.endsWith("\n") ? "\n" : ""}${t}\n`)} />
            </div>
          )}
          {selected.locked || selected.id === RULES_ID ? (
            <div className="fa-lockd">{selected.id === RULES_ID ? "These rules can't be replied to." : "This topic is locked, so it can't be replied to."}</div>
          ) : (
            <div className="fa-cmp">
              <div className="fa-in">
                <textarea ref={replyRef} rows={1} maxLength={5000} placeholder="Write a reply…" value={reply} onChange={(e) => setReply(e.target.value)} />
                <button type="button" aria-label="Smileys and pictures" onClick={() => setTray((v) => !v)}>
                  ☺
                </button>
              </div>
              <button type="button" className="fa-sd" aria-label="Send reply" disabled={busy || !reply.trim()} onClick={sendReply}>
                ➤
              </button>
            </div>
          )}
        </>
      )}

      {toast && (
        <div className="fa-toast" style={{ background: toast.good ? "rgba(34,92,52,.96)" : "rgba(120,36,28,.96)" }}>
          {toast.t}
        </div>
      )}
    </div>
  );
}
