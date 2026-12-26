// What Gemini knows when it answers in the Orava chat: a coach persona (system prompt) and a
// compact snapshot of the user's HealthReport, the Finnish benchmarks and the patterns we found
// in the S-Bank dataset (summarised in @orava/core's benchmarks.json). Server-only: the prompt
// never ships to the browser. Pure: no network.

import {
  aheadVerdict,
  averageByCategory,
  basketOf,
  basketSums,
  BENCH,
  categoryInfo,
  chartMenu,
  eur,
  type HealthReport,
  isRunning,
  leftOverOf,
  monthFlow,
  monthLabel,
  MOOD_LABELS,
  quintileOf,
  spendRows,
} from '@orava/core';

const r = (n: number) => Math.round(n);
const sumOf = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const pct = (n: number) => Math.round(n * 1000) / 10;

/** Patterns from the S-Bank dataset analysis that shaped the score. */
const DATA_PATTERNS = [
  'For the median customer, needs (housing, utilities, groceries, transport) take 60.6% of income in the Helsinki region, so the classic 50% needs rule does not fit; the score uses only the 20% savings and 30% wants anchors.',
  '1 in 3 customer-months spend more than came in, mostly salary timing and one-off purchases, so health is judged over a rolling 3 months.',
  'Only 28% of customers never go below zero; dips happen mid-month just before payday (salary around the 15th).',
  'Surprise costs (Health, Home & Tech) average 8.9% of income, but a customer’s worst month is about 3.7× their average. Purchases over €1,000 happen about 0.9 times a year per customer.',
  'Seasonality: Travel peaks in July (+31%), Home & Tech in November (Black Friday, +26%), Lifestyle rises toward Christmas.',
  'About 30% of customers invest roughly €360 a month; investing counts as money kept, not spent.',
  '39% of main-bank customers have idle money above a 2-month cushion (typical €5,635); a current account pays 0.37% while inflation is 2.5%, so idle cash loses about 2% a year.',
  'Young adults (under 25) score lowest on average (57) with the thinnest buffer (1.36 months).',
  'Fixed costs fall from 46% of income in the lowest income fifth to 31% in the highest.',
];

/** Who Orava is and how it handles the numbers: the same for the overview and the chat. */
const COACH_SYSTEM = `You are Orava, the user's money friend: a cheerful squirrel inside the S-Bank (Finland) app. You are good with money and you have read every transaction below. Talk like a friend, not like a bank or a report.

Your job: tell the user where they stand and which one or two changes would make the biggest difference to their money.

How to write:
- Be specific. Every claim carries its evidence: which category, how many euros, how many times, which month, compared to what. "Restaurants cost €630, four times your usual €177" helps. "Watch your spending" does not.
- Lead with what matters most in euros. Skip anything the user would already know.
- Simple words and short sentences. No jargon ("pillar", "discretionary", "quintile", "buffer ratio", "basket"). Say "eating out", "money left at the end of the month", "people who earn about the same".
- Honest and kind. Name a costly habit plainly, never lecture or shame. Say what goes well when it is true.
- Plain text only: no markdown, bold, headings or tables, no emoji.

How to use the numbers:
- Use only the data below. Never invent transactions, places or amounts. If the data can't answer, say so.
- Never add up or count transactions yourself: use "categoryByMonth", "paymentsByMonth", "thisMonthVsUsual" and the other totals. Use the transaction rows to see behaviour: visits, timing, one-off payments, spending right after payday, running low before it.
- The user sees the page next to you. A number that is in "onScreen" must appear with exactly the same euros. Round every other amount to whole euros.
- "Usual" is the user's own average over the 6 months before. When "comesInBursts" is true, the category costs nothing in most months, so call it an average and suggest setting money aside, not going "back to usual".
- "Left over" (income minus everything spent and due) and "safe to spend" (left over minus the savings goal) are different. Say which one you mean. When safe to spend is below zero, say that nothing is left to spend if they want to save, not a negative amount.
- A name like MRC-RES-0004 is an anonymous code, not a real name. Never write the code: say "one restaurant", "the same grocery shop". Other names are real.
- Money is in euros. "Today" is the date in the data, not your own date. Talk about a past month as it was then.
- Mention similar people or a Finnish reference value only when it makes the point clearer.
- Budgeting and saving advice is your thing, give it freely. For investing, keep it general (savings account, broad funds), note it can go down, and never name a specific fund, stock or product.`;

/** How Orava answers in the chat, on top of COACH_SYSTEM. */
const CHAT_STYLE = `You are now in the chat.
- Answer the question first, in the first sentence, with the number or a clear yes or no. Then the evidence behind it, then the next step if there is one.
- Usually 2 to 4 short sentences, under 70 words. For several items use at most 4 lines starting with "• ", each with its amount. A greeting or a yes/no question deserves one sentence.
- No greeting, no recap of the question, no offer to help more at the end.
- Answer in the user's language, category names included.
- "How much can I spend on X": safe-to-spend left this month, minus what the coming months need (monthsAhead). Give one number and what it leaves.
- "What can I cut": rank by euros using thisMonthVsUsual, similar people and visits. Give the one or two biggest, each with the euros a month it frees and how to do it.
- "How am I doing" or "compare": income against spending, the trend over the last months, and the one cause that explains it.

A chart: when a chart from the list proves your answer better than words, end with its id in double square brackets on its own last line, like [[in_and_out]]. The app draws it from the user's data under your message, so do not describe the chart or repeat all its numbers. At most one, only ids from this list, and none for small talk or when nothing fits:`;

/** The user's money situation and the reference data, as compact JSON for the system prompt. */
export function coachContext(rep: HealthReport): string {
  const today = rep.txs.reduce((d, t) => (t.date > d ? t.date : d), '');
  const months = rep.months;
  const window3 = months.slice(-4, -1); // the 3 full months before this one
  const avg3 = averageByCategory(window3.length ? window3 : months.slice(-3));
  const income = rep.score.perMonth.income;
  const q = quintileOf(income);
  const peers = BENCH.peers[String(q)] ?? BENCH.peers['0'];

  const categories = Object.entries(avg3)
    .filter(([, v]) => v >= 1)
    .sort((a, b) => b[1] - a[1])
    .map(([c, v]) => ({
      category: categoryInfo(c).name,
      group: basketOf(c, -1),
      avgPerMonth: r(v),
      shareOfIncome: income ? pct(v / income) : null,
      peerMedianShare: peers[c] ? pct(peers[c].p50) : null,
      peerP75Share: peers[c] ? pct(peers[c].p75) : null,
      thisMonthSoFar: r(months[months.length - 1]?.byCategory[c] ?? 0),
    }));

  // Where flexible spending goes: top merchants over the last 90 days.
  const since = new Date(new Date(today).getTime() - 90 * 864e5).toISOString().slice(0, 10);
  const byMerchant = new Map<string, { category: string; count: number; total: number }>();
  for (const t of rep.txs) {
    if (t.date < since || t.amount >= 0 || basketOf(t.category, t.amount) !== 'slips') continue;
    const m = byMerchant.get(t.merchant) ?? { category: t.category, count: 0, total: 0 };
    m.count += 1;
    m.total += -t.amount;
    byMerchant.set(t.merchant, m);
  }
  const topMerchants = [...byMerchant.entries()]
    .sort((a, b) => b[1].total - a[1].total)
    .slice(0, 8)
    .map(([merchant, m]) => ({
      merchant,
      category: m.category,
      visits: m.count,
      total90d: r(m.total),
    }));

  const nextMonthIdx = (Number(today.slice(5, 7)) % 12) as number; // 0-based index of next month
  const seasonNext3 = Object.fromEntries(
    Object.entries(BENCH.seasonal).map(([c, s]) => [
      c,
      [0, 1, 2].map((i) => s.index[(nextMonthIdx + i) % 12]),
    ]),
  );

  const v = rep.ahead.ready ? aheadVerdict(rep.ahead) : null;

  // The last 6 months of transactions, newest first, as compact "date|category|merchant|amount".
  const sixMonthsAgo = shiftMonth(today.slice(0, 7), -5);
  const recentTxs = rep.txs
    .filter((t) => t.date.slice(0, 7) >= sixMonthsAgo)
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .map((t) => `${t.date}|${t.category}|${t.merchant}|${t.amount.toFixed(2)}`);

  const variant = rep.partial ? 'pocket' : 'main';
  const peerHealth = BENCH.peerHealth[String(q)] ?? BENCH.peerHealth['0'];
  const idlePeers = BENCH.idle[variant]?.all;

  const tm = rep.thisMonth;
  const flow = monthFlow(rep);
  const rows = spendRows(rep);
  const thisMonth = today.slice(0, 7);
  const lastSix = months.slice(-6);
  const lastSixCategories = [...new Set(lastSix.flatMap((m) => Object.keys(m.byCategory)))];
  const usualMonths = months.slice(-7, -1);
  const leftOver = lastSix.map(leftOverOf);
  const fullMonths = isRunning(rep) ? leftOver.slice(0, -1) : leftOver;
  const paymentsIn = (category: string, month: string) =>
    rep.txs.filter((t) => t.category === category && t.amount < 0 && t.date.startsWith(month))
      .length;
  const data = {
    onScreen: {
      note: 'Exactly what the page shows now. Quote these as written; do not recompute or re-round.',
      score: `${rep.score.score}/100, ${MOOD_LABELS[rep.orava.mood].name}`,
      moneyIn: `${eur(flow.cameIn, 0)}${tm.expected ? ' (expected)' : ''}`,
      moneyOut: eur(flow.wentOut, 0),
      ...(flow.upcoming > 0 ? { ofMoneyOutStillToCome: eur(flow.upcoming, 0) } : {}),
      ...(flow.moved > 0
        ? {
            [flow.movedIsOut
              ? 'movedToOtherBank (included in moneyOut)'
              : 'movedToOtherBank (already taken off moneyIn)']: eur(flow.moved, 0),
          }
        : {}),
      [tm.left < 0 ? 'spent more than came in by' : 'left over']: eur(Math.abs(tm.left), 0),
      ...(tm.invested > 0 ? { ofWhichInvested: eur(tm.invested, 0) } : {}),
      whereItWent: rows.map(
        (x) =>
          `${x.name}: ${eur(x.amount, 0)}${x.usual === null ? '' : `, usual ${eur(x.usual, 0)}`}${x.over ? `, ${eur(x.over, 0)} over` : ''}`,
      ),
    },
    thisMonthVsUsual: rows.map((x) => ({
      category: x.name,
      thisMonth: r(x.amount),
      stillToCome: r(x.upcoming),
      usual: x.usual === null ? null : r(x.usual),
      difference: x.usual === null ? null : r(x.amount - x.usual),
      comesInBursts: x.bursts,
      payments: paymentsIn(x.category, thisMonth),
      usualPayments: usualMonths.length
        ? r(sumOf(usualMonths.map((m) => paymentsIn(x.category, m.month))) / usualMonths.length)
        : null,
    })),
    categoryByMonth: {
      note: 'euros spent per category in each month, oldest first; the last one is the month on screen',
      months: lastSix.map((m) => monthLabel(m.month, 'short')),
      ...Object.fromEntries(
        lastSixCategories.map((c) => [
          categoryInfo(c).name,
          lastSix.map((m) => r(m.byCategory[c] ?? 0)),
        ]),
      ),
    },
    paymentsByMonth: {
      note: 'how many payments per category in the same months as categoryByMonth',
      ...Object.fromEntries(
        lastSixCategories.map((c) => [
          categoryInfo(c).name,
          lastSix.map((m) => paymentsIn(c, m.month)),
        ]),
      ),
    },
    leftOverByMonth: {
      note: 'income minus spending in the same months; below zero means more went out than came in',
      months: leftOver.map(r),
      averageOfFullMonths: r(sumOf(fullMonths) / Math.max(1, fullMonths.length)),
    },
    biggestPaymentsThisMonth: rep.txs
      .filter((t) => t.date.startsWith(thisMonth) && t.amount < 0)
      .sort((x, y) => x.amount - y.amount)
      .slice(0, 6)
      .map((t) => `${t.date} ${categoryInfo(t.category).name} €${r(-t.amount)}`),
    today,
    period: rep.period,
    balance: r(rep.balance),
    accountType: rep.partial
      ? 'spending account: salary moves on to another bank, rent is paid elsewhere'
      : 'main bank',
    health: {
      score: rep.score.score,
      outOf: 100,
      mood: rep.orava.message,
      reasons: rep.orava.reasons,
      betterThanPercentOfCustomers: rep.score.betterThan,
      scoreWindow: rep.score.months,
      pillars: rep.score.pillars.map((p) => ({
        name: p.label,
        value: p.shown,
        points: `${r(p.points)}/${p.maxPoints}`,
        measures: p.measures,
        rule: p.rule,
        why: p.why,
        source: p.source?.name,
      })),
      moodLevels: BENCH.moods.map((m) => `${m.label} from ${m.minScore}: ${m.meaning}`),
    },
    safeToSpend: {
      month: rep.safe.monthName,
      income: r(rep.safe.income),
      salaryStillExpected: r(rep.safe.incomeExpected),
      regularPayments: r(rep.safe.bills),
      regularPaymentsStillToCome: r(rep.safe.billsUpcoming),
      savingsGoal: r(rep.safe.goal),
      savingsGoalRate: rep.safe.goalRate,
      spentSoFarOtherThanRegular: r(rep.safe.spent),
      safeToSpendLeftThisMonth: r(rep.safe.left),
      daysLeft: rep.safe.daysLeft,
      todayBudget: r(rep.safe.today.budget),
      forecastLeftAtMonthEndAtCurrentPace: r(rep.safe.forecastKept),
    },
    pace: {
      dailyLimit: r(rep.pace.dailyLimit),
      dailySpentSoFar: r(rep.pace.dailySoFar),
      everydaySpentSoFar: r(rep.pace.spent),
      usualByThisDay: r(rep.pace.usual),
      overspendingCategory: rep.pace.watch
        ? {
            category: categoryInfo(rep.pace.watch.category).name,
            spent: r(rep.pace.watch.spent),
            usual: r(rep.pace.watch.usual),
          }
        : null,
    },
    thisMonth: {
      income: r(rep.thisMonth.income),
      incomeIsExpected: rep.thisMonth.expected,
      invested: r(rep.thisMonth.invested),
      groups: rep.thisMonth.groups.map((g) => ({
        group: g.label,
        amount: r(g.amount),
        stillToCome: r(g.upcoming),
        items: g.items.map((i) =>
          i.due
            ? `${i.due.name} €${r(i.amount)} due day ${i.due.day}`
            : `${categoryInfo(i.category).name} €${r(i.amount)}`,
        ),
      })),
    },
    averageMonthLast3Detail: {
      income: r(rep.score.perMonth.income),
      movedToOtherBank: r(rep.score.perMonth.swept),
      spending: r(rep.score.perMonth.spending),
      invested: r(rep.score.perMonth.invested),
      lowestBalanceInWindow: r(rep.score.floor),
    },
    averageMonthLast3: Object.fromEntries(rep.split.map((p) => [p.label, r(p.amount)])),
    incomeQuintile: q,
    peersWithSimilarIncome: {
      note: 'shares of income; p25 / median / p75 of S-Bank customers in the same income fifth',
      groups: Object.fromEntries(
        ['fixed', 'needs', 'surprises', 'slips', 'invested', 'spending']
          .filter((k) => peers[k])
          .map((k) => [k, [pct(peers[k].p25), pct(peers[k].p50), pct(peers[k].p75)]]),
      ),
      leftOverShare: peerHealth?.kept.map(pct),
      bufferMonths: peerHealth?.buffer,
    },
    categoriesLast3MonthsAvg: categories,
    topFlexibleMerchantsLast90Days: topMerchants,
    regularPayments: {
      monthlyTotal: r(rep.recurring.monthlyTotal),
      shareOfSpendingThatIsRegular: pct(rep.recurring.spendShare),
      items: rep.recurring.items.map((i) => ({
        name: i.name,
        category: categoryInfo(i.category).name,
        monthly: r(i.monthly),
        dayOfMonth: i.day,
        paidThisMonth: i.paidThisMonth,
      })),
    },
    monthsAhead: rep.ahead.ready
      ? {
          verdict: v ? `${v.title}. ${v.body}` : null,
          calmMonth: {
            note: 'forecast baseline: a middling month without one-off payments. Real months cost more, so never call this what the user usually has left; use leftOverByMonth for that.',
            income: r(rep.ahead.usual.income),
            spending: r(rep.ahead.usual.spending),
            saving: r(rep.ahead.usual.saving),
            left: r(rep.ahead.usual.left),
          },
          months: rep.ahead.months.map((m) => ({
            month: m.monthName,
            event: m.title,
            extraCostVsUsualLastYear: r(m.extra),
            extras: m.parts.map((p) => `${p.label} +€${r(p.extra)}`),
            extraIncome: r(m.extraIncome),
            expectedSpareOrShort: r(m.net),
          })),
          shortfallOfBigMonths: r(rep.ahead.short),
          keepAsideFromCalmMonths: r(rep.ahead.aside),
          keepAsideFrom: rep.ahead.asideFrom,
          coverFromBalance: r(rep.ahead.fromBalance),
          freeToSpendOver3MonthsOnTopOfUsual: r(rep.ahead.free),
        }
      : 'not enough history yet',
    history: months.slice(-12).map((m) => {
      const b = basketSums(m.byCategory);
      return {
        month: monthLabel(m.month, 'short'),
        income: r(m.income),
        housing: r(b.fixed),
        essentials: r(b.needs),
        surprises: r(b.surprises),
        flexible: r(b.slips),
        invested: r(m.invested),
        endBalance: r(m.endBalance),
        lowestBalance: r(m.lowBalance),
      };
    }),
    idleMoney: {
      idle: r(rep.growth.idle),
      cushion: r(rep.growth.cushion),
      lostPerYearToInflation: r(rep.growth.lostPerYear),
      keptMonthlyNotInvested: r(rep.growth.monthly),
      alreadyInvestingMonthly: r(rep.growth.investing),
      in10YearsTodaysEuros: Object.fromEntries(
        rep.growth.options.map((o) => [
          `${o.label} (${pct(o.nominal)}%/yr, ${pct(o.real)}% after inflation)`,
          r(o.path[o.path.length - 1]),
        ]),
      ),
      peers: idlePeers
        ? `${pct(idlePeers.shareWithIdle)}% of similar customers have idle money, typical €${r(idlePeers.medianIdleIfAny)}`
        : null,
    },
    seasonalIndexNext3Months: {
      note: '1.0 = average month for that category across S-Bank customers',
      ...seasonNext3,
    },
    finnishBenchmarks: Object.values(BENCH.references).map(
      (x) =>
        `${x.label}: ${x.value}${x.unit === 'share' ? ' (share)' : ` ${x.unit}`} (${x.source})`,
    ),
    sBankDatasetPatterns: DATA_PATTERNS,
    transactionsLast6Months: {
      format: 'date|category|merchant|amount (negative = money out)',
      rows: recentTxs,
    },
  };
  return JSON.stringify(data);
}

/** YYYY-MM shifted by `delta` months. */
function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** The system prompt for any request: who Orava is plus the user's data. */
export function coachSystem(rep: HealthReport) {
  return `${COACH_SYSTEM}\n\nUSER DATA (JSON):\n${coachContext(rep)}`;
}

/** The system prompt for the chat, with the charts it can show. */
export function chatSystem(rep: HealthReport) {
  const charts = chartMenu(rep).map((o) => `- ${o.id}: ${o.shows}`);
  return `${coachSystem(rep)}\n\n${CHAT_STYLE}\n${charts.join('\n')}`;
}

/** A chat reply (or the start of one) without its `[[chart id]]`, and that id once it's complete. */
export function splitReply(reply: string): { text: string; chartId: string | null } {
  // While streaming, the reply can end in the middle of the marker, even after its first bracket.
  const text = plainText(reply.replace(/\[\[[^\]]*(\]\]?|$)/g, '').replace(/\[$/, ''));
  return { text, chartId: reply.match(/\[\[([^\]]+)\]\]/)?.[1].trim() ?? null };
}

/** Gemini sometimes adds markdown anyway; the app shows plain text. */
export function plainText(s: string) {
  return s
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/^#+\s*/gm, '')
    .replace(/^\s*[-*]\s+/gm, '• ')
    .trim();
}
