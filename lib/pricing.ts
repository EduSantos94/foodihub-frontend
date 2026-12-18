// Cost, margin and suggested price of a product (its "ficha técnica"). One place for the math the screens show.

const round = (n: number, places: number) => Math.round(n * 10 ** places) / 10 ** places;

/** Price that gives `markup` percent of profit over the cost: cost 5 and 100% → 10. */
export const suggestedPrice = (cost: number, markup: number): number => round(cost * (1 + markup / 100), 2);

/** Share of the price that is profit, in percent: price 10 and cost 4 → 60. Null without a price. */
export const marginPercent = (price: number, cost: number): number | null => (price > 0 ? round(((price - cost) / price) * 100, 1) : null);

/** "60%" or "—" */
export const formatPercent = (value: number | null): string => (value === null ? '—' : `${String(value).replace('.', ',')}%`);
