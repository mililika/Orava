import { StyleSheet, View } from 'react-native';

import { Text } from './Type';

import type { Score } from '@orava/core';
import { colors, type } from '../theme';

const barColor = (share: number) =>
  share >= 0.8 ? '#2E9B5F' : share >= 0.4 ? '#C98A2B' : '#D2652A';

export function ScoreInfo({ score }: { score: Score }) {
  return (
    <View style={s.wrap}>
      <Text style={s.lead}>Each part is measured over the last three months and earns points.</Text>
      {score.pillars.map((p) => {
        const share = p.points / p.maxPoints;
        return (
          <View key={p.key} style={s.pillar}>
            <View style={s.row}>
              <Text style={s.name}>{p.label}</Text>
              <Text style={s.value}>{p.shown}</Text>
              <Text style={s.points}>
                {Math.round(p.points)}/{p.maxPoints}
              </Text>
            </View>
            <View
              style={s.track}
              accessibilityLabel={`${Math.round(p.points)} of ${p.maxPoints} points`}
            >
              <View
                style={[
                  s.fill,
                  { width: `${Math.max(2, share * 100)}%`, backgroundColor: barColor(share) },
                ]}
              />
            </View>
          </View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { marginTop: 8 },
  lead: { ...type.small, color: colors.ink2, marginBottom: 4 },
  pillar: {
    gap: 5,
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: 'rgba(20, 20, 20, 0.1)',
  },
  row: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  name: { ...type.body, flex: 1, fontWeight: '600', color: colors.ink },
  value: { ...type.body, fontWeight: '700', color: colors.ink },
  points: { ...type.small, color: colors.ink2, minWidth: 44, textAlign: 'right' },
  track: { height: 6, borderRadius: 3, backgroundColor: 'rgba(20, 20, 20, 0.1)' },
  fill: { height: 6, borderRadius: 3 },
});
