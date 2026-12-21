import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import { api, errorMessage } from '@/lib/api';
import { formatBRL, formatDate, formatNumber } from '@/lib/format';
import { colors, space } from '@/lib/theme';
import { INTEGRATION_STATUS_LABEL, INTEGRATION_TYPE_LABEL, ReportOverview, STATUS_LABEL, WEBHOOK_EVENT_LABEL } from '@/lib/types';
import { Button } from '@/components/ui/Button';
import { Badge, Banner, EmptyState } from '@/components/ui/Feedback';
import { Card, CardGrid, CardRow, StatCard } from '@/components/ui/Card';
import { Page } from '@/components/ui/Page';
import { ProfitReport } from '@/components/ProfitReport';

const DAYS = 14;

/** Last DAYS days, oldest first, with zero for days without sales. */
function lastDays(daily: ReportOverview['daily']) {
  const byDate = new Map(daily.map((d) => [d.date, d]));
  const out: { date: string; revenue: number; total_sales: number }[] = [];
  for (let i = DAYS - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    out.push({ date: key, revenue: byDate.get(key)?.revenue ?? 0, total_sales: byDate.get(key)?.total_sales ?? 0 });
  }
  return out;
}

export default function ReportsScreen() {
  const { user } = useAuth();
  const allowed = user?.role === 'admin' || user?.role === 'manager';
  const [data, setData] = useState<ReportOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/api/reports/overview');
      setData(res.data.data);
    } catch (e) {
      setError(errorMessage(e, 'Não foi possível carregar os relatórios.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (allowed) load();
  }, [allowed, load]);

  const days = useMemo(() => (data ? lastDays(data.daily) : []), [data]);
  const peak = Math.max(...days.map((d) => d.revenue), 0);
  const maxRevenue = peak || 1;

  if (!allowed) return <EmptyState title="Acesso restrito" hint="Somente administradores e gerentes veem os relatórios." />;

  return (
    <Page
      title="Relatórios"
      subtitle={`Lucro estimado do período escolhido e resumo dos últimos ${data?.period_days ?? 30} dias. Vendas canceladas não entram no faturamento.`}
      actions={
        <Button
          label="Atualizar"
          variant="secondary"
          onPress={() => {
            load();
            setRefreshKey((k) => k + 1);
          }}
          disabled={loading}
        />
      }
    >
      <ProfitReport refreshKey={refreshKey} />

      {error ? <View style={styles.gap}><Banner message={error} /></View> : null}
      {loading && !data ? <ActivityIndicator color={colors.primary} /> : null}

      {data ? (
        <>
          <CardGrid min={180}>
            <StatCard label={`Faturamento (${data.period_days} dias)`} value={formatBRL(data.summary.total_revenue)} />
            <StatCard label="Vendas" value={formatNumber(data.summary.total_sales)} />
            <StatCard label="Ticket médio" value={formatBRL(data.summary.avg_ticket)} />
            <StatCard label="Canceladas" value={formatNumber(data.summary.cancelled_sales)} />
          </CardGrid>

          <Card title={`Faturamento por dia (últimos ${DAYS} dias)`}>
            <View style={styles.bars}>
              {days.map((d) => (
                <View key={d.date} style={styles.barCol} accessibilityLabel={`${formatDate(d.date)}: ${formatBRL(d.revenue)}, ${d.total_sales} vendas`}>
                  <View style={styles.barTrack}>
                    <View style={[styles.bar, { height: `${Math.max((d.revenue / maxRevenue) * 100, d.revenue > 0 ? 3 : 0)}%` }]} />
                  </View>
                  <Text style={styles.barLabel}>{d.date.slice(8)}</Text>
                </View>
              ))}
            </View>
            <Text style={styles.hint}>Pico: {formatBRL(peak)} em um dia.</Text>
          </Card>

          <CardGrid min={360}>
            <Card title="Vendas por status">
              {data.sales_by_status.length === 0 ? <Text style={styles.hint}>Sem vendas no período.</Text> : null}
              {data.sales_by_status.map((s) => (
                <CardRow key={s.status} title={STATUS_LABEL[s.status] ?? s.status} hint={`${s.total_sales} venda(s)`} value={formatBRL(s.total_revenue)} />
              ))}
            </Card>

            <Card title="Produtos mais vendidos">
              {data.top_products.length === 0 ? <Text style={styles.hint}>Sem vendas no período.</Text> : null}
              {data.top_products.map((p) => (
                <CardRow key={p.product_id} title={p.name} hint={`${formatNumber(p.total_quantity)} un. em ${p.num_sales} venda(s)`} value={formatBRL(p.total_revenue)} />
              ))}
            </Card>
          </CardGrid>

          <CardGrid min={360}>
            <Card title="Produtos com estoque mais baixo">
              {data.low_stock_products.length === 0 ? <Text style={styles.hint}>Nenhum produto ativo.</Text> : null}
              {data.low_stock_products.map((p) => (
                <CardRow key={p.id} title={p.name} value={`${formatNumber(p.amount)} un.`} tone={p.amount <= 0 ? 'danger' : undefined} />
              ))}
            </Card>

            <Card title="Insumos com estoque mais baixo">
              {data.low_stock_supplies.length === 0 ? <Text style={styles.hint}>Nenhum insumo ativo.</Text> : null}
              {data.low_stock_supplies.map((s) => (
                <CardRow
                  key={s.supply_id}
                  title={s.name}
                  hint={s.next_expiry_date ? `Próxima validade: ${formatDate(s.next_expiry_date)}` : undefined}
                  value={`${formatNumber(s.amount)} ${s.unit_measure}`}
                  tone={s.amount <= 0 ? 'danger' : undefined}
                />
              ))}
            </Card>
          </CardGrid>

          {data.integrations.length > 0 || data.webhook_errors.length > 0 ? (
            <CardGrid min={360}>
              <Card title="Integrações">
                {data.integrations.length === 0 ? <Text style={styles.hint}>Nenhuma integração.</Text> : null}
                {data.integrations.map((i) => (
                  <CardRow
                    key={i.integration_id}
                    title={i.name}
                    hint={`${INTEGRATION_TYPE_LABEL[i.type]} · ${i.pending_events} evento(s) na fila${i.last_error ? ` · ${i.last_error}` : ''}`}
                    value={<Badge label={INTEGRATION_STATUS_LABEL[i.status]} tone={i.status === 'active' ? 'success' : i.status === 'error' ? 'danger' : 'neutral'} />}
                  />
                ))}
              </Card>

              <Card title="Webhooks com problema">
                {data.webhook_errors.length === 0 ? <Text style={styles.hint}>Nenhuma falha de entrega.</Text> : null}
                {data.webhook_errors.map((w) => (
                  <CardRow
                    key={w.id}
                    title={`${w.integration_name} · ${WEBHOOK_EVENT_LABEL[w.event_type] ?? w.event_type}`}
                    hint={`${w.attempt_count} tentativa(s)${w.response_status ? ` · HTTP ${w.response_status}` : ''}`}
                    value={w.status === 'failed' ? 'Falhou' : 'Tentando'}
                    tone={w.status === 'failed' ? 'danger' : undefined}
                  />
                ))}
              </Card>
            </CardGrid>
          ) : null}
        </>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  gap: { marginBottom: space.lg },
  hint: { fontSize: 12, color: colors.muted },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 140, marginBottom: space.sm },
  barCol: { flex: 1, height: '100%', alignItems: 'center' },
  barTrack: { flex: 1, width: '100%', justifyContent: 'flex-end' },
  bar: { width: '100%', backgroundColor: colors.primary, borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  barLabel: { fontSize: 11, color: colors.muted, marginTop: 4 },
});
