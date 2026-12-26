// The demo accounts on the sign-in screen: one tap opens one, no password. Each has a squirrel in
// the mood its money is in. A row of tiles on a wide window, a list on a phone. Read-only: what a
// visitor adds or deletes stays in their browser.

import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import type { DemoProfile } from '@orava/contracts';
import type { Mood } from '@orava/core';

import { Mascot } from '../orava/Mascot';
import { MOODS } from '../orava/moods';
import { colors, radius, type } from '../theme';
import { Icon } from './Icon';
import { Text } from './Type';

/** Best to worst. The moods and descriptions are about the profiles' data, which never changes. */
export const PROFILES: { key: DemoProfile; name: string; about: string; mood: Mood }[] = [
  { key: 'thriving', name: 'Thriving', about: 'Saves over a third of income', mood: 'happy' },
  { key: 'solid', name: 'Solid', about: 'Good savings, little left each month', mood: 'okay' },
  { key: 'steady', name: 'Steady', about: 'Doing okay, spends a lot on extras', mood: 'okay' },
  { key: 'tight', name: 'Tight', about: 'Spends more than comes in', mood: 'worried' },
  { key: 'critical', name: 'Critical', about: 'Overspends, almost no savings', mood: 'alert' },
];

interface Props {
  /** The profile being opened. */
  opening: DemoProfile | null;
  disabled: boolean;
  onPick: (profile: DemoProfile) => void;
}

export function DemoPicker({ wide, ...props }: Props & { wide: boolean }) {
  return (
    <View style={wide ? s.tiles : s.list}>
      {PROFILES.map((p, i) => (
        <Profile key={p.key} profile={p} wide={wide} first={i === 0} {...props} />
      ))}
    </View>
  );
}

function Profile({
  profile: p,
  wide,
  first,
  opening,
  disabled,
  onPick,
}: Props & { profile: (typeof PROFILES)[number]; wide: boolean; first: boolean }) {
  // The squirrel comes alive for the account you point at or tab to.
  const [active, setActive] = useState(false);
  const busy = opening === p.key;
  const words = (
    <View style={wide ? s.tileText : s.rowText}>
      <Text style={wide ? s.tileName : s.name}>{p.name}</Text>
      <Text style={s.about}>{p.about}</Text>
    </View>
  );
  return (
    <Pressable
      onPress={() => onPick(p.key)}
      onHoverIn={() => setActive(true)}
      onHoverOut={() => setActive(false)}
      onFocus={() => setActive(true)}
      onBlur={() => setActive(false)}
      disabled={disabled}
      role="button"
      accessibilityLabel={`Open the ${p.name} account. ${p.about}`}
      style={({ pressed }) => [
        wide ? [s.tile, { backgroundColor: MOODS[p.mood].bg }] : [s.row, !first && s.divider],
        wide && active && s.lifted,
        pressed && { opacity: 0.8 },
        disabled && !busy && { opacity: 0.5 },
      ]}
    >
      {wide ? (
        <>
          {words}
          <View style={s.tileMascot}>
            <Mascot mood={p.mood} size={148} still={!active && !busy} />
          </View>
          {busy ? <ActivityIndicator style={s.tileBusy} color={colors.green} /> : null}
        </>
      ) : (
        <>
          <View style={[s.face, { backgroundColor: MOODS[p.mood].bg }]}>
            <Mascot mood={p.mood} size={44} ground={false} still={!busy} />
          </View>
          {words}
          {busy ? (
            <ActivityIndicator color={colors.green} />
          ) : (
            <Icon name="chevron" size={20} color={colors.green} strokeWidth={2.2} />
          )}
        </>
      )}
    </Pressable>
  );
}

const s = StyleSheet.create({
  list: { backgroundColor: colors.card, borderRadius: radius.card, paddingHorizontal: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 7 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  face: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  rowText: { flex: 1 },
  name: { ...type.body, fontWeight: '700', color: colors.ink },
  about: { ...type.small, color: colors.ink2 },

  tiles: { flexDirection: 'row', gap: 12 },
  tile: {
    flex: 1,
    minWidth: 0,
    height: 300,
    borderRadius: radius.card,
    padding: 18,
    justifyContent: 'space-between',
    overflow: 'hidden',
    transitionProperty: 'transform',
    transitionDuration: '180ms',
    transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
  } as object,
  lifted: { transform: [{ translateY: -6 }] },
  tileText: { gap: 4 },
  tileName: { ...type.heading, color: colors.ink },
  tileMascot: { alignItems: 'center', marginBottom: -6 },
  tileBusy: { position: 'absolute', right: 16, top: 20 },
});
