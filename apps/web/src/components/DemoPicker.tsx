// "Try a demo profile" on the sign-in screen: one tap opens a profile, no password. Read-only:
// what a visitor adds or deletes stays in their browser.

import type { DemoProfile } from '@orava/contracts';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../theme';
import { Icon } from './Icon';

/** Best to worst. The descriptions are about the profiles' data, which never changes. */
const PROFILES: { key: DemoProfile; name: string; about: string }[] = [
  { key: 'thriving', name: 'Thriving', about: 'Saves over a third of their income' },
  { key: 'solid', name: 'Solid', about: 'Good cushion, little left over each month' },
  { key: 'steady', name: 'Steady', about: 'Doing okay, spends a lot on extras' },
  { key: 'tight', name: 'Tight', about: 'Spends more than comes in' },
  { key: 'critical', name: 'Critical', about: 'Overspends, with almost no cushion' },
];

export function DemoPicker({
  opening,
  disabled,
  onPick,
}: {
  /** The profile being opened. */
  opening: DemoProfile | null;
  disabled: boolean;
  onPick: (profile: DemoProfile) => void;
}) {
  return (
    <View>
      {PROFILES.map((p, i) => (
        <Pressable
          key={p.key}
          onPress={() => onPick(p.key)}
          disabled={disabled}
          role="button"
          accessibilityLabel={`Open the ${p.name} demo profile. ${p.about}`}
          style={({ pressed }) => [
            s.row,
            i > 0 && s.divider,
            (pressed || (disabled && opening !== p.key)) && { opacity: 0.5 },
          ]}
        >
          <View style={s.text}>
            <Text style={s.name}>{p.name}</Text>
            <Text style={s.about}>{p.about}</Text>
          </View>
          {opening === p.key ? (
            <ActivityIndicator color={colors.green} />
          ) : (
            <Icon name="chevron" size={18} color={colors.green} strokeWidth={2.2} />
          )}
        </Pressable>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
  },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  text: { flex: 1 },
  name: { fontSize: 15, fontWeight: '700', color: colors.ink },
  about: { fontSize: 13, lineHeight: 18, color: colors.ink2 },
});
