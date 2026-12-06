import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api, errorMessage } from '@/lib/api';
import { SearchPicker } from './SearchPicker';
import { useDebounced } from '@/lib/useInfiniteList';
import { formatBRL, fullName, parseDecimal, toInputNumber } from '@/lib/format';
import { MASKS, unmask } from '@/lib/masks';
import { colors, font, radius, space } from '@/lib/theme';
import { Customer, PAYMENT_LABEL, PaymentMethod, Product, Sale } from '@/lib/types';
import { Button } from './ui/Button';
import { Banner } from './ui/Feedback';
import { SelectField, TextField } from './ui/Inputs';
import { Dialog } from './ui/Modal';

/**
 * Hand corrections of an order imported from the aiqfome order report (PUT /api/sales/:id/aiqfome, /items, /customer).
 * The report has no products and only the customer's first name, so the store fills them in here.
 */

interface Props {
  sale: Sale | null;
  onClose: () => void;
  /** Called with the saved order and a message for the screen */
  onSaved: (sale: Sale, message: string) => void;
}

const label = (s: Sale) => s.integration?.external_order_number || s.sale_number || '';
const money = (text: string): number | null => {
  if (!text.trim()) return null;
  const n = parseDecimal(text);
  return Number.isFinite(n) && n >= 0 ? n : NaN;
};

const STATUS_OPTIONS = [
  { value: 'pending', label: 'Pendente' },
  { value: 'delivered', label: 'Entregue' },
  { value: 'cancelled', label: 'Cancelado' },
];
const PAYMENT_OPTIONS = (Object.keys(PAYMENT_LABEL) as PaymentMethod[]).map((value) => ({ value, label: PAYMENT_LABEL[value] }));
const SERVICE_OPTIONS = [
  { value: 'delivery', label: 'Entrega' },
  { value: 'takeout', label: 'Retirada no balcão' },
];

// ==================== Correct the order ====================

export function AiqfomeEditDialog({ sale, onClose, onSaved }: Props) {
  const [status, setStatus] = useState('');
  const [payment, setPayment] = useState('');
  const [service, setService] = useState('');
  const [subtotal, setSubtotal] = useState('');
  const [delivery, setDelivery] = useState('');
  const [fee, setFee] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!sale) return;
    setStatus(sale.status === 'cancelled' ? 'cancelled' : sale.status === 'delivered' ? 'delivered' : 'pending');
    setPayment(sale.payment_method);
    setService(sale.delivery_type === 'delivery' ? 'delivery' : 'takeout');
    setSubtotal(toInputNumber(sale.subtotal));
    setDelivery(toInputNumber(sale.delivery_fee ?? 0));
    setFee(toInputNumber(sale.integration?.platform_fee ?? null));
    setNotes(sale.notes ?? '');
    setError(null);
  }, [sale]);

  const values = { subtotal: money(subtotal), delivery: money(delivery), fee: money(fee) };
  const invalid = [values.subtotal, values.delivery, values.fee].some((v) => Number.isNaN(v));
  const total = (values.subtotal ?? 0) + (values.delivery ?? 0);
  const net = values.fee === null ? null : total - (values.fee as number);
  const hasItems = (sale?.items ?? []).length > 0;
  const wasCancelled = sale?.status === 'cancelled';

  const save = async () => {
    if (!sale) return;
    if (invalid || values.subtotal === null || values.delivery === null) {
      setError('Informe subtotal e entrega com números válidos (0 ou mais).');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const body: Record<string, unknown> = {
        status,
        payment_method: payment,
        delivery_type: service,
        subtotal: values.subtotal,
        delivery_fee: values.delivery,
        notes: notes.trim() || null,
      };
      if (values.fee !== null) body.platform_fee = values.fee;
      const res = await api.put(`/api/sales/${sale.id}/aiqfome`, body);
      onSaved(res.data.data, `Pedido ${label(sale)} corrigido. Novas importações não vão mais alterá-lo.`);
    } catch (e) {
      setError(errorMessage(e, 'Não foi possível salvar o pedido.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      visible={sale !== null}
      title={sale ? `Corrigir pedido aiqfome ${label(sale)}` : ''}
      onClose={onClose}
      footer={
        <>
          <Button label="Cancelar" variant="secondary" onPress={onClose} />
          <Button label="Salvar correção" loading={saving} onPress={save} />
        </>
      }
    >
      {error ? <View style={styles.gap}><Banner message={error} /></View> : null}
      <View style={styles.gap}>
        <Banner tone="info" message="Depois de salvar, uma nova importação do relatório não altera mais este pedido: a sua correção vale." />
      </View>
      <SelectField label="Status" value={status} onChange={setStatus} options={STATUS_OPTIONS} />
      {hasItems && wasCancelled !== (status === 'cancelled') ? (
        <Text style={styles.note}>
          {status === 'cancelled' ? 'Os itens deste pedido voltam ao estoque.' : 'Os itens deste pedido saem do estoque de novo.'}
        </Text>
      ) : null}
      <SelectField label="Forma de pagamento" value={payment} onChange={setPayment} options={PAYMENT_OPTIONS} />
      <SelectField label="Atendimento" value={service} onChange={setService} options={SERVICE_OPTIONS} />
      <View style={styles.row}>
        <View style={styles.col}><TextField label="Subtotal dos produtos" required mask="decimal" value={subtotal} onChangeText={setSubtotal} /></View>
        <View style={styles.col}><TextField label="Entrega" required mask="decimal" value={delivery} onChangeText={setDelivery} /></View>
      </View>
      <TextField label="Comissão do aiqfome (R$)" mask="decimal" value={fee} onChangeText={setFee} help="O percentual é recalculado sozinho." />
      <View style={styles.box}>
        <View style={styles.line}><Text style={styles.muted}>Total (produtos + entrega)</Text><Text style={styles.strong}>{invalid ? '—' : formatBRL(total)}</Text></View>
        {net !== null ? (
          <View style={styles.line}>
            <Text style={styles.muted}>Líquido a receber</Text>
            <Text style={[styles.strong, net < 0 && { color: colors.danger }]}>{invalid ? '—' : formatBRL(net)}</Text>
          </View>
        ) : null}
      </View>
      <TextField label="Observações" multiline value={notes} onChangeText={setNotes} maxLength={1000} />
    </Dialog>
  );
}

// ==================== Products of the order ====================

type Line = { product_id: string; name: string; price: number; quantity: number; discount: string };

/** Discount typed as "10" or "12,5" -> 0..100, NaN when invalid */
const percentOf = (text: string): number => {
  if (!text.trim()) return 0;
  const n = parseDecimal(text);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? Math.round(n * 100) / 100 : NaN;
};
const lineTotal = (l: Line): number => {
  const pct = percentOf(l.discount);
  return Math.round(l.price * l.quantity * (1 - (Number.isNaN(pct) ? 0 : pct) / 100) * 100) / 100;
};

export function AiqfomeItemsDialog({ sale, onClose, onSaved }: Props) {
  const [lines, setLines] = useState<Line[]>([]);
  const [pick, setPick] = useState<Product | null>(null);
  const [qty, setQty] = useState('1');
  const [discount, setDiscount] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!sale) return;
    setLines(
      (sale.items ?? []).map((i) => ({
        product_id: i.product_id,
        name: i.product_name ?? 'Produto',
        price: Number(i.unit_price),
        quantity: Number(i.quantity),
        discount: i.discount_percent ? toInputNumber(i.discount_percent) : '',
      }))
    );
    setPick(null);
    setQty('1');
    setDiscount('');
    setError(null);
  }, [sale]);

  // a product already saved in the order keeps the price of back then (the backend does the same on save)
  const savedPrice = (productId: string) => {
    const item = (sale?.items ?? []).find((i) => i.product_id === productId);
    return item ? Number(item.unit_price) : undefined;
  };
  const itemsTotal = Math.round(lines.reduce((sum, l) => sum + lineTotal(l), 0) * 100) / 100;
  const badDiscount = lines.some((l) => Number.isNaN(percentOf(l.discount)));
  const diff = sale ? Math.round((itemsTotal - Number(sale.subtotal)) * 100) / 100 : 0;

  const add = () => {
    const product = pick;
    const n = Number(qty);
    if (!product) return setError('Escolha um produto.');
    if (!Number.isInteger(n) || n <= 0) return setError('A quantidade deve ser um número inteiro maior que zero.');
    if (Number.isNaN(percentOf(discount))) return setError('O desconto deve ser uma porcentagem de 0 a 100.');
    setError(null);
    setLines((prev) => {
      const found = prev.find((l) => l.product_id === product.id);
      // the same product again adds to the quantity; a discount typed now replaces the line's one
      if (found) return prev.map((l) => (l === found ? { ...l, quantity: l.quantity + n, discount: discount.trim() ? discount : l.discount } : l));
      return [...prev, { product_id: product.id, name: product.name, price: savedPrice(product.id) ?? Number(product.price), quantity: n, discount }];
    });
    setPick(null);
    setQty('1');
    setDiscount('');
  };

  const setLineDiscount = (id: string, text: string) => setLines((prev) => prev.map((l) => (l.product_id === id ? { ...l, discount: text } : l)));

  /** Discount that makes the items match the aiqfome products total (same percent on every item) */
  const matchAiqfome = () => {
    if (!sale || lines.length === 0) return;
    const full = lines.reduce((sum, l) => sum + l.price * l.quantity, 0);
    if (full <= 0) return;
    const pct = Math.round((1 - Number(sale.subtotal) / full) * 10000) / 100;
    if (pct < 0 || pct > 100) return setError('O total do aiqfome é maior que o dos itens: não é desconto. Confira os itens e as quantidades.');
    setError(null);
    setLines((prev) => prev.map((l) => ({ ...l, discount: pct ? toInputNumber(pct) : '' })));
  };

  const change = (id: string, delta: number) =>
    setLines((prev) => prev.flatMap((l) => (l.product_id !== id ? [l] : l.quantity + delta > 0 ? [{ ...l, quantity: l.quantity + delta }] : [])));

  const save = async () => {
    if (!sale) return;
    if (badDiscount) return setError('Confira os descontos: cada um deve ser uma porcentagem de 0 a 100.');
    setSaving(true);
    setError(null);
    try {
      const res = await api.put(`/api/sales/${sale.id}/items`, {
        items: lines.map((l) => ({ product_id: l.product_id, quantity: l.quantity, discount_percent: percentOf(l.discount) })),
      });
      onSaved(res.data.data, lines.length ? `Itens do pedido ${label(sale)} salvos e estoque atualizado.` : `Itens do pedido ${label(sale)} removidos e estoque devolvido.`);
    } catch (e) {
      setError(errorMessage(e, 'Não foi possível salvar os itens.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      visible={sale !== null}
      title={sale ? `Itens do pedido aiqfome ${label(sale)}` : ''}
      onClose={onClose}
      width={620}
      footer={
        <>
          <Button label="Cancelar" variant="secondary" onPress={onClose} />
          <Button label="Salvar itens" loading={saving} onPress={save} />
        </>
      }
    >
      {error ? <View style={styles.gap}><Banner message={error} /></View> : null}
      <Text style={[styles.note, styles.gap]}>
        Os itens saem do estoque ao salvar (e voltam se você removê-los ou se o pedido for cancelado). Um produto novo no pedido
        entra com o preço do cadastro; os que já estavam mantêm o preço da época. O total do pedido continua o do aiqfome.
      </Text>

      <View style={styles.row}>
        <View style={{ flex: 3, minWidth: 200 }}>
          <SearchPicker<Product>
            endpoint="/api/products"
            value={pick}
            onChange={setPick}
            label="Produto"
            placeholder="Buscar pelo nome do produto"
            emptyText="Nenhum produto ativo encontrado."
            title={(p) => p.name}
            subtitle={(p) => `${formatBRL(savedPrice(p.id) ?? p.price)} · estoque ${p.amount}`}
            filter={(p) => p.active || savedPrice(p.id) !== undefined}
          />
        </View>
        <View style={{ flex: 1, minWidth: 80 }}><TextField label="Qtd." mask="integer" value={qty} onChangeText={setQty} /></View>
        <View style={{ flex: 1, minWidth: 90 }}><TextField label="Desconto %" mask="decimal" value={discount} onChangeText={setDiscount} placeholder="0" /></View>
      </View>
      <View style={[styles.gap, { alignSelf: 'flex-start' }]}><Button label="Adicionar" variant="secondary" small onPress={add} /></View>

      {lines.length === 0 ? <Text style={styles.muted}>Nenhum item. Adicione os produtos comprados neste pedido.</Text> : null}
      {lines.map((l) => (
        <View key={l.product_id} style={styles.item}>
          <View style={styles.shrink}>
            <Text style={styles.itemName}>{l.name}</Text>
            <Text style={styles.muted}>{formatBRL(l.price)} cada</Text>
          </View>
          <View style={styles.pct}>
            <TextField label="Desc. %" mask="decimal" value={l.discount} onChangeText={(t) => setLineDiscount(l.product_id, t)} placeholder="0" />
          </View>
          <View style={styles.stepper}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Diminuir ${l.name}`} onPress={() => change(l.product_id, -1)} style={styles.step}><Text style={styles.stepText}>−</Text></Pressable>
            <Text style={styles.qty}>{l.quantity}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={`Aumentar ${l.name}`} onPress={() => change(l.product_id, 1)} style={styles.step}><Text style={styles.stepText}>+</Text></Pressable>
          </View>
          <Text style={[styles.price, Number.isNaN(percentOf(l.discount)) && { color: colors.danger }]}>{formatBRL(lineTotal(l))}</Text>
        </View>
      ))}

      {sale ? (
        <View style={[styles.box, { marginTop: space.md }]}>
          <View style={styles.line}><Text style={styles.muted}>Itens (preço do cadastro − descontos)</Text><Text style={styles.strong}>{formatBRL(itemsTotal)}</Text></View>
          <View style={styles.line}><Text style={styles.muted}>Produtos no aiqfome</Text><Text style={styles.strong}>{formatBRL(sale.subtotal)}</Text></View>
          {lines.length > 0 && diff !== 0 ? (
            <Text style={styles.note}>
              Diferença de {formatBRL(Math.abs(diff))} {diff > 0 ? 'a mais' : 'a menos'} que o aiqfome (promoção, preços diferentes entre os dois ou item faltando).
            </Text>
          ) : null}
          {lines.length > 0 && diff > 0 ? (
            <View style={{ alignSelf: 'flex-start', marginTop: space.xs }}>
              <Button label="Aplicar desconto para bater com o aiqfome" variant="ghost" small onPress={matchAiqfome} />
            </View>
          ) : null}
        </View>
      ) : null}
    </Dialog>
  );
}

// ==================== Customer of the order ====================

export function AiqfomeCustomerDialog({ sale, onClose, onSaved }: Props) {
  const [mode, setMode] = useState<'link' | 'new'>('link');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const [chosen, setChosen] = useState('');
  const [form, setForm] = useState({ first_name: '', last_name: '', phone: '', email: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!sale) return;
    const fromFile = String(sale.integration?.origin_data?.customer_name ?? '').trim();
    setMode('link');
    setSearch(fromFile);
    setChosen(sale.customer_id ?? '');
    setForm({ first_name: fromFile, last_name: '', phone: '', email: '' });
    setError(null);
  }, [sale]);

  // the search runs in the API, so every customer of the store can be found (not just the first page)
  const term = useDebounced(search.trim(), 300);
  useEffect(() => {
    if (!sale) return;
    let cancelled = false;
    api
      .get('/api/customers', { params: { page: 1, limit: 8, search: term || undefined } })
      .then((r) => !cancelled && setCustomers((r.data.data ?? []).filter((c: Customer) => c.active || c.id === sale.customer_id)))
      .catch((e) => !cancelled && setError(errorMessage(e, 'Não foi possível carregar os clientes.')));
    return () => {
      cancelled = true;
    };
  }, [sale, term]);
  const found = customers;

  const link = async (customerId: string | null, message: string) => {
    if (!sale) return;
    const res = await api.put(`/api/sales/${sale.id}/customer`, { customer_id: customerId });
    onSaved(res.data.data, message);
  };

  const save = async () => {
    if (!sale) return;
    setError(null);
    if (mode === 'link' && !chosen) return setError('Escolha um cliente da lista ou cadastre um novo.');
    if (mode === 'new') {
      if (!form.first_name.trim()) return setError('Informe o nome do cliente.');
      const phoneError = form.phone ? MASKS.phone.validate(form.phone) : null;
      if (phoneError) return setError(phoneError);
    }
    setSaving(true);
    try {
      if (mode === 'link') {
        await link(chosen, `Pedido ${label(sale)} vinculado ao cliente.`);
      } else {
        const body: Record<string, string> = { first_name: form.first_name.trim() };
        if (form.last_name.trim()) body.last_name = form.last_name.trim();
        if (form.phone.trim()) body.phone = unmask('phone', form.phone);
        if (form.email.trim()) body.email = form.email.trim();
        const created = await api.post('/api/customers', body);
        await link(created.data.data.id, `Cliente cadastrado e vinculado ao pedido ${label(sale)}.`);
      }
    } catch (e) {
      setError(errorMessage(e, 'Não foi possível salvar o cliente.'));
    } finally {
      setSaving(false);
    }
  };

  const unlink = async () => {
    if (!sale) return;
    setSaving(true);
    setError(null);
    try {
      await link(null, `Cliente desvinculado do pedido ${label(sale)}.`);
    } catch (e) {
      setError(errorMessage(e, 'Não foi possível desvincular.'));
    } finally {
      setSaving(false);
    }
  };

  const fromFile = String(sale?.integration?.origin_data?.customer_name ?? '');

  return (
    <Dialog
      visible={sale !== null}
      title={sale ? `Cliente do pedido aiqfome ${label(sale)}` : ''}
      onClose={onClose}
      footer={
        <>
          {sale?.customer_id ? <Button label="Desvincular" variant="ghost" disabled={saving} onPress={unlink} /> : null}
          <Button label="Cancelar" variant="secondary" onPress={onClose} />
          <Button label={mode === 'link' ? 'Vincular' : 'Cadastrar e vincular'} loading={saving} onPress={save} />
        </>
      }
    >
      {error ? <View style={styles.gap}><Banner message={error} /></View> : null}
      {fromFile ? <Text style={[styles.note, styles.gap]}>No relatório do aiqfome o cliente aparece como “{fromFile}”.</Text> : null}

      <View style={[styles.row, styles.gap]}>
        <Button label="Cliente já cadastrado" small variant={mode === 'link' ? 'primary' : 'secondary'} onPress={() => setMode('link')} />
        <Button label="Cadastrar novo" small variant={mode === 'new' ? 'primary' : 'secondary'} onPress={() => setMode('new')} />
      </View>

      {mode === 'link' ? (
        <>
          <TextField label="Buscar por nome ou telefone" value={search} onChangeText={setSearch} autoComplete="off" />
          {found.length === 0 ? <Text style={styles.muted}>Nenhum cliente encontrado. Use “Cadastrar novo”.</Text> : null}
          {found.map((c) => (
            <Pressable
              key={c.id}
              accessibilityRole="radio"
              accessibilityState={{ selected: chosen === c.id }}
              onPress={() => setChosen(c.id)}
              style={[styles.option, chosen === c.id && styles.optionOn]}
            >
              <Text style={styles.itemName}>{fullName(c)}</Text>
              {c.phone ? <Text style={styles.muted}>{MASKS.phone.format(c.phone)}</Text> : null}
            </Pressable>
          ))}
        </>
      ) : (
        <>
          <View style={styles.row}>
            <View style={styles.col}><TextField label="Nome" required value={form.first_name} onChangeText={(t) => setForm({ ...form, first_name: t })} maxLength={100} /></View>
            <View style={styles.col}><TextField label="Sobrenome" value={form.last_name} onChangeText={(t) => setForm({ ...form, last_name: t })} maxLength={100} /></View>
          </View>
          <TextField label="Telefone" mask="phone" value={form.phone} onChangeText={(t) => setForm({ ...form, phone: t })} />
          <TextField label="E-mail" keyboardType="email-address" value={form.email} onChangeText={(t) => setForm({ ...form, email: t })} maxLength={255} />
          <Text style={styles.note}>Os outros dados (endereço, CPF) podem ser completados depois na tela de Clientes.</Text>
        </>
      )}
    </Dialog>
  );
}

const styles = StyleSheet.create({
  gap: { marginBottom: space.md },
  row: { flexDirection: 'row', gap: space.md, flexWrap: 'wrap' },
  col: { flex: 1, minWidth: 160 },
  box: { backgroundColor: colors.bg, borderRadius: radius.md, padding: space.md, marginBottom: space.md, gap: 2 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md },
  muted: { fontSize: font.sm, color: colors.muted, flexShrink: 1 },
  strong: { fontSize: font.sm, fontWeight: '700', color: colors.ink },
  note: { fontSize: font.sm, color: colors.muted, marginTop: space.xs },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.xs, borderBottomWidth: 1, borderBottomColor: colors.border },
  itemName: { fontSize: font.md, color: colors.ink },
  shrink: { flex: 1, flexShrink: 1 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  step: { width: 32, height: 32, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: font.lg, color: colors.ink },
  qty: { minWidth: 28, textAlign: 'center', fontSize: font.md, color: colors.ink },
  price: { minWidth: 90, textAlign: 'right', fontSize: font.md, color: colors.ink },
  pct: { width: 90 },
  option: { padding: space.sm, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, marginTop: space.xs },
  optionOn: { borderColor: colors.primary, backgroundColor: colors.bg },
});
