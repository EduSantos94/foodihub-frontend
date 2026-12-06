import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatBRL } from '@/lib/format';
import { colors, font, radius, space } from '@/lib/theme';
import { ImportConfig, ImportProblem, ImportResult } from './ImportDialog';

/**
 * Import of the aiqfome "relatório de pedidos" (exported from the aiqfome seller panel): one row per order, without
 * the products. The aliases are the export's own column titles, so the mapping is automatic.
 */

const ERROR_TEXT: Record<string, string> = {
  order_number_missing: 'Sem o número do pedido.',
  order_number_invalid: 'Número do pedido inválido (deve ter só números).',
  date_missing: 'Sem a data do pedido.',
  date_invalid: 'Data inválida.',
  status_missing: 'Sem o status do pedido.',
  amount_missing: 'Falta um valor obrigatório (subtotal, entrega, base de cálculo, taxa da plataforma em R$ ou valor líquido).',
  amount_invalid: 'Um valor obrigatório não é um número.',
  amount_negative: 'Valor negativo onde não pode haver.',
  amount_too_large: 'Valor grande demais: confira se a coluna certa foi escolhida.',
};

const WARNING_TEXT: Record<string, string> = {
  status_unknown: 'status desconhecido, entrou como pendente',
  service_type_unknown: 'atendimento desconhecido, entrou como retirada',
  payment_method_missing: 'sem forma de pagamento',
  date_without_time: 'data sem hora (entrou ao meio-dia)',
  base_mismatch: 'base de cálculo diferente de subtotal + entrega',
  net_mismatch: 'valor líquido diferente de base − taxa',
  paid_mismatch: 'total pago pelo cliente não bate com os valores',
  amount_invalid: 'um valor opcional foi ignorado por não ser número',
  several_stores: 'o arquivo tem mais de uma loja',
  truncated: 'um texto longo foi cortado',
  stock_returned: 'pedido cancelado: os itens voltam ao estoque',
};

const warningText = (code: string): string => {
  const changed = /^status_changed:(.*)->(.*)$/.exec(code);
  if (changed) return `status mudou de "${changed[1] || '—'}" para "${changed[2]}"`;
  return WARNING_TEXT[code] ?? code;
};

const describe = (p: ImportProblem): string => {
  if (p.status === 'error') return ERROR_TEXT[p.error ?? ''] ?? 'Linha com erro.';
  if (p.status === 'duplicate') {
    if (p.reason === 'unchanged') return 'Já importado antes, sem mudança.';
    if (p.reason === 'repeated_in_file') return 'Pedido repetido no arquivo (ficou só a primeira linha).';
    if (p.reason === 'exists_not_imported') return 'Já existe uma venda lançada no FoodiHub com este número de pedido: ela não foi alterada.';
    if (p.reason === 'removed_meanwhile') return 'O pedido foi removido durante a importação (importação desfeita).';
    if (p.reason === 'edited_manually') return 'Pedido corrigido à mão no FoodiHub: a correção foi mantida e o arquivo não o alterou.';
    if (p.reason === 'reopened_with_items') return 'Pedido com itens foi reaberto no aiqfome: não foi alterado. Corrija o status à mão (os itens voltam a sair do estoque).';
    return 'Já importado.';
  }
  return `Atenção: ${p.warnings.map(warningText).join('; ')}.`;
};

const REQUIRED: [string, string][] = [
  ['order_number', 'Pedido'],
  ['date', 'Data'],
  ['status', 'Status'],
  ['subtotal', 'Subtotal dos Produtos'],
  ['delivery_fee', 'Valor de entrega'],
  ['fee_base', 'Base de Cálculo'],
  ['platform_fee', 'Taxa da Plataforma (R$)'],
  ['net_amount', 'Valor líquido'],
];

/** UTC "YYYY-MM-DD HH:MM:SS" -> local DD/MM/AAAA */
const day = (utc: unknown): string => {
  if (typeof utc !== 'string') return '—';
  const d = new Date(utc.replace(' ', 'T') + 'Z');
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('pt-BR');
};

function Summary({ result }: { result: ImportResult }) {
  const s = (result.summary ?? {}) as Record<string, unknown>;
  const line = (label: string, value: string, strong = false) => (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={[styles.value, strong && styles.strong]}>{value}</Text>
    </View>
  );
  return (
    <View style={styles.box}>
      <Text style={styles.title}>Resumo do arquivo</Text>
      {line('Pedidos', `${s.orders ?? 0} (${s.cancelled ?? 0} cancelado(s))`)}
      {line('Período', `${day(s.from)} a ${day(s.to)}`)}
      {line('Vendas (produtos + entrega)', formatBRL(Number(s.gross ?? 0)))}
      {line('Total pago pelos clientes', formatBRL(Number(s.customer_paid ?? 0)))}
      {line('Comissão do aiqfome', `−${formatBRL(Number(s.platform_fee ?? 0))}`)}
      {line('Líquido a receber', formatBRL(Number(s.net ?? 0)), true)}
      <Text style={styles.note}>Comissão e líquido incluem os pedidos cancelados, que o aiqfome também cobra. Confira com o painel do aiqfome.</Text>
    </View>
  );
}

export const AIQFOME_IMPORT: ImportConfig = {
  title: 'Importar pedidos do aiqfome',
  plural: 'pedidos',
  endpoint: '/api/sales/import-aiqfome',
  hint:
    'No painel do aiqfome, exporte o "Relatório de pedidos" e escolha o arquivo .csv como ele veio. Os pedidos entram como vendas sem itens: não mexem no estoque e não criam clientes (inclua itens e cliente depois, em cada pedido). Pedidos já importados são atualizados (por exemplo, se foram cancelados depois), menos os que você corrigiu à mão.',
  fields: [
    { key: 'order_number', label: 'Pedido', aliases: ['pedido'] },
    { key: 'date', label: 'Data', aliases: ['data'] },
    { key: 'status', label: 'Status', aliases: ['status'] },
    { key: 'customer', label: 'Cliente (Usuário)', aliases: ['usuario'] },
    { key: 'service_type', label: 'Atendimento', aliases: ['atendimento'] },
    { key: 'payment_method', label: 'Forma de pagamento', aliases: ['forma de pagamento'] },
    { key: 'online_payment', label: 'É pagamento online?', aliases: ['e pagamento online'] },
    { key: 'subtotal', label: 'Subtotal dos Produtos', aliases: ['subtotal dos produtos'] },
    { key: 'delivery_fee', label: 'Valor de entrega', aliases: ['valor de entrega'] },
    { key: 'service_fee', label: 'Taxa de conveniência', aliases: ['taxa de conveniencia'] },
    { key: 'platform_discount', label: 'Valor do Cupom (Aiqfome)', aliases: ['valor do cupom aiqfome'] },
    { key: 'customer_paid', label: 'Total Pago pelo Cliente', aliases: ['total pago pelo cliente'] },
    { key: 'fee_base', label: 'Base de Cálculo', aliases: ['base de calculo'] },
    { key: 'platform_fee_rate', label: 'Taxa da Plataforma (%)', aliases: ['taxa da plataforma'] },
    { key: 'platform_fee', label: 'Taxa da Plataforma (R$)', aliases: ['taxa da plataforma r'] },
    { key: 'net_amount', label: 'Valor líquido', aliases: ['valor liquido'] },
    { key: 'status_updated_at', label: 'Status atualizado em', aliases: ['status atualizado em'] },
    { key: 'out_for_delivery_at', label: 'Saiu para entrega em', aliases: ['saiu para entrega em'] },
    { key: 'delivered_at', label: 'Entregue em', aliases: ['entregue em'] },
    { key: 'coupon_code', label: 'Cupom', aliases: ['cupom hash'] },
    { key: 'member', label: 'É membro d+?', aliases: ['e membro d'] },
    { key: 'channel', label: 'Canal', aliases: ['canal'] },
    { key: 'platform_origin', label: 'Origem', aliases: ['origem'] },
    { key: 'city', label: 'Cidade', aliases: ['cidade'] },
    { key: 'store_label', label: 'Loja', aliases: ['loja'] },
  ],
  missing: (mapped) => {
    const absent = REQUIRED.filter(([key]) => !mapped.has(key)).map(([, label]) => label);
    return absent.length ? `Escolha a coluna de: ${absent.join(', ')}.` : null;
  },
  describe,
  labels: {
    duplicates: 'Já importados sem mudança / repetidos',
    done: (r) => `${r.created} pedido(s) novo(s) importado(s) e ${r.updated ?? 0} atualizado(s).`,
  },
  renderSummary: (r) => <Summary result={r} />,
  hiddenReasons: ['unchanged'],
};

const styles = StyleSheet.create({
  box: { backgroundColor: colors.bg, borderRadius: radius.md, padding: space.md, gap: 2 },
  title: { fontSize: font.md, fontWeight: '700', color: colors.ink, marginBottom: space.xs },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md },
  label: { fontSize: font.sm, color: colors.muted, flexShrink: 1 },
  value: { fontSize: font.sm, color: colors.ink },
  strong: { fontWeight: '700' },
  note: { fontSize: 12, color: colors.muted, marginTop: space.xs },
});
