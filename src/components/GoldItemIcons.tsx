// Small original pictures for the Gold Shop items.

function Tile({ size, children }: { size: number; children: React.ReactNode }) {
  return (
    <span
      aria-hidden="true"
      style={{
        flexShrink: 0,
        display: "grid",
        placeItems: "center",
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.3),
        border: "1px solid #a08340",
        background: "linear-gradient(180deg, #2b4136, #16221b)",
        boxShadow: "inset 0 1px 0 rgba(255,255,255,0.08)"
      }}
    >
      <svg viewBox="0 0 32 32" width={size - 8} height={size - 8} style={{ display: "block" }}>
        {children}
      </svg>
    </span>
  );
}

export function GoldItemIcon({ k, size = 38 }: { k: string; size?: number }) {
  if (k === "health") {
    return (
      <Tile size={size}>
        <path d="M13 5h6v8h8v6h-8v8h-6v-8H5v-6h8z" fill="#c8453b" stroke="#f3e6c4" strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M14 7h2v6h-2z" fill="#e9776c" opacity="0.7" />
      </Tile>
    );
  }
  if (k === "bullets") {
    return (
      <Tile size={size}>
        {[6, 13, 20].map((x) => (
          <g key={x}>
            <path d={`M${x} 13v-3.5q3 -7 6 0V13z`} fill="#b8672a" stroke="#5b3010" strokeWidth="0.8" />
            <rect x={x} y="13" width="6" height="14" rx="0.8" fill="#d6ad4f" stroke="#6b4c08" strokeWidth="0.8" />
            <rect x={x} y="24" width="6" height="3" fill="#a9822f" stroke="#6b4c08" strokeWidth="0.8" />
            <path d={`M${x + 1.6} 15v8`} stroke="#fff0b0" strokeWidth="1" opacity="0.6" strokeLinecap="round" />
          </g>
        ))}
      </Tile>
    );
  }
  if (k === "travel" || k === "travelheat") {
    return (
      <Tile size={size}>
        <rect x="8" y="6" width="16" height="16" rx="3" fill="#cfc7b0" stroke="#3b2c06" strokeWidth="1.4" />
        <rect x="11" y="9" width="10" height="5" rx="1" fill="#2b4136" />
        <circle cx="12.5" cy="18.5" r="1.4" fill="#3b2c06" />
        <circle cx="19.5" cy="18.5" r="1.4" fill="#3b2c06" />
        <path d="M9 26l-2 2M23 26l2 2M7 24h18" stroke="#a08340" strokeWidth="1.6" strokeLinecap="round" />
      </Tile>
    );
  }
  if (k === "oc") {
    return (
      <Tile size={size}>
        <circle cx="16" cy="16" r="10.5" fill="#f1e8d3" stroke="#a08340" strokeWidth="1.6" />
        <path d="M16 9v7l5 3" fill="none" stroke="#3b2c06" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="16" cy="16" r="1.2" fill="#3b2c06" />
      </Tile>
    );
  }
  return (
    <Tile size={size}>
      <rect x="5" y="5" width="22" height="22" rx="2" fill="#10171b" stroke="#cfc7b0" strokeWidth="1.4" />
      {[10.5, 16, 21.5].map((x) => (
        <path key={x} d={`M${x} 5v22`} stroke="#cfc7b0" strokeWidth="2.2" />
      ))}
      <path d="M5 11h22M5 21h22" stroke="#8f8a78" strokeWidth="1" />
      <path d="M12 8v6" stroke="#fff" strokeWidth="0.8" opacity="0.35" />
    </Tile>
  );
}
