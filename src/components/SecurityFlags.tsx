"use client";

import { useCallback, useEffect, useState } from "react";

type Flag = { id: string; username: string; kind: string; detail: string; at: string; inSewer: boolean; offence: number };

const KIND: Record<string, string> = {
  rhythm: "Robot rhythm",
  timing: "Robot timing",
  honeypot: "Hit the hidden trap",
  taps: "Scripted clicks",
  "taps-soft": "Some scripted clicks",
  webdriver: "Automated browser",
  "no-page": "Actions with no game page",
  "repeat-scripter": "Repeat scripter"
};

// Admin: players whose play looked like a script. Tap a name to look them up, "Done" once handled.
export default function SecurityFlags({ onPick }: { onPick: (name: string) => void }) {
  const [flags, setFlags] = useState<Flag[] | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/admin/flags", { cache: "no-store" });
      if (r.ok) setFlags(((await r.json()) as { flags: Flag[] }).flags);
    } catch {
      /* leave as is */
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function done(id: string, action: "done" | "free" = "done") {
    setFlags((f) => (f ?? []).filter((x) => x.id !== id));
    await fetch("/api/admin/flags", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, action }) }).catch(() => {});
  }

  if (!flags || flags.length === 0) return null;
  return (
    <div style={{ border: "1px solid #7a2a2a", background: "#241413", padding: 8, marginBottom: 8, fontSize: 12, color: "#e8dcc0" }}>
      <div style={{ fontWeight: 700, color: "#ff9d8c", marginBottom: 4 }}>Possible scripts ({flags.length})</div>
      {flags.map((f) => (
        <div key={f.id} style={{ display: "flex", gap: 6, alignItems: "center", padding: "3px 0", borderTop: "1px solid #3a2523" }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <button type="button" onClick={() => onPick(f.username)} style={{ background: "none", border: 0, padding: 0, color: "#f1d58a", fontWeight: 700, cursor: "pointer", fontSize: 12 }}>
              {f.username}
            </button>{" "}
            <span style={{ color: "#ff9d8c" }}>{KIND[f.kind] ?? f.kind}</span>
            {f.inSewer && <span style={{ color: "#c9a06a" }}> · in the Sewer (offence {f.offence})</span>}
            <div style={{ color: "#b7ad93", fontSize: 11 }}>{f.detail}</div>
          </div>
          {f.inSewer && (
            <button type="button" onClick={() => void done(f.id, "free")} style={{ fontSize: 11, padding: "2px 8px", cursor: "pointer" }}>
              Free
            </button>
          )}
          <button type="button" onClick={() => void done(f.id)} style={{ fontSize: 11, padding: "2px 8px", cursor: "pointer" }}>
            Done
          </button>
        </div>
      ))}
    </div>
  );
}
