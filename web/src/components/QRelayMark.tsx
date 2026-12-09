export function QRelayMark({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      style={{ display: "block", flexShrink: 0 }}
    >
      <path
        d="M12 3.5a8.5 8.5 0 1 0 6.01 2.49"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="square"
      />
      <line
        x1="12.5"
        y1="12.5"
        x2="20.5"
        y2="20.5"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="square"
      />
      <rect x="17" y="4" width="3" height="3" fill="currentColor" />
    </svg>
  );
}
