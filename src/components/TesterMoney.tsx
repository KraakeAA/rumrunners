"use client";

import { useState } from "react";
import { TESTER_MONEY, TESTER_MONEY_AMOUNT } from "@/lib/testing";

// Testing only. Shown when NEXT_PUBLIC_TESTER_MONEY=true.
export default function TesterMoney({ onMoney }: { onMoney: (n: number) => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  if (!TESTER_MONEY) return null;

  async function get() {
    setBusy(true);
    setMsg("");
    try {
      const r = await fetch("/api/testmoney", { method: "POST" });
      const d = await r.json().catch(() => ({}));
      if (r.ok && typeof d.money === "number") {
        onMoney(d.money);
        setMsg(d.message ?? "Done.");
      } else {
        setMsg(d.error ?? "That did not work.");
      }
    } catch {
      setMsg("Could not reach the server.");
    }
    setBusy(false);
  }

  return (
    <div
      style={{
        width: "100%",
        maxWidth: 560,
        margin: "0 auto 8px",
        padding: "6px 8px",
        display: "flex",
        alignItems: "center",
        gap: 8,
        border: "1px dashed #a08340",
        borderRadius: 4,
        background: "#17201c",
        boxSizing: "border-box"
      }}
    >
      <span style={{ flex: 1, minWidth: 0, fontSize: 11, color: "#b7ad93" }}>{msg || "Testers only. This will be removed."}</span>
      <button
        type="button"
        disabled={busy}
        onClick={get}
        style={{
          flexShrink: 0,
          padding: "4px 12px",
          fontSize: 12,
          border: "1px solid #b0904a",
          borderRadius: 3,
          background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
          color: "#f7efdb",
          cursor: "pointer",
          opacity: busy ? 0.55 : 1
        }}
      >
        Get £{TESTER_MONEY_AMOUNT.toLocaleString("en-GB")}
      </button>
    </div>
  );
}
