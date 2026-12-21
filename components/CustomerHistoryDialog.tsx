import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { api, errorMessage } from '@/lib/api';
import { formatBRL, formatDateTime, fullName, recordLabel } from '@/lib/format';
import { formatCpf, formatPhone } from '@/lib/masks';
import { colors, font, space } from '@/lib/theme';
import { Customer, CustomerOrderSummary, PAYMENT_LABEL, PAYMENT_STATUS_LABEL, PAYMENT_STATUS_TONE, Sale, STATUS_LABEL, STATUS_TONE } from '@/lib/types';
import { useInfiniteList } from '@/lib/useInfiniteList';
import { Button } from './ui/Button';
import { Badge, Banner, EmptyState } from './ui/Feedback';
import { CardGrid, CardRow, StatCard } from './ui/Card';
import { ListFooter } from './ui/ListFooter';
import { Dialog } from './ui/Modal';

const CHANNEL_LABEL: Record<string, string> = { store: 'Balcão', aiqfome: 'aiqfome', ifood: 'iFood' };
const times = (n: number) => `${n} pedido${n > 1 ? 's' : ''}`;

const dateOnly = (v: string | null) => (v ? new Date(v).toLocaleDateString('pt-BR') : '—');
const daysSince = (v: string | null) => (v ? Math.floor((Date.now() - new Date(v).getTime()) / 86_400_000) : null);

interface Props {
  /** The customer to show; null closes the dialog */
  customerId: string | null;
  onClose: () => void;
  /** Extra buttons in the footer (e.g. "Abrir cadastro") */
  actions?: (customer: Customer) => React.ReactNode;
}

/** A customer's record, order summary and orders (newest first, 10 at a time). */
export function CustomerHistoryDialog({ customerId, onClose, actions }: Props) {
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [customerError, setCustomerError] = useState<string | null>(null);

  useEffect(() => {
    setCustomer(null);
    setCustomerError(null);
    if (!customerId) return;
    let cancelled = false;
    api
      .get(`/api/customers/${customerId}`)
      .then((r) => !cancelled && setCustomer(r.data.data))
      .catch((e) => !cancelled && setCustomerError(errorMessage(e, 'Não foi possível carregar o cliente.')));
    return () => {
      cancelled = true;
    };
  }, [customerId]);

  const params = useMemo(() => ({ customer_id: customerId ?? undefined }), [customerId]);
  const orders = useInfiniteList<Sale>('/api/sales', params, { enabled: !!customerId, fallbackError: 'Não foi possível carregar os pedidos.' });
  const summary = orders.extra.summary as CustomerOrderSummary | undefined;
  const idle = daysSince(summary?.last_order_at ?? null);

  const contact = customer
    ? [
        customer.phone ? formatPhone(customer.phone) : null,
        customer.email,
        customer.cpf ? `CPF ${formatCpf(customer.cpf)}` : null,
      ].filter(Boolean).join(' · ')
    : '';
  const address = customer ? [customer.delivery_address, [customer.city, customer.state].filter(Boolean).join(' / ')].filter(Boolean).join(' — ') : '';

  return (
    <Dialog
      visible={customerId !== null}
      title={customer ? fullName(customer) : 'Cliente'}
      onClose={onClose}
      width={640}
      footer={
        <>
          {customer ? actions?.(customer) : null}
          <Button label="Fechar" variant="secondary" onPress={onClose} />
        </>
      }
    >
      {customerError ? <View style={styles.gap}><Banner message={customerError} /></View> : null}
      {customer ? (
        <View style={styles.gap}>
          {contact ? <Text style={styles.line}>{contact}</Text> : null}
          {address ? <Text style={styles.line}>{address}</Text> : null}
          {customer.notes ? <Text style={styles.muted}>{`Obs.: ${customer.notes}`}</Text> : null}
          {!customer.active ? <View style={styles.badge}><Badge label="Inativo" tone="danger" /></View> : null}
        </View>
      ) : !customerError ? (
        <ActivityIndicator color={colors.primary} style={styles.gap} />
      ) : null}

      {summary ? (
        <CardGrid min={150} compact>
          <StatCard label="Pedidos" value={String(summary.orders)} hint={summary.cancelled ? `+ ${summary.cancelled} cancelado${summary.cancelled > 1 ? 's' : ''}` : undefined} />
          <StatCard label="Total gasto" value={formatBRL(summary.total_spent)} />
          <StatCard label="Ticket médio" value={formatBRL(summary.average_ticket)} />
          <StatCard label="Último pedido" value={dateOnly(summary.last_order_at)} hint={idle === null ? undefined : idle === 0 ? 'hoje' : `há ${idle} dia${idle > 1 ? 's' : ''}`} />
          <StatCard label="Primeiro pedido" value={dateOnly(summary.first_order_at)} />
          {summary.pending_amount > 0 ? <StatCard label="A receber" value={formatBRL(summary.pending_amount)} tone="danger" /> : null}
        </CardGrid>
      ) : null}

      {summary && summary.orders > 0 ? (
        <View style={styles.gap}>
          <Text style={styles.section}>Como compra</Text>
          <Text style={styles.line}>
            {`Canal: ${summary.channels.map((c) => `${CHANNEL_LABEL[c.channel] ?? c.channel} (${times(c.orders)}, ${formatBRL(c.total)})`).join(' · ')}`}
          </Text>
          <Text style={styles.line}>
            {`Pagamento: ${summary.payment_methods.map((p) => `${PAYMENT_LABEL[p.method] ?? p.method} (${p.orders})`).join(' · ')}`}
          </Text>
          {summary.top_products.length > 0 ? (
            <>
              <Text style={[styles.section, styles.sub]}>Mais comprados</Text>
              {summary.top_products.map((p) => (
                <CardRow key={p.product_id} title={p.name} hint={`em ${times(p.orders)}`} value={`${p.quantity} un.`} />
              ))}
            </>
          ) : (
            <Text style={styles.muted}>Os pedidos deste cliente não têm produtos registrados (ex.: pedidos do aiqfome importados sem itens).</Text>
          )}
        </View>
      ) : null}

      <Text style={styles.section}>Pedidos</Text>
      {orders.error ? <View style={styles.gap}><Banner message={orders.error} /></View> : null}
      {orders.loading ? (
        <ActivityIndicator color={colors.primary} style={styles.gap} />
      ) : orders.rows.length === 0 && !orders.error ? (
        <EmptyState title="Nenhum pedido deste cliente" />
      ) : (
        orders.rows.map((s) => (
          <View key={s.id} style={styles.order}>
            <View style={styles.orderMain}>
              <Text style={styles.orderTitle}>
                {recordLabel(s)}
                {s.integration?.origin === 'aiqfome' ? <Text style={styles.muted}> · aiqfome</Text> : null}
              </Text>
              <Text style={styles.muted}>
                {formatDateTime(s.sale_date)}
                {(s.items ?? []).length ? ` · ${(s.items ?? []).map((i) => `${i.quantity}× ${i.product_name}`).join(', ')}` : ''}
              </Text>
            </View>
            <View style={styles.orderSide}>
              <Text style={[styles.orderTotal, s.status === 'cancelled' && styles.struck]}>{formatBRL(s.total_amount)}</Text>
              <View style={styles.badges}>
                <Badge label={STATUS_LABEL[s.status]} tone={STATUS_TONE[s.status]} />
                {s.status !== 'cancelled' ? (
                  <Badge label={PAYMENT_STATUS_LABEL[s.payment_status]} tone={PAYMENT_STATUS_TONE[s.payment_status]} />
                ) : null}
              </View>
            </View>
          </View>
        ))
      )}
      <ListFooter
        shown={orders.rows.length}
        total={orders.total}
        hasMore={orders.hasMore}
        loadingMore={orders.loadingMore}
        onLoadMore={orders.loadMore}
        noun="pedidos"
      />
    </Dialog>
  );
}

const styles = StyleSheet.create({
  gap: { marginBottom: space.md },
  line: { fontSize: font.md, color: colors.ink, marginBottom: 2 },
  muted: { fontSize: font.sm, color: colors.muted },
  badge: { marginTop: space.xs, alignSelf: 'flex-start' },
  section: { fontSize: font.md, fontWeight: '700', color: colors.ink, marginBottom: space.xs },
  sub: { marginTop: space.sm },
  order: { flexDirection: 'row', gap: space.md, paddingVertical: space.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  orderMain: { flex: 1, minWidth: 0 },
  orderTitle: { fontSize: font.md, fontWeight: '600', color: colors.ink },
  orderSide: { alignItems: 'flex-end', gap: 4 },
  orderTotal: { fontSize: font.md, fontWeight: '700', color: colors.ink },
  struck: { textDecorationLine: 'line-through', color: colors.muted },
  badges: { flexDirection: 'row', gap: 4 },
});
