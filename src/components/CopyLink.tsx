"use client";

import { useState, type CSSProperties } from "react";

// A link in a small box with a Copy button, for people who would rather paste it themselves.
export default function CopyLink({ link }: { link: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      // Older browsers: select the text so it can be copied by hand.
      const el = document.getElementById("rr-copy-link") as HTMLInputElement | null;
      el?.select();
      try {
        document.execCommand("copy");
      } catch {
        /* ignore */
      }
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  const field: CSSProperties = {
    flex: 1,
    minWidth: 0,
    height: 30,
    padding: "0 8px",
    border: "1px solid #5b4d3a",
    borderRadius: 3,
    background: "#0e1411",
    color: "#f7efdb",
    fontSize: 13,
    boxSizing: "border-box"
  };

  return (
    <div style={{ display: "flex", gap: 6, alignItems: "center", maxWidth: 360, margin: "0 auto" }}>
      <input id="rr-copy-link" readOnly value={link} style={field} onFocus={(e) => e.currentTarget.select()} aria-label="Discord invite link" />
      <button
        type="button"
        onClick={copy}
        style={{
          flexShrink: 0,
          height: 30,
          padding: "0 12px",
          fontSize: 12,
          fontWeight: 700,
          color: copied ? "#0f2a14" : "#f7efdb",
          background: copied ? "linear-gradient(180deg, #7fe08f, #3f9a46)" : "linear-gradient(180deg, #8a7038, #4d3d1c)",
          border: "1px solid #b0904a",
          borderRadius: 3,
          cursor: "pointer"
        }}
      >
        {copied ? "Copied!" : "Copy"}
      </button>
    </div>
  );
}
