import { useId } from 'react';

export interface BrandLogoProps {
  size?: number;
  className?: string;
  decorative?: boolean;
  label?: string;
}

/** Custom NotepadPeak SVG brand mark combining a folded code notepad, alpine peak, and Polaris cursor spark. */
export function BrandLogo({
  size = 22,
  className,
  decorative = true,
  label = 'NotepadPeak logo',
}: BrandLogoProps) {
  const uid = useId().replace(/:/g, '');
  const bgId = `np-bg-${uid}`;
  const borderId = `np-border-${uid}`;
  const sheetId = `np-sheet-${uid}`;
  const peakId = `np-peak-${uid}`;
  const snowId = `np-snow-${uid}`;
  const clipId = `np-clip-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      fill="none"
      className={className}
      aria-hidden={decorative ? 'true' : undefined}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : label}
      style={{ display: 'block', flexShrink: 0 }}
    >
      <defs>
        <linearGradient id={bgId} x1="8" y1="4" x2="56" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1B2336" />
          <stop offset="55%" stopColor="#111622" />
          <stop offset="100%" stopColor="#0B0E15" />
        </linearGradient>
        <linearGradient id={borderId} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#9FB6FF" stopOpacity="0.38" />
          <stop offset="100%" stopColor="#7C9CFF" stopOpacity="0.12" />
        </linearGradient>
        <linearGradient id={sheetId} x1="15" y1="11" x2="49" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#242F47" stopOpacity="0.96" />
          <stop offset="100%" stopColor="#151C2B" stopOpacity="0.92" />
        </linearGradient>
        <linearGradient id={peakId} x1="18" y1="22" x2="48" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#B8CBFF" />
          <stop offset="48%" stopColor="#7C9CFF" />
          <stop offset="100%" stopColor="#4A68E2" />
        </linearGradient>
        <linearGradient id={snowId} x1="25" y1="22" x2="34" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#D2DFFF" />
        </linearGradient>
        <clipPath id={clipId}>
          <path d="M15.5 48.5L29.5 23.5L37.5 36.5L43 28.5L49.5 48.5H15.5Z" />
        </clipPath>
      </defs>

      <rect
        x="2.5"
        y="2.5"
        width="59"
        height="59"
        rx="14"
        fill={`url(#${bgId})`}
        stroke={`url(#${borderId})`}
        strokeWidth="1.4"
      />
      <path
        d="M15 14C15 12.62 16.12 11.5 17.5 11.5H39.5L48.5 20.5V49.5C48.5 50.88 47.38 52 46 52H17.5C16.12 52 15 50.88 15 49.5V14Z"
        fill={`url(#${sheetId})`}
        stroke="#384970"
        strokeWidth="1.2"
      />
      <path
        d="M39.5 11.5V18.5C39.5 19.6 40.4 20.5 41.5 20.5H48.5"
        fill="#2D3B5B"
        stroke="#475C8A"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <rect x="19" y="16" width="5.2" height="2" rx="1" fill="#6D82B2" fillOpacity="0.78" />
      <rect x="19" y="20" width="3.6" height="2" rx="1" fill="#52648F" fillOpacity="0.72" />
      <path
        d="M29.5 14.3L30.55 16.95L33.2 18L30.55 19.05L29.5 21.7L28.45 19.05L25.8 18L28.45 16.95L29.5 14.3Z"
        fill="#9AD69E"
      />
      <g clipPath={`url(#${clipId})`}>
        <path d="M15.5 48.5L29.5 23.5L37.5 36.5L43 28.5L49.5 48.5H15.5Z" fill={`url(#${peakId})`} />
        <path d="M37.5 36.5L43 28.5L49.5 48.5H39.8L37.5 36.5Z" fill="#3650BA" fillOpacity="0.55" />
        <path d="M29.5 23.5L23.2 34.8L27.1 32.8L29.8 35.8L32.8 32.8L35.8 34L29.5 23.5Z" fill={`url(#${snowId})`} />
      </g>
      <path
        d="M15.5 48.5L29.5 23.5L37.5 36.5L43 28.5L49.5 48.5H15.5Z"
        stroke="#A6BDFF"
        strokeOpacity="0.32"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
    </svg>
  );
}
