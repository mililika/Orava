// Money health, Orava's own screen: the verdict on the month and its score, the one thing to do
// next, where the money went, what stands out (with charts), regular payments and the next three
// months. Ask Orava is pinned to the bottom.
// Every number comes from buildHealth() / reportForMonth() in @orava/core; the words from
// orava/overview.ts.

import { useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import {
  aheadVerdict,
  comingMonths,
  type HealthReport,
  type Insight,
  monthRange,
  reportForMonth,
} from '@orava/core';

import { AppHeader } from '../components/AppChrome';
import { ChartView } from '../components/Chart';
import { MonthStepper } from '../components/History';
import { Icon } from '../components/Icon';
import { OravaChat, type OravaChatHandle } from '../components/OravaChat';
import { RecurringCard } from '../components/RecurringCard';
import { ScoreInfo } from '../components/ScoreInfo';
import { SpendCard } from '../components/SpendCard';
import { Text } from '../components/Type';
import { Card, SectionHead } from '../components/ui';
import { useAiBlocked } from '../lib/aiStatus';
import { Mascot } from '../orava/Mascot';
import { MOODS } from '../orava/moods';
import { useOverview } from '../orava/overview';
import { colors, eur, radius, type } from '../theme';

export function HealthScreen({
  report: latest,
  synced,
  onBack,
  onError,
}: {
  report: HealthReport;
  /** The server has exactly these transactions (see useOverview). */
  synced: boolean;
  onBack: () => void;
  /** Shows a message to the user (MainScreen's toast). */
  onError: (message: string) => void;
}) {
  const { first, last } = useMemo(() => monthRange(latest.txs), [latest]);
  const [month, setMonth] = useState(last);
  // The whole screen, score included, as it was at the end of the chosen month: the score looks
  // at the 3 months up to then, and the balance is what it was then.
  const report = useMemo(
    () => (month >= last ? latest : reportForMonth(latest.txs, latest.balance, month)),
    [latest, month, last],
  );
  const { overview, byAi } = useOverview(month, latest.txs, report, synced);
  const chat = useRef<OravaChatHandle>(null);
  const canAsk = !useAiBlocked();
  const mood = MOODS[report.orava.mood];

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <AppHeader title="Money health" left={{ icon: 'back', label: 'Back', onPress: onBack }} />
      <ScrollView keyboardShouldPersistTaps="handled">
        <View style={[s.hero, { backgroundColor: mood.bg }]}>
          <MonthStepper month={month} first={first} last={last} onChange={setMonth} />
          <View style={s.verdict}>
            <Text role="heading" aria-level={1} style={s.headline}>
              {overview?.headline ?? `Reading your ${report.thisMonth.name}…`}
            </Text>
            <Mascot mood={report.orava.mood} size={116} />
          </View>
          <Text style={s.detail}>
            {overview?.detail ?? 'Orava is going through your transactions.'}
          </Text>
          <ScoreRow report={report} />
        </View>

        <View style={s.body}>
          {overview ? (
            <View style={s.action}>
              <Text role="heading" aria-level={2} style={s.actionTitle}>
                {overview.action.title}
              </Text>
              <Text style={s.actionText}>{overview.action.text}</Text>
              {canAsk ? (
                <Pressable
                  onPress={() =>
                    chat.current?.ask(`How do I do this: ${overview.action.title.toLowerCase()}?`)
                  }
                  role="button"
                  style={({ pressed }) => [s.ask, pressed && { opacity: 0.8 }]}
                >
                  <Text style={s.askText}>Ask Orava how</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          <SectionHead title="Where your money went" />
          <SpendCard key={month} report={report} />

          {overview?.insights.length ? (
            <>
              <SectionHead title="What stands out" />
              {overview.insights.map((i) => (
                <InsightCard key={i.title} insight={i} />
              ))}
            </>
          ) : null}

          <SectionHead
            title="Regular payments"
            right={
              report.recurring.items.length
                ? `${eur(report.recurring.monthlyTotal, 0)} a month`
                : undefined
            }
          />
          <RecurringCard r={report.recurring} finished={report.finished} />

          {report.ahead.ready && !report.finished ? <ComingUp report={report} /> : null}

          {byAi ? (
            <Text style={s.foot}>
              Orava’s comments are written by AI and can be wrong. The totals and charts come
              straight from your transactions.
            </Text>
          ) : null}
        </View>
      </ScrollView>
      <OravaChat ref={chat} month={month} questions={overview?.questions} onError={onError} />
    </KeyboardAvoidingView>
  );
}

/** The score as a meter; opens how it's worked out. */
function ScoreRow({ report }: { report: HealthReport }) {
  const [open, setOpen] = useState(false);
  const { score, orava, partial } = report;
  const mood = MOODS[orava.mood];
  return (
    <View style={s.score}>
      <Pressable
        onPress={() => setOpen((v) => !v)}
        role="button"
        aria-expanded={open}
        accessibilityLabel={`${partial ? 'Spending account score' : 'Money health score'} ${score.score} out of 100, ${mood.name}. ${open ? 'Hide' : 'Show'} how it works`}
        style={({ pressed }) => [s.scoreHead, pressed && { opacity: 0.7 }]}
      >
        <Text style={s.scoreText}>
          {partial ? 'Spending score' : 'Money health score'}{' '}
          <Text style={s.scoreValue}>{score.score} of 100</Text>
        </Text>
        <Icon name="info" size={20} color={colors.ink2} strokeWidth={2} />
      </Pressable>
      <View style={s.meter}>
        <View style={[s.meterFill, { width: `${score.score}%`, backgroundColor: mood.color }]} />
      </View>
      {open ? (
        <>
          {partial ? (
            <Text style={s.scoreNote}>
              Your salary moves to another bank, so this account is scored on spending.
            </Text>
          ) : null}
          <ScoreInfo score={score} />
        </>
      ) : null}
    </View>
  );
}

function InsightCard({ insight }: { insight: Insight }) {
  const good = insight.tone === 'good';
  return (
    <Card style={{ gap: 14 }}>
      <View style={s.insight}>
        <View accessibilityLabel={good ? 'Going well' : 'Worth watching'}>
          <Icon
            name={good ? 'check' : 'warning'}
            size={22}
            color={good ? colors.green : colors.warn}
            strokeWidth={2}
          />
        </View>
        <View style={s.insightWords}>
          <Text role="heading" aria-level={3} style={s.insightTitle}>
            {insight.title}
          </Text>
          <Text style={s.insightText}>{insight.text}</Text>
        </View>
      </View>
      {insight.chart ? <ChartView chart={insight.chart} /> : null}
    </Card>
  );
}

function ComingUp({ report }: { report: HealthReport }) {
  const verdict = aheadVerdict(report.ahead);
  return (
    <>
      <SectionHead title="The next three months" />
      <Card style={{ gap: 14 }}>
        <View style={{ gap: 3 }}>
          <Text role="heading" aria-level={3} style={s.insightTitle}>
            {verdict.title}
          </Text>
          <Text style={s.insightText}>{verdict.body}</Text>
        </View>
        <ChartView chart={comingMonths(report)} />
      </Card>
    </>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.mint },
  hero: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 18 },
  verdict: { flexDirection: 'row', alignItems: 'center', gap: 4, marginRight: -8 },
  headline: {
    flex: 1,
    fontSize: 29,
    lineHeight: 33,
    fontWeight: '700',
    letterSpacing: -0.7,
    color: colors.ink,
  },
  detail: { ...type.body, color: colors.ink, marginTop: 8 },
  score: { marginTop: 14, gap: 6 },
  scoreHead: {
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  scoreText: { ...type.body, color: colors.ink },
  scoreValue: { fontWeight: '700' },
  scoreNote: { ...type.small, color: colors.ink2, marginTop: 6 },
  meter: { height: 8, borderRadius: 4, backgroundColor: 'rgba(20, 20, 20, 0.1)' },
  meterFill: { height: 8, borderRadius: 4 },
  body: { padding: 12, gap: 12, paddingBottom: 28 },
  action: { backgroundColor: colors.forest, borderRadius: radius.card, padding: 18, gap: 6 },
  actionTitle: { ...type.heading, color: '#fff' },
  actionText: { ...type.body, color: colors.onForest },
  ask: {
    alignSelf: 'flex-start',
    minHeight: 44,
    marginTop: 8,
    paddingHorizontal: 20,
    borderRadius: radius.pill,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  askText: { ...type.body, fontWeight: '700', color: colors.forest },
  insight: { flexDirection: 'row', gap: 12 },
  insightWords: { flex: 1, gap: 3 },
  insightTitle: { ...type.body, fontWeight: '700', color: colors.ink },
  insightText: { ...type.body, color: colors.ink2 },
  foot: { ...type.small, color: colors.faint, marginHorizontal: 4 },
});
