const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const num = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 4 });

export const formatBRL = (value: number | string | null | undefined): string =>
  value === null || value === undefined || value === '' ? '—' : brl.format(Number(value));

export const formatNumber = (value: number | string | null | undefined): string =>
  value === null || value === undefined || value === '' ? '—' : num.format(Number(value));

/** Accepts "12,5" and "12.5". Returns NaN when it is not a number. */
export const parseDecimal = (text: string): number => Number(text.trim().replace(',', '.'));

/** A money amount with at most 2 decimals (7,5 and 7,50 yes; 7,505 no) */
export const isCents = (n: number): boolean => Number.isFinite(n) && Math.abs(Math.round(n * 100) - n * 100) < 1e-6;

export const toInputNumber = (value: number | string | null | undefined): string =>
  value === null || value === undefined ? '' : String(value).replace('.', ',');

export const fullName = (c: { first_name: string; last_name?: string }): string =>
  [c.first_name, c.last_name].filter(Boolean).join(' ');

/** "2026-10-14" or "2026-10-14T00:00:00.000Z" -> "14/10/2026" (no timezone math: DATE columns have no time) */
export const formatDate = (value: string | null | undefined): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '—';
};

/** A timestamp as "14/10/2026 18:30" in the browser's time zone */
export const formatDateTime = (value: string | Date | null | undefined): string => {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
};

/** How a sale or purchase is named on screen: its number, or the start of its id */
export const recordLabel = (r: { id: string; sale_number?: string | null; purchase_number?: string | null }): string =>
  r.sale_number || r.purchase_number || `#${r.id.slice(0, 8)}`;

export const todayBR = (): string => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
};

/** "14/10/2026" -> "2026-10-14"; null when it is not a real date */
export const parseDateBR = (text: string): string | null => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim());
  if (!m) return null;
  const [, dd, mm, yyyy] = m;
  const d = new Date(Number(yyyy), Number(mm) - 1, Number(dd));
  if (d.getFullYear() !== Number(yyyy) || d.getMonth() !== Number(mm) - 1 || d.getDate() !== Number(dd)) return null;
  return `${yyyy}-${mm}-${dd}`;
};

const isoDate = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Today as "2026-12-19" (local time) */
export const todayISO = (): string => isoDate(new Date());

/** "2026-12-13" + 6 -> "2026-12-19" */
export const addDaysISO = (date: string, days: number): string => {
  const [y, m, d] = date.slice(0, 10).split('-').map(Number);
  return isoDate(new Date(y, m - 1, d + days));
};

/** "2026-12-21" -> "2026-12-01" */
export const monthStartISO = (date: string): string => `${date.slice(0, 7)}-01`;

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** "2026-12" or "2026-12-21" -> "dez/2026" */
export const formatMonth = (value: string): string => `${MONTHS[Number(value.slice(5, 7)) - 1]}/${value.slice(0, 4)}`;

/** "2026-12-23" -> "23/12" */
export const formatDayMonth = (value: string): string => formatDate(value).slice(0, 5);

/** "2026-12-13", "2026-12-19" -> "13/12–19/12" */
export const formatWeekRange = (start: string, end: string): string => `${formatDayMonth(start)}–${formatDayMonth(end)}`;

const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/** "2026-12-23" -> "qua, 23/12" */
export const formatWeekdayDate = (value: string): string => {
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  return `${WEEKDAYS[new Date(y, m - 1, d).getDay()]}, ${formatDayMonth(value)}`;
};
