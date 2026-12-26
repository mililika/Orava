// The words for each of Orava's moods. The colours live in the web app.

import type { Mood } from './types';

/** The short label for each mood. The colours live in the web app (`src/orava/moods.ts`). */
export const MOOD_LABELS: Record<Mood, { name: string }> = {
  happy: { name: 'Doing great' },
  okay: { name: 'Steady' },
  worried: { name: 'Heads up' },
  alert: { name: 'Needs attention' },
};
