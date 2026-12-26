// "Where your money went": what came in against what went out, then one row per category, largest
// first, with a mark at what it usually costs. Tap a row to see its last months. Numbers from
// thisMonthOf() and spendRows() in @orava/core.

import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  type HealthReport,
  chartOf,
  isRunning,
  spendable,
  type SpendRow,
  spendRows,
} from '@orava/core';

import { colors, eur, type } from '../theme';
import { CategoryIcon } from './CategoryIcon';
import { AmountBar, ChartView, MarkKey } from './Chart';
import { Icon } from './Icon';
import { ordinal } from './RecurringCard';
import { Text } from './Type';
import { Card } from './ui';

/** Categories shown before "Show all". */
const FIRST = 5;

const euros = (n: number) => eur(Math.abs(n), 0);

export function SpendCard({ report }: { report: HealthReport }) {
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const m = report.thisMonth;
  const rows = spendRows(report);
  const shown = all ? rows : rows.slice(0, FIRST);
  const max = Math.max(1, ...rows.map((r) => Math.max(r.amount, r.usual ?? 0)));

  const cameIn = spendable(report);
  const upcoming = rows.reduce((sum, r) => sum + r.upcoming, 0);
  const wentOut = m.spent + upcoming;
  const most = Math.max(cameIn, wentOut, 1);
  const moved = m.income - cameIn;

  return (
    <Card style={{ paddingHorizontal: 0, paddingVertical: 0 }}>
      <View style={s.totals}>
        <View style={s.total}>
          <View style={s.line}>
            <Text style={s.name}>{m.expected ? 'Income expected' : 'Came in'}</Text>
            <Text style={s.sum}>{euros(cameIn)}</Text>
          </View>
          <AmountBar value={cameIn} max={most} color={colors.moneyIn} />
        </View>
        <View style={s.total}>
          <View style={s.line}>
            <Text style={s.name}>{upcoming > 0 ? 'Going out' : 'Went out'}</Text>
            <Text style={s.sum}>{euros(wentOut)}</Text>
          </View>
          <AmountBar value={wentOut} upcoming={upcoming} max={most} />
        </View>
        <View style={s.outcome}>
          <Text style={s.result}>
            {m.left < 0 ? `${euros(m.left)} more out than in` : `${euros(m.left)} left`}
            {m.invested > 0 ? `, ${euros(m.invested)} of it invested` : ''}
          </Text>
          <Notes report={report} upcoming={upcoming} moved={moved} />
        </View>
      </View>

      {rows.length ? (
        <>
          {rows.some((r) => r.usual) ? (
            <View style={s.key}>
              <MarkKey label="Your usual month" />
            </View>
          ) : null}
          {shown.map((r) => (
            <Row
              key={r.category}
              row={r}
              max={max}
              report={report}
              open={open === r.category}
              onToggle={() => setOpen((c) => (c === r.category ? null : r.category))}
            />
          ))}
        </>
      ) : null}
      {rows.length > FIRST ? (
        <Pressable
          onPress={() => setAll((v) => !v)}
          role="button"
          aria-expanded={all}
          style={({ pressed }) => [s.more, pressed && { opacity: 0.6 }]}
        >
          <Text style={s.moreText}>
            {all ? 'Show fewer' : `Show all ${rows.length} categories`}
          </Text>
        </Pressable>
      ) : null}
    </Card>
  );
}

/** What else explains the totals: money moved on, bills still to come, and a daily limit. */
function Notes({
  report,
  upcoming,
  moved,
}: {
  report: HealthReport;
  upcoming: number;
  moved: number;
}) {
  const { safe } = report;
  const days = safe.daysLeft - 1;
  return (
    <>
      {moved > 0 ? (
        <Text style={s.note}>After {euros(moved)} moved to your other bank.</Text>
      ) : null}
      {upcoming > 0 ? (
        <Text style={s.note}>{euros(upcoming)} of regular payments are still to come.</Text>
      ) : null}
      {isRunning(report) ? (
        <Text style={s.note}>
          {safe.left > 0
            ? `To still save 10%, spend up to ${euros(safe.left / days)} a day for the next ${days} ${days === 1 ? 'day' : 'days'}.`
            : 'To still save 10% this month, there is nothing left to spend.'}
        </Text>
      ) : null}
    </>
  );
}

function Row({
  row: r,
  max,
  report,
  open,
  onToggle,
}: {
  row: SpendRow;
  max: number;
  report: HealthReport;
  open: boolean;
  onToggle: () => void;
}) {
  const chart = open ? chartOf(report, `category:${r.category}`) : null;
  const note =
    r.upcoming > 0
      ? `${euros(r.upcoming)} due around the ${ordinal(r.dueDay ?? 1)}`
      : r.over > 0
        ? r.usual
          ? `${euros(r.over)} more than usual`
          : 'Nothing in a usual month'
        : r.usual
          ? `Usually ${euros(r.usual)}`
          : null;
  return (
    <View style={s.item}>
      <Pressable
        onPress={onToggle}
        role="button"
        aria-expanded={open}
        accessibilityLabel={`${r.name}, ${euros(r.amount)}. ${note ?? ''}`}
        style={({ pressed }) => [s.row, pressed && { opacity: 0.7 }]}
      >
        <CategoryIcon category={r.category} size={40} />
        <View style={s.rowBody}>
          <View style={s.line}>
            <Text style={s.name}>{r.name}</Text>
            <Text style={s.amount}>{euros(r.amount)}</Text>
          </View>
          <AmountBar value={r.amount} upcoming={r.upcoming} mark={r.usual} max={max} />
          {note ? <Text style={[s.note, r.over > 0 && s.over]}>{note}</Text> : null}
        </View>
        <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
          <Icon name="down" size={18} color={colors.faint} strokeWidth={2} />
        </View>
      </Pressable>
      {open ? (
        <View style={s.detail}>
          {chart ? (
            <ChartView chart={chart} titled={false} />
          ) : (
            <Text style={s.note}>There is not enough history for a chart yet.</Text>
          )}
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  totals: { padding: 16, gap: 14 },
  total: { gap: 5 },
  line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 },
  name: { ...type.body, flexShrink: 1, fontWeight: '600', color: colors.ink },
  sum: { ...type.heading, color: colors.ink },
  outcome: { gap: 3 },
  result: { ...type.body, fontWeight: '700', color: colors.ink },
  note: { ...type.small, color: colors.ink2 },
  over: { fontWeight: '700', color: colors.warn },
  key: {
    marginHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 6,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  item: { paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  rowBody: { flex: 1, minWidth: 0, gap: 4 },
  amount: {
    ...type.body,
    fontWeight: '700',
    color: colors.ink,
  },
  detail: { paddingTop: 4, paddingBottom: 14, paddingLeft: 52 },
  more: {
    minHeight: 48,
    marginTop: 6,
    marginHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreText: { ...type.body, fontWeight: '700', color: colors.green },
});
