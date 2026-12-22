import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { api, errorMessage } from '@/lib/api';
import { addDaysISO, formatBRL, formatDate, formatMonth, formatNumber, monthStartISO, parseDateBR, todayISO } from '@/lib/format';
import { formatPercent } from '@/lib/pricing';
import { colors, font, space } from '@/lib/theme';
import { ProfitReport as Report } from '@/lib/types';
import { Card, CardGrid, CardRow, StatCard } from '@/components/ui/Card';
import { Badge, Banner } from '@/components/ui/Feedback';
import { SelectField, TextField } from '@/components/ui/Inputs';
import { LinkText } from '@/components/ui/ListFooter';

type Preset = 'month' | 'last_month' | 'last_30' | 'custom';

const PRESETS = [
  { value: 'month', label: 'Este mês' },
  { value: 'last_month', label: 'Mês passado' },
  { value: 'last_30', label: 'Últimos 30 dias' },
  { value: 'custom', label: 'Personalizado' },
];

const NOTE =
  'Estimativa: faturamento − custo dos produtos (ficha técnica) − comissão do aiqfome − taxa da maquininha (com a taxa atual). O lucro após custos fixos desconta a parte dos dias do período dos custos fixos ativos (gás, aluguel, mão de obra). Vendas canceladas não entram no faturamento, mas a comissão do aiqfome delas sim.';

interface Period {
  from: string;
  to: string;
}

function presetPeriod(preset: Exclude<Preset, 'custom'>): Period {
  const today = todayISO();
  if (preset === 'month') return { from: monthStartISO(today), to: today };
  if (preset === 'last_30') return { from: addDaysISO(today, -29), to: today };
  const end = addDaysISO(monthStartISO(today), -1);
  return { from: monthStartISO(end), to: end };
}

const profitTone = (v: number) => (v < 0 ? 'danger' : 'default');

/** "Lucro" section of Reports: estimated profit of a chosen period (GET /api/reports/profit). */
export function ProfitReport({ refreshKey }: { refreshKey: number }) {
  const router = useRouter();
  const [preset, setPreset] = useState<Preset>('month');
  const [fromText, setFromText] = useState('');
  const [toText, setToText] = useState('');
  const [data, setData] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const custom = preset === 'custom' ? { from: parseDateBR(fromText), to: parseDateBR(toText) } : null;
  const rangeError = custom?.from && custom.to && custom.from > custom.to ? 'A data inicial precisa ser antes da final.' : undefined;
  const period: Period | null = !custom ? presetPeriod(preset as Exclude<Preset, 'custom'>) : custom.from && custom.to && !rangeError ? { from: custom.from, to: custom.to } : null;
  const from = period?.from;
  const to = period?.to;

  useEffect(() => {
    if (!from || !to) return setLoading(false);
    let current = true;
    setLoading(true);
    setError(null);
    api
      .get('/api/reports/profit', { params: { from, to } })
      .then((res) => current && setData(res.data.data))
      .catch((e) => current && setError(errorMessage(e, 'Não foi possível carregar o lucro.')))
      .finally(() => current && setLoading(false));
    return () => {
      current = false;
    };
  }, [from, to, refreshKey]);

  const choose = (value: string) => {
    // Custom starts from the period on screen, so it loads right away
    if (value === 'custom' && period) {
      setFromText(formatDate(period.from));
      setToText(formatDate(period.to));
    }
    setPreset(value as Preset);
  };

  const s = data?.summary;
  const fees = s ? Number(s.marketplace_fees) + Number(s.card_fees) : undefined;
  // no item of the period has a cost: the "profit" would just be the revenue
  const noCost = s ? Number(s.revenue) > 0 && Number(s.revenue_with_cost) === 0 : false;
  const range = data ? `de ${formatDate(data.from)} a ${formatDate(data.to)}` : '';

  return (
    <>
      <Card title="Lucro" hint={NOTE}>
        <View style={styles.filters}>
          <View style={styles.field}>
            <SelectField label="Período" value={preset} onChange={choose} options={PRESETS} />
          </View>
          {preset === 'custom' ? (
            <>
              <View style={styles.field}>
                <TextField label="De" mask="date" value={fromText} onChangeText={setFromText} error={fromText.length === 10 && !custom?.from ? 'Data inválida.' : rangeError} />
              </View>
              <View style={styles.field}>
                <TextField label="Até" mask="date" value={toText} onChangeText={setToText} error={toText.length === 10 && !custom?.to ? 'Data inválida.' : undefined} />
              </View>
            </>
          ) : null}
        </View>
        {error ? <Banner message={error} /> : null}
        {s && Number(s.fixed_costs_monthly) === 0 ? (
          <View style={styles.tip}>
            <Banner tone="info" message="Cadastre gás, aluguel e mão de obra em Custos fixos para ver o lucro depois deles." />
            <LinkText label="Abrir Custos fixos" hint="Abre a tela de custos fixos" onPress={() => router.push('/fixed-costs' as any)} />
          </View>
        ) : null}
        {s && Number(s.revenue_without_cost) > 0 ? (
          <Banner
            tone="info"
            message={`${formatBRL(s.revenue_without_cost)} do faturamento não tem custo conhecido (produtos sem ficha técnica ou pedidos do aiqfome sem itens), então o lucro está superestimado. Preencha a ficha técnica dos produtos em Produtos.`}
          />
        ) : null}
      </Card>

      <CardGrid min={300}>
        <StatCard label="Faturamento" loading={loading} value={formatBRL(s?.revenue)} hint={s ? `${formatNumber(s.sales)} venda(s) ${range}` : undefined} />
        <StatCard label="Custo dos produtos" loading={loading} value={formatBRL(s?.cost)} hint={s ? `margem dos produtos com custo: ${formatPercent(s.products_margin_percent)}` : undefined} />
        <StatCard label="Taxas (aiqfome + cartão)" loading={loading} value={formatBRL(fees)} hint={s ? `aiqfome ${formatBRL(s.marketplace_fees)} · cartão ${formatBRL(s.card_fees)}` : undefined} />
        <StatCard
          label="Lucro estimado"
          loading={loading}
          value={formatBRL(s?.profit)}
          tone={!s ? 'default' : noCost ? 'muted' : profitTone(Number(s.profit))}
          hint={!s ? undefined : noCost ? 'Sem custo cadastrado: ainda não dá para calcular' : `margem ${formatPercent(s.margin_percent)}`}
        />
        <StatCard
          label="Custos fixos (no período)"
          loading={loading}
          value={formatBRL(s?.fixed_costs)}
          hint={s ? `${formatBRL(s.fixed_costs_monthly)} por mês, proporcional aos dias` : undefined}
        />
        <StatCard
          label="Lucro após custos fixos"
          loading={loading}
          value={formatBRL(s?.profit_after_fixed)}
          tone={!s ? 'default' : noCost ? 'muted' : profitTone(Number(s.profit_after_fixed))}
          hint={s ? 'lucro estimado − custos fixos' : undefined}
        />
      </CardGrid>

      {data ? (
        <CardGrid min={360}>
          <Card title="Lucro por mês" hint={`Os 6 meses até ${formatMonth(data.to)}, com as mesmas regras.`}>
            {data.by_month.map((m) => (
              <CardRow
                key={m.month}
                title={formatMonth(m.month)}
                hint={`faturamento ${formatBRL(m.revenue)} · custo ${formatBRL(m.cost)} · taxas ${formatBRL(m.fees)} · fixos ${formatBRL(m.fixed_costs)}`}
                value={formatBRL(m.profit)}
                tone={profitTone(Number(m.profit))}
                valueHint={`após fixos ${formatBRL(m.profit_after_fixed)}`}
              />
            ))}
          </Card>

          <Card title="Lucro por produto" hint="Faturamento − custo de cada produto no período (sem as taxas, que são por venda).">
            {data.by_product.length === 0 ? <Text style={styles.empty}>Sem itens vendidos no período.</Text> : null}
            {data.by_product.map((p) => (
              <CardRow
                key={p.product_id}
                title={p.name}
                hint={`${formatNumber(p.quantity)} un. · faturamento ${formatBRL(p.revenue)} · custo ${formatBRL(p.cost)}`}
                value={formatBRL(p.profit)}
                tone={p.has_cost ? profitTone(Number(p.profit)) : 'muted'}
                valueHint={p.has_cost ? `margem ${formatPercent(p.margin_percent)}` : <Badge label={Number(p.cost) > 0 ? "custo parcial" : "sem ficha técnica"} tone="neutral" />}
              />
            ))}
          </Card>
        </CardGrid>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  field: { flexBasis: 180, flexGrow: 1, maxWidth: 240 },
  tip: { gap: space.xs, marginTop: space.sm },
  empty: { fontSize: font.sm, color: colors.muted },
});
