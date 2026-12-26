// Draws a chart from @orava/core (charts.ts): Orava's insights, the chat, and the months ahead.
// Money in is always green and money out always orange. The line above the plot names the selected
// month's numbers: the newest one first, any other by pointing at it, tapping it or tabbing to it.

import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import type { Chart, ChartSeries } from '@orava/core';

import { colors, eur, type } from '../theme';
import { Text } from './Type';

const HEIGHT = 112;
/** Room above the tallest mark, for the end dot of a line. */
const TOP = 8;
const MAX_COLUMN = 24;
const GAP = 2;

const COLOR: Record<ChartSeries['role'], string> = {
  in: colors.moneyIn,
  out: colors.moneyOut,
  balance: colors.moneyIn,
  compare: colors.ink2,
};

/** Money left over is green; when it's missing, orange, like money going out. */
const colorOf = (role: ChartSeries['role'], value: number) =>
  role === 'in' && value < 0 ? colors.moneyOut : COLOR[role];

const euros = (n: number) => eur(n, 0);

export function ChartView({ chart, titled = true }: { chart: Chart; titled?: boolean }) {
  if (!chart.labels.length || !chart.series.length) return null;
  return (
    <View style={s.wrap}>
      {titled ? <Text style={s.title}>{chart.title}</Text> : null}
      {chart.form === 'bars' ? <Bars chart={chart} /> : <OverTime chart={chart} />}
      {chart.note ? <Text style={s.note}>{chart.note}</Text> : null}
    </View>
  );
}

/** Columns or a line, one group per label. */
function OverTime({ chart }: { chart: Chart }) {
  const { labels, series, reference, form } = chart;
  const [width, setWidth] = useState(0);
  const last = labels.length - 1;
  const [picked, setPicked] = useState<number | null>(null);
  const at = Math.min(picked ?? last, last);

  const all = [...series.flatMap((x) => x.values), reference?.value ?? 0, 0];
  const max = Math.max(...all);
  const min = Math.min(...all);
  const y = (v: number) => TOP + ((max - v) / (max - min || 1)) * (HEIGHT - TOP - 1);
  const band = width / labels.length;
  const column = Math.min(MAX_COLUMN, (band * 0.7 - GAP * (series.length - 1)) / series.length);
  const groupWidth = column * series.length + GAP * (series.length - 1);
  const middle = (i: number) => band * (i + 0.5);

  return (
    <View>
      <View style={s.keys}>
        <Text style={s.keyMonth}>{labels[at]}</Text>
        {series.map((x) => (
          <View key={x.name} style={s.key}>
            <View style={[s.swatch, { backgroundColor: colorOf(x.role, x.values[at]) }]} />
            <Text style={s.keyText}>
              {x.name} <Text style={s.keyValue}>{euros(x.values[at])}</Text>
            </Text>
          </View>
        ))}
        {reference ? (
          <View style={s.key}>
            <View style={s.dash} />
            <Text style={s.keyText}>
              {reference.label} <Text style={s.keyValue}>{euros(reference.value)}</Text>
            </Text>
          </View>
        ) : null}
      </View>

      <View style={{ height: HEIGHT }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 ? (
          <Svg width={width} height={HEIGHT} aria-hidden>
            <Line x1={0} x2={width} y1={y(0)} y2={y(0)} stroke={colors.chartLine} strokeWidth={1} />
            {form === 'columns' ? (
              series.map((x, si) =>
                x.values.map((v, i) => (
                  <Path
                    key={`${si}-${i}`}
                    d={columnPath(
                      middle(i) - groupWidth / 2 + si * (column + GAP),
                      column,
                      y(0),
                      y(v),
                    )}
                    fill={colorOf(x.role, v)}
                    opacity={i === at ? 1 : 0.45}
                  />
                )),
              )
            ) : (
              <LineMarks values={series[0].values} at={at} x={middle} y={y} zero={y(0)} />
            )}
            {reference ? (
              <Line
                x1={0}
                x2={width}
                y1={y(reference.value)}
                y2={y(reference.value)}
                stroke={colors.ink2}
                strokeWidth={1.5}
                strokeDasharray="6 4"
              />
            ) : null}
          </Svg>
        ) : null}
      </View>

      <View style={s.months}>
        {labels.map((label, i) => (
          <Pressable
            key={`${label}-${i}`}
            onPress={() => setPicked(i)}
            onHoverIn={() => setPicked(i)}
            onHoverOut={() => setPicked(null)}
            onFocus={() => setPicked(i)}
            role="button"
            aria-pressed={i === at}
            accessibilityLabel={`${label}: ${series.map((x) => `${x.name} ${euros(x.values[i])}`).join(', ')}`}
            style={s.month}
          >
            <Text style={[s.monthText, i === at && s.monthOn]}>{label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** A column from the baseline, rounded only at its end. */
function columnPath(x: number, w: number, zero: number, end: number) {
  const h = Math.abs(end - zero);
  if (h < 0.5) return '';
  const r = Math.min(4, w / 2, h);
  const d = end < zero ? 1 : -1; // up or down
  return `M${x},${zero}V${end + d * r}Q${x},${end} ${x + r},${end}H${x + w - r}Q${x + w},${end} ${x + w},${end + d * r}V${zero}Z`;
}

function LineMarks({
  values,
  at,
  x,
  y,
  zero,
}: {
  values: number[];
  at: number;
  x: (i: number) => number;
  y: (v: number) => number;
  zero: number;
}) {
  const points = values.map((v, i) => `${x(i)},${y(v)}`);
  return (
    <>
      <Path
        d={`M${x(0)},${zero}L${points.join('L')}L${x(values.length - 1)},${zero}Z`}
        fill={colors.moneyIn}
        opacity={0.1}
      />
      <Path
        d={`M${points.join('L')}`}
        stroke={colors.moneyIn}
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
        fill="none"
      />
      <Circle
        cx={x(at)}
        cy={y(values[at])}
        r={5}
        fill={colors.moneyIn}
        stroke={colors.card}
        strokeWidth={2}
      />
    </>
  );
}

/** One row per label, with the compared amount as a mark on the bar. */
function Bars({ chart }: { chart: Chart }) {
  const main = chart.series.find((x) => x.role !== 'compare') ?? chart.series[0];
  const compare = chart.series.find((x) => x.role === 'compare');
  const max = Math.max(1, ...main.values, ...(compare?.values ?? []));
  return (
    <View style={s.rows}>
      <View style={s.keys}>
        <View style={s.key}>
          <View style={[s.swatch, { backgroundColor: COLOR[main.role] }]} />
          <Text style={s.keyText}>{main.name}</Text>
        </View>
        {compare ? <MarkKey label={compare.name} /> : null}
      </View>
      {chart.labels.map((label, i) => (
        <View
          key={label}
          accessible
          accessibilityLabel={`${label}: ${main.name} ${euros(main.values[i])}${compare ? `, ${compare.name} ${euros(compare.values[i])}` : ''}`}
        >
          <View style={s.rowLine}>
            <Text style={s.rowName}>{label}</Text>
            <Text style={s.rowValue}>{euros(main.values[i])}</Text>
          </View>
          <AmountBar value={main.values[i]} mark={compare?.values[i]} max={max} />
        </View>
      ))}
    </View>
  );
}

/** The key for the mark on an AmountBar. */
export function MarkKey({ label }: { label: string }) {
  return (
    <View style={s.key}>
      <View style={s.markKey} />
      <Text style={s.keyText}>{label}</Text>
    </View>
  );
}

/** A horizontal amount: spent, the part still to come in a paler tone, and a mark to compare with. */
export function AmountBar({
  value,
  upcoming = 0,
  mark,
  max,
  color = colors.moneyOut,
}: {
  value: number;
  /** Of `value`. */
  upcoming?: number;
  mark?: number | null;
  max: number;
  color?: string;
}) {
  const share = (n: number) => `${Math.min(100, Math.max(0, (n / (max || 1)) * 100))}%` as const;
  return (
    <View style={s.bar}>
      {upcoming > 0 ? (
        <View style={[s.fill, { width: share(value), backgroundColor: colors.moneyOutSoft }]} />
      ) : null}
      <View style={[s.fill, { width: share(value - upcoming), backgroundColor: color }]} />
      {mark ? <View style={[s.mark, { left: share(mark) }]} /> : null}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: 8 },
  title: { ...type.small, fontWeight: '700', color: colors.ink },
  note: { ...type.small, color: colors.faint },
  keys: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 14,
    rowGap: 2,
    minHeight: 20,
  },
  key: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  keyMonth: { ...type.small, fontWeight: '700', color: colors.ink },
  keyText: { ...type.small, color: colors.ink2 },
  keyValue: { fontWeight: '700', color: colors.ink },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  dash: { width: 14, borderTopWidth: 1.5, borderStyle: 'dashed', borderTopColor: colors.ink2 },
  markKey: { width: 3, height: 14, borderRadius: 1.5, backgroundColor: colors.ink },
  // The whole column of a month reacts, not only its name.
  months: { flexDirection: 'row', marginTop: -HEIGHT },
  month: { flex: 1, paddingTop: HEIGHT + 4, alignItems: 'center' },
  monthText: { ...type.small, color: colors.faint },
  monthOn: { color: colors.ink, fontWeight: '700' },
  rows: { gap: 10 },
  rowLine: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginBottom: 3 },
  rowName: { ...type.small, color: colors.ink },
  rowValue: {
    ...type.small,
    fontWeight: '700',
    color: colors.ink,
  },
  bar: { height: 10, borderRadius: 2, backgroundColor: colors.chartTrack },
  fill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
  },
  mark: {
    position: 'absolute',
    top: -3,
    bottom: -3,
    width: 3,
    marginLeft: -1.5,
    borderRadius: 1.5,
    backgroundColor: colors.ink,
  },
});
