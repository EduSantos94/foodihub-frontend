import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { api, errorMessage } from '@/lib/api';
import { formatBRL, fullName } from '@/lib/format';
import { useDebounced, useInfiniteList, useScrollToLoad } from '@/lib/useInfiniteList';
import { colors, font, space } from '@/lib/theme';
import {
  DELIVERY_LABEL, Integration, PAYMENT_LABEL, PAYMENT_STATUS_LABEL, Sale, SaleStatus, STATUS_LABEL,
} from '@/lib/types';
import { AIQFOME_IMPORT } from '@/components/AiqfomeImport';
import { AiqfomeCustomerDialog, AiqfomeEditDialog, AiqfomeItemsDialog } from '@/components/AiqfomeOrderDialogs';
import { CustomerHistoryDialog } from '@/components/CustomerHistoryDialog';
import { ImportDialog } from '@/components/ImportDialog';
import { Button } from '@/components/ui/Button';
import { DataTable } from '@/components/ui/DataTable';
import { Badge, Banner } from '@/components/ui/Feedback';
import { Plain, Primary, Secondary } from '@/components/ui/Cell';
import { SelectField, TextField } from '@/components/ui/Inputs';
import { LinkText, ListFooter } from '@/components/ui/ListFooter';
import { ConfirmDialog, Dialog } from '@/components/ui/Modal';

const NEXT: Partial<Record<SaleStatus, { status: SaleStatus; label: string }>> = {
  pending: { status: 'preparing', label: 'Preparar' },
  preparing: { status: 'ready', label: 'Pronto' },
  ready: { status: 'delivered', label: 'Entregar' },
};
const STATUS_TONE: Record<SaleStatus, 'success' | 'neutral' | 'warning' | 'danger'> = {
  pending: 'warning', preparing: 'warning', ready: 'success', delivered: 'neutral', cancelled: 'danger',
};
const FILTER = [{ value: '', label: 'Todos os status' }, ...Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label }))];

const saleLabel = (s: Sale) => s.sale_number || `#${s.id.slice(0, 8)}`;
const fromAiqfome = (s: Sale) => s.integration?.origin === 'aiqfome';
const percent = (v: number | null) => (v === null ? '' : ` (${String(v).replace('.', ',')}%)`);

export default function SalesScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const canCancel = user?.role === 'admin' || user?.role === 'manager';

  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const term = useDebounced(search.trim());
  const params = useMemo(() => ({ status: status || undefined, search: term || undefined }), [status, term]);
  const list = useInfiniteList<Sale>('/api/sales', params, { fallbackError: 'Não foi possível carregar as vendas.' });
  const scroll = useScrollToLoad(list);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [detail, setDetail] = useState<Sale | null>(null);
  const [cancelling, setCancelling] = useState<Sale | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelBusy, setCancelBusy] = useState(false);
  // The aiqfome import is offered only to admin/manager of a store with an active aiqfome integration
  const [aiqfomeActive, setAiqfomeActive] = useState(false);
  const [importing, setImporting] = useState(false);
  // Hand corrections of aiqfome orders (the report has no products and only the customer's first name)
  const [correcting, setCorrecting] = useState<Sale | null>(null);
  const [itemsFor, setItemsFor] = useState<Sale | null>(null);
  const [customerFor, setCustomerFor] = useState<Sale | null>(null);
  // the customer's record and order history, opened from their name
  const [historyFor, setHistoryFor] = useState<string | null>(null);

  useEffect(() => {
    if (!canCancel) return;
    api
      .get('/api/integrations', { params: { page: 1, limit: 100 } })
      .then((r) => setAiqfomeActive((r.data.data ?? []).some((i: Integration) => i.type === 'aiqfome' && i.active)))
      .catch(() => setAiqfomeActive(false));
  }, [canCancel]);

  const aiqfomeSaved = (saved: Sale, message: string) => {
    setCorrecting(null);
    setItemsFor(null);
    setCustomerFor(null);
    setError(null);
    setNotice(message);
    // the saved sale has no customer_name: keep the one listed while the customer is the same
    setDetail((d) => (d && d.id === saved.id ? { ...saved, customer_name: d.customer_id === saved.customer_id ? d.customer_name : undefined } : d));
    list.refresh();
  };

  const update = async (sale: Sale, body: Record<string, unknown>, done: string) => {
    setBusyId(sale.id);
    setNotice(null);
    setError(null);
    try {
      await api.put(`/api/sales/${sale.id}`, body);
      setNotice(done);
      await list.refresh();
    } catch (e) {
      setError(errorMessage(e, 'Não foi possível atualizar a venda.'));
    } finally {
      setBusyId(null);
    }
  };

  const confirmCancel = async () => {
    if (!cancelling) return;
    setCancelBusy(true);
    setCancelError(null);
    try {
      await api.post(`/api/sales/${cancelling.id}/cancel`);
      setCancelling(null);
      setNotice('Venda cancelada e estoque devolvido.');
      await list.refresh();
    } catch (e) {
      setCancelError(errorMessage(e, 'Não foi possível cancelar.'));
    } finally {
      setCancelBusy(false);
    }
  };

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content} {...scroll}>
      <View style={styles.header}>
        <View style={{ flex: 1, minWidth: 220 }}>
          <Text style={styles.title} accessibilityRole="header">Vendas</Text>
          <Text style={styles.subtitle}>Acompanhe pedidos, pagamentos e entregas.</Text>
        </View>
        {canCancel && aiqfomeActive ? <Button label="Importar pedidos do aiqfome" variant="secondary" onPress={() => setImporting(true)} /> : null}
        <Button label="+ Nova venda" onPress={() => router.push('/pdv' as any)} />
      </View>

      <View style={styles.filters}>
        <View style={styles.search}>
          <TextField label="Buscar" placeholder="Cliente, nº da venda ou do pedido aiqfome" value={search} onChangeText={setSearch} />
        </View>
        <View style={styles.status}>
          <SelectField label="Status" value={status} onChange={setStatus} options={FILTER} />
        </View>
      </View>

      {notice ? <View style={styles.gap}><Banner tone="success" message={notice} /></View> : null}
      {error || list.error ? <View style={styles.gap}><Banner message={(error ?? list.error)!} /></View> : null}

      <DataTable
        columns={[
          {
            key: 'sale',
            title: 'Venda',
            render: (s: Sale) => (
              <>
                <Primary>{saleLabel(s)}</Primary>
                <Secondary>{new Date(s.sale_date).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</Secondary>
                {fromAiqfome(s) ? (
                  <View style={styles.badge}>
                    <Badge label={s.integration?.edited_at ? 'aiqfome · corrigido' : 'aiqfome'} tone="neutral" />
                  </View>
                ) : null}
              </>
            ),
          },
          {
            key: 'customer',
            title: 'Cliente',
            render: (s: Sale) => (
              <>
                {s.customer_id ? (
                  <LinkText label={s.customer_name || 'Cliente removido'} hint="Abre o cadastro e os pedidos do cliente" onPress={() => setHistoryFor(s.customer_id!)} />
                ) : (
                  <Plain>{(fromAiqfome(s) && s.integration?.origin_data?.customer_name) || 'Balcão'}</Plain>
                )}
                <Secondary>{DELIVERY_LABEL[s.delivery_type]}</Secondary>
              </>
            ),
          },
          {
            key: 'total',
            title: 'Total',
            width: 140,
            align: 'right',
            render: (s: Sale) => (
              <>
                <Plain>{formatBRL(s.total_amount)}</Plain>
                {fromAiqfome(s) && s.integration?.net_amount !== null && s.integration?.net_amount !== undefined ? (
                  <Secondary>{`líquido ${formatBRL(s.integration.net_amount)}`}</Secondary>
                ) : null}
              </>
            ),
          },
          { key: 'status', title: 'Status', width: 120, render: (s: Sale) => <Badge label={STATUS_LABEL[s.status]} tone={STATUS_TONE[s.status]} /> },
          {
            key: 'payment',
            title: 'Pagamento',
            width: 150,
            render: (s: Sale) => (
              <>
                <Badge label={PAYMENT_STATUS_LABEL[s.payment_status]} tone={s.payment_status === 'paid' ? 'success' : s.payment_status === 'cancelled' ? 'danger' : 'warning'} />
                <Secondary>{(fromAiqfome(s) && s.integration?.origin_data?.payment_label) || PAYMENT_LABEL[s.payment_method]}</Secondary>
              </>
            ),
          },
        ]}
        rows={list.rows}
        rowKey={(s) => s.id}
        loading={list.loading}
        emptyTitle="Nenhuma venda encontrada"
        emptyHint={term || status ? 'Tente outra busca ou outro status.' : 'Use “Nova venda” para registrar a primeira.'}
        actions={(s) => {
          // aiqfome orders are changed only through their own dialogs (the next import respects a hand correction)
          if (fromAiqfome(s)) {
            return (
              <>
                <Button label="Detalhes" variant="ghost" small onPress={() => setDetail(s)} />
                {canCancel ? <Button label="Corrigir" variant="ghost" small onPress={() => setCorrecting(s)} /> : null}
                {canCancel && s.status !== 'cancelled' ? <Button label="Itens" variant="ghost" small onPress={() => setItemsFor(s)} /> : null}
                {canCancel ? <Button label="Cliente" variant="ghost" small onPress={() => setCustomerFor(s)} /> : null}
              </>
            );
          }
          const next = NEXT[s.status];
          const busy = busyId === s.id;
          return (
            <>
              <Button label="Detalhes" variant="ghost" small onPress={() => setDetail(s)} />
              {next ? <Button label={next.label} variant="ghost" small disabled={busy} onPress={() => update(s, { status: next.status }, `Venda ${saleLabel(s)}: ${STATUS_LABEL[next.status].toLowerCase()}.`)} /> : null}
              {s.payment_status === 'pending' && s.status !== 'cancelled' ? (
                <Button label="Receber" variant="ghost" small disabled={busy} onPress={() => update(s, { payment_status: 'paid' }, `Pagamento da venda ${saleLabel(s)} registrado.`)} />
              ) : null}
              {canCancel && s.status !== 'cancelled' && s.status !== 'delivered' ? (
                <Button label="Cancelar" variant="ghost" small onPress={() => { setCancelError(null); setCancelling(s); }} />
              ) : null}
            </>
          );
        }}
      />
      <ListFooter shown={list.rows.length} total={list.total} hasMore={list.hasMore} loadingMore={list.loadingMore} onLoadMore={list.loadMore} noun="vendas" />

      <Dialog
        visible={detail !== null}
        title={detail ? `Venda ${saleLabel(detail)}` : ''}
        onClose={() => setDetail(null)}
        footer={<Button label="Fechar" variant="secondary" onPress={() => setDetail(null)} />}
      >
        {detail ? (
          <View>
            {(detail.items ?? []).map((i) => (
              <View key={i.id} style={styles.itemRow}>
                <Text style={[styles.itemName, styles.shrink]}>
                  {i.quantity}× {i.product_name}
                  {i.discount_percent ? <Text style={styles.muted}>{` (−${String(i.discount_percent).replace('.', ',')}%)`}</Text> : null}
                </Text>
                <Text style={styles.itemName}>{formatBRL(i.total_price)}</Text>
              </View>
            ))}
            <View style={styles.itemRow}><Text style={styles.muted}>Subtotal</Text><Text style={styles.itemName}>{formatBRL(detail.subtotal)}</Text></View>
            {Number(detail.delivery_fee) > 0 ? <View style={styles.itemRow}><Text style={styles.muted}>Entrega</Text><Text style={styles.itemName}>{formatBRL(detail.delivery_fee)}</Text></View> : null}
            {detail.discount > 0 ? <View style={styles.itemRow}><Text style={styles.muted}>Desconto</Text><Text style={styles.itemName}>−{formatBRL(detail.discount)}</Text></View> : null}
            <View style={styles.itemRow}><Text style={styles.total}>Total</Text><Text style={styles.total}>{formatBRL(detail.total_amount)}</Text></View>
            {fromAiqfome(detail) && detail.integration ? (
              <View style={styles.aiqfome}>
                <Text style={styles.aiqfomeTitle}>Pedido aiqfome {detail.integration.external_order_number ?? ''}</Text>
                {detail.integration.origin_data?.customer_name ? (
                  <View style={styles.itemRow}><Text style={[styles.muted, styles.shrink]}>Cliente no aiqfome</Text><Text style={styles.itemName}>{detail.integration.origin_data.customer_name}</Text></View>
                ) : null}
                {detail.customer_id ? (
                  <View style={styles.itemRow}><Text style={[styles.muted, styles.shrink]}>Cliente cadastrado</Text><LinkText label={detail.customer_name || 'Abrir cadastro'} onPress={() => setHistoryFor(detail.customer_id!)} /></View>
                ) : null}
                <View style={styles.itemRow}>
                  <Text style={[styles.muted, styles.shrink]}>Pagamento</Text>
                  <Text style={styles.itemName}>
                    {detail.integration.origin_data?.payment_label ?? PAYMENT_LABEL[detail.payment_method]}
                    {detail.integration.paid_online === null ? '' : detail.integration.paid_online ? ' (online)' : ' (na entrega)'}
                  </Text>
                </View>
                {detail.integration.service_fee ? <View style={styles.itemRow}><Text style={[styles.muted, styles.shrink]}>Taxa de conveniência (do aiqfome)</Text><Text style={styles.itemName}>{formatBRL(detail.integration.service_fee)}</Text></View> : null}
                {detail.integration.platform_discount ? <View style={styles.itemRow}><Text style={[styles.muted, styles.shrink]}>Cupom pago pelo aiqfome</Text><Text style={styles.itemName}>−{formatBRL(detail.integration.platform_discount)}</Text></View> : null}
                {detail.integration.customer_paid !== null ? <View style={styles.itemRow}><Text style={[styles.muted, styles.shrink]}>Total pago pelo cliente</Text><Text style={styles.itemName}>{formatBRL(detail.integration.customer_paid)}</Text></View> : null}
                {detail.integration.platform_fee !== null ? (
                  <View style={styles.itemRow}><Text style={[styles.muted, styles.shrink]}>Comissão do aiqfome{percent(detail.integration.platform_fee_rate)}</Text><Text style={styles.itemName}>−{formatBRL(detail.integration.platform_fee)}</Text></View>
                ) : null}
                {detail.integration.net_amount !== null ? (
                  <View style={styles.itemRow}>
                    <Text style={[styles.total, styles.shrink]}>Líquido</Text>
                    <Text style={[styles.total, detail.integration.net_amount < 0 && { color: colors.danger }]}>{formatBRL(detail.integration.net_amount)}</Text>
                  </View>
                ) : null}
                <Text style={[styles.muted, { marginTop: space.sm, fontSize: font.sm }]}>
                  {detail.integration.edited_at
                    ? `Corrigido à mão em ${new Date(detail.integration.edited_at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}: novas importações não alteram mais este pedido.`
                    : 'Pedido importado do relatório do aiqfome. Uma nova importação atualiza o status e os valores, até você corrigi-lo à mão.'}
                  {(detail.items ?? []).length > 0 ? ' Os itens foram incluídos à mão e baixaram o estoque.' : ' Sem itens: use “Itens” para incluir os produtos comprados.'}
                </Text>
              </View>
            ) : null}
            {detail.delivery_address ? <Text style={[styles.muted, { marginTop: space.md }]}>Entrega: {detail.delivery_address}</Text> : null}
            {detail.notes ? <Text style={[styles.muted, { marginTop: space.sm }]}>Obs.: {detail.notes}</Text> : null}
          </View>
        ) : null}
      </Dialog>

      <AiqfomeEditDialog sale={correcting} onClose={() => setCorrecting(null)} onSaved={aiqfomeSaved} />
      <AiqfomeItemsDialog sale={itemsFor} onClose={() => setItemsFor(null)} onSaved={aiqfomeSaved} />
      <AiqfomeCustomerDialog sale={customerFor} onClose={() => setCustomerFor(null)} onSaved={aiqfomeSaved} />

      <ImportDialog
        config={AIQFOME_IMPORT}
        visible={importing}
        onClose={() => setImporting(false)}
        onImported={() => list.reset()}
      />

      <CustomerHistoryDialog
        customerId={historyFor}
        onClose={() => setHistoryFor(null)}
        actions={(c) => (
          <Button
            label="Abrir cadastro"
            variant="secondary"
            onPress={() => {
              setHistoryFor(null);
              setDetail(null);
              router.push({ pathname: '/customers', params: { q: fullName(c) } } as any);
            }}
          />
        )}
      />

      <ConfirmDialog
        visible={cancelling !== null}
        title="Cancelar venda"
        message={cancelling ? `Cancelar a venda ${saleLabel(cancelling)}? Os produtos voltam ao estoque.` : ''}
        confirmLabel="Cancelar venda"
        loading={cancelBusy}
        error={cancelError}
        onConfirm={confirmCancel}
        onCancel={() => setCancelling(null)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  content: { padding: space.xl, paddingBottom: space.xxl * 2 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, flexWrap: 'wrap', marginBottom: space.lg },
  title: { fontSize: font.xxl, fontWeight: '800', color: colors.ink },
  subtitle: { fontSize: font.md, color: colors.muted, marginTop: space.xs },
  gap: { marginBottom: space.lg },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, alignItems: 'flex-start' },
  search: { flexGrow: 1, flexBasis: 280, maxWidth: 520 },
  status: { flexBasis: 200, flexGrow: 0, minWidth: 180 },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: space.xs },
  itemName: { fontSize: font.md, color: colors.ink },
  muted: { fontSize: font.md, color: colors.muted },
  total: { fontSize: font.lg, fontWeight: '800', color: colors.ink },
  aiqfome: { marginTop: space.lg, paddingTop: space.md, borderTopWidth: 1, borderTopColor: colors.border },
  aiqfomeTitle: { fontSize: font.md, fontWeight: '700', color: colors.ink, marginBottom: space.xs },
  // long labels wrap instead of pushing the value off a narrow screen
  shrink: { flexShrink: 1, paddingRight: space.sm },
  badge: { marginTop: 4, alignSelf: 'flex-start' },
});
