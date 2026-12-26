// Small building blocks shared by every card.

import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { Text } from './Type';

import { colors, radius, type } from '../theme';
import { Icon } from './Icon';

export function Card({
  children,
  onPress,
  style,
  label,
}: {
  children: ReactNode;
  onPress?: () => void;
  style?: ViewStyle;
  label?: string;
}) {
  if (!onPress) return <View style={[s.card, style]}>{children}</View>;
  return (
    <Pressable
      onPress={onPress}
      role="button"
      accessibilityLabel={label}
      style={({ pressed }) => [s.card, pressed && s.pressed, style]}
    >
      {children}
    </Pressable>
  );
}

export function Pill({
  title,
  onPress,
  variant = 'solid',
}: {
  title: string;
  onPress: () => void;
  variant?: 'solid' | 'outline';
}) {
  const outline = variant === 'outline';
  return (
    <Pressable
      onPress={onPress}
      role="button"
      style={({ pressed }) => [s.pill, outline && s.pillOutline, pressed && { opacity: 0.75 }]}
    >
      <Text style={[s.pillText, outline && { color: colors.green }]}>{title}</Text>
    </Pressable>
  );
}

export function SectionHead({
  title,
  right,
  action,
}: {
  title: string;
  right?: string;
  action?: { label: string; onPress: () => void };
}) {
  return (
    <View style={s.secHead}>
      <Text role="heading" aria-level={2} style={s.secTitle}>
        {title}
      </Text>
      {right ? <Text style={s.secRight}>{right}</Text> : null}
      {action ? (
        <Pressable
          onPress={action.onPress}
          role="button"
          accessibilityLabel={action.label}
          hitSlop={8}
          style={({ pressed }) => [s.plus, pressed && { opacity: 0.75 }]}
        >
          <Icon name="plus" color="#fff" size={20} strokeWidth={2.4} />
        </Pressable>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: radius.card, padding: 16 },
  pressed: { backgroundColor: '#f6faf6' },
  pill: {
    backgroundColor: colors.green,
    borderRadius: radius.pill,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderWidth: 1.5,
    borderColor: colors.green,
  },
  pillOutline: { backgroundColor: '#fff' },
  pillText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  secHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 4,
    paddingTop: 6,
  },
  plus: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secRight: { ...type.body, fontWeight: '700', color: colors.ink },
  secTitle: { ...type.heading, color: colors.green },
});
