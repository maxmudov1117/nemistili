export const COLORS = {
  // Option C: app light/dark canvas + logo accent colors
  bgLight: '#F6F4EE',
  surface: '#FFFFFF',
  surfaceAlt: '#EFECE4',
  ink: '#141413',
  inkMuted: '#57534E',
  rule: '#E2DDD3',

  // Dark accent card surface
  bgDark: '#10100F',
  surfaceDark: '#181816',
  inkLight: '#F5F3EE',

  // Logo accent colors (from DoychoLogoMark)
  navy: '#1B204A',
  yellow: '#FACC2E',
  coral: '#F05545',

  // Semantic feedback
  wrong: '#D9381E',
  wrongTint: '#FDF1EE',
  correct: '#0F5132',
  correctTint: '#ECFDF5',
  amber: '#B45309',
  amberTint: '#FFFBEB',
} as const;

// Strict safe-zone per marketing/video/STANDARD.md:
// top >= 220px, bottom >= 450px, right >= 140px
export const SAFE_ZONE = {
  width: 1080,
  height: 1920,
  top: 220,
  bottom: 450,
  left: 68,
  right: 140,
} as const;

export const FPS = 30;
