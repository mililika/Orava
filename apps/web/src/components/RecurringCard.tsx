// Regular payments: what leaves every month, when, and whether it has left yet this month.

import { StyleSheet, View } from 'react-native';

import type { RecurringSummary } from '@orava/core';

import { categoryInfo } from '../data/categories';
import { colors, eur, type } from '../theme';
import { CategoryIcon } from './CategoryIcon';
import { Text } from './Type';
import { Card } from './ui';

/** 1st, 2nd, 3rd, 4th… */
export const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

/** `finished`: the month is over, so what hasn't been paid isn't due any more. */
export function RecurringCard({ r, finished }: { r: RecurringSummary; finished: boolean }) {
  if (!r.items.length) {
    return (
      <Card>
        <Text style={s.meta}>Nothing leaves this account at the same time every month.</Text>
      </Card>
    );
  }
  // In the order they leave during the month.
  const items = [...r.items].sort((a, b) => a.day - b.day);
  return (
    <Card style={{ paddingVertical: 6 }}>
      {items.map((i, n) => (
        <View key={i.key} style={[s.row, n > 0 && s.divider]}>
          <CategoryIcon category={i.category} size={40} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.name} numberOfLines={1}>
              {i.name === i.category ? categoryInfo(i.category).name : i.name}
            </Text>
            <Text style={[s.meta, !i.paidThisMonth && !finished && s.due]}>
              {i.paidThisMonth
                ? `Paid, usually around the ${ordinal(i.day)}`
                : finished
                  ? 'Not paid this month'
                  : `Due around the ${ordinal(i.day)}`}
            </Text>
          </View>
          <Text style={s.amount}>{eur(i.monthly, 0)}</Text>
        </View>
      ))}
    </Card>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  name: { ...type.body, fontWeight: '600', color: colors.ink },
  meta: { ...type.small, color: colors.ink2 },
  due: { fontWeight: '700', color: colors.warn },
  amount: {
    ...type.body,
    fontWeight: '700',
    color: colors.ink,
  },
});
