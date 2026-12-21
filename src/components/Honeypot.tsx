"use client";

// A trap for scripts. This button is invisible and off the screen, and screen readers and the keyboard skip it,
// so a real player can never press it. A script that clicks every button it finds on the page will.
export default function Honeypot() {
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-hidden="true"
      data-testid="claim-reward"
      onClick={() => {
        void fetch("/api/trap", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).catch(() => {});
      }}
      style={{ position: "fixed", left: -9999, top: -9999, width: 1, height: 1, opacity: 0, overflow: "hidden", padding: 0, border: 0 }}
    >
      Claim reward
    </button>
  );
}
