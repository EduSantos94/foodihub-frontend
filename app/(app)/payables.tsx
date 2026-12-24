import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import { api, errorMessage } from '@/lib/api';
import { formatBRL, formatDate, formatMonth, todayISO } from '@/lib/format';
import { colors } from '@/lib/theme';
import { PAYABLE_STATUS_LABEL, PAYABLE_STATUS_TONE, PayableItem, Payables } from '@/lib/types';
import { Button } from '@/components/ui/Button';
import { Card, CardGrid, StatCard } from '@/components/ui/Card';
import { Plain, Primary, Secondary } from '@/components/ui/Cell';
import { DataTable } from '@/components/ui/DataTable';
import { Badge, EmptyState, Messages } from '@/components/ui/Feedback';
import { LinkText } from '@/components/ui/ListFooter';
import { Page } from '@/components/ui/Page';
import { PurchaseDetailDialog, setInstallmentPaid } from '@/components/PurchaseDetailDialog';

/** "Contas a pagar": the installments of the purchases, month by month (`GET /api/payables`). */
export default function PayablesScreen() {
  const { user } = useAuth();
  const allowed = user?.role === 'admin' || user?.role === 'manager';
  const [month, setMonth] = useState(() => todayISO().slice(0, 7));
  const [overdue, setOverdue] = useState(false);
  const [data, setData] = useState<Payables | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [opened, setOpened] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/api/payables', { params: overdue ? { overdue: true } : { month } });
      setData(res.data.data ?? res.data);
    } catch (e) {
      setError(errorMessage(e, 'Não foi possível carregar as contas a pagar.'));
    } finally {
      setLoading(false);
    }
  }, [month, overdue]);

  useEffect(() => {
    if (allowed) load();
  }, [allowed, load]);

  if (!allowed) return <EmptyState title="Acesso restrito" hint="Somente administradores e gerentes veem as contas a pagar." />;

  const toggle = async (i: PayableItem) => {
    setBusyId(i.id);
    setNotice(null);
    setError(null);
    try {
      await setInstallmentPaid(i.purchase_id, i.id, !i.paid_at);
      setNotice(`Parcela ${i.number}/${i.count} da compra ${i.purchase_label} ${i.paid_at ? 'reaberta' : 'marcada como paga'}.`);
      await load();
    } catch (e) {
      setError(errorMessage(e, 'Não foi possível atualizar a parcela.'));
    } finally {
      setBusyId(null);
    }
  };

  const late = data?.summary.overdue;
  return (
    <Page
      title="Contas a pagar"
      subtitle="As parcelas das compras, mês a mês. Compras à vista aparecem como uma parcela só."
      actions={<Button label="Atualizar" variant="secondary" onPress={load} disabled={loading} />}
    >
      <Messages success={notice} error={error} />
      {loading && !data ? <ActivityIndicator color={colors.primary} /> : null}

      {data ? (
        <>
          <CardGrid min={200}>
            <StatCard
              label="Atrasadas"
              value={formatBRL(late?.total ?? 0)}
              tone={late?.count ? 'danger' : 'muted'}
              hint={late?.count ? `${late.count} ${late.count === 1 ? 'parcela vencida' : 'parcelas vencidas'} · ver lista` : 'Nenhuma parcela vencida'}
              selected={overdue}
              onPress={() => setOverdue(true)}
            />
          </CardGrid>

          <Card title="Próximos 12 meses" hint="Total das parcelas de cada mês e quanto falta pagar. Toque num mês para ver as parcelas.">
            <CardGrid min={140} compact>
              {data.summary.months.map((m) => (
                <StatCard
                  key={m.month}
                  label={formatMonth(m.month)}
                  value={formatBRL(m.total)}
                  tone={Number(m.total) === 0 ? 'muted' : 'default'}
                  hint={Number(m.open) > 0 ? `em aberto ${formatBRL(m.open)}` : m.count > 0 ? 'tudo pago' : 'nada a pagar'}
                  selected={!overdue && m.month === month}
                  onPress={() => {
                    setOverdue(false);
                    setMonth(m.month);
                  }}
                />
              ))}
            </CardGrid>
          </Card>

          <Card title={overdue ? 'Parcelas atrasadas' : `Parcelas de ${formatMonth(month)}`}>
            <DataTable
              flat
              rows={data.items}
              rowKey={(i) => i.id}
              loading={loading}
              emptyTitle={overdue ? 'Nenhuma parcela atrasada' : 'Nenhuma parcela neste mês'}
              emptyHint={overdue ? undefined : 'Escolha outro mês acima.'}
              columns={[
                { key: 'supplier', title: 'Fornecedor', render: (i) => <Primary>{i.supplier_name ?? '—'}</Primary> },
                {
                  key: 'purchase',
                  title: 'Compra',
                  width: 130,
                  render: (i) => <LinkText label={i.purchase_label} hint="Abre os detalhes da compra" onPress={() => setOpened(i.purchase_id)} />,
                },
                { key: 'number', title: 'Parcela', width: 100, render: (i) => <Plain>{`parcela ${i.number}/${i.count}`}</Plain> },
                {
                  key: 'due',
                  title: 'Vencimento',
                  width: 120,
                  render: (i) => (
                    <>
                      <Primary>{formatDate(i.due_date)}</Primary>
                      <Secondary>{i.paid_at ? `paga em ${formatDate(i.paid_at)}` : undefined}</Secondary>
                    </>
                  ),
                },
                { key: 'amount', title: 'Valor', width: 120, align: 'right', render: (i) => <Plain>{formatBRL(i.amount)}</Plain> },
                { key: 'status', title: 'Situação', width: 120, render: (i) => <Badge label={PAYABLE_STATUS_LABEL[i.status]} tone={PAYABLE_STATUS_TONE[i.status]} /> },
              ]}
              actions={(i) => (
                <Button
                  small
                  variant="ghost"
                  label={i.paid_at ? 'Desfazer' : 'Marcar como paga'}
                  disabled={busyId !== null}
                  onPress={() => toggle(i)}
                />
              )}
            />
          </Card>
        </>
      ) : null}

      {opened ? <PurchaseDetailDialog purchaseId={opened} onClose={() => setOpened(null)} onChanged={load} /> : null}
    </Page>
  );
}
