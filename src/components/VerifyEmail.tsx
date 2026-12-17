"use client";

import { useState } from "react";
import { MUTED, errorBox, parchmentButton } from "@/components/LoginTheme";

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

  const note = { margin: 0, textAlign: "center" as const, color: MUTED, fontSize: 16 };
  const link = { margin: "12px 0 0", textAlign: "center" as const, fontSize: 18, fontWeight: 700 };

  if (!token) {
    return <p style={note}>This link is incomplete. Open the link in your e-mail again, or ask for a new e-mail from the Account tab in the game.</p>;
  }
  if (state === "done") {
    return (
      <>
        <p style={{ ...note, fontSize: 19, fontWeight: 700, color: "#ecdcb8" }}>Your e-mail address is confirmed.</p>
        <p style={{ ...note, marginTop: 6 }}>Thank you.</p>
        <p style={link}>
          <a href="/">Back to the game →</a>
        </p>
      </>
    );
  }
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <p style={note}>Tap the button to confirm your e-mail address.</p>
      {state === "error" && (
        <div role="alert" style={errorBox}>
          {error}
        </div>
      )}
      {state !== "error" ? (
        <button
          type="button"
          disabled={state === "busy"}
          onClick={confirm}
          style={{ ...parchmentButton, fontSize: 26, opacity: state === "busy" ? 0.7 : 1, cursor: state === "busy" ? "default" : "pointer" }}
        >
          {state === "busy" ? "Confirming…" : "Confirm My E-mail!"}
        </button>
      ) : (
        <p style={link}>
          <a href="/">Back to the game →</a>
        </p>
      )}
    </div>
  );
}
