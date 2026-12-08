"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";

export default function AuthForm({
  mode,
  refCode = ""
}: {
  mode: "login" | "register";
  refCode?: string;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // When the form opened, so very fast (bot) submissions can be spotted.
  const [opened] = useState(() => Date.now());

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setBusy(true);

    const form = new FormData(e.currentTarget);
    const payload: Record<string, unknown> = Object.fromEntries(form.entries());
    payload.took = Date.now() - opened;
    if (mode === "register" && refCode) payload.ref = refCode;

    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      setBusy(false);

      if (!res.ok) {
        setError(data.error || "Something went wrong.");
        return;
      }

      window.location.href = "/";
    } catch {
      setBusy(false);
      setError("Unable to connect. Please try again.");
    }
  }

  return (
    <main className="auth-wrap">
      <form className="auth-panel" onSubmit={submit}>
        <Link href="/" className="back-link">
          ← Rumrunners
        </Link>

        <p className="eyebrow">BRITAIN · 1933</p>

        <h1>
          {mode === "login"
            ? "Return to the streets"
            : "Make your name"}
        </h1>

        {mode === "register" && refCode && (
          <p style={{ textAlign: "center", fontSize: 13 }}>You were invited by {refCode}</p>
        )}

        {mode === "register" && (
          <label>
            Username
            <input
              name="username"
              minLength={3}
              maxLength={18}
              required
              autoComplete="username"
            />
          </label>
        )}

        {mode === "register" && (
          <input
            name="hp"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            style={{ position: "absolute", left: "-9999px", width: 1, height: 1, opacity: 0 }}
          />
        )}

        <label>
          Email address
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
          />
        </label>

        <label>
          Password
          <input
            name="password"
            type="password"
            minLength={mode === "register" ? 10 : 1}
            required
            autoComplete={
              mode === "login"
                ? "current-password"
                : "new-password"
            }
          />
        </label>

        {error && <p className="error">{error}</p>}

        <button className="button" disabled={busy}>
          {busy
            ? "Please wait…"
            : mode === "login"
              ? "Sign in"
              : "Create account"}
        </button>

        {mode === "register" && (
          <p className="auth-switch">
            By creating an account you agree to our <Link href="/terms">Terms of Service</Link>. Read how we use your information in our <Link href="/privacy">Privacy Policy</Link>.
          </p>
        )}

        <p className="auth-switch">
          {mode === "login"
            ? "New to the city?"
            : "Already have an account?"}{" "}
          <Link
            href={
              mode === "login"
                ? "/register"
                : "/login"
            }
          >
            {mode === "login"
              ? "Create an account"
              : "Sign in"}
          </Link>
        </p>
      </form>
    </main>
  );
}
