"use client";

import { FormEvent, useState, type CSSProperties } from "react";
import Link from "next/link";

// The sign-up page, dressed to match the login page: the RumRunners logo and the two characters at the top,
// then a framed panel with the London skyline, parchment fields and a parchment button.
// Both pictures come from the login artwork (public/images/login/rumrunners-login-iphone.png, 426 x 749),
// cropped with CSS, so there is nothing new to upload.

const ART = "/images/login/rumrunners-login-iphone.png";
const ART_W = 426;
const ART_H = 749;
// The part of the artwork with the logo and the characters.
const HEAD = { y: 0, h: 268 };
// The skyline strip at the top of the painted panel.
const SKY = { x: 26, y: 282, w: 374, h: 112 };

const SERIF = "Georgia, 'Times New Roman', serif";
const CREAM = "#efe0bf";
const GOLD = "#c9a35a";

const label: CSSProperties = {
  display: "block",
  margin: "0 0 4px",
  fontFamily: SERIF,
  fontSize: 17,
  fontWeight: 700,
  color: CREAM,
  textShadow: "0 1px 2px #000"
};
const hint: CSSProperties = { fontFamily: SERIF, fontSize: 12, fontWeight: 400, color: "#a8977a", marginLeft: 6 };
const field: CSSProperties = {
  display: "block",
  width: "100%",
  boxSizing: "border-box",
  height: 44,
  margin: 0,
  padding: "0 12px",
  border: "1px solid #5d4527",
  borderRadius: 3,
  background: "linear-gradient(180deg, #ead9b6, #dcc59a)",
  boxShadow: "inset 0 2px 4px rgba(60,40,15,.35)",
  color: "#1a120a",
  caretColor: "#1a120a",
  fontFamily: SERIF,
  fontSize: 17, // 16px or more stops the iPhone zooming in on tap
  outline: "none"
};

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
        headers: { "Content-Type": "application/json" },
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

  const register = mode === "register";
  // Percent positions for cropping the artwork with CSS.
  const skyScale = ART_W / SKY.w;

  return (
    <main
      style={{
        minHeight: "100dvh",
        background: "radial-gradient(ellipse at 50% 20%, #1b140d 0%, #070605 70%)",
        display: "flex",
        justifyContent: "center",
        padding: "0 0 24px"
      }}
    >
      <style>{`
        .rr-reg input:focus { border-color: ${GOLD} !important; box-shadow: inset 0 2px 4px rgba(60,40,15,.35), 0 0 0 2px rgba(201,163,90,.45) !important; }
        .rr-reg button:active { transform: translateY(1px); }
        .rr-reg-links a { color: ${CREAM}; text-decoration: none; }
        .rr-reg-links a:active { color: ${GOLD}; }
      `}</style>
      <div className="rr-reg" style={{ width: "100%", maxWidth: 440 }}>
        {/* Logo and characters */}
        <Link href="/login" aria-label="RumRunners" style={{ display: "block" }}>
          <div
            role="img"
            aria-label="RumRunners: a city with its own rules"
            style={{
              width: "100%",
              aspectRatio: `${ART_W} / ${HEAD.h}`,
              backgroundImage: `url(${ART})`,
              backgroundSize: "100% auto",
              backgroundPosition: "50% 0%",
              backgroundRepeat: "no-repeat"
            }}
          />
        </Link>

        {/* The framed panel */}
        <form
          onSubmit={submit}
          style={{
            margin: "0 5%",
            border: "1px solid #8a6a3a",
            outline: "1px solid #3a2a16",
            outlineOffset: 3,
            borderRadius: 2,
            background: "linear-gradient(180deg, #2a1f14 0%, #1a130c 60%, #120d08 100%)",
            boxShadow: "0 10px 30px rgba(0,0,0,.8), inset 0 0 40px rgba(0,0,0,.6)",
            overflow: "hidden"
          }}
        >
          <div
            aria-hidden="true"
            style={{
              position: "relative",
              width: "100%",
              aspectRatio: `${SKY.w} / ${SKY.h}`,
              backgroundImage: `url(${ART})`,
              backgroundSize: `${skyScale * 100}% auto`,
              backgroundPosition: `${(SKY.x / (ART_W - SKY.w)) * 100}% ${(SKY.y / (ART_H - SKY.h)) * 100}%`,
              backgroundRepeat: "no-repeat",
              borderBottom: "1px solid #5d4527"
            }}
          >
            <div
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                bottom: 0,
                padding: "26px 12px 8px",
                textAlign: "center",
                background: "linear-gradient(180deg, rgba(18,13,8,0) 0%, rgba(18,13,8,.85) 70%)"
              }}
            >
              <div style={{ fontFamily: SERIF, fontSize: 11, letterSpacing: 4, color: GOLD }}>BRITAIN · 1933</div>
              <div style={{ fontFamily: SERIF, fontSize: 26, fontWeight: 700, color: CREAM, textShadow: "0 2px 4px #000", lineHeight: 1.1 }}>
                {register ? "Make your name" : "Return to the streets"}
              </div>
            </div>
          </div>

          <div style={{ padding: "16px 9% 18px", display: "grid", gap: 14 }}>
            {register && refCode && (
              <div style={{ textAlign: "center", fontFamily: SERIF, fontSize: 14, color: GOLD }}>
                Invited by <strong style={{ color: CREAM }}>{refCode}</strong>
              </div>
            )}

            {register && (
              <label>
                <span style={label}>
                  Username:<span style={hint}>3 to 18 letters</span>
                </span>
                <input name="username" minLength={3} maxLength={18} required autoComplete="username" style={field} />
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
              <span style={label}>Email:</span>
              <input name="email" type="email" required autoComplete="email" style={field} />
            </label>

            <label>
              <span style={label}>
                Password:{register && <span style={hint}>at least 10 characters</span>}
              </span>
              <input
                name="password"
                type="password"
                minLength={register ? 10 : 1}
                required
                autoComplete={register ? "new-password" : "current-password"}
                style={field}
              />
            </label>

            {error && (
              <div
                role="alert"
                style={{
                  padding: "8px 10px",
                  border: "1px solid #8a3a2e",
                  background: "rgba(90,20,14,.55)",
                  color: "#f5c9bd",
                  fontFamily: SERIF,
                  fontSize: 14,
                  textAlign: "center",
                  lineHeight: 1.35
                }}
              >
                {error}
              </div>
            )}

            <button
              disabled={busy}
              style={{
                marginTop: 4,
                height: 52,
                border: "1px solid #6b5232",
                borderRadius: 3,
                background: "linear-gradient(180deg, #f1e2c2 0%, #dcc394 55%, #c9ab73 100%)",
                boxShadow: "0 3px 0 #4a3820, 0 6px 14px rgba(0,0,0,.6), inset 0 1px 0 rgba(255,255,255,.5)",
                color: "#1a120a",
                fontFamily: SERIF,
                fontSize: 24,
                fontWeight: 700,
                cursor: busy ? "default" : "pointer",
                opacity: busy ? 0.7 : 1
              }}
            >
              {busy ? "Please wait…" : register ? "Create Account!" : "Sign In!"}
            </button>

            {register && (
              <p style={{ margin: 0, textAlign: "center", fontFamily: SERIF, fontSize: 12, lineHeight: 1.5, color: "#a8977a" }}>
                By joining you agree to our{" "}
                <Link href="/terms" style={{ color: GOLD }}>
                  Terms of Service
                </Link>{" "}
                and{" "}
                <Link href="/privacy" style={{ color: GOLD }}>
                  Privacy Policy
                </Link>
                .
              </p>
            )}
          </div>
        </form>

        {/* Links, like the login page */}
        <nav className="rr-reg-links" style={{ margin: "14px 8% 0", fontFamily: SERIF, fontSize: 18, fontWeight: 700 }}>
          {[
            [
              ["Already a member? Sign in", "/login"]
            ],
            [
              ["Screenshots", "/screenshots"],
              ["Reviews", "/reviews"]
            ],
            [
              ["Contact", "/contact"],
              ["Lost Password", "/lost-password"]
            ]
          ].map((row, i) => (
            <div
              key={i}
              style={{
                display: "flex",
                justifyContent: row.length === 1 ? "center" : "space-around",
                padding: "9px 0",
                borderTop: i === 0 ? "none" : "1px solid rgba(201,163,90,.25)",
                textShadow: "0 1px 2px #000"
              }}
            >
              {row.map(([text, href]) => (
                <Link key={href} href={href}>
                  {text}
                </Link>
              ))}
            </div>
          ))}
        </nav>
      </div>
    </main>
  );
}
