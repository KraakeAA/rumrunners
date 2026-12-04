// Small original drawings for the top bar: a green banknote for cash, shiny gold coins for gold.

export function CashIcon({ width = 22 }: { width?: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 14" width={width} height={(width * 14) / 24} style={{ flexShrink: 0, display: "block" }}>
      <rect x="0.5" y="0.5" width="23" height="13" rx="1.5" fill="#4f9a5b" stroke="#17391f" strokeWidth="1" />
      <rect x="2.2" y="2.2" width="19.6" height="9.6" rx="0.8" fill="none" stroke="#bfe3c0" strokeWidth="0.7" />
      <circle cx="12" cy="7" r="3.6" fill="#2f7a40" stroke="#bfe3c0" strokeWidth="0.7" />
      <text x="12" y="9.4" textAnchor="middle" fontSize="6.5" fontWeight="700" fontFamily="Georgia, serif" fill="#f4ffe9">
        £
      </text>
    </svg>
  );
}

export function GoldIcon({ size = 16 }: { size?: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width={size} height={size} style={{ flexShrink: 0, display: "block" }}>
      <circle cx="7" cy="12" r="6" fill="#c99a12" stroke="#6b4c08" strokeWidth="1" />
      <circle cx="12.5" cy="8.5" r="7" fill="#f2c926" stroke="#7a5a0c" strokeWidth="1" />
      <circle cx="12.5" cy="8.5" r="4.6" fill="#ffe36b" stroke="#b78a10" strokeWidth="0.8" />
      <path d="M9.6 6.2 a4 4 0 0 1 3.6 -1.3" fill="none" stroke="#fffbe0" strokeWidth="1.1" strokeLinecap="round" />
    </svg>
  );
}
