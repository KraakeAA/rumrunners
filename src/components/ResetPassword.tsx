"use client";

import { useState } from "react";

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

  const gold = { color: "#e4c04d" };
  const field = { display: "block", width: "100%", boxSizing: "border-box" as const, height: 38, margin: "6px 0 10px", padding: "0 10px", borderRadius: 8, border: "1px solid #46534a", background: "#18211c", color: "#f6eedb", fontSize: 16 };

  if (!token) {
    return (
      <>
        <p style={{ marginTop: 0 }}>This link is incomplete. Open the link in your e-mail again, or ask for a new one.</p>
        <p><a href="/lost-password" style={gold}>Ask for a new link →</a></p>
      </>
    );
  }
  if (state === "done") {
    return (
      <>
        <p style={{ marginTop: 0 }}>Your password has been changed. You can sign in with it now.</p>
        <p><a href="/login" style={gold}>Go to sign in →</a></p>
      </>
    );
  }
  return (
    <>
      <p style={{ marginTop: 0 }}>Choose a new password. It needs at least 10 characters.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <label htmlFor="rr-new-pw" style={{ fontSize: 13, color: "#c9bfa6" }}>New password</label>
        <input id="rr-new-pw" style={field} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" maxLength={128} />
        <label htmlFor="rr-new-pw2" style={{ fontSize: 13, color: "#c9bfa6" }}>New password again</label>
        <input id="rr-new-pw2" style={field} type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" maxLength={128} />
        {error && (
          <p style={{ color: "#e08a7a", margin: "0 0 10px" }}>
            {error} {/link|expired|used/i.test(error) && <a href="/lost-password" style={gold}>Ask for a new link →</a>}
          </p>
        )}
        <button className="button" type="submit" disabled={state === "busy" || !password || !confirm}>
          {state === "busy" ? "Saving…" : "Set my new password"}
        </button>
      </form>
    </>
  );
}
