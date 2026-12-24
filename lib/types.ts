export interface Product {
  id: string;
  name: string;
  description?: string;
  price: number;
  amount: number;
  category_id?: string;
  active: boolean;
  /** Profit wanted over the recipe cost, in percent */
  markup_percent: number | null;
  /** The product has a recipe ("ficha técnica") */
  has_recipe: boolean;
  /** Recipe cost of one unit; null without a recipe or when a supply was never purchased */
  cost: number | null;
  /** fixed: always `price`; open: agreed at the sale (`price` is a suggestion); tiered: wholesale tiers by quantity */
  price_mode: PriceMode;
  /** Wholesale tiers sorted by `min_quantity` (used only when `price_mode` is tiered) */
  price_tiers: PriceTier[];
}

export type PriceMode = 'fixed' | 'open' | 'tiered';
export const PRICE_MODE_LABEL: Record<PriceMode, string> = {
  fixed: 'Preço fixo',
  open: 'Preço combinado na venda',
  tiered: 'Preço por quantidade (atacado)',
};

/** From `min_quantity` units of the product in one sale, each costs `unit_price` */
export interface PriceTier {
  min_quantity: number;
  unit_price: number;
}

/** One supply of a product recipe, with the price of its last purchase */
export interface RecipeItem {
  supply_id: string;
  supply_name: string;
  unit_measure: string;
  active: boolean;
  quantity: number;
  unit_cost: number | null;
  total_cost: number | null;
}

export interface Recipe {
  items: RecipeItem[];
  cost: number | null;
  markup_percent: number | null;
  /** Cost of each active size: recipe cost × `recipe_factor` (null without a cost); empty without sizes */
  size_costs: { size_id: string; name: string; recipe_factor: number; cost: number | null }[];
}

export interface ProductSize {
  id: string;
  product_id: string;
  name: string;
  active: boolean;
  /** Multiplies the recipe for this size (P = 0.5, M = 1, G = 1.5) */
  recipe_factor: number;
}

/** POST /api/products/:id/production: units made, with the supplies of the recipe taken out of stock */
export interface ProductionResult {
  product: Product;
  has_recipe: boolean;
  supplies: { supply_id: string; supply_name: string; unit_measure: string; used: number; amount: number; ran_out: boolean }[];
}

/** A monthly fixed cost (gas, rent, labor) taken out of the profit report */
export interface FixedCost {
  id: string;
  name: string;
  monthly_amount: number;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  name: string;
  description?: string;
  active: boolean;
}

export interface Supply {
  id: string;
  name: string;
  type: 'ingredient' | 'packaging' | 'cleaning' | 'other';
  unit_measure: string;
  amount: number;
  description?: string;
  active: boolean;
  /** Unit price of the last purchase; null when never purchased */
  last_cost: number | null;
}

export interface Supplier {
  id: string;
  name: string;
  cnpj?: string;
  phone?: string;
  email?: string;
  contact_person?: string;
  city?: string;
  state?: string;
  active: boolean;
}

export interface Customer {
  id: string;
  first_name: string;
  last_name?: string;
  email?: string;
  phone?: string;
  cpf?: string;
  city?: string;
  state?: string;
  delivery_address?: string;
  zip_code?: string;
  notes?: string;
  active: boolean;
  created_at?: string;
}

/** `summary` of GET /api/sales?customer_id= (cancelled orders count only in `cancelled`) */
export interface CustomerOrderSummary {
  orders: number;
  cancelled: number;
  total_spent: number;
  pending_amount: number;
  average_ticket: number;
  first_order_at: string | null;
  last_order_at: string | null;
  /** `store` (counter/PDV) or an integration origin such as `aiqfome` */
  channels: { channel: string; orders: number; total: number }[];
  payment_methods: { method: PaymentMethod; orders: number }[];
  /** Up to 5, by quantity (only orders with items) */
  top_products: { product_id: string; name: string; quantity: number; orders: number }[];
}

export type SaleStatus = 'pending' | 'preparing' | 'ready' | 'delivered' | 'cancelled';
export type PaymentMethod = 'cash' | 'credit_card' | 'debit_card' | 'pix' | 'bank_transfer' | 'other';
export type PaymentStatus = 'pending' | 'paid' | 'cancelled';
export type DeliveryType = 'takeout' | 'delivery' | 'dine_in';

export interface SaleItem {
  id: string;
  product_id: string;
  product_name?: string;
  quantity: number;
  unit_price: number;
  /** Recipe cost of one unit when it was sold; null without a complete recipe then */
  unit_cost?: number | null;
  /** Percent off (aiqfome promotions); total_price already has it applied */
  discount_percent?: number;
  total_price: number;
  notes?: string;
}

export interface Sale {
  id: string;
  customer_id?: string;
  /** Only in lists: the linked customer's name (null if the customer was removed) */
  customer_name?: string | null;
  sale_number?: string;
  sale_date: string;
  delivery_type: DeliveryType;
  delivery_address?: string;
  subtotal: number;
  discount: number;
  tax: number;
  total_amount: number;
  status: SaleStatus;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  /** Credit card sales can be split in up to 24 installments (1 for every other method) */
  installments?: number;
  notes?: string;
  items?: SaleItem[];
  /** Delivery fee charged to the customer, part of total_amount */
  delivery_fee?: number;
  /** Set when the sale came from a marketplace (aiqfome orders file) */
  integration?: SaleIntegration;
}

export type SaleOrigin = 'ifood' | 'aiqfome' | 'manual' | 'app' | 'web';

/** Where a sale came from and the marketplace money (null for sales typed in FoodiHub). */
export interface SaleIntegration {
  origin: SaleOrigin;
  external_id?: string;
  external_order_number?: string;
  origin_data?: { customer_name?: string | null; payment_label?: string | null; status_raw?: string; [key: string]: unknown };
  sync_status: string;
  customer_paid: number | null;
  service_fee: number | null;
  platform_discount: number | null;
  platform_fee_rate: number | null;
  platform_fee: number | null;
  net_amount: number | null;
  paid_online: boolean | null;
  /** aiqfome: when the order was corrected by hand (re-importing the file no longer changes it) */
  edited_at?: string | null;
}

export const DELIVERY_LABEL: Record<DeliveryType, string> = { takeout: 'Retirada', delivery: 'Entrega', dine_in: 'No local' };
export const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  cash: 'Dinheiro',
  credit_card: 'Cartão de crédito',
  debit_card: 'Cartão de débito',
  pix: 'Pix',
  bank_transfer: 'Transferência',
  other: 'Outro',
};
/** What the point of sale offers: "Outro" exists only for orders that come from a marketplace file */
export const PDV_PAYMENT_LABEL: Record<Exclude<PaymentMethod, 'other'>, string> = {
  cash: 'Dinheiro',
  credit_card: 'Cartão de crédito',
  debit_card: 'Cartão de débito',
  pix: 'Pix',
  bank_transfer: 'Transferência',
};
/** "Dinheiro", or "Crédito em 3x" for a credit sale in installments */
export const salePaymentLabel = (s: Pick<Sale, 'payment_method' | 'installments'>): string =>
  (s.installments ?? 1) > 1 ? `Crédito em ${s.installments}x` : PAYMENT_LABEL[s.payment_method];
export const STATUS_LABEL: Record<SaleStatus, string> = {
  pending: 'Pendente',
  preparing: 'Em preparo',
  ready: 'Pronto',
  delivered: 'Entregue',
  cancelled: 'Cancelado',
};
export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = { pending: 'A receber', paid: 'Pago', cancelled: 'Cancelado' };

/** Colour of a status badge (`<Badge tone>`); one map per status, shared by every screen */
export type Tone = 'success' | 'neutral' | 'warning' | 'danger';
export const STATUS_TONE: Record<SaleStatus, Tone> = {
  pending: 'warning', preparing: 'warning', ready: 'success', delivered: 'neutral', cancelled: 'danger',
};
export const PAYMENT_STATUS_TONE: Record<PaymentStatus, Tone> = { pending: 'warning', paid: 'success', cancelled: 'danger' };

/** One row of the platform's access history (GET /api/admin/audit-logs) */
export interface AuditLogEntry {
  id: string;
  created_at: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  description: string | null;
  ip_address: string | null;
  store_id: string;
  store_name: string | null;
  user_name: string | null;
  user_email: string | null;
}

export interface Store {
  id: string;
  name: string;
  email: string;
  phone?: string;
  document: string;
  address?: string;
  city?: string;
  state?: string;
  zip_code?: string;
  active: boolean;
  /** Card machine: days until a debit sale lands in the bank (D+N) */
  card_debit_days: number;
  /** Card machine: debit fee in percent */
  card_debit_fee_percent: number;
  card_credit_days: number;
  card_credit_fee_percent: number;
  /** Only in `GET /api/admin/stores`: numbers of the store (last 30 days, cancelled sales left out) */
  stats?: StoreStats;
}

export interface StoreStats {
  revenue_30d: number;
  sales_30d: number;
  last_sale_at: string | null;
  users_count: number;
}

/** Set while a platform admin is inside another store (support access, `POST /api/admin/stores/:id/enter`) */
export interface ActingAs {
  home_store_id: string;
  store_id: string;
  store_name: string;
}

export type PurchasePaymentStatus = 'pending' | 'partial' | 'paid' | 'cancelled';
export type PurchasePaymentMethod = 'cash' | 'credit_card' | 'debit_card' | 'bank_transfer' | 'pix' | 'other';

export interface PurchaseItem {
  id: string;
  supply_id: string;
  /** Only in the details: the supply's current name and unit */
  supply_name?: string | null;
  unit_measure?: string | null;
  quantity: number;
  unit_price: number;
  total_price: number;
  batch_number?: string;
  expiry_date?: string;
}

export interface Purchase {
  id: string;
  /** Only in lists: the supplier's name */
  supplier_name?: string | null;
  supplier_id: string;
  purchase_number?: string;
  purchase_date: string;
  invoice_number?: string;
  total_amount: number;
  paid_amount: number;
  payment_status: PurchasePaymentStatus;
  payment_method?: PurchasePaymentMethod;
  payment_date?: string | null;
  notes?: string;
  items?: PurchaseItem[];
  /** Only in the details (`GET /api/purchases/:id`), ordered by number; every purchase has at least one */
  installments?: PurchaseInstallment[];
  /** Only in lists */
  installments_count?: number;
  paid_installments?: number;
}

/** One installment of a purchase (contas a pagar); `paid_at` null = open */
export interface PurchaseInstallment {
  id: string;
  number: number;
  due_date: string;
  amount: number;
  paid_at: string | null;
}

export type PayableStatus = 'paid' | 'open' | 'overdue';
export const PAYABLE_STATUS_LABEL: Record<PayableStatus, string> = { paid: 'Paga', open: 'Em aberto', overdue: 'Atrasada' };
export const PAYABLE_STATUS_TONE: Record<PayableStatus, Tone> = { paid: 'success', open: 'warning', overdue: 'danger' };

/** One row of `GET /api/payables` */
export interface PayableItem extends PurchaseInstallment {
  purchase_id: string;
  purchase_label: string;
  supplier_name: string | null;
  /** How many installments the purchase has */
  count: number;
  status: PayableStatus;
}

export interface PayablesMonth {
  /** "2026-12" */
  month: string;
  total: number;
  open: number;
  paid: number;
  count: number;
}

/** `GET /api/payables?month=YYYY-MM` (or `?overdue=true`) */
export interface Payables {
  summary: { overdue: { total: number; count: number }; months: PayablesMonth[] };
  items: PayableItem[];
}

export const PURCHASE_PAYMENT_STATUS_LABEL: Record<PurchasePaymentStatus, string> = {
  pending: 'A pagar',
  partial: 'Parcial',
  paid: 'Pago',
  cancelled: 'Cancelado',
};
export const PURCHASE_PAYMENT_STATUS_TONE: Record<PurchasePaymentStatus, Tone> = {
  pending: 'warning', partial: 'warning', paid: 'success', cancelled: 'danger',
};
export const PURCHASE_PAYMENT_LABEL: Record<PurchasePaymentMethod, string> = {
  cash: 'Dinheiro',
  credit_card: 'Cartão de crédito',
  debit_card: 'Cartão de débito',
  bank_transfer: 'Transferência',
  pix: 'Pix',
  other: 'Outro',
};

export interface StoreUser {
  id: string;
  email: string;
  first_name: string;
  last_name?: string;
  phone?: string;
  role: 'admin' | 'manager' | 'staff';
  active: boolean;
}

export const ROLE_LABEL: Record<string, string> = { admin: 'Administrador', manager: 'Gerente', staff: 'Equipe' };

export type IntegrationType = 'ifood' | 'aiqfome' | 'custom';
export type IntegrationStatus = 'active' | 'inactive' | 'error';

export interface Integration {
  id: string;
  name: string;
  type: IntegrationType;
  has_api_key: boolean;
  has_api_secret: boolean;
  webhook_url?: string;
  status: IntegrationStatus;
  last_sync?: string;
  last_error?: string;
  active: boolean;
  /** Free settings per type. aiqfome: { sync_stock } */
  config?: Record<string, unknown> | null;
}

export interface Webhook {
  id: string;
  integration_id: string;
  event_type: string;
  endpoint_url: string;
  active: boolean;
  max_retries: number;
}

export type WebhookEventStatus = 'pending' | 'sent' | 'delivered' | 'failed' | 'skipped';

export interface WebhookEvent {
  id: string;
  event_type: string;
  response_status?: number;
  response_body?: string;
  status: WebhookEventStatus;
  attempt_count: number;
  last_attempt?: string;
  next_retry?: string;
  created_at: string;
}

export const INTEGRATION_TYPE_LABEL: Record<IntegrationType, string> = { ifood: 'iFood', aiqfome: 'aiqfome', custom: 'Personalizada' };
export const INTEGRATION_STATUS_LABEL: Record<IntegrationStatus, string> = { active: 'Conectada', inactive: 'Inativa', error: 'Com erro' };
export const WEBHOOK_EVENT_LABEL: Record<string, string> = {
  'order.created': 'Pedido criado',
  'order.updated': 'Pedido atualizado',
  'order.cancelled': 'Pedido cancelado',
  'webhook.test': 'Teste',
};
export const EVENT_STATUS_LABEL: Record<WebhookEventStatus, string> = {
  pending: 'Na fila',
  sent: 'Enviando',
  delivered: 'Entregue',
  failed: 'Falhou',
  skipped: 'Ignorado',
};
export const EVENT_STATUS_TONE: Record<WebhookEventStatus, Tone> = {
  pending: 'warning', sent: 'warning', delivered: 'success', failed: 'danger', skipped: 'neutral',
};

export interface ReportOverview {
  period_days: number;
  summary: { total_sales: number; total_revenue: number; avg_ticket: number; cancelled_sales: number };
  sales_by_status: { status: SaleStatus; total_sales: number; total_revenue: number; avg_value: number }[];
  daily: { date: string; total_sales: number; revenue: number }[];
  top_products: { product_id: string; name: string; total_quantity: number; total_revenue: number; num_sales: number }[];
  low_stock_products: { id: string; name: string; amount: number }[];
  low_stock_supplies: { supply_id: string; name: string; unit_measure: string; amount: number; next_expiry_date?: string }[];
  integrations: { integration_id: string; name: string; type: IntegrationType; status: IntegrationStatus; pending_events: number; last_error?: string }[];
  webhook_errors: { id: string; integration_name: string; event_type: string; status: string; attempt_count: number; response_status?: number; created_at: string }[];
}

/** GET /api/reports/profit: estimated profit of a period (rules in ../backend/docs/FOODIHUB_CONTEXT.md) */
export interface ProfitReport {
  from: string;
  to: string;
  summary: {
    sales: number;
    revenue: number;
    cost: number;
    /** Revenue of the items that have a cost */
    revenue_with_cost: number;
    /** Revenue with no known cost (no ficha técnica, aiqfome orders without items): profit is overstated by its cost */
    revenue_without_cost: number;
    marketplace_fees: number;
    /** Estimate with the store's current card fees */
    card_fees: number;
    profit: number;
    margin_percent: number | null;
    /** Margin of the products that have a cost */
    products_margin_percent: number | null;
    /** Share of the active fixed costs for the days of the period */
    fixed_costs: number;
    /** Monthly total of the active fixed costs */
    fixed_costs_monthly: number;
    profit_after_fixed: number;
  };
  /** Top 15: products with a cost first, then by profit (fees left out) */
  by_product: { product_id: string; name: string; quantity: number; revenue: number; cost: number; profit: number; margin_percent: number | null; has_cost: boolean }[];
  /** The 6 months ending in the month of `to`, oldest first; month is "YYYY-MM" and fees = marketplace + card */
  by_month: { month: string; revenue: number; cost: number; fees: number; profit: number; fixed_costs: number; profit_after_fixed: number }[];
}

/** Owner withdrawal (pró-labore): money the owners take out of the store */
export interface Withdrawal {
  id: string;
  /** YYYY-MM-DD */
  withdrawn_on: string;
  description: string;
  category: string | null;
  amount: number;
  notes: string | null;
  import_batch_id: string | null;
}

/** A weekly payout from aiqfome that the store recorded */
export interface AiqfomePayout {
  id: string;
  /** YYYY-MM-DD */
  paid_on: string;
  amount: number;
  notes: string | null;
}

export type AiqfomeWeekStatus = 'open' | 'pending' | 'late' | 'received';

/** One aiqfome week (Sunday to Saturday) with what the store should get and what arrived */
export interface AiqfomeWeek {
  week_start: string;
  week_end: string;
  payout_date: string;
  orders: number;
  cancelled: number;
  gross: number;
  commission: number;
  received_direct: number;
  expected: number;
  payout: AiqfomePayout | null;
  /** payout.amount - expected; null without a payout */
  difference: number | null;
  status: AiqfomeWeekStatus;
}

export const AIQFOME_WEEK_STATUS_LABEL: Record<AiqfomeWeekStatus, string> = {
  open: 'Em andamento',
  pending: 'Aguardando',
  late: 'Atrasado',
  received: 'Recebido',
};
export const AIQFOME_WEEK_STATUS_TONE: Record<AiqfomeWeekStatus, Tone> = {
  open: 'neutral', pending: 'warning', late: 'danger', received: 'success',
};

export type ReceivableSource = 'aiqfome' | 'debit_card' | 'credit_card';

/** Money expected to land on a day: an aiqfome payout or the card sales of one method */
export interface ReceivableEntry {
  date: string;
  source: ReceivableSource;
  /** Only aiqfome entries */
  week_start?: string;
  /** aiqfome: orders of the week; debit: sales; credit: installments (a sale in 3x is 3 entries, one a month) */
  count: number;
  gross: number;
  fee: number;
  net: number;
  /** Only aiqfome entries: the payout date already passed */
  late?: boolean;
}

export interface Receivables {
  from: string;
  to: string;
  entries: ReceivableEntry[];
  totals: { aiqfome: number; debit_card: number; credit_card: number; total: number };
}
