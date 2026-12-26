// Where a month's money went: its totals, and one row per category next to what that category
// usually costs. Pure.

import { categoryInfo } from './categories';
import type { HealthReport } from './health';
import { averageByCategory, inAndOutOf, sum } from './months';

/** Full months behind "usual". */
const USUAL_MONTHS = 6;
/** Fewer full months than this say nothing about what is usual. */
const MIN_USUAL_MONTHS = 2;
/** A row is over its usual from this many euros and this share above it. */
const OVER_EUR = 10;
const OVER_SHARE = 0.1;

export interface SpendRow {
  category: string;
  name: string;
  /** Spent so far, plus `upcoming`. */
  amount: number;
  /** Of `amount`: regular payments that haven't left yet. */
  upcoming: number;
  /** Typical day of the first payment still to come. */
  dueDay: number | null;
  /** Average month over the 6 months before; null without enough history. */
  usual: number | null;
  /** It cost nothing in most of the months before (a trip, a dentist), so "usual" is an average of bursts. */
  bursts: boolean;
  /** How far above usual, when it's worth mentioning; otherwise 0. */
  over: number;
}

/** The month's totals, as Money health shows them and as the AI quotes them. */
export interface MonthFlow {
  /** Income, minus money moved to another bank (unless `movedIsOut`). */
  cameIn: number;
  /** Spent so far plus `upcoming` (plus `moved` when `movedIsOut`). */
  wentOut: number;
  /** Of `wentOut`: regular payments that haven't left yet. */
  upcoming: number;
  /** Money moved to another bank. */
  moved: number;
  /** More was moved than came in, so it can't come off the income: it counts as going out. */
  movedIsOut: boolean;
}

/** `cameIn` minus `wentOut` is always `thisMonth.left`. */
export function monthFlow(rep: HealthReport): MonthFlow {
  const { income, spent, groups } = rep.thisMonth;
  const moved = groups.find((g) => g.key === 'moved')?.amount ?? 0;
  const upcoming = sum(groups.map((g) => g.upcoming));
  return { ...inAndOutOf(income, moved, spent + upcoming), upcoming, moved };
}

/** The month's spending by category, largest first. Money moved to another bank isn't spending. */
export function spendRows(rep: HealthReport): SpendRow[] {
  const before = rep.months.slice(-1 - USUAL_MONTHS, -1);
  const averages = before.length >= MIN_USUAL_MONTHS ? averageByCategory(before) : null;

  const rows = new Map<string, SpendRow>();
  for (const group of rep.thisMonth.groups) {
    for (const item of group.items) {
      const row = rows.get(item.category) ?? {
        category: item.category,
        name: categoryInfo(item.category).name,
        amount: 0,
        upcoming: 0,
        dueDay: null,
        usual: averages ? Math.max(0, averages[item.category] ?? 0) : null,
        bursts:
          before.filter((m) => (m.byCategory[item.category] ?? 0) > 0).length < before.length / 2,
        over: 0,
      };
      row.amount += item.amount;
      if (item.due) {
        row.upcoming += item.amount;
        row.dueDay = Math.min(row.dueDay ?? 31, item.due.day);
      }
      rows.set(item.category, row);
    }
  }
  for (const row of rows.values()) {
    if (row.usual === null) continue;
    const over = row.amount - row.usual;
    if (over >= Math.max(OVER_EUR, row.usual * OVER_SHARE)) row.over = over;
  }
  return [...rows.values()].sort((a, b) => b.amount - a.amount);
}
