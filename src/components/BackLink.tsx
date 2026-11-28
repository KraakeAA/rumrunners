"use client";

// A "back" link for the small public pages. It goes back to wherever you came from, whether
// that was the login screen or the game, and falls back to the login page if there is no history.
export default function BackLink() {
  return (
    <a
      href="/login"
      onClick={(e) => {
        if (typeof window !== "undefined" && window.history.length > 1) {
          e.preventDefault();
          window.history.back();
        }
      }}
      style={{ color: "#e4c04d" }}
    >
      ← Back
    </a>
  );
}
