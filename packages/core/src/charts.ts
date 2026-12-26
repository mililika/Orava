// The charts Orava can show, built from the user's own data. Pure.
//
// The AI never draws a chart or sends numbers for one: it picks an id from `chartMenu()`, and
// `chartOf()` builds that chart here. So a chart always matches the account.

import { BENCH, quintileOf } from './benchmarks';
import { categoryInfo } from './categories';
import type { HealthReport } from './health';
import { averageByCategory, basketSums, inAndOutOf, monthLabel } from './months';
import { spendRows } from './spending';

/** What a series is about, so the app gives money in and money out the same colour everywhere. */
export type SeriesRole = 'in' | 'out' | 'balance' | 'compare';

export interface ChartSeries {
  name: string;
  role: SeriesRole;
  /** Euros, one per label. */
  values: number[];
}

export interface Chart {
  /**
   * columns: one group per label, along time. line: one series over time.
   * bars: one row per label; a `compare` series is drawn as a marker on the row.
   */
  form: 'columns' | 'line' | 'bars';
  title: string;
  labels: string[];
  series: ChartSeries[];
  /** A level to compare the columns with, e.g. the usual month. */
  reference: { label: string; value: number } | null;
  /** Something to know when reading it, e.g. that the last month is still running. */
  note: string | null;
}

export interface ChartOption {
  id: string;
  /** What it shows, for the AI to choose by. */
  shows: string;
}

const MONTHS = 6;
const ROWS = 5;
const CATEGORY = 'category:';
/** Smaller categories are noise, so the AI isn't offered a chart of them. */
const MIN_CATEGORY_EUR = 20;

const euros = (n: number) => Math.round(n);

/** The charts that make sense for this report. */
export function chartMenu(rep: HealthReport): ChartOption[] {
  const menu: ChartOption[] = [];
  if (rep.months.length >= 2) {
    menu.push(
      { id: 'in_and_out', shows: 'money in against money spent, month by month' },
      { id: 'balance', shows: 'the account balance at the end of each month' },
    );
  }
  if (spendRows(rep).some((r) => r.usual !== null)) {
    menu.push({ id: 'vs_usual', shows: 'this month’s biggest categories against their usual' });
  }
  if (rep.score.perMonth.income > 0 && !rep.partial) {
    menu.push({
      id: 'vs_similar',
      shows: 'monthly spending against people who earn about the same',
    });
  }
  if (rep.ahead.ready && !rep.finished) {
    menu.push({ id: 'coming_months', shows: 'what each of the next 3 months leaves or lacks' });
  }
  if (rep.months.length >= 2) {
    const recent = averageByCategory(rep.months.slice(-MONTHS));
    for (const [category, amount] of Object.entries(recent).sort((a, b) => b[1] - a[1])) {
      if (amount < MIN_CATEGORY_EUR) continue;
      menu.push({
        id: `${CATEGORY}${category}`,
        shows: `${categoryInfo(category).name} spending, month by month`,
      });
    }
  }
  return menu;
}

/** The chart with this id, or null when it isn't on the report's menu. */
export function chartOf(rep: HealthReport, id: string | null | undefined): Chart | null {
  if (!id || !chartMenu(rep).some((o) => o.id === id)) return null;
  if (id.startsWith(CATEGORY)) return categoryChart(rep, id.slice(CATEGORY.length));
  switch (id) {
    case 'in_and_out':
      return inAndOut(rep);
    case 'balance':
      return balance(rep);
    case 'vs_usual':
      return vsUsual(rep);
    case 'vs_similar':
      return vsSimilar(rep);
    case 'coming_months':
      return comingMonths(rep);
    default:
      return null;
  }
}

const lastMonths = (rep: HealthReport) => rep.months.slice(-MONTHS);
const labelsOf = (rep: HealthReport) =>
  lastMonths(rep).map((m) => monthLabel(m.month, 'short').slice(0, 3));

/** The newest month with days still to come: its totals aren't comparable to a full month yet. */
export const isRunning = (rep: HealthReport) => !rep.finished && rep.safe.daysLeft > 1;
const runningNote = (rep: HealthReport) =>
  isRunning(rep) ? `${rep.thisMonth.name} isn’t over yet.` : null;

function inAndOut(rep: HealthReport): Chart {
  const months = lastMonths(rep).map((m) =>
    inAndOutOf(m.income, m.sweptOut, basketSums(m.byCategory).spending),
  );
  return {
    form: 'columns',
    title: 'Money in and out',
    labels: labelsOf(rep),
    series: [
      { name: 'In', role: 'in', values: months.map((m) => euros(m.cameIn)) },
      {
        name: 'Out',
        role: 'out',
        values: months.map((m) => euros(m.wentOut)),
      },
    ],
    reference: null,
    note: runningNote(rep),
  };
}

function balance(rep: HealthReport): Chart {
  return {
    form: 'line',
    title: 'Balance at the end of the month',
    labels: labelsOf(rep),
    series: [
      {
        name: 'Balance',
        role: 'balance',
        values: lastMonths(rep).map((m) => euros(m.endBalance)),
      },
    ],
    reference: null,
    note: runningNote(rep),
  };
}

/** One category's last months, whatever its size; null without at least two months. */
export function categoryChart(rep: HealthReport, category: string): Chart | null {
  if (rep.months.length < 2) return null;
  const usual = spendRows(rep).find((r) => r.category === category)?.usual;
  const before = rep.months.slice(-1 - MONTHS, -1);
  const value = usual ?? averageByCategory(before)[category] ?? 0;
  return {
    form: 'columns',
    title: `${categoryInfo(category).name} by month`,
    labels: labelsOf(rep),
    series: [
      {
        name: categoryInfo(category).name,
        role: 'out',
        // A month with more refunds than purchases counts as nothing spent.
        values: lastMonths(rep).map((m) => Math.max(0, euros(m.byCategory[category] ?? 0))),
      },
    ],
    reference: value > 0 ? { label: 'Usual', value: euros(value) } : null,
    note: runningNote(rep),
  };
}

function vsUsual(rep: HealthReport): Chart {
  const rows = spendRows(rep).slice(0, ROWS);
  return {
    form: 'bars',
    title: `${rep.thisMonth.name} against your usual`,
    labels: rows.map((r) => r.name),
    series: [
      { name: rep.thisMonth.name, role: 'out', values: rows.map((r) => euros(r.amount)) },
      { name: 'Usual', role: 'compare', values: rows.map((r) => euros(r.usual ?? 0)) },
    ],
    reference: null,
    note: runningNote(rep),
  };
}

/** Average month of the score window against the median share of people in the same income fifth. */
function vsSimilar(rep: HealthReport): Chart {
  const income = rep.score.perMonth.income;
  const peers = BENCH.peers[String(quintileOf(income))] ?? BENCH.peers['0'];
  const mine = averageByCategory(rep.months.slice(-rep.score.months.length));
  const rows = Object.entries(mine)
    .filter(([c, v]) => v > 0 && peers[c])
    .sort((a, b) => b[1] - a[1])
    .slice(0, ROWS);
  return {
    form: 'bars',
    title: 'Your month against similar incomes',
    labels: rows.map(([c]) => categoryInfo(c).name),
    series: [
      { name: 'You', role: 'out', values: rows.map(([, v]) => euros(v)) },
      {
        name: 'Similar incomes',
        role: 'compare',
        values: rows.map(([c]) => euros(peers[c].p50 * income)),
      },
    ],
    reference: null,
    note: null,
  };
}

export function comingMonths(rep: HealthReport): Chart {
  return {
    form: 'columns',
    title: 'Left over after usual spending',
    labels: rep.ahead.months.map((m) => m.monthName.slice(0, 3)),
    series: [{ name: 'Left over', role: 'in', values: rep.ahead.months.map((m) => euros(m.net)) }],
    reference: null,
    note: null,
  };
}
