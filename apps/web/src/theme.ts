// Shared colors and sizes, matched to the S-mobiili look:
// mint canvas, white rounded cards, bold dark-green titles, thin green line icons.
export const colors = {
  mint: '#ebf7ec',
  card: '#ffffff',
  green: '#007843', // titles, pills, Pay button
  green2: '#00aa46', // active tab icon, positive accents
  ink: '#141414',
  ink2: '#4a4f4b',
  faint: '#6b746d',
  white: '#ffffff', // text and buttons on dark green
  line: '#e2e9e3',
  hairline: 'rgba(20, 20, 20, 0.1)', // dividers and meter tracks on a mood colour
  warn: '#a8510a',
  warnBg: '#fff3e4',
  neg: '#b3261e',
  negBg: '#fde8e6',
  outside: '#dfe7e0', // around the phone frame on web
  night: '#1d2a21', // toasts and tooltips (white text)
  forest: '#00502f', // the sign-in screen and Orava's advice (white text)
  onForest: '#cfe6d8', // quieter text on forest
  signIn: '#e07a2e', // the Sign in button

  // Money in and money out: the same two colours in every chart. Told apart by people who are
  // colour-blind too (checked), and always labelled.
  moneyIn: '#006b3c',
  moneyOut: '#e07a2e',
  moneyOutSoft: '#f7ddc8', // still to come
  chartLine: '#dfe6e0',
  chartTrack: '#eff3ef', // behind a horizontal bar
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
