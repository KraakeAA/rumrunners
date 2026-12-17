"use client";

import { useState } from "react";
import { MUTED, errorBox, fieldLabel, parchmentButton, parchmentField } from "@/components/LoginTheme";

// Step 2: the page the e-mail link opens. Choosing the new password is a button press, never just opening the link.
export default function ResetPassword({ token }: { token: string }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState("");

  async function save() {
    if (state === "busy") return;
    setError("");
    if (password.length < 10) return setError("Your new password must be at least 10 characters.");
    if (password !== confirm) return setError("The two passwords don't match.");
    setState("busy");
    try {
      const r = await fetch("/api/auth/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password, confirm })
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok) setState("done");
      else {
        setError(String(j.error ?? "That did not work."));
        setState("idle");
      }
    } catch {
      setError("Could not reach the server. Try again.");
      setState("idle");
    }
  }

  const note = { margin: 0, textAlign: "center" as const, color: MUTED, fontSize: 16 };
  const link = { margin: "12px 0 0", textAlign: "center" as const, fontSize: 18, fontWeight: 700 };

  if (!token) {
    return (
      <>
        <p style={note}>This link is incomplete. Open the link in your e-mail again, or ask for a new one.</p>
        <p style={link}>
          <a href="/lost-password">Ask for a new link →</a>
        </p>
      </>
    );
  }
  if (state === "done") {
    return (
      <>
        <p style={{ ...note, fontSize: 19, fontWeight: 700, color: "#ecdcb8" }}>Your password has been changed.</p>
        <p style={{ ...note, marginTop: 6 }}>You can sign in with it now.</p>
        <p style={link}>
          <a href="/login">Go to sign in →</a>
        </p>
      </>
    );
  }
  const busy = state === "busy" || !password || !confirm;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      style={{ display: "grid", gap: 14 }}
    >
      <p style={note}>Choose a new password. It needs at least 10 characters.</p>
      <label>
        <span style={fieldLabel}>New Password:</span>
        <input style={parchmentField} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" maxLength={128} />
      </label>
      <label>
        <span style={fieldLabel}>New Password Again:</span>
        <input style={parchmentField} type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" maxLength={128} />
      </label>
      {error && (
        <div role="alert" style={errorBox}>
          {error} {/link|expired|used/i.test(error) && <a href="/lost-password">Ask for a new link →</a>}
        </div>
      )}
      <button type="submit" disabled={busy} style={{ ...parchmentButton, fontSize: 26, opacity: busy ? 0.7 : 1, cursor: busy ? "default" : "pointer" }}>
        {state === "busy" ? "Saving…" : "Set New Password!"}
      </button>
    </form>
  );
}
