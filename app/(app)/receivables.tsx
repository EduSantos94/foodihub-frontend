import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import { api, errorMessage } from '@/lib/api';
import {
  addDaysISO,
  formatBRL,
  formatDate,
  formatWeekdayDate,
  formatWeekRange,
  parseDateBR,
  parseDecimal,
  todayISO,
} from '@/lib/format';
import { colors } from '@/lib/theme';
import {
  AIQFOME_WEEK_STATUS_LABEL,
  AIQFOME_WEEK_STATUS_TONE,
  AiqfomeWeek,
  ReceivableEntry,
  Receivables,
} from '@/lib/types';
import { Button } from '@/components/ui/Button';
import { Card, CardGrid, CardRow, StatCard } from '@/components/ui/Card';
import { Plain, Primary, Secondary } from '@/components/ui/Cell';
import { DataTable } from '@/components/ui/DataTable';
import { Badge, EmptyState, Messages } from '@/components/ui/Feedback';
import { TextField } from '@/components/ui/Inputs';
import { ConfirmDialog, Dialog } from '@/components/ui/Modal';
import { Page } from '@/components/ui/Page';

const WEEKS_NOTE =
  'Esperado = valor líquido dos pedidos − o que você recebeu direto (dinheiro ou maquininha). O aiqfome paga às quartas a semana anterior (domingo a sábado). Importe o relatório de pedidos para manter os valores em dia.';

const sum = (values: number[]) => values.reduce((a, b) => a + Number(b), 0);
const amountTone = (v: number) => (v < 0 ? 'danger' : 'default');

function entryLabel(e: ReceivableEntry): string {
  if (e.source === 'aiqfome') {
    const start = e.week_start ?? e.date;
    return `Repasse aiqfome (semana ${formatWeekRange(start, addDaysISO(start, 6))})`;
  }
  if (e.source === 'debit_card') return `Cartão de débito (${e.count} ${e.count === 1 ? 'venda' : 'vendas'})`;
  // a credit sale in N installments lands as N entries, one a month: the count is of installments (a 1x sale is one)
  return `Cartão de crédito (${e.count} ${e.count === 1 ? 'parcela' : 'parcelas'})`;
}

/** Entries grouped by date, keeping the API order (by date, then source) */
function byDate(entries: ReceivableEntry[]) {
  const groups: { date: string; entries: ReceivableEntry[] }[] = [];
  for (const e of entries) {
    const last = groups[groups.length - 1];
    if (last?.date === e.date) last.entries.push(e);
    else groups.push({ date: e.date, entries: [e] });
  }
  return groups;
}

export default function ReceivablesScreen() {
  const { user } = useAuth();
  const allowed = user?.role === 'admin' || user?.role === 'manager';
  const [data, setData] = useState<Receivables | null>(null);
  const [weeks, setWeeks] = useState<AiqfomeWeek[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<AiqfomeWeek | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rec, wk] = await Promise.all([api.get('/api/receivables'), api.get('/api/receivables/aiqfome-weeks')]);
      setData(rec.data.data);
      setWeeks(wk.data.data ?? []);
    } catch (e) {
      setError(errorMessage(e, 'Não foi possível carregar os recebíveis.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (allowed) load();
  }, [allowed, load]);

  const stats = useMemo(() => {
    if (!data) return null;
    const limit = addDaysISO(todayISO(), 7);
    return {
      week: sum(data.entries.filter((e) => e.date <= limit).map((e) => e.net)),
      nextAiqfome: data.entries.find((e) => e.source === 'aiqfome'),
      cards: Number(data.totals.debit_card) + Number(data.totals.credit_card),
    };
  }, [data]);

  if (!allowed) return <EmptyState title="Acesso restrito" hint="Somente administradores e gerentes veem os recebíveis." />;

  const saved = (text: string) => {
    setEditing(null);
    setNotice(text);
    load();
  };

  const next = stats?.nextAiqfome;
  return (
    <Page
      title="Recebíveis"
      subtitle="O que vai entrar na conta e quando: repasses do aiqfome e vendas no cartão."
      actions={<Button label="Atualizar" variant="secondary" onPress={load} disabled={loading} />}
    >
      <Messages success={notice} error={error} />
      {loading && !data ? <ActivityIndicator color={colors.primary} /> : null}

      {data && stats ? (
        <>
          <CardGrid min={200}>
            <StatCard label="Próximos 7 dias" value={formatBRL(stats.week)} tone={amountTone(stats.week)} hint="Inclui repasses atrasados" />
            <StatCard
              label="Repasse aiqfome"
              value={next ? formatBRL(next.net) : '—'}
              tone={next ? (next.net < 0 ? 'danger' : next.late ? 'warning' : 'default') : 'muted'}
              hint={next ? (next.late ? `Repasse atrasado (previsto ${formatDate(next.date)})` : `Em ${formatDate(next.date)}`) : 'Nenhum repasse previsto'}
            />
            <StatCard
              label="Cartão (45 dias)"
              value={formatBRL(stats.cards)}
              hint={`Débito ${formatBRL(data.totals.debit_card)} · Crédito ${formatBRL(data.totals.credit_card)}`}
            />
          </CardGrid>

          <Card title="Próximas entradas">
            {data.entries.length === 0 ? (
              <EmptyState title="Nada a receber" hint="Não há repasses nem vendas no cartão previstos para os próximos 45 dias." />
            ) : (
              byDate(data.entries).map((g) => {
                const total = sum(g.entries.map((e) => e.net));
                return (
                  <React.Fragment key={g.date}>
                    <CardRow heading title={formatWeekdayDate(g.date)} value={formatBRL(total)} tone={amountTone(total)} />
                    {g.entries.map((e) => (
                      <CardRow
                        key={`${e.source}-${e.week_start ?? ''}`}
                        title={entryLabel(e)}
                        badge={e.late ? <Badge label="Atrasado" tone="danger" /> : null}
                        hint={Number(e.fee) > 0 ? `taxa ${formatBRL(e.fee)}` : undefined}
                        value={formatBRL(e.net)}
                        tone={amountTone(e.net)}
                      />
                    ))}
                  </React.Fragment>
                );
              })
            )}
          </Card>
        </>
      ) : null}

      {data ? (
        <Card title="Repasses do aiqfome" hint={WEEKS_NOTE}>
          <DataTable
            flat
            rows={weeks}
            rowKey={(w) => w.week_start}
            loading={loading}
            emptyTitle="Nenhum pedido do aiqfome nas últimas semanas"
            emptyHint="Importe o relatório de pedidos na tela de Vendas."
            columns={[
              {
                key: 'week',
                title: 'Semana',
                width: 140,
                render: (w) => (
                  <>
                    <Primary>{formatWeekRange(w.week_start, w.week_end)}</Primary>
                    <Secondary>{`repasse em ${formatDate(w.payout_date)}`}</Secondary>
                  </>
                ),
              },
              {
                key: 'orders',
                title: 'Pedidos',
                width: 100,
                align: 'right',
                render: (w) => (
                  <>
                    <Plain>{String(w.orders)}</Plain>
                    <Secondary>{w.cancelled > 0 ? `${w.cancelled} cancelado(s)` : null}</Secondary>
                  </>
                ),
              },
              {
                key: 'expected',
                title: 'Esperado',
                align: 'right',
                render: (w) => (
                  <>
                    <Plain>{formatBRL(w.expected)}</Plain>
                    <Secondary>{`comissão ${formatBRL(w.commission)} · recebido direto ${formatBRL(w.received_direct)}`}</Secondary>
                  </>
                ),
              },
              {
                key: 'received',
                title: 'Recebido',
                width: 140,
                align: 'right',
                render: (w) =>
                  w.payout ? (
                    <>
                      <Plain>{formatBRL(w.payout.amount)}</Plain>
                      <Badge label={`diferença ${formatBRL(w.difference ?? 0)}`} tone={Number(w.difference) === 0 ? 'success' : 'danger'} />
                    </>
                  ) : (
                    <Plain>—</Plain>
                  ),
              },
              {
                key: 'status',
                title: 'Status',
                width: 130,
                render: (w) => <Badge label={AIQFOME_WEEK_STATUS_LABEL[w.status]} tone={AIQFOME_WEEK_STATUS_TONE[w.status]} />,
              },
            ]}
            actions={(w) =>
              w.status === 'open' ? null : (
                <Button
                  small
                  variant="secondary"
                  label={w.payout ? 'Editar' : 'Registrar repasse'}
                  onPress={() => {
                    setNotice(null);
                    setEditing(w);
                  }}
                />
              )
            }
          />
        </Card>
      ) : null}

      {editing ? <PayoutDialog week={editing} onClose={() => setEditing(null)} onSaved={saved} /> : null}
    </Page>
  );
}

interface DialogProps {
  week: AiqfomeWeek;
  onClose: () => void;
  onSaved: (message: string) => void;
}

/** Registers or edits the payout aiqfome actually paid for one week. */
function PayoutDialog({ week, onClose, onSaved }: DialogProps) {
  const payout = week.payout;
  const [amount, setAmount] = useState(() => (payout ? payout.amount : week.expected).toFixed(2).replace('.', ','));
  const [paidOn, setPaidOn] = useState(() => formatDate(payout ? payout.paid_on : week.payout_date));
  const [notes, setNotes] = useState(payout?.notes ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const save = async () => {
    setError(null);
    const value = parseDecimal(amount);
    const date = parseDateBR(paidOn);
    if (!amount.trim() || !Number.isFinite(value)) return setError('Informe o valor recebido.');
    if (!date) return setError('Data do repasse inválida. Use DD/MM/AAAA.');
    const body = { paid_on: date, amount: value, notes: notes.trim() || null };
    setSaving(true);
    try {
      if (payout) await api.put(`/api/receivables/aiqfome-payouts/${payout.id}`, body);
      else await api.post('/api/receivables/aiqfome-payouts', { ...body, week_start: week.week_start });
      onSaved(payout ? 'Repasse atualizado.' : 'Repasse registrado.');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!payout) return;
    setSaving(true);
    setDeleteError(null);
    try {
      await api.delete(`/api/receivables/aiqfome-payouts/${payout.id}`);
      onSaved('Repasse excluído.');
    } catch (e) {
      setDeleteError(errorMessage(e));
      setSaving(false);
    }
  };

  const range = formatWeekRange(week.week_start, week.week_end);
  return (
    <>
      <Dialog
        visible
        title={payout ? `Repasse da semana ${range}` : `Registrar repasse: semana ${range}`}
        onClose={onClose}
        width={480}
        footer={
          <>
            {payout ? <Button label="Excluir" variant="danger" onPress={() => setConfirming(true)} disabled={saving} /> : null}
            <Button label="Cancelar" variant="secondary" onPress={onClose} disabled={saving} />
            <Button label="Salvar" onPress={save} loading={saving} />
          </>
        }
      >
        <Messages error={error} />
        <TextField
          label="Valor recebido (R$)"
          required
          mask="signedDecimal"
          value={amount}
          onChangeText={setAmount}
          help={`Esperado: ${formatBRL(week.expected)}. Use valor negativo se a semana deixou saldo a pagar.`}
        />
        <TextField label="Data do repasse" required mask="date" value={paidOn} onChangeText={setPaidOn} />
        <TextField label="Observações" multiline value={notes} onChangeText={setNotes} />
      </Dialog>
      <ConfirmDialog
        visible={confirming}
        title="Excluir repasse"
        message={`Excluir o repasse registrado para a semana ${range}? A semana volta a aparecer como a receber.`}
        loading={saving}
        error={deleteError}
        onConfirm={remove}
        onCancel={() => {
          setConfirming(false);
          setDeleteError(null);
        }}
      />
    </>
  );
}
