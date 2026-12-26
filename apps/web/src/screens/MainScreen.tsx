// Everything after sign-in: Home (with Orava's section), New transaction (the + in the transactions list) and Money health.
// Holds the account's transactions. Adding shows right away, is saved through the API, and is
// undone if the server says no; on a demo profile it's never sent. Deleting only hides the row in this browser until a reload: the
// demo logins are shared, so one visitor must not be able to wipe the data for everyone. Orava's
// card on Home is its read of the month (orava/overview.ts), new whenever the transactions change.

import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { CreateTransactionRequest } from '@orava/contracts';
import { type Account, buildHealth, monthRange, type Transaction, typeFor } from '@orava/core';

import { AppHeader, BottomNav } from '../components/AppChrome';
import { LimitModal } from '../components/LimitModal';
import { useToast } from '../components/Toast';
import { ApiError, createTransaction } from '../lib/api';
import { isDemo } from '../lib/auth';
import { useOverview } from '../orava/overview';
import { colors, eur } from '../theme';
import { AddTransactionScreen } from './AddTransactionScreen';
import { HealthScreen } from './HealthScreen';
import { HomeScreen } from './HomeScreen';

type Screen = 'home' | 'add' | 'health';

/** Prefix of the ids of transactions shown before the server has saved them. */
const TEMP_ID_PREFIX = 'temp:';
/** Prefix of the ids of a demo visitor's transactions, which are never saved. */
const LOCAL_ID_PREFIX = 'local:';
let seq = 0;

const isTemp = (t: Transaction) => t.id.startsWith(TEMP_ID_PREFIX);

/** As the server lists them: newest date first, then newest id (temporary ones on top). */
function newestFirst(a: Transaction, b: Transaction): number {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  const n = (t: Transaction) => (isTemp(t) ? Infinity : Number(t.id));
  return n(b) - n(a);
}

/** Sum of the amounts in whole cents, so adding many of them never picks up float errors. */
const cents = (txs: Transaction[]) => txs.reduce((sum, t) => sum + Math.round(t.amount * 100), 0);

const label = (t: { merchant: string; amount: number }) =>
  `${t.merchant} ${t.amount > 0 ? '+' : ''}${eur(t.amount)}`;

/** demo_steady → "Steady". */
const accountName = (username: string) => {
  const name = username.replace(/^demo_/, '');
  return name.charAt(0).toUpperCase() + name.slice(1);
};

const errorMessage = (e: unknown) =>
  e instanceof ApiError ? e.message : 'Something went wrong. Try again.';

export function MainScreen({ account, onLogout }: { account: Account; onLogout: () => void }) {
  const [txs, setTxs] = useState(account.txs);
  const [screen, setScreen] = useState<Screen>('home');
  const { show, toast } = useToast();

  // The server's balance is the opening balance + every transaction that isn't deleted, and `txs`
  // holds all of those, so the balance follows the list. That keeps it right while adds and
  // deletes overlap or get undone, without tracking the balance separately.
  const openingCents = useMemo(
    () => Math.round(account.balance * 100) - cents(account.txs),
    [account],
  );
  const balance = useMemo(() => (openingCents + cents(txs)) / 100, [openingCents, txs]);
  const report = useMemo(() => buildHealth(txs, balance), [txs, balance]);
  // Orava's overview of the newest month, for the card on Home.
  const lastMonth = useMemo(() => monthRange(txs).last, [txs]);
  // Hidden rows, a demo visitor's own and ones still being saved: the server doesn't know them.
  const [hides, setHides] = useState(false);
  const synced = !hides && !txs.some((t) => isTemp(t) || t.id.startsWith(LOCAL_ID_PREFIX));
  const { overview } = useOverview(lastMonth, txs, report, synced);

  // The server dates new transactions with the newest day in the data ("today"); this guess
  // only places the row until the server answers.
  const today = account.txs[0]?.date ?? new Date().toISOString().slice(0, 10);

  const save = async (body: CreateTransactionRequest) => {
    const demo = isDemo();
    const temp: Transaction = {
      ...body,
      id: `${demo ? LOCAL_ID_PREFIX : TEMP_ID_PREFIX}${++seq}`,
      date: today,
      type: typeFor(body.category),
    };
    setTxs((prev) => [temp, ...prev]);
    setScreen('home');
    show(`${demo ? 'Added until you reload' : 'Added'}: ${label(body)}`);
    if (demo) return;
    try {
      const { tx } = await createTransaction(body);
      setTxs((prev) => prev.map((t) => (t.id === temp.id ? tx : t)).sort(newestFirst));
    } catch (e) {
      setTxs((prev) => prev.filter((t) => t.id !== temp.id));
      show(`Not saved: ${errorMessage(e)}`);
    }
  };

  // Local only (see the top of this file): nothing is sent to the server, so the row is back after
  // a reload.
  const remove = (t: Transaction) => {
    // Wait for the save, or the server's copy would replace the hidden row when it answers.
    if (isTemp(t)) return show('Still saving. Try again in a moment.');
    setTxs((prev) => prev.filter((x) => x.id !== t.id));
    setHides(true);
    show(`Hidden until you reload: ${label(t)}`);
  };

  const openHealth = useCallback(() => setScreen('health'), []);
  const headerOrava = { mood: report.orava.mood, onPress: openHealth };
  const onTab = () => setScreen('home');

  return (
    <View style={s.screen}>
      <View style={{ flex: 1 }}>
        {screen === 'add' ? (
          <AddTransactionScreen
            onSave={save}
            onClose={() => setScreen('home')}
            orava={headerOrava}
          />
        ) : screen === 'health' ? (
          <HealthScreen
            report={report}
            synced={synced}
            onBack={() => setScreen('home')}
            onError={show}
          />
        ) : (
          <>
            <AppHeader
              title={accountName(account.username)}
              left={
                isDemo()
                  ? { icon: 'back', label: 'Accounts', onPress: onLogout, showLabel: true }
                  : { icon: 'lock', label: 'Sign out', onPress: onLogout, showLabel: true }
              }
              orava={headerOrava}
            />
            <HomeScreen
              balance={balance}
              txs={txs}
              report={report}
              overview={overview}
              onOpenHealth={openHealth}
              onAdd={() => setScreen('add')}
              onDelete={remove}
            />
          </>
        )}
      </View>
      {screen !== 'add' && <BottomNav tab="home" onChange={onTab} />}
      {toast}
      <LimitModal />
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.mint },
});
