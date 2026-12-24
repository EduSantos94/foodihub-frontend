import { formatBRL, todayISO } from '@/lib/format';
import { PayableStatus } from '@/lib/types';

/**
 * Installments ("parcelas"), mirroring the backend's `services/installments.ts`: each part gets floor(total in cents / n)
 * cents, the leftover cents go into the first, and the due dates are monthly, keeping the day (31/01 → 28/02 → 31/03).
 */
export const MAX_INSTALLMENTS = 24;

export function splitAmount(total: number, count: number): number[] {
  const cents = Math.round(total * 100);
  const part = Math.floor(cents / count);
  return Array.from({ length: count }, (_, k) => (k === 0 ? cents - part * (count - 1) : part) / 100);
}

export function addMonthsKeepingDay(date: string, months: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, lastDay))).toISOString().slice(0, 10);
}

/** "12x de R$ 100,00", or "3x de R$ 33,33 (1ª de R$ 33,34)" when the cents do not split evenly */
export function installmentsSummary(total: number, count: number): string {
  const parts = splitAmount(total, count);
  const head = `${count}x de ${formatBRL(parts[count - 1])}`;
  return parts[0] === parts[count - 1] ? head : `${head} (1ª de ${formatBRL(parts[0])})`;
}

/** "1, 2, …, 24" as select options ("1x (à vista)", "2x", …) */
export const installmentOptions = (max: number) =>
  Array.from({ length: max }, (_, k) => ({ value: String(k + 1), label: k === 0 ? '1x (à vista)' : `${k + 1}x` }));

/** Paid, overdue (due before today) or open */
export const installmentStatus = (i: { due_date: string; paid_at: string | null }): PayableStatus =>
  i.paid_at ? 'paid' : i.due_date.slice(0, 10) < todayISO() ? 'overdue' : 'open';
