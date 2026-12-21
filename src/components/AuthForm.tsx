"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import LoginTheme, { GOLD, MUTED, CREAM, errorBox, fieldHint, fieldLabel, parchmentButton, parchmentField } from "@/components/LoginTheme";

// The sign-up page, in the login page's look (see LoginTheme).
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
  // Cloudflare Turnstile, the "are you a person" check. It only appears once the site key is set in Railway.
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";
  const cfBox = useRef<HTMLDivElement>(null);
  const [cf, setCf] = useState("");
  const cfId = useRef<string | null>(null);

  // A check can only be used once. After a failed try (name taken, password too short...) it is cleared so a new one is made.
  function resetCf() {
    setCf("");
    const w = window as unknown as { turnstile?: { reset: (id?: string) => void } };
    try {
      if (w.turnstile && cfId.current) w.turnstile.reset(cfId.current);
    } catch {
      /* the box has gone */
    }
  }

  useEffect(() => {
    if (!siteKey) return;
    const w = window as unknown as { turnstile?: { render: (el: HTMLElement, o: Record<string, unknown>) => string } };
    const draw = () => {
      if (cfBox.current && w.turnstile && !cfBox.current.hasChildNodes()) {
        cfId.current = w.turnstile.render(cfBox.current, { sitekey: siteKey, callback: (t: string) => setCf(t), "expired-callback": () => setCf("") });
      }
    };
    if (w.turnstile) return draw();
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true;
    s.onload = draw;
    document.head.appendChild(s);
  }, [siteKey]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setBusy(true);

    const form = new FormData(e.currentTarget);
    const payload: Record<string, unknown> = Object.fromEntries(form.entries());
    payload.took = Date.now() - opened;
    if (siteKey) {
      if (!cf) {
        setBusy(false);
        setError("Please wait a moment for the check to finish, then try again.");
        return;
      }
      payload.cf = cf;
    }
    if (mode === "register" && refCode) payload.ref = refCode;

    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      setBusy(false);
      if (!res.ok) {
        setError(data.error || "Something went wrong.");
        resetCf();
        return;
      }
      window.location.href = "/";
    } catch {
      setBusy(false);
      setError("Unable to connect. Please try again.");
      resetCf();
    }
  }

  const register = mode === "register";

  return (
    <LoginTheme title={register ? "Make your name" : "Return to the streets"}>
      <form onSubmit={submit} style={{ display: "grid", gap: 14 }}>
        {register && refCode && (
          <div style={{ textAlign: "center", fontSize: 16, color: GOLD }}>
            Invited by <strong style={{ color: CREAM }}>{refCode}</strong>
          </div>
        )}

        {register && (
          <label>
            <span style={fieldLabel}>
              Username:<span style={fieldHint}>3 to 18 letters</span>
            </span>
            <input name="username" minLength={3} maxLength={18} required autoComplete="username" style={parchmentField} />
          </label>
        )}

        {register && (
          <input
            name="hp"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            style={{ position: "absolute", left: "-9999px", width: 1, height: 1, opacity: 0 }}
          />
        )}

        <label>
          <span style={fieldLabel}>Email:</span>
          <input name="email" type="email" required autoComplete="email" style={parchmentField} />
        </label>

        <label>
          <span style={fieldLabel}>
            Password:{register && <span style={fieldHint}>at least 10 characters</span>}
          </span>
          <input
            name="password"
            type="password"
            minLength={register ? 10 : 1}
            required
            autoComplete={register ? "new-password" : "current-password"}
            style={parchmentField}
          />
        </label>

        {siteKey && <div ref={cfBox} style={{ display: "flex", justifyContent: "center", minHeight: 65 }} />}

        {error && (
          <div role="alert" style={errorBox}>
            {error}
          </div>
        )}

        <button disabled={busy} style={{ ...parchmentButton, marginTop: 4, opacity: busy ? 0.7 : 1, cursor: busy ? "default" : "pointer" }}>
          {busy ? "Please wait…" : register ? "Register!" : "Login!"}
        </button>

        {register && (
          <p style={{ margin: 0, textAlign: "center", fontSize: 14, lineHeight: 1.45, color: MUTED }}>
            By registering you agree to our <Link href="/terms">Terms of Service</Link> and <Link href="/privacy">Privacy Policy</Link>.
          </p>
        )}
      </form>
    </LoginTheme>
  );
}
