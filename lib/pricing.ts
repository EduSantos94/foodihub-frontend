import { formatBRL } from './format';
import { PriceTier, Product } from './types';

// Cost, margin and suggested price of a product (its "ficha técnica") and its unit price in a sale. One place for the
// math the screens show.

const round = (n: number, places: number) => Math.round(n * 10 ** places) / 10 ** places;

/** Price that gives `markup` percent of profit over the cost: cost 5 and 100% → 10. */
export const suggestedPrice = (cost: number, markup: number): number => round(cost * (1 + markup / 100), 2);

/** Share of the price that is profit, in percent: price 10 and cost 4 → 60. Null without a price. */
export const marginPercent = (price: number, cost: number): number | null => (price > 0 ? round(((price - cost) / price) * 100, 1) : null);

/** "60%", "12,3%" (1 decimal) or "—" */
export const formatPercent = (value: number | null): string => (value === null ? '—' : `${String(round(value, 1)).replace('.', ',')}%`);

// Price modes (see ../backend/docs/FOODIHUB_CONTEXT.md). Mirrors the backend rule, so the PDV cart shows the price
// the sale will save.

type Priced = Pick<Product, 'price' | 'price_mode' | 'price_tiers'>;

/** The tier with the highest `min_quantity` reached by `qty`, if any */
export const tierFor = (tiers: PriceTier[], qty: number): PriceTier | undefined =>
  tiers.reduce<PriceTier | undefined>((best, t) => (t.min_quantity <= qty && (!best || t.min_quantity > best.min_quantity) ? t : best), undefined);

/**
 * Unit price of a product in a sale. `totalQty` is the quantity of the product over the whole sale (all sizes);
 * `typedPrice` is the price agreed for an "open" product.
 */
export const unitPriceFor = (product: Priced, totalQty: number, typedPrice?: number): number => {
  if (product.price_mode === 'open') return typedPrice ?? Number(product.price);
  if (product.price_mode === 'tiered') return Number(tierFor(product.price_tiers ?? [], totalQty)?.unit_price ?? product.price);
  return Number(product.price);
};

/** "1 a 9 un.: R$ 10,00 · 10 ou mais: R$ 9,00" */
export const tiersPreview = (price: number, tiers: PriceTier[]): string => {
  const sorted = [...tiers].sort((a, b) => a.min_quantity - b.min_quantity);
  const range = (from: number, next?: number) =>
    next === undefined ? `${from} ou mais` : next - 1 === from ? `${from} un.` : `${from} a ${next - 1} un.`;
  const steps = [{ min_quantity: 1, unit_price: price }, ...sorted];
  return steps.map((t, i) => `${range(t.min_quantity, steps[i + 1]?.min_quantity)}: ${formatBRL(t.unit_price)}`).join(' · ');
};

/** Short line under the price in the products list; null for a fixed price */
export const priceModeSummary = (p: Priced): string | null => {
  if (p.price_mode === 'open') return 'Combinado na venda';
  if (p.price_mode !== 'tiered') return null;
  const [first, ...rest] = p.price_tiers ?? [];
  if (!first) return 'Atacado: definir faixas';
  return `Atacado: a partir de ${first.min_quantity} un. ${formatBRL(first.unit_price)}${rest.length ? ` +${rest.length}` : ''}`;
};
