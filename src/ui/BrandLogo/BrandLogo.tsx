import { useId } from 'react';

export type BrandLogoVariant = 'light' | 'dark';

export interface BrandLogoProps {
  size?: number;
  className?: string;
  decorative?: boolean;
  label?: string;
  variant?: BrandLogoVariant;
}

/** Faceted obsidian Flint mark: primary light tile by default, dark tile when UI is set to dark mode. */
export function BrandLogo({
  size = 22,
  className,
  decorative = true,
  label = 'Flint logo',
  variant = 'light',
}: BrandLogoProps) {
  const uid = useId().replace(/:/g, '');
  const tileId = `flint-tile-${uid}`;
  const topLeftId = `flint-tl-${uid}`;
  const midLeftId = `flint-ml-${uid}`;
  const centerLowerId = `flint-cl-${uid}`;
  const sparkId = `flint-spark-${uid}`;
  const isDark = variant === 'dark';

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      fill="none"
      className={className}
      data-logo-variant={variant}
      aria-hidden={decorative ? 'true' : undefined}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : label}
      style={{ display: 'block', flexShrink: 0 }}
    >
      <defs>
        <linearGradient id={tileId} x1="8" y1="4" x2="56" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={isDark ? '#333B48' : '#FFFFFF'} />
          <stop offset="100%" stopColor={isDark ? '#242B35' : '#EDF0F6'} />
        </linearGradient>
        <linearGradient id={topLeftId} x1="24" y1="13" x2="31" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={isDark ? '#A4AFBF' : '#87909D'} />
          <stop offset="100%" stopColor={isDark ? '#737F90' : '#5D6673'} />
        </linearGradient>
        <linearGradient id={midLeftId} x1="21" y1="23" x2="29" y2="39" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={isDark ? '#626E82' : '#454C5B'} />
          <stop offset="100%" stopColor={isDark ? '#454F5E' : '#2E3440'} />
        </linearGradient>
        <linearGradient id={centerLowerId} x1="27" y1="28" x2="36" y2="49" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={isDark ? '#394252' : '#313846'} />
          <stop offset="100%" stopColor={isDark ? '#1D222B' : '#1E232D'} />
        </linearGradient>
        <linearGradient id={sparkId} x1="30" y1="34" x2="43" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E6772E" />
          <stop offset="55%" stopColor="#FFA142" />
          <stop offset="100%" stopColor="#FFE196" />
        </linearGradient>
      </defs>

      <rect
        x="2.5"
        y="2.5"
        width="59"
        height="59"
        rx="14"
        fill={`url(#${tileId})`}
        stroke={isDark ? '#5A6578' : '#9DA7B8'}
        strokeWidth={isDark ? 1.6 : 2}
      />
      {isDark && (
        <rect
          x="5.5"
          y="5.5"
          width="53"
          height="53"
          rx="11.5"
          fill="none"
          stroke="#758298"
          strokeOpacity="0.45"
          strokeWidth="0.9"
        />
      )}

      <path
        d="M32 12.6L24.2 22.5L20.8 40.4L32 51.4L43 38.8L37.8 26L35.4 19.2L32 12.6Z"
        fill={isDark ? '#151920' : '#191D24'}
      />
      <path d="M32 12.6L24.2 22.5L29.2 26.6L32 12.6Z" fill={`url(#${topLeftId})`} />
      <path d="M24.2 22.5L20.8 40.4L26.2 37.8L29.2 26.6L24.2 22.5Z" fill={`url(#${midLeftId})`} />
      <path d="M32 12.6L29.2 26.6L37.8 26L35.4 19.2L32 12.6Z" fill={isDark ? '#2B323E' : '#252B35'} />
      <path d="M32 12.6L35.4 19.2L37.8 26L34.2 19.8L32 12.6Z" fill={isDark ? '#4B3C33' : '#3B312B'} />
      <path d="M29.2 26.6L26.2 37.8L37.8 26L29.2 26.6Z" fill={isDark ? '#454F60' : '#333A47'} />
      <path d="M20.8 40.4L32 51.4L26.2 37.8L20.8 40.4Z" fill={isDark ? '#1C212A' : '#181C24'} />
      <path d="M26.2 37.8L37.8 26L35.4 36.2L32 51.4L26.2 37.8Z" fill={`url(#${centerLowerId})`} />
      <path d="M37.8 26L43 38.8L32 51.4L35.4 36.2L37.8 26Z" fill={isDark ? '#14181F' : '#161A21'} />

      <path
        d="M26.2 37.8L37.8 26"
        stroke={isDark ? '#C97538' : '#8C532A'}
        strokeOpacity={isDark ? 0.72 : 0.45}
        strokeWidth={isDark ? 0.85 : 0.65}
      />
      <path
        d="M32 12.6L29.2 26.6L26.2 37.8"
        stroke={isDark ? '#8C99AE' : '#596272'}
        strokeOpacity={isDark ? 0.58 : 0.35}
        strokeWidth={isDark ? 0.75 : 0.55}
      />

      <path
        d="M32 12.6L24.2 22.5L20.8 40.4L32 51.4L43 38.8L37.8 26L35.4 19.2L32 12.6Z"
        stroke={isDark ? '#0B0D12' : '#0E1116'}
        strokeWidth={isDark ? 1.2 : 1.2}
        strokeLinejoin="round"
      />

      <path
        d="M37.8 26L35.6 21.4L38.5 24.8L43.2 21.4L39 26.4L40.3 31.6L37.4 27.4L29.6 33.8L36.5 26.2L37.8 26Z"
        fill={`url(#${sparkId})`}
      />
      <path
        d="M37.8 25L38.5 26L39.8 25.1L38.6 26.3L39 27.6L37.8 26.7L36.1 28.1L37.2 26.2L37.8 25Z"
        fill="#FFF1CB"
      />
    </svg>
  );
}
