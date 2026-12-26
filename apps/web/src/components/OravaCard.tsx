// Orava's section on Home: the month's verdict, why, and the one thing to do next, in the colour
// of the squirrel's mood. Tap it to open Money health.

import { Pressable, StyleSheet, View } from 'react-native';

import type { HealthReport, Overview } from '@orava/core';

import { Mascot } from '../orava/Mascot';
import { MOODS } from '../orava/moods';
import { colors, radius, type } from '../theme';
import { Icon } from './Icon';
import { Text } from './Type';

export function OravaCard({
  report,
  overview,
  onOpen,
}: {
  report: HealthReport;
  /** Null while it's being written. */
  overview: Overview | null;
  onOpen: () => void;
}) {
  const { mood } = report.orava;
  const m = MOODS[mood];
  return (
    <Pressable
      onPress={onOpen}
      role="button"
      accessibilityLabel={`Orava, ${m.name}. ${overview ? `${overview.headline}. ${overview.detail}` : ''} Open Money health.`}
      style={({ pressed }) => [s.card, { backgroundColor: m.bg }, pressed && { opacity: 0.9 }]}
    >
      <View style={s.top}>
        <View style={s.words}>
          <Text style={s.headline}>
            {overview?.headline ?? `Reading your ${report.thisMonth.name}…`}
          </Text>
          <Text style={s.detail}>
            {overview?.detail ?? 'Orava is going through your transactions.'}
          </Text>
        </View>
        <Mascot mood={mood} size={104} />
      </View>
      <View style={s.next}>
        <Text style={s.nextText}>{overview?.action.title ?? 'Money health'}</Text>
        <Icon name="chevron" size={20} color={colors.green} strokeWidth={2.2} />
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: radius.card, overflow: 'hidden' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 16, paddingRight: 6 },
  words: { flex: 1, gap: 6, minHeight: 116, justifyContent: 'center' },
  headline: { ...type.heading, color: colors.ink },
  detail: { ...type.body, color: colors.ink2 },
  next: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(20, 20, 20, 0.08)',
  },
  nextText: { ...type.body, flex: 1, fontWeight: '700', color: colors.green },
});
