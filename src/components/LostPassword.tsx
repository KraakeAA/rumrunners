"use client";

import { useState } from "react";
import { MUTED, errorBox, fieldLabel, parchmentButton, parchmentField } from "@/components/LoginTheme";

// Step 1 of a forgotten password: ask for the e-mail with the reset link.
export default function LostPassword() {
  const [login, setLogin] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function send() {
    if (state === "busy" || !login.trim()) return;
    setState("busy");
    setError("");
    try {
      const r = await fetch("/api/auth/forgot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ login })
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok) {
        setMessage(String(j.message ?? "Check your e-mail."));
        setState("sent");
      } else {
        setError(String(j.error ?? "That did not work."));
        setState("idle");
      }
    } catch {
      setError("Could not reach the server. Try again.");
      setState("idle");
    }
  }

  if (state === "sent") {
    return (
      <>
        <p style={{ marginTop: 0, textAlign: "center", fontSize: 19, fontWeight: 700 }}>{message}</p>
        <p style={{ fontSize: 15, color: MUTED, textAlign: "center" }}>
          The link works once and lasts an hour. If nothing arrives in a few minutes, check your junk folder, then you can ask again. Still nothing?{" "}
          <a href="/contact">Contact us</a> with your username.
        </p>
      </>
    );
  }
  const busy = state === "busy" || !login.trim();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
      style={{ display: "grid", gap: 14 }}
    >
      <p style={{ margin: 0, textAlign: "center", color: MUTED, fontSize: 16 }}>
        Forgotten your password? Enter your username or e-mail and we&apos;ll send you a link to choose a new one.
      </p>
      <label>
        <span style={fieldLabel}>Username or Email:</span>
        <input
          style={parchmentField}
          value={login}
          onChange={(e) => setLogin(e.target.value)}
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="username"
          maxLength={254}
        />
      </label>
      {error && (
        <div role="alert" style={errorBox}>
          {error}
        </div>
      )}
        <button type="submit" disabled={busy} style={{ ...parchmentButton, fontSize: 26, opacity: busy ? 0.7 : 1, cursor: busy ? "default" : "pointer" }}>
        {state === "busy" ? "Sending…" : "Send Reset Link!"}
      </button>
      <p style={{ margin: 0, fontSize: 14, color: MUTED, textAlign: "center" }}>
        Locked out and can&apos;t get the e-mail? <a href="/contact">Contact us</a> with your username.
      </p>
    </form>
  );
}
