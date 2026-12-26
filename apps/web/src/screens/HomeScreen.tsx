import { ScrollView, StyleSheet, View } from 'react-native';

import type { HealthReport, Overview, Transaction } from '@orava/core';

import { OravaCard } from '../components/OravaCard';
import { TransactionList } from '../components/TransactionList';
import { Text } from '../components/Type';
import { SectionHead } from '../components/ui';
import { colors, eur, type } from '../theme';

interface Props {
  balance: number;
  txs: Transaction[];
  report: HealthReport;
  overview: Overview | null;
  onOpenHealth: () => void;
  onAdd: () => void;
  onDelete: (t: Transaction) => void;
}

export function HomeScreen({
  balance,
  txs,
  report,
  overview,
  onOpenHealth,
  onAdd,
  onDelete,
}: Props) {
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={s.body}>
      <View style={s.account}>
        <Text style={s.label}>Current account balance</Text>
        <Text style={[s.balance, balance < 0 && { color: colors.neg }]}>{eur(balance)}</Text>
      </View>
      <OravaCard report={report} overview={overview} onOpen={onOpenHealth} />
      <SectionHead title="Transactions" action={{ label: 'New transaction', onPress: onAdd }} />
      <TransactionList txs={txs} onDelete={onDelete} />
      <Text style={s.foot}>Data from the S-Bank Junction 2026 dataset.</Text>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  body: { flexGrow: 1, padding: 12, paddingBottom: 32, gap: 12 },
  account: { paddingHorizontal: 4, paddingTop: 10, paddingBottom: 6 },
  label: { ...type.body, color: colors.ink2 },
  balance: {
    fontSize: 42,
    lineHeight: 50,
    fontWeight: '700',
    letterSpacing: -1.2,
    color: colors.green,
  },
  foot: { ...type.small, color: colors.faint, marginHorizontal: 4 },
});
