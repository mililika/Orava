// The parts of S-mobiili around every screen: top header and the bottom bar.

import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from './Type';

import { Mascot } from '../orava/Mascot';
import { MOODS } from '../orava/moods';
import type { Mood } from '@orava/core';
import { colors, type } from '../theme';
import { Icon, type IconName } from './Icon';

export function AppHeader({
  title,
  left,
  right,
  orava,
}: {
  title?: string;
  /** `showLabel`: the label next to the icon, for a button whose icon alone doesn't say it. */
  left?: { icon: IconName; label: string; onPress: () => void; showLabel?: boolean };
  right?: ReactNode;
  /**
   * Small squirrel button that opens Money health from any screen. Its round border takes the
   * mood colour: green doing great, amber steady, orange heads up, red needs attention.
   */
  orava?: { mood: Mood; onPress: () => void };
}) {
  return (
    <View style={s.header}>
      <View style={s.side}>
        {left && (
          <Pressable
            onPress={left.onPress}
            style={({ pressed }) => [
              s.iconBtn,
              left.showLabel && s.labelBtn,
              pressed && { opacity: 0.6 },
            ]}
            role="button"
            accessibilityLabel={left.label}
          >
            <Icon name={left.icon} color={left.showLabel ? colors.green : colors.ink} />
            {left.showLabel ? <Text style={s.labelText}>{left.label}</Text> : null}
          </Pressable>
        )}
      </View>
      {title ? <Text style={s.title}>{title}</Text> : <View style={{ flex: 1 }} />}
      <View style={[s.side, { alignItems: 'flex-end' }]}>
        {right}
        {orava && (
          <Pressable
            onPress={orava.onPress}
            style={s.oravaBtn}
            accessibilityRole="button"
            accessibilityLabel={`Open Money health. Orava: ${MOODS[orava.mood].name}`}
          >
            <View
              style={[
                s.avatar,
                { borderColor: MOODS[orava.mood].color, backgroundColor: MOODS[orava.mood].bg },
              ]}
            >
              <Mascot mood={orava.mood} size={30} ground={false} />
            </View>
          </Pressable>
        )}
      </View>
    </View>
  );
}

export type Tab = 'home' | 'etukortti' | 'sbank' | 'me';

/** S-mobiili's four tabs. Only Home belongs to the challenge; the rest are disabled. */
const TABS: { key: Tab; label: string; icon: IconName; enabled: boolean }[] = [
  { key: 'home', label: 'Home', icon: 'home', enabled: true },
  { key: 'etukortti', label: 'S-Etukortti', icon: 'card', enabled: false },
  { key: 'sbank', label: 'S-Bank', icon: 'wallet', enabled: false },
  { key: 'me', label: 'Me', icon: 'person', enabled: false },
];

export function BottomNav({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  return (
    <View style={s.nav}>
      {TABS.map((t) => {
        const on = t.key === tab;
        return (
          <Pressable
            key={t.key}
            onPress={() => onChange(t.key)}
            disabled={!t.enabled}
            style={[s.navItem, !t.enabled && s.navOff]}
            accessibilityRole="tab"
            accessibilityState={{ selected: on, disabled: !t.enabled }}
            accessibilityLabel={t.label}
          >
            <Icon name={t.icon} color={on ? colors.green2 : '#5d635f'} />
            <Text style={[s.navLabel, on && s.navLabelOn]}>{t.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  header: {
    height: 56,
    backgroundColor: '#fff',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#eef2ee',
  },
  side: { width: 112 },
  title: { ...type.body, flex: 1, textAlign: 'center', fontWeight: '700', color: colors.ink },
  oravaBtn: { height: 44, paddingRight: 12, alignItems: 'flex-end', justifyContent: 'center' },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  labelBtn: { width: 'auto', flexDirection: 'row', justifyContent: 'flex-start', paddingLeft: 4 },
  labelText: { ...type.body, fontWeight: '600', color: colors.green },
  nav: {
    height: 66,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#e6ece7',
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingBottom: 8,
  },
  navItem: { flex: 1, alignItems: 'center', gap: 3 },
  navOff: { opacity: 0.35 },
  navLabel: { fontSize: 13, color: '#5d635f' },
  navLabelOn: { color: colors.ink, fontWeight: '600' },
});
