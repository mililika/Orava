// Orava's read of a month: the verdict, the one thing to do next, and what stands out, each with
// a chart. The AI writes it (apps/server/src/ai/overview.ts); `builtInOverview()` writes the same
// shape from fixed rules, for older months and whenever there is no AI. Pure.

import { aheadVerdict } from './ahead';
import { basketOf } from './baskets';
import { type Chart, chartOf, isRunning } from './charts';
import { eur } from './format';
import type { HealthReport } from './health';
import { basketSums, sum } from './months';
import { type SpendRow, spendRows } from './spending';

export interface Insight {
  tone: 'good' | 'watch';
  title: string;
  text: string;
  chart: Chart | null;
}

export interface Overview {
  /** The verdict in one short sentence, with the number that matters most. */
  headline: string;
  /** Why, in one or two sentences. */
  detail: string;
  /** The one change that helps most. */
  action: { title: string; text: string };
  insights: Insight[];
  /** Questions worth asking next, in the user's words. */
  questions: string[];
}

const e = (n: number) => eur(Math.abs(n), 0);
/** Spending within this share of income counts as breaking even. */
const EVEN = 0.01;
/** Keeping this share of income is the goal the score uses. */
const KEPT_GOAL = 0.2;
/** A category this far above its usual, as a share of income, is worth a sentence. */
const NOTABLE = 0.025;

export function builtInOverview(rep: HealthReport): Overview {
  const rows = spendRows(rep);
  const over = rows
    .filter((r) => r.over > rep.score.perMonth.income * NOTABLE)
    .sort((a, b) => b.over - a.over);
  return {
    headline: headlineOf(rep),
    detail: detailOf(rep, over[0]),
    action: actionOf(rep, rows, over),
    insights: insightsOf(rep, over[0]),
    questions: questionsOf(rep, over[0]),
  };
}

/** Income and spending so close that the gap itself says nothing. */
export function brokeEven(rep: HealthReport): boolean {
  const income = spendable(rep);
  return income > 0 && Math.abs(rep.thisMonth.left) < income * EVEN;
}

/** Months in the 6-month charts that spent more than came in, a running month left out. */
export function monthsOverIncome(rep: HealthReport): { over: number; of: number; kept: number } {
  const months = rep.months.slice(-6, isRunning(rep) ? -1 : undefined);
  const nets = months.map((m) => m.income - m.sweptOut - basketSums(m.byCategory).spending);
  return { over: nets.filter((n) => n < 0).length, of: nets.length, kept: sum(nets) };
}

/** What comes in and stays: income minus money moved on to another bank. */
export function spendable(rep: HealthReport): number {
  const moved = rep.thisMonth.groups.find((g) => g.key === 'moved')?.amount ?? 0;
  return rep.thisMonth.income - moved;
}

function headlineOf(rep: HealthReport): string {
  const { left, name } = rep.thisMonth;
  const income = spendable(rep);
  const daysLeft = rep.safe.daysLeft - 1;
  if (rep.balance < 0) return `Your balance is ${e(rep.balance)} below zero`;
  if (income <= 0) return `Nothing came in during ${name}`;
  if (brokeEven(rep)) return `You used up all of ${name}’s income`;
  if (left < 0) {
    return isRunning(rep)
      ? `You’re already ${e(left)} over ${name}’s income`
      : `You spent ${e(left)} more than came in`;
  }
  if (isRunning(rep)) {
    return `${e(left)} left with ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} to go`;
  }
  return `You kept ${e(left)} of ${name}’s income`;
}

function detailOf(rep: HealthReport, top: SpendRow | undefined): string {
  const driver = top
    ? `You spent ${e(top.amount)} on ${top.name.toLowerCase()}, against a usual ${e(top.usual ?? 0)}.`
    : 'No category went far above its usual.';
  const now = rep.months.at(-1);
  const then = rep.months.at(-4);
  const change = now && then ? now.endBalance - then.endBalance : 0;
  if (Math.abs(change) < 50) return driver;
  return `${driver} Your balance has ${change < 0 ? 'fallen' : 'grown'} by ${e(change)} in three months.`;
}

function actionOf(rep: HealthReport, rows: SpendRow[], over: SpendRow[]): Overview['action'] {
  const { name } = rep.thisMonth;
  const p = rep.score.perMonth;
  const kept = p.income > 0 ? (p.income - p.swept - p.spending) / p.income : 0;
  const flexible = (r: SpendRow) => basketOf(r.category, -1) === 'slips';

  const cut = over.find(flexible);
  if (cut?.usual && cut.bursts) {
    return {
      title: `Set aside ${e(cut.usual)} a month for ${cut.name.toLowerCase()}`,
      text: `It comes in bursts, like ${e(cut.amount)} in ${name}. Averaged over the months before, it costs you about ${e(cut.usual)} a month.`,
    };
  }
  if (cut?.usual && (kept < KEPT_GOAL || cut.over > p.income * 0.05)) {
    return {
      title: `Bring ${cut.name.toLowerCase()} back to ${e(cut.usual)} a month`,
      text: `That is your own usual. Compared with ${name}, it leaves you about ${e(cut.over)} more.`,
    };
  }
  const biggest = rows.find(flexible);
  if (biggest && kept < KEPT_GOAL / 2) {
    return {
      title: `Take ${e(biggest.amount * 0.2)} off ${biggest.name.toLowerCase()} next month`,
      text: `At ${e(biggest.amount)}, it was your largest flexible cost in ${name}. A fifth less is a first step.`,
    };
  }
  if (rep.growth.idle >= 100) {
    return {
      title: `Find a better place for ${e(rep.growth.idle)}`,
      text: 'It has sat untouched for three months, on top of a two-month cushion. A savings account usually pays more than a current account.',
    };
  }
  if (rep.ahead.ready && !rep.finished) {
    const v = aheadVerdict(rep.ahead);
    return { title: v.title, text: v.body };
  }
  return {
    title: 'Keep this pace',
    text: `Over the last three months, ${Math.round(kept * 100)}% of your income stayed with you.`,
  };
}

function insightsOf(rep: HealthReport, top: SpendRow | undefined): Insight[] {
  const { name } = rep.thisMonth;
  const list: Insight[] = [];

  if (top) {
    list.push({
      tone: 'watch',
      title: `${top.name} ran ${e(top.over)} over`,
      text: `${e(top.amount)} in ${name}. Your average over the months before is ${e(top.usual ?? 0)}.`,
      chart: chartOf(rep, `category:${top.category}`),
    });
  }

  const { over, of, kept } = monthsOverIncome(rep);
  if (of >= 3) {
    list.push({
      tone: kept < 0 || over > of / 2 ? 'watch' : 'good',
      title: over
        ? `Spending beat income in ${over} of ${of} months`
        : `Income covered spending ${of} months in a row`,
      text:
        kept < 0
          ? `Altogether, ${e(kept)} more went out than came in.`
          : `Altogether, you kept ${e(kept)}.`,
      chart: chartOf(rep, 'in_and_out'),
    });
  }

  const buffer = rep.score.pillars.find((p) => p.key === 'buffer' || p.key === 'cushion');
  if (buffer) {
    const safe = buffer.value >= 2;
    list.push({
      tone: safe ? 'good' : 'watch',
      title: `Your balance covers ${buffer.shown} of spending`,
      text: safe
        ? 'Two months or more is the safe zone.'
        : 'Two months is the safe zone to aim for.',
      chart: chartOf(rep, 'balance'),
    });
  }
  return list;
}

function questionsOf(rep: HealthReport, top: SpendRow | undefined): string[] {
  return [
    top ? `What pushed ${top.name.toLowerCase()} up?` : `Where did my money go?`,
    'What can I cut next month?',
    rep.finished ? 'How did this month compare?' : 'What’s coming up?',
  ];
}
