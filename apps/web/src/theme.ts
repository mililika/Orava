// Shared colors and sizes, matched to the S-mobiili look:
// mint canvas, white rounded cards, bold dark-green titles, thin green line icons.
export const colors = {
  mint: '#ebf7ec',
  card: '#ffffff',
  green: '#007843', // titles, pills, Pay button
  green2: '#00aa46', // active tab icon, positive accents
  greenSoft: '#d9f2df',
  ink: '#141414',
  ink2: '#4a4f4b',
  faint: '#6b746d',
  line: '#e2e9e3',
  warn: '#a8510a',
  warnBg: '#fff3e4',
  warnInk: '#5c3006',
  okBg: '#e6f6ea',
  okInk: '#0f3d22',
  neg: '#b3261e',
  negBg: '#fde8e6',
  outside: '#dfe7e0', // around the phone frame on web
  night: '#1d2a21', // toasts and tooltips (white text)
  forest: '#00502f', // the sign-in screen and Orava's advice (white text)
  onForest: '#cfe6d8', // quieter text on forest

  // Money in and money out: the same two colours in every chart. Told apart by people who are
  // colour-blind too (checked), and always labelled.
  moneyIn: '#006b3c',
  moneyOut: '#e07a2e',
  moneyOutSoft: '#f7ddc8', // still to come
  chartLine: '#dfe6e0',

  // Mascot
  brown: '#b5733a',
  tail: '#cf9150',
  belly: '#f6e4c9',
  eye: '#2a1a0e',
  mouth: '#7a2e22',
  cheek: '#f2a08a',
  sweat: '#6ec6ff',
  acorn: '#9a5a26',
  acornCap: '#5e3816',
};

export const radius = { card: 12, pill: 999 };

/** The three sizes of running text. Weight and colour do the rest; only a screen's headline is bigger. */
export const type = {
  heading: { fontSize: 20, lineHeight: 26, fontWeight: '700', letterSpacing: -0.2 },
  body: { fontSize: 15, lineHeight: 21 },
  small: { fontSize: 13, lineHeight: 18 },
} as const;

/** Euro amount, e.g. eur(-12.5) → "−€12.50". Lives in @orava/core, so the engine formats the same way. */
export { eur } from '@orava/core';
