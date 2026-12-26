// How each mood looks: colours on top of the words in @orava/core.

import { MOOD_LABELS, type Mood } from '@orava/core';

/**
 * Display info for each mood: the label from @orava/core, the mood's `color` and its background.
 * The label is always shown, so colour is never the only signal.
 */
export const MOODS: Record<Mood, { name: string; color: string; bg: string }> = {
  happy: { ...MOOD_LABELS.happy, color: '#2E9B5F', bg: '#cdeed7' },
  okay: { ...MOOD_LABELS.okay, color: '#C98A2B', bg: '#fbe6ad' },
  worried: { ...MOOD_LABELS.worried, color: '#D2652A', bg: '#fcd8bb' },
  alert: { ...MOOD_LABELS.alert, color: '#C8323A', bg: '#f9cdc8' },
};
