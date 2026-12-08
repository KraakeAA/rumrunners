"use client";

import { useState } from "react";

export default function VerifyEmail({ token }: { token: string }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [error, setError] = useState("");

  async function confirm() {
    setState("busy");
    try {
      const r = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token })
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok) setState("done");
      else {
        setError(String(j.error ?? "That did not work."));
        setState("error");
      }
    } catch {
      setError("Could not reach the server. Try again.");
      setState("error");
    }
  }

  const gold = { color: "#e4c04d" };
  if (!token) {
    return <p style={{ marginTop: 0 }}>This link is incomplete. Open the link in your e-mail again, or ask for a new e-mail from the Account tab in the game.</p>;
  }
  if (state === "done") {
    return (
      <>
        <p style={{ marginTop: 0 }}>Your e-mail address is confirmed. Thank you.</p>
        <p><a href="/" style={gold}>Back to the game →</a></p>
      </>
    );
  }
  return (
    <>
      <p style={{ marginTop: 0 }}>Tap the button to confirm your e-mail address.</p>
      {state === "error" && <p style={{ color: "#e08a7a" }}>{error}</p>}
      {state !== "error" && (
        <button className="button" disabled={state === "busy"} onClick={confirm}>
          {state === "busy" ? "Confirming…" : "Confirm my e-mail"}
        </button>
      )}
      {state === "error" && <p><a href="/" style={gold}>Back to the game →</a></p>}
    </>
  );
}
