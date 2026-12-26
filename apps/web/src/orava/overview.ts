// Orava's read of a month: the verdict, what stands out (with charts) and what to do next. Shown
// in the Orava card on Home (the newest month) and on Money health. The AI writes it for the
// newest months (GET /api/ai/overview). @orava/core's built-in one stands in for older months,
// without AI, at the AI limit, and while the list holds changes the server doesn't have.
//
// The server caches overviews until a month's transactions change. Here, a small in-memory cache
// for this session keyed by the month and its signature, so stepping between months doesn't ask
// again, and a changed transaction asks for a new one. The signature includes the transaction
// ids, so two users' entries don't mix.

import {
  builtInOverview,
  hasOverview,
  type HealthReport,
  monthRange,
  type Overview,
  signatureOf,
  type Transaction,
} from '@orava/core';
import { useEffect, useMemo, useState } from 'react';

import { getOverview, isExpectedAiError } from '../lib/api';

const cache = new Map<string, Overview>();
/** Requests on their way, so the Home card and Money health asking for the same month share one. */
const inflight = new Map<string, Promise<Overview>>();

function load(month: string, key: string): Promise<Overview> {
  let p = inflight.get(key);
  if (!p) {
    p = getOverview(month)
      .then((overview) => {
        cache.set(key, overview);
        return overview;
      })
      .finally(() => inflight.delete(key));
    inflight.set(key, p);
  }
  return p;
}

/** What to say while the AI is writing the overview. */
export const waitingWords = (report: HealthReport): Pick<Overview, 'headline' | 'detail'> => ({
  headline: `Reading your ${report.thisMonth.name}…`,
  detail: 'Orava is going through your transactions.',
});

export interface OverviewState {
  /** Null only while the AI is writing it. */
  overview: Overview | null;
  /** Written by the AI, not by fixed rules. */
  byAi: boolean;
}

/**
 * The overview of `month`. `txs`: all of the account's transactions; `report`: that month's
 * report; `synced`: the server has exactly these transactions, so its AI reads the same numbers.
 */
export function useOverview(
  month: string,
  txs: Transaction[],
  report: HealthReport,
  synced: boolean,
): OverviewState {
  const key = useMemo(() => `${month}|${signatureOf(txs, month)}`, [month, txs]);
  const asks = useMemo(
    () => synced && !!month && hasOverview(month, monthRange(txs).last),
    [synced, month, txs],
  );
  // The answer to the latest request, tagged with the key it answers.
  const [result, setResult] = useState<{ key: string; overview: Overview | null } | null>(null);

  useEffect(() => {
    if (!asks || cache.has(key)) return;
    let live = true;
    load(month, key)
      .then((overview) => live && setResult({ key, overview }))
      .catch((e) => {
        if (!isExpectedAiError(e)) console.warn(e);
        if (live) setResult({ key, overview: null });
      });
    return () => {
      live = false;
    };
  }, [asks, key, month]);

  const answered = result?.key === key;
  const written = asks ? (cache.get(key) ?? (answered ? result.overview : null)) : null;
  const loading = asks && !written && !answered;
  const builtIn = useMemo(() => builtInOverview(report), [report]);
  return { overview: written ?? (loading ? null : builtIn), byAi: !!written };
}
