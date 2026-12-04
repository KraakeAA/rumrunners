// Small pictures for cash and gold, kept in public/icons.

export function CashIcon({ width = 22 }: { width?: number }) {
  return (
    <img
      src="/icons/cash-256.webp"
      alt=""
      aria-hidden="true"
      width={width}
      height={width}
      style={{ flexShrink: 0, display: "block", objectFit: "contain" }}
    />
  );
}

export function GoldIcon({ size = 16 }: { size?: number }) {
  return (
    <img
      src="/icons/gold-256.webp"
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      style={{ flexShrink: 0, display: "block", objectFit: "contain" }}
    />
  );
}
