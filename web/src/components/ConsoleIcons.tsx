/**
 * Geometric monochrome SVG icons matching QRelayMark's exact design grammar:
 * 2-5 pure integer primitives on 24x24 viewBox, currentColor, square caps, zero gradients.
 */

export function VaultIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3.5" y="4.5" width="17" height="15" stroke="currentColor" strokeWidth="2" />
      <line x1="3.5" y1="9.5" x2="20.5" y2="9.5" stroke="currentColor" strokeWidth="2" />
      <rect x="14.5" y="13" width="3" height="3" fill="currentColor" />
    </svg>
  );
}

export function PullIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M5 12H18" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
      <path d="M13 6.5L18.5 12L13 17.5" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
      <rect x="3.5" y="10.5" width="3" height="3" fill="currentColor" />
    </svg>
  );
}

export function RobIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <polygon points="12,3 20.5,7.5 20.5,16.5 12,21 3.5,16.5 3.5,7.5" stroke="currentColor" strokeWidth="2" />
      <line x1="8.5" y1="8.5" x2="15.5" y2="15.5" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
      <line x1="15.5" y1="8.5" x2="8.5" y2="15.5" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
    </svg>
  );
}

export function ChainIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="9" width="6" height="6" stroke="currentColor" strokeWidth="2" />
      <rect x="15" y="9" width="6" height="6" stroke="currentColor" strokeWidth="2" />
      <line x1="9" y1="12" x2="15" y2="12" stroke="currentColor" strokeWidth="2" />
      <rect x="16.5" y="4" width="3" height="3" fill="currentColor" />
    </svg>
  );
}

export function LogIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <line x1="4" y1="6.5" x2="20" y2="6.5" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
      <line x1="4" y1="12" x2="15" y2="12" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
      <line x1="4" y1="17.5" x2="20" y2="17.5" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
      <rect x="17.5" y="10.5" width="3" height="3" fill="currentColor" />
    </svg>
  );
}
