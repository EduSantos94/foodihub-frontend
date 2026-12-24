import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { api, errorMessage } from '@/lib/api';
import { formatBRL, formatDate, formatNumber, recordLabel } from '@/lib/format';
import { installmentStatus } from '@/lib/installments';
import { colors, font, space } from '@/lib/theme';
import { PAYABLE_STATUS_LABEL, PAYABLE_STATUS_TONE, Purchase, PurchaseInstallment } from '@/lib/types';
import { Button } from '@/components/ui/Button';
import { CardRow } from '@/components/ui/Card';
import { Badge, Messages } from '@/components/ui/Feedback';
import { Dialog } from '@/components/ui/Modal';

/** Marks one installment of a purchase as paid (today) or open again */
export const setInstallmentPaid = (purchaseId: string, installmentId: string, paid: boolean) =>
  api.patch(`/api/purchases/${purchaseId}/installments/${installmentId}`, { paid });

interface Props {
  purchaseId: string;
  /** What the list already knows, shown while the details load */
  initial?: Purchase;
  onClose: () => void;
  /** After an installment is paid or reopened (the caller refreshes its list) */
  onChanged?: () => void;
}

/** A purchase's items and installments ("Marcar como paga" / "Desfazer"), loaded from `GET /api/purchases/:id`. */
export function PurchaseDetailDialog({ purchaseId, initial, onClose, onChanged }: Props) {
  const [detail, setDetail] = useState<Purchase | null>(initial ?? null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`/api/purchases/${purchaseId}`);
      const p: Purchase = res.data.data ?? res.data;
      setDetail((d) => ({ ...p, supplier_name: p.supplier_name ?? d?.supplier_name }));
    } catch (e) {
      setError(errorMessage(e, 'Não foi possível carregar a compra.'));
    } finally {
      setLoading(false);
    }
  }, [purchaseId]);

  useEffect(() => {
    load();
  }, [load]);

  const toggle = async (i: PurchaseInstallment) => {
    setBusyId(i.id);
    setError(null);
    try {
      await setInstallmentPaid(purchaseId, i.id, !i.paid_at);
      await load();
      onChanged?.();
    } catch (e) {
      setError(errorMessage(e, 'Não foi possível atualizar a parcela.'));
    } finally {
      setBusyId(null);
    }
  };

  const installments = detail?.installments ?? [];
  return (
    <Dialog visible title={detail ? `Compra ${recordLabel(detail)}` : 'Compra'} onClose={onClose} footer={<Button label="Fechar" variant="secondary" onPress={onClose} />}>
      <Messages error={error} />
      {!detail ? (
        <ActivityIndicator color={colors.primary} />
      ) : (
        <View>
          <Text style={styles.muted}>{detail.supplier_name ?? '—'} · {formatDate(detail.purchase_date)}</Text>
          <View style={{ height: space.md }} />
          {(detail.items ?? []).map((i) => (
            <View key={i.id} style={styles.itemRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.itemName}>
                  {formatNumber(i.quantity)} {i.unit_measure ?? ''} · {i.supply_name ?? 'Insumo'}
                </Text>
                <Text style={styles.muted}>
                  {formatBRL(i.unit_price)} cada{i.batch_number ? ` · lote ${i.batch_number}` : ''}{i.expiry_date ? ` · val. ${formatDate(i.expiry_date)}` : ''}
                </Text>
              </View>
              <Text style={styles.itemName}>{formatBRL(i.total_price)}</Text>
            </View>
          ))}
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total</Text>
            <Text style={styles.totalValue}>{formatBRL(detail.total_amount)}</Text>
          </View>
          {detail.notes ? <Text style={[styles.muted, { marginTop: space.md }]}>Obs.: {detail.notes}</Text> : null}

          <Text style={styles.section}>Parcelas</Text>
          {loading && installments.length === 0 ? <ActivityIndicator color={colors.primary} /> : null}
          {installments.map((i) => {
            const status = installmentStatus(i);
            return (
              <CardRow
                key={i.id}
                title={`${i.number}/${installments.length} · vence ${formatDate(i.due_date)}`}
                badge={<Badge label={PAYABLE_STATUS_LABEL[status]} tone={PAYABLE_STATUS_TONE[status]} />}
                hint={i.paid_at ? `paga em ${formatDate(i.paid_at)}` : undefined}
                value={formatBRL(i.amount)}
                valueHint={
                  <Button
                    small
                    variant="ghost"
                    label={i.paid_at ? 'Desfazer' : 'Marcar como paga'}
                    disabled={busyId !== null}
                    onPress={() => toggle(i)}
                  />
                }
              />
            );
          })}
        </View>
      )}
    </Dialog>
  );
}

const styles = StyleSheet.create({
  section: { fontSize: font.lg, fontWeight: '700', color: colors.ink, marginTop: space.lg, marginBottom: space.sm },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md, paddingVertical: space.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  itemName: { fontSize: font.md, color: colors.ink, fontWeight: '600' },
  muted: { fontSize: font.sm, color: colors.muted },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: space.md },
  totalLabel: { fontSize: font.lg, fontWeight: '700', color: colors.ink },
  totalValue: { fontSize: font.xl, fontWeight: '800', color: colors.ink },
});
