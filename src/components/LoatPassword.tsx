"use client";

import { useState } from "react";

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

  const gold = { color: "#e4c04d" };
  const field = { display: "block", width: "100%", boxSizing: "border-box" as const, height: 38, margin: "6px 0 10px", padding: "0 10px", borderRadius: 8, border: "1px solid #46534a", background: "#18211c", color: "#f6eedb", fontSize: 16 };

  if (state === "sent") {
    return (
      <>
        <p style={{ marginTop: 0 }}>{message}</p>
        <p style={{ fontSize: 13, color: "#c9bfa6" }}>
          The link works once and lasts an hour. If nothing arrives in a few minutes, check your junk folder, then you can ask again. If you still have no e-mail, <a href="/contact" style={gold}>contact us</a> with your username.
        </p>
        <p><a href="/login" style={gold}>Back to sign in →</a></p>
      </>
    );
  }
  return (
    <>
      <p style={{ marginTop: 0 }}>Enter your username or the e-mail address on your account, and we will send you a link to choose a new password.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <label htmlFor="rr-forgot-login" style={{ fontSize: 13, color: "#c9bfa6" }}>
          Username or e-mail
        </label>
        <input
          id="rr-forgot-login"
          style={field}
          value={login}
          onChange={(e) => setLogin(e.target.value)}
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="username"
          maxLength={254}
        />
        {error && <p style={{ color: "#e08a7a", margin: "0 0 10px" }}>{error}</p>}
        <button className="button" type="submit" disabled={state === "busy" || !login.trim()}>
          {state === "busy" ? "Sending…" : "Send me a reset link"}
        </button>
      </form>
      <p style={{ fontSize: 13, color: "#c9bfa6" }}>
        Locked out and can&apos;t get the e-mail? <a href="/contact" style={gold}>Contact us</a> with your username.
      </p>
    </>
  );
}
