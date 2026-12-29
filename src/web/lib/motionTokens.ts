/**
 * Shared semantic motion tokens for React motion/react transitions.
 * Mirrors CSS custom properties in styles/motion.css (--duration-* and --ease-*).
 */
export const MOTION_DURATION = {
  instant: 0.06,
  micro: 0.08,
  snappy: 0.12,
  fast: 0.14,
  quick: 0.16,
  base: 0.18,
  normal: 0.2,
  medium: 0.22,
  smooth: 0.24,
  moderate: 0.26,
  slow: 0.28,
  deliberate: 0.3,
  expressive: 0.34,
  gentle: 0.36,
  ambient: 0.45,
  pulse: 0.75,
  spin: 0.85,
  shimmer: 1.4,
} as const;

export const MOTION_EASE = {
  out: [0.16, 1, 0.3, 1] as const,
  standard: [0.2, 0, 0, 1] as const,
  snappy: [0.22, 1, 0.36, 1] as const,
} as const;

export function motionDurationFor(seconds: number): number {
  if (seconds <= 0.06) return MOTION_DURATION.instant;
  if (seconds <= 0.08) return MOTION_DURATION.micro;
  if (seconds <= 0.12) return MOTION_DURATION.snappy;
  if (seconds <= 0.14) return MOTION_DURATION.fast;
  if (seconds <= 0.16) return MOTION_DURATION.quick;
  if (seconds <= 0.18) return MOTION_DURATION.base;
  if (seconds <= 0.2) return MOTION_DURATION.normal;
  if (seconds <= 0.22) return MOTION_DURATION.medium;
  if (seconds <= 0.24) return MOTION_DURATION.smooth;
  if (seconds <= 0.26) return MOTION_DURATION.moderate;
  if (seconds <= 0.28) return MOTION_DURATION.slow;
  if (seconds <= 0.3) return MOTION_DURATION.deliberate;
  if (seconds <= 0.34) return MOTION_DURATION.expressive;
  if (seconds <= 0.36) return MOTION_DURATION.gentle;
  if (seconds <= 0.45) return MOTION_DURATION.ambient;
  if (seconds <= 0.75) return MOTION_DURATION.pulse;
  if (seconds <= 0.85) return MOTION_DURATION.spin;
  return MOTION_DURATION.shimmer;
}
