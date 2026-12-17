import { useId } from 'react';

interface SapiraOwlMarkProps {
  size?: number;
  className?: string;
  animated?: boolean;
  variant?: 'emblem' | 'watermark';
}

/**
 * Sapira Signature Mascot — Faceted Sapphire Owl.
 * Sculpted prism ear tufts, translucent crystal body facets,
 * layered luminous eyes with subtle blink, and acoustic wing arcs.
 */
export function SapiraOwlMark({
  size = 28,
  className = '',
  animated = true,
  variant = 'emblem',
}: SapiraOwlMarkProps) {
  const uid = useId().replace(/:/g, '');
  const strokeId = `owl-stroke-${uid}`;
  const fillId = `owl-fill-${uid}`;
  const eyeId = `owl-eye-${uid}`;
  const isWatermark = variant === 'watermark';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`sapira-owl-mark ${animated ? 'is-animated' : ''} ${isWatermark ? 'is-watermark' : ''} ${className}`.trim()}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={strokeId} x1="10" y1="6" x2="54" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f0f9ff" />
          <stop offset="48%" stopColor="#82c8ff" />
          <stop offset="100%" stopColor="#b4a7ff" />
        </linearGradient>
        <linearGradient id={fillId} x1="32" y1="10" x2="32" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#82c8ff" stopOpacity="0.24" />
          <stop offset="60%" stopColor="#6366f1" stopOpacity="0.1" />
          <stop offset="100%" stopColor="#b4a7ff" stopOpacity="0.03" />
        </linearGradient>
        <radialGradient id={eyeId} cx="42%" cy="38%" r="60%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="48%" stopColor="#82c8ff" />
          <stop offset="100%" stopColor="#6366f1" />
        </radialGradient>
      </defs>

      {/* Outer faceted sapphire owl silhouette */}
      <path
        d="M15 9.5L24.5 17.5L32 14.5L39.5 17.5L49 9.5L47.2 23.5C50.6 28.2 52.2 34.4 50.4 42.2C48.3 50.6 41 56.5 32 58C23 56.5 15.7 50.6 13.6 42.2C11.8 34.4 13.4 28.2 16.8 23.5L15 9.5Z"
        fill={isWatermark ? 'none' : `url(#${fillId})`}
        stroke={`url(#${strokeId})`}
        strokeWidth={isWatermark ? '1.35' : '1.9'}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Inner prism crown facet */}
      <path
        d="M24.5 17.5L32 24.5L39.5 17.5"
        stroke={`url(#${strokeId})`}
        strokeWidth={isWatermark ? '1.1' : '1.5'}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.72"
      />

      {/* Sculpted facial disc brow arcs */}
      <path
        d="M18 22.5C21.5 21 26.8 23.2 32 28.5C37.2 23.2 42.5 21 46 22.5"
        stroke={`url(#${strokeId})`}
        strokeWidth={isWatermark ? '1.2' : '1.75'}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.92"
      />

      {/* Layered sapphire eyes with specular glint */}
      <g className="sapira-owl-eyes">
        {/* Left eye */}
        <circle
          cx="24.2"
          cy="29.5"
          r="5"
          stroke={`url(#${strokeId})`}
          strokeWidth={isWatermark ? '1.0' : '1.3'}
          opacity="0.55"
        />
        <circle cx="24.2" cy="29.5" r="2.8" fill={`url(#${eyeId})`} />
        {!isWatermark && <circle cx="23.2" cy="28.4" r="0.95" fill="#ffffff" />}

        {/* Right eye */}
        <circle
          cx="39.8"
          cy="29.5"
          r="5"
          stroke={`url(#${strokeId})`}
          strokeWidth={isWatermark ? '1.0' : '1.3'}
          opacity="0.55"
        />
        <circle cx="39.8" cy="29.5" r="2.8" fill={`url(#${eyeId})`} />
        {!isWatermark && <circle cx="38.8" cy="28.4" r="0.95" fill="#ffffff" />}
      </g>

      {/* Diamond prism beak */}
      <path
        d="M32 30.8L29.4 35.4L32 38.4L34.6 35.4L32 30.8Z"
        fill={`url(#${strokeId})`}
        opacity="0.94"
      />

      {/* Folded wing contours */}
      <path
        d="M16.5 34.5C18.2 42.2 22.2 48.2 28 52.2"
        stroke={`url(#${strokeId})`}
        strokeWidth={isWatermark ? '1.0' : '1.4'}
        strokeLinecap="round"
        opacity="0.48"
      />
      <path
        d="M47.5 34.5C45.8 42.2 41.8 48.2 36 52.2"
        stroke={`url(#${strokeId})`}
        strokeWidth={isWatermark ? '1.0' : '1.4'}
        strokeLinecap="round"
        opacity="0.48"
      />

      {/* Concentric acoustic chest arcs */}
      <path
        d="M22.5 42.5C25.2 46.2 28.4 48.2 32 48.8C35.6 48.2 38.8 46.2 41.5 42.5"
        stroke={`url(#${strokeId})`}
        strokeWidth={isWatermark ? '1.1' : '1.6'}
        strokeLinecap="round"
        opacity="0.68"
      />
      <path
        d="M25.5 46.8C27.6 49.4 29.8 50.8 32 51.3C34.2 50.8 36.4 49.4 38.5 46.8"
        stroke={`url(#${strokeId})`}
        strokeWidth={isWatermark ? '0.95' : '1.3'}
        strokeLinecap="round"
        opacity="0.45"
      />
      <path
        d="M28.5 51.2C29.7 52.5 30.8 53.2 32 53.6C33.2 53.2 34.3 52.5 35.5 51.2"
        stroke={`url(#${strokeId})`}
        strokeWidth={isWatermark ? '0.85' : '1.1'}
        strokeLinecap="round"
        opacity="0.3"
      />
    </svg>
  );
}
