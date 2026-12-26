// The prompt for Orava's month overview (the Orava card on Home and the top of Money health), the
// JSON shape Gemini answers in, and turning that reply into the overview the app shows.

import {
  brokeEven,
  chartMenu,
  chartOf,
  eur,
  type HealthReport,
  monthName,
  monthsOverIncome,
  type Overview,
} from '@orava/core';
import { z } from 'zod';

import { plainText } from './coach.js';

const MAX_INSIGHTS = 3;
const MAX_QUESTIONS = 3;
const NO_CHART = 'none';

/** The page has its own section with the coming months, so an insight shouldn't repeat that chart. */
const menuOf = (rep: HealthReport) => chartMenu(rep).filter((o) => o.id !== 'coming_months');

/** Gemini's response schema (OpenAPI-style). `chart` is an id from the report's chart menu. */
export function overviewSchema(rep: HealthReport) {
  const text = { type: 'STRING' };
  const charts = [...menuOf(rep).map((o) => o.id), NO_CHART];
  return {
    type: 'OBJECT',
    properties: {
      headline: text,
      detail: text,
      insights: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            tone: { type: 'STRING', enum: ['good', 'watch'] },
            title: text,
            text,
            chart: { type: 'STRING', enum: charts },
          },
          required: ['tone', 'title', 'text', 'chart'],
          propertyOrdering: ['tone', 'title', 'text', 'chart'],
        },
      },
      action: {
        type: 'OBJECT',
        properties: { title: text, text },
        required: ['title', 'text'],
        propertyOrdering: ['title', 'text'],
      },
      questions: { type: 'ARRAY', items: text },
    },
    required: ['headline', 'detail', 'insights', 'action', 'questions'],
    propertyOrdering: ['headline', 'detail', 'insights', 'action', 'questions'],
  };
}

const Line = z.string().trim().min(1);
const Reply = z.object({
  headline: Line,
  detail: Line,
  insights: z
    .array(
      z.object({ tone: z.enum(['good', 'watch']), title: Line, text: Line, chart: z.string() }),
    )
    .min(1),
  action: z.object({ title: Line, text: Line }),
  questions: z.array(Line),
});

/** Gemini's JSON as an overview, its chart ids replaced by charts of the user's own data. */
export function readOverview(json: string, rep: HealthReport): Overview {
  const parsed = Reply.safeParse(JSON.parse(json));
  // A reply in the wrong shape is Gemini's fault, not the request's: a plain Error (500).
  if (!parsed.success) throw new Error('Gemini’s overview reply has the wrong shape.');
  const { headline, detail, insights, action, questions } = parsed.data;
  const used = new Set<string>();
  return {
    // Shown as a heading, so without the full stop a sentence ends with.
    headline: title(headline),
    detail: plainText(detail),
    action: { title: title(action.title), text: plainText(action.text) },
    insights: insights.slice(0, MAX_INSIGHTS).map((i) => {
      // The same chart twice says nothing new.
      const chart = used.has(i.chart) ? null : chartOf(rep, i.chart);
      used.add(i.chart);
      return { tone: i.tone, title: title(i.title), text: plainText(i.text), chart };
    }),
    questions: questions.slice(0, MAX_QUESTIONS).map(plainText),
  };
}

const title = (s: string) => plainText(s).replace(/\.$/, '');

/** `latest`: the newest month in the data. */
export function overviewPrompt(rep: HealthReport, month: string, latest: boolean): string {
  const running = latest && rep.safe.daysLeft > 1;
  const when = running
    ? `${monthName(month)}, which has ${rep.safe.daysLeft - 1} days to go. Say "so far" when you give a total, and never compare it to a full month as if the month were over.`
    : `${monthName(month)}. The month is complete, so use the past tense.`;
  const { over, of, kept } = monthsOverIncome(rep);
  const trend = `Over the last ${of} full months, spending was above income in ${over}, and altogether ${eur(Math.abs(kept), 0)} ${kept < 0 ? 'more went out than came in' : 'was kept'}. That sum covers ${of} months: whenever you use it, say "over ${of} months" right next to it, or it reads as this month's result.`;
  const example =
    kept < 0
      ? `Spending beat income in ${over} of ${of} months`
      : `You kept ${eur(kept, 0)} over ${of} months`;
  const even = brokeEven(rep)
    ? `\nThis month income and spending were practically equal. The gap of ${eur(Math.abs(rep.thisMonth.left), 0)} is not news, so don't put it in the headline. Lead with the trend and name its period, for example "${example}", and say in the detail that this month came out even.`
    : '';
  // Little to gain from trimming when spending is fine and money sits still.
  const idle =
    kept > 0 && rep.growth.idle >= 500
      ? `\nThey spend less than they earn, and ${eur(rep.growth.idle, 0)} has sat untouched on the account for three months, on top of a two-month cushion. The action is about that money (moving part of it to a savings account), unless a category far over its usual costs them more than €100 a month.`
      : '';
  return `Write the overview the user sees first when they open the app. It is about ${when}
${trend}${even}${idle}

They look at it for five seconds. After reading it they should know: did I live within my income, what made the difference, and what is the one thing to do now. A friend who had just read all their transactions would tell them something they had not noticed. Do that.

Before writing, compare: this month against the usual of each category, the last 6 months of income against spending, the direction of the balance, the biggest single payments, how often they go to the same kind of place, similar incomes, and the months ahead. Pick by euros at stake, not by what is easiest to say.

Reply as JSON:
- headline: the verdict, 4 to 9 words, with the one number that matters most. Good: "You spent €1,028 more than came in". Bad: "A tight month, watch your spending".
- detail: 1 or 2 sentences, at most 26 words. What caused it, with names and euros, then what it means for the balance. Never claim one purchase used up the whole income: compare it with its usual.
- insights: 2 or 3, the most euros first, each about a different thing. The page already has a section about the next 3 months, so do not write an insight about them. Include a good one when something is truly going well, and do not repeat the headline.
  - tone: "good" or "watch".
  - title: the finding, at most 9 words, with a number.
  - text: 1 or 2 sentences, at most 35 words, with the evidence: how many times, when, compared to what. Say what explains it only if the transactions show it.
  - chart: the id of the chart that proves this finding, or "${NO_CHART}". Use each at most once.
- action: the one change that helps most in euros. Never one worth less than €50 a month when there is a bigger one.
  - title: starts with a verb, at most 9 words, with an amount or a limit. Example: "Keep restaurants under €180 in October".
  - Pick the amount like this. A category far above its usual: go back to the usual, and what it frees is this month minus the usual. A category that comes in bursts: set aside its full monthly average. Otherwise: at most a third below the usual. Name the category, not "flexible spending".
  - text: at most 30 words. How to do it in daily life, and what it leaves them each month. The amount must follow from the data (spent minus usual, or minus what similar people spend). Not possible for a cost they cannot choose, like a dentist: then plan for it instead.
- questions: 3 short questions the user would want to ask next about this month, in their own voice, at most 7 words each.

Charts you can point to (id: what it shows):
${menuOf(rep)
  .map((o) => `- ${o.id}: ${o.shows}`)
  .join('\n')}`;
}
