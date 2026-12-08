"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

// A small reminder on every game page until the player has verified their e-mail address.
export default function VerifyBanner() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    fetch("/api/account/info", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setShow(!!j && j.verified === false))
      .catch(() => {});
  }, []);

  if (!show) return null;
  return (
    <div
      style={{
        margin: "0 0 8px",
        padding: "6px 8px",
        textAlign: "center",
        fontSize: 12,
        color: "#f7efdb",
        background: "#3b2f12",
        border: "1px solid #b0904a"
      }}
    >
      Verify your e-mail to send letters, move money and post on the forum.{" "}
      <Link href="/profile-edit" style={{ color: "#e4c04d", textDecoration: "underline" }}>
        Verify now
      </Link>
    </div>
  );
}
