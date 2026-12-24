import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { api, errorMessage } from '@/lib/api';
import { useDebounced } from '@/lib/useInfiniteList';
import { CustomerPicker } from '@/components/CustomerPicker';
import { formatBRL, isCents, parseDecimal, toInputNumber } from '@/lib/format';
import { priceModeSummary, tierFor, unitPriceFor } from '@/lib/pricing';
import { installmentsSummary } from '@/lib/installments';
import { colors, DESKTOP_BREAKPOINT, font, radius, space } from '@/lib/theme';
import { Customer, DELIVERY_LABEL, DeliveryType, PDV_PAYMENT_LABEL, PaymentMethod, Product, ProductSize } from '@/lib/types';
import { Button } from '@/components/ui/Button';
import { Banner } from '@/components/ui/Feedback';
import { SelectField, SwitchField, TextField } from '@/components/ui/Inputs';
import { Dialog } from '@/components/ui/Modal';
import { Card } from '@/components/ui/Card';
import { Page } from '@/components/ui/Page';

interface CartLine {
  key: string;
  product: Product;
  sizeId?: string;
  sizeName?: string;
  qty: number;
  /** Price agreed at the sale, for an "open" product */
  price?: number;
}
const lineKey = (productId: string, sizeId?: string) => `${productId}:${sizeId ?? ''}`;

const PRODUCTS_SHOWN = 60;

/** The card machine: credit sales from 1x to 12x */
const CARD_INSTALLMENTS = 12;

const toOptions = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }));

export default function PdvScreen() {
  const { width } = useWindowDimensions();
  const wide = width >= DESKTOP_BREAKPOINT + 200;

  const [products, setProducts] = useState<Product[]>([]);
  // active products that match the search; more than PRODUCTS_SHOWN asks the user to narrow it
  const [productTotal, setProductTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const term = useDebounced(search.trim(), 300);

  const [cart, setCart] = useState<CartLine[]>([]);
  const [picking, setPicking] = useState<{ product: Product; sizes: ProductSize[] } | null>(null);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  // the price of an "open" product: asked when it is added (`size`), or changed on a cart line (`lineKey`)
  const [pricing, setPricing] = useState<{ product: Product; size?: ProductSize; lineKey?: string; text: string; error?: string } | null>(null);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [deliveryType, setDeliveryType] = useState<DeliveryType>('takeout');
  const [address, setAddress] = useState('');
  const [payment, setPayment] = useState<PaymentMethod>('cash');
  const [installments, setInstallments] = useState('1');
  const [discountText, setDiscountText] = useState('');
  const [notes, setNotes] = useState('');
  const [paidNow, setPaidNow] = useState(true);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // the search runs in the API, so every product can be found however big the catalog is
  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await api.get('/api/products', { params: { page: 1, limit: PRODUCTS_SHOWN, search: term || undefined } });
      setProducts(((res.data.data ?? []) as Product[]).filter((x) => x.active));
      setProductTotal(Number(res.data.pagination?.total ?? 0));
    } catch (e) {
      setLoadError(errorMessage(e, 'Não foi possível carregar os produtos.'));
    } finally {
      setLoading(false);
    }
  }, [term]);

  useEffect(() => {
    load();
  }, [load]);

  const visible = products;

  const lines = cart;
  const inCartOf = (productId: string) => cart.filter((l) => l.product.id === productId).reduce((sum, l) => sum + l.qty, 0);
  /** The tier of a "tiered" product counts every line of it in the sale */
  const unitPrice = (l: CartLine) => unitPriceFor(l.product, inCartOf(l.product.id), l.price);
  const subtotal = lines.reduce((sum, l) => sum + unitPrice(l) * l.qty, 0);
  /** "R$ 18,00", plus the agreed price (tap to change) or the wholesale price when a tier applies */
  const lineDetail = (l: CartLine) => {
    const total = formatBRL(unitPrice(l) * l.qty);
    if (l.price !== undefined) return `${total} · ${formatBRL(l.price)} cada (alterar)`;
    const tier = l.product.price_mode === 'tiered' ? tierFor(l.product.price_tiers ?? [], inCartOf(l.product.id)) : undefined;
    return tier ? `${total} · atacado: ${formatBRL(tier.unit_price)} cada` : total;
  };
  const discount = discountText.trim() === '' ? 0 : parseDecimal(discountText);
  const discountInvalid = Number.isNaN(discount) || discount < 0 || discount > subtotal;
  const total = subtotal - (discountInvalid ? 0 : discount);
  const installmentCount = payment === 'credit_card' ? Number(installments) : 1;
  const installmentChoices = Array.from({ length: CARD_INSTALLMENTS }, (_, k) => ({
    value: String(k + 1),
    label: k === 0 ? '1x (à vista)' : installmentsSummary(total, k + 1),
  }));

  /** Changes the quantity of one cart line; the stock limit is shared by every size of the product. */
  const changeQty = (line: CartLine, delta: number) => {
    setSuccess(null);
    setCart((prev) => {
      const others = prev.filter((l) => l.product.id === line.product.id && l.key !== line.key).reduce((sum, l) => sum + l.qty, 0);
      const max = Math.max(Number(line.product.amount) - others, 0);
      return prev
        .map((l) => (l.key === line.key ? { ...l, qty: Math.min(l.qty + delta, max) } : l))
        .filter((l) => l.qty > 0);
    });
  };

  const addToCart = (product: Product, size?: ProductSize, price?: number) => {
    setSuccess(null);
    setPicking(null);
    const key = lineKey(product.id, size?.id);
    if (product.price_mode === 'open' && price === undefined && !cart.some((l) => l.key === key)) {
      return setPricing({ product, size, text: Number(product.price) > 0 ? toInputNumber(product.price) : '' });
    }
    setCart((prev) => {
      const total = prev.filter((l) => l.product.id === product.id).reduce((sum, l) => sum + l.qty, 0);
      if (total >= Number(product.amount)) return prev;
      const existing = prev.find((l) => l.key === key);
      if (existing) return prev.map((l) => (l.key === key ? { ...l, qty: l.qty + 1 } : l));
      return [...prev, { key, product, sizeId: size?.id, sizeName: size?.name, qty: 1, price }];
    });
  };

  const confirmPrice = () => {
    if (!pricing) return;
    const price = parseDecimal(pricing.text);
    if (!(price > 0) || !isCents(price)) return setPricing({ ...pricing, error: 'Informe um preço maior que zero, com até 2 casas decimais.' });
    const { lineKey: key } = pricing;
    setPricing(null);
    if (key) setCart((prev) => prev.map((l) => (l.key === key ? { ...l, price } : l)));
    else addToCart(pricing.product, pricing.size, price);
  };

  /** Products with active sizes ask which one; the others go straight to the cart. */
  const pick = async (product: Product) => {
    setCheckingId(product.id);
    try {
      const res = await api.get(`/api/products/${product.id}/sizes`);
      const sizes: ProductSize[] = (res.data.data ?? []).filter((s: ProductSize) => s.active);
      if (sizes.length > 0) setPicking({ product, sizes });
      else addToCart(product);
    } catch {
      addToCart(product); // sizes are optional: a failure to load them must not block the sale
    } finally {
      setCheckingId(null);
    }
  };

  const reset = () => {
    setCart([]);
    setCustomer(null);
    setDeliveryType('takeout');
    setAddress('');
    setPayment('cash');
    setInstallments('1');
    setDiscountText('');
    setNotes('');
    setPaidNow(true);
  };

  const finalize = async () => {
    setError(null);
    if (lines.length === 0) return setError('Adicione ao menos um produto.');
    if (discountInvalid) return setError('O desconto deve ser um valor entre 0 e o subtotal.');
    if (deliveryType === 'delivery' && !address.trim()) return setError('Informe o endereço de entrega.');

    setSaving(true);
    try {
      const res = await api.post('/api/sales', {
        items: lines.map((l) => ({ product_id: l.product.id, product_size_id: l.sizeId, quantity: l.qty, unit_price: l.price })),
        customer_id: customer?.id,
        delivery_type: deliveryType,
        delivery_address: deliveryType === 'delivery' ? address.trim() : undefined,
        payment_method: payment,
        installments: installmentCount,
        discount: discount || undefined,
        notes: notes.trim() || undefined,
      });
      const sale = res.data.data ?? res.data;
      let message = `Venda registrada: ${formatBRL(sale.total_amount ?? total)}.`;
      if (paidNow && sale.id) {
        try {
          await api.put(`/api/sales/${sale.id}`, { payment_status: 'paid' });
        } catch {
          message += ' Não foi possível marcar como paga; faça isso em Vendas.';
        }
      }
      reset();
      setSuccess(message);
      load(); // refresh stock
    } catch (e) {
      setError(errorMessage(e, 'Não foi possível registrar a venda.'));
    } finally {
      setSaving(false);
    }
  };

  const catalog = (
    <View style={wide ? styles.catalog : undefined}>
      <TextField label="Buscar produto" value={search} onChangeText={setSearch} placeholder="Digite o nome" />
      {loading && products.length === 0 ? (
        <ActivityIndicator color={colors.primary} style={{ padding: space.xl }} />
      ) : visible.length === 0 ? (
        <Text style={styles.muted}>{term ? `Nenhum produto ativo encontrado para “${term}”.` : 'Nenhum produto ativo cadastrado.'}</Text>
      ) : (
        <>
        {productTotal > PRODUCTS_SHOWN ? (
          <Text style={[styles.muted, { marginBottom: space.sm }]}>{`Mostrando os primeiros ${PRODUCTS_SHOWN} de ${productTotal}. Digite o nome para achar os outros.`}</Text>
        ) : null}
        <View style={styles.grid}>
          {visible.map((p) => {
            const stock = Number(p.amount);
            const out = stock <= 0;
            const inCart = inCartOf(p.id);
            return (
              <Pressable
                key={p.id}
                disabled={out || inCart >= stock || checkingId === p.id}
                onPress={() => pick(p)}
                accessibilityRole="button"
                accessibilityLabel={`Adicionar ${p.name}`}
                style={({ hovered }: any) => [styles.tile, hovered && !out && styles.tileHover, (out || inCart >= stock) && styles.tileOff]}
              >
                <Text style={styles.tileName} numberOfLines={2}>
                  {p.name}
                </Text>
                <Text style={styles.tilePrice}>{p.price_mode === 'open' ? 'Preço combinado' : formatBRL(p.price)}</Text>
                {p.price_mode === 'tiered' && p.price_tiers?.length ? <Text style={styles.lineSub}>{priceModeSummary(p)}</Text> : null}
                <Text style={[styles.tileStock, out && { color: colors.danger }]}>{out ? 'Sem estoque' : `${stock} em estoque`}</Text>
                {inCart > 0 ? (
                  <View style={styles.qtyBadge}>
                    <Text style={styles.qtyBadgeText}>{inCart}</Text>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
        </>
      )}
    </View>
  );

  const checkout = (
    <Card title="Pedido" style={wide && styles.checkout}>
      {lines.length === 0 ? (
        <Text style={styles.muted}>Toque em um produto para adicionar.</Text>
      ) : (
        lines.map((line) => (
          <View key={line.key} style={styles.line}>
            <Pressable
              style={{ flex: 1 }}
              disabled={line.price === undefined}
              onPress={() => setPricing({ product: line.product, lineKey: line.key, text: toInputNumber(line.price) })}
              accessibilityRole={line.price === undefined ? undefined : 'button'}
              accessibilityHint={line.price === undefined ? undefined : 'Altera o preço combinado'}
            >
              <Text style={styles.lineName} numberOfLines={1}>
                {line.product.name}
                {line.sizeName ? ` (${line.sizeName})` : ''}
              </Text>
              <Text style={styles.lineSub}>{lineDetail(line)}</Text>
            </Pressable>
            <Button label="−" variant="secondary" small onPress={() => changeQty(line, -1)} />
            <Text style={styles.qty}>{line.qty}</Text>
            <Button label="+" variant="secondary" small disabled={inCartOf(line.product.id) >= Number(line.product.amount)} onPress={() => changeQty(line, 1)} />
          </View>
        ))
      )}

      <View style={{ height: space.lg }} />
      <CustomerPicker
        value={customer}
        onChange={(c) => {
          setCustomer(c);
          // the customer's address fills the delivery, unless one was already typed
          if (c?.delivery_address && !address.trim()) setAddress(c.delivery_address);
        }}
      />
      <SelectField label="Tipo" value={deliveryType} onChange={(v) => setDeliveryType(v as DeliveryType)} options={toOptions(DELIVERY_LABEL)} />
      {deliveryType === 'delivery' ? <TextField label="Endereço de entrega" required value={address} onChangeText={setAddress} /> : null}
      <SelectField label="Pagamento" value={payment} onChange={(v) => setPayment(v as PaymentMethod)} options={toOptions(PDV_PAYMENT_LABEL)} />
      {payment === 'credit_card' ? (
        <SelectField label="Parcelas" value={installments} onChange={setInstallments} options={installmentChoices} />
      ) : null}
      <TextField
        label="Desconto (R$)"
        value={discountText}
        onChangeText={setDiscountText}
        mask="decimal"
        placeholder="0,00"
        error={discountInvalid ? 'Valor inválido ou maior que o subtotal' : undefined}
      />
      <TextField label="Observações" value={notes} onChangeText={setNotes} multiline />
      <SwitchField label="Pagamento já recebido" value={paidNow} onChange={setPaidNow} />

      <View style={styles.totals}>
        <View style={styles.totalRow}>
          <Text style={styles.muted}>Subtotal</Text>
          <Text style={styles.lineName}>{formatBRL(subtotal)}</Text>
        </View>
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total</Text>
          <Text style={styles.totalValue}>{formatBRL(total)}</Text>
        </View>
        {installmentCount > 1 ? <Text style={[styles.muted, { textAlign: 'right' }]}>{installmentsSummary(total, installmentCount)}</Text> : null}
      </View>

      {error ? (
        <View style={{ marginBottom: space.md }}>
          <Banner message={error} />
        </View>
      ) : null}
      <Button label="Finalizar venda" onPress={finalize} loading={saving} disabled={lines.length === 0} />
      {lines.length > 0 ? (
        <View style={{ marginTop: space.sm }}>
          <Button label="Limpar pedido" variant="ghost" onPress={reset} disabled={saving} />
        </View>
      ) : null}
    </Card>
  );

  return (
    <Page title="Nova venda" subtitle="Monte o pedido e finalize. O estoque é baixado na hora." fullWidth>

      {success ? (
        <View style={{ marginBottom: space.lg }}>
          <Banner tone="success" message={success} />
        </View>
      ) : null}
      {loadError ? (
        <View style={{ marginBottom: space.lg }}>
          <Banner message={loadError} />
          <View style={{ marginTop: space.sm, alignSelf: 'flex-start' }}>
            <Button label="Tentar novamente" variant="secondary" small onPress={load} />
          </View>
        </View>
      ) : null}

      {wide ? (
        <View style={styles.cols}>
          {catalog}
          {checkout}
        </View>
      ) : (
        <>
          {catalog}
          <View style={{ height: space.lg }} />
          {checkout}
        </>
      )}

      <Dialog
        visible={pricing !== null}
        title={pricing ? `Preço — ${pricing.product.name}` : ''}
        onClose={() => setPricing(null)}
        width={360}
        footer={
          <>
            <Button label="Cancelar" variant="secondary" onPress={() => setPricing(null)} />
            <Button label={pricing?.lineKey ? 'Salvar' : 'Adicionar'} onPress={confirmPrice} />
          </>
        }
      >
        <TextField
          label="Preço combinado de cada (R$)"
          mask="decimal"
          required
          value={pricing?.text ?? ''}
          onChangeText={(text) => pricing && setPricing({ ...pricing, text, error: undefined })}
          onSubmit={confirmPrice}
          placeholder="0,00"
          error={pricing?.error}
        />
      </Dialog>

      <Dialog visible={picking !== null} title={picking ? `Tamanho — ${picking.product.name}` : ''} onClose={() => setPicking(null)} width={420}>
        {picking?.sizes.map((size) => (
          <Button key={size.id} label={size.name} variant="secondary" onPress={() => addToCart(picking.product, size)} style={{ marginBottom: space.sm }} />
        ))}
      </Dialog>
    </Page>
  );
}

const styles = StyleSheet.create({
  cols: { flexDirection: 'row', gap: space.xl, alignItems: 'flex-start' },
  catalog: { flex: 1 },
  checkout: { width: 380 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  tile: {
    width: 160,
    minHeight: 110,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  tileHover: { borderColor: colors.primary },
  tileOff: { opacity: 0.5 },
  tileName: { fontSize: font.md, fontWeight: '600', color: colors.ink },
  tilePrice: { fontSize: font.lg, fontWeight: '800', color: colors.primary, marginTop: space.xs },
  tileStock: { fontSize: 12, color: colors.muted, marginTop: 'auto' },
  qtyBadge: {
    position: 'absolute',
    top: -8,
    right: -8,
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  qtyBadgeText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  lineName: { fontSize: font.md, fontWeight: '600', color: colors.ink },
  lineSub: { fontSize: 12, color: colors.muted },
  qty: { minWidth: 24, textAlign: 'center', fontWeight: '700', color: colors.ink },
  totals: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: space.md, marginBottom: space.lg, gap: space.xs },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  totalLabel: { fontSize: font.lg, fontWeight: '700', color: colors.ink },
  totalValue: { fontSize: font.xl, fontWeight: '800', color: colors.ink },
  muted: { fontSize: font.md, color: colors.muted },
});
