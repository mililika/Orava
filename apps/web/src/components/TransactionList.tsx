// Transactions grouped by day, newest first, with what each day came to.
// Swipe a row left to reveal Delete.

import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Transaction } from '@orava/core';

import { categoryInfo } from '../data/categories';
import { colors, eur, type } from '../theme';
import { CategoryIcon } from './CategoryIcon';
import { SwipeRow } from './SwipeRow';
import { Text } from './Type';
import { Card } from './ui';

const PAGE = 12;

export function TransactionList({
  txs,
  onDelete,
}: {
  txs: Transaction[];
  onDelete: (t: Transaction) => void;
}) {
  const [count, setCount] = useState(PAGE);
  // Only one row is swiped open at a time.
  const [openId, setOpenId] = useState<string | null>(null);

  if (txs.length === 0) {
    return (
      <Card>
        <Text style={s.empty}>No transactions yet.</Text>
      </Card>
    );
  }

  const days = daysOf(txs, count);
  // Days are shown whole, so more rows than `count` can be on screen.
  const shown = rowsIn(days);
  const all = shown >= txs.length;
  const fitsOnePage = rowsIn(daysOf(txs, PAGE)) >= txs.length;
  const year = txs[0].date.slice(0, 4);

  return (
    <Card style={{ paddingVertical: 4, paddingHorizontal: 0, overflow: 'hidden' }}>
      {days.map((d, di) => (
        <View key={d.date}>
          <View style={[s.day, di > 0 && s.dayGap]}>
            <Text role="heading" aria-level={3} style={s.date}>
              {dayLabel(d.date, year)}
            </Text>
            {d.items.length > 1 ? (
              <Text style={s.total}>{signed(d.items.reduce((sum, t) => sum + t.amount, 0))}</Text>
            ) : null}
          </View>
          {d.items.map((t) => {
            const { title, sub } = namesOf(t);
            return (
              <SwipeRow
                key={t.id}
                open={openId === t.id}
                onOpenChange={(o) => setOpenId(o ? t.id : null)}
                onDelete={() => {
                  setOpenId(null);
                  onDelete(t);
                }}
              >
                <View style={s.tx}>
                  <CategoryIcon category={t.category} size={40} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.name} numberOfLines={1}>
                      {title}
                    </Text>
                    {sub ? (
                      <Text style={s.sub} numberOfLines={1}>
                        {sub}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={[s.amount, t.amount > 0 && { color: colors.green }]}>
                    {signed(t.amount)}
                  </Text>
                </View>
              </SwipeRow>
            );
          })}
        </View>
      ))}
      {!fitsOnePage && (
        <Pressable
          onPress={() => setCount(all ? PAGE : shown + PAGE * 2)}
          style={({ pressed }) => [s.more, pressed && { opacity: 0.6 }]}
          role="button"
        >
          <Text style={s.moreText}>{all ? 'Show less' : 'Show more'}</Text>
        </Pressable>
      )}
    </Card>
  );
}

interface Day {
  date: string;
  items: Transaction[];
}

const rowsIn = (days: Day[]) => days.reduce((n, d) => n + d.items.length, 0);

/** The newest days with at least `count` transactions. Whole days only, so totals match the rows. */
function daysOf(txs: Transaction[], count: number): Day[] {
  const days: Day[] = [];
  let rows = 0;
  for (const t of txs) {
    const last = days[days.length - 1];
    if (last && last.date === t.date) last.items.push(t);
    else if (rows >= count) break;
    else days.push({ date: t.date, items: [t] });
    rows++;
  }
  return days;
}

const signed = (n: number) => `${n > 0 ? '+' : ''}${eur(n)}`;

/** The dataset hides shops behind codes like MRC-RES-0004: then the category says more. */
function namesOf(t: Transaction): { title: string; sub: string | null } {
  const category = categoryInfo(t.category).name;
  if (/^MRC-[A-Z]+-\d+$/.test(t.merchant)) return { title: category, sub: t.merchant };
  if (!t.merchant || t.merchant === t.category || t.merchant === category) {
    return { title: category, sub: null };
  }
  return { title: t.merchant, sub: category };
}

/** "Wednesday 30 September", with the year when it isn't `thisYear`. */
function dayLabel(date: string, thisYear: string) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(date.startsWith(thisYear) ? {} : { year: 'numeric' }),
  });
}

const s = StyleSheet.create({
  day: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: 12,
    paddingTop: 12,
    paddingBottom: 4,
    marginHorizontal: 16,
  },
  dayGap: { borderTopWidth: 1, borderTopColor: colors.line, marginTop: 6 },
  date: { ...type.small, fontWeight: '600', color: colors.ink2 },
  total: { ...type.small, color: colors.ink2 },
  tx: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingVertical: 7,
    paddingHorizontal: 16,
  },
  name: { ...type.body, fontWeight: '600', color: colors.ink },
  sub: { ...type.small, color: colors.faint },
  amount: { ...type.body, fontWeight: '600', color: colors.ink },
  more: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.line,
    marginTop: 6,
    marginHorizontal: 16,
  },
  moreText: { ...type.body, color: colors.green, fontWeight: '700' },
  empty: { ...type.body, color: colors.ink2 },
});
