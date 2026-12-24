import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import { api, errorMessage } from '@/lib/api';
import { useSearchList } from '@/lib/useInfiniteList';
import { formatBRL, formatDate, isCents, parseDateBR, parseDecimal, recordLabel as purchaseLabel, todayBR, toInputNumber } from '@/lib/format';
import { addMonthsKeepingDay, installmentOptions, installmentsSummary, MAX_INSTALLMENTS } from '@/lib/installments';
import { colors, font, radius, space } from '@/lib/theme';
import { formatPhone } from '@/lib/masks';
import {
  Purchase, PURCHASE_PAYMENT_LABEL, PURCHASE_PAYMENT_STATUS_LABEL, PURCHASE_PAYMENT_STATUS_TONE, PurchasePaymentMethod, Supplier, Supply,
} from '@/lib/types';
import { Button } from '@/components/ui/Button';
import { Badge, Banner, Messages } from '@/components/ui/Feedback';
import { Plain, Primary, Secondary } from '@/components/ui/Cell';
import { SelectField, SwitchField, TextField } from '@/components/ui/Inputs';
import { ConfirmDialog, Dialog } from '@/components/ui/Modal';
import { PurchaseDetailDialog } from '@/components/PurchaseDetailDialog';
import { Page } from '@/components/ui/Page';
import { SearchTable } from '@/components/ui/SearchTable';
import { SearchPicker } from '@/components/SearchPicker';

interface Line {
  supply: Supply | null;
  quantity: string;
  unit_price: string;
  batch_number: string;
  expiry_date: string;
}
const emptyLine = (): Line => ({ supply: null, quantity: '', unit_price: '', batch_number: '', expiry_date: '' });
const lineTotal = (l: Line) => {
  const q = parseDecimal(l.quantity);
  const p = parseDecimal(l.unit_price);
  return Number.isFinite(q) && Number.isFinite(p) ? q * p : 0;
};
const METHOD_OPTIONS = Object.entries(PURCHASE_PAYMENT_LABEL).map(([value, label]) => ({ value, label }));
const COUNT_OPTIONS = installmentOptions(MAX_INSTALLMENTS);

export default function PurchasesScreen() {
  const { user } = useAuth();
  const canDelete = user?.role === 'admin' || user?.role === 'manager';

  const source = useSearchList<Purchase>('/api/purchases', { fallbackError: 'Não foi possível carregar as compras.' });
  const { list } = source;
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // new purchase dialog
  const [open, setOpen] = useState(false);
  const [supplier, setSupplier] = useState<Supplier | null>(null);
  const [date, setDate] = useState(todayBR());
  const [number, setNumber] = useState('');
  const [invoice, setInvoice] = useState('');
  const [method, setMethod] = useState<PurchasePaymentMethod>('cash');
  const [notes, setNotes] = useState('');
  const [paidNow, setPaidNow] = useState(false);
  const [lines, setLines] = useState<Line[]>([emptyLine()]);
  // installments: the first due date follows the purchase date and the amount follows the items until edited (null)
  const [count, setCount] = useState('1');
  const [firstDue, setFirstDue] = useState<string | null>(null);
  const [payTotal, setPayTotal] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [detail, setDetail] = useState<Purchase | null>(null);
  const [deleting, setDeleting] = useState<Purchase | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [payingAll, setPayingAll] = useState<Purchase | null>(null);
  const [payAllError, setPayAllError] = useState<string | null>(null);

  const total = lines.reduce((sum, l) => sum + lineTotal(l), 0);
  const firstDueText = firstDue ?? date;
  const payTotalText = payTotal ?? toInputNumber(total.toFixed(2));
  const n = Number(count);
  const firstDueISO = parseDateBR(firstDueText);
  const payAmount = parseDecimal(payTotalText);
  const preview =
    firstDueISO && Number.isFinite(payAmount) && payAmount >= 0
      ? n === 1
        ? `1x de ${formatBRL(payAmount)} · vence em ${formatDate(firstDueISO)}`
        : `${installmentsSummary(payAmount, n)} · 1ª em ${formatDate(firstDueISO)}, última em ${formatDate(addMonthsKeepingDay(firstDueISO, n - 1))}`
      : null;

  const openForm = () => {
    setSupplier(null);
    setDate(todayBR());
    setNumber('');
    setInvoice('');
    setMethod('cash');
    setNotes('');
    setPaidNow(false);
    setLines([emptyLine()]);
    setCount('1');
    setFirstDue(null);
    setPayTotal(null);
    setFormError(null);
    setOpen(true);
  };

  const setLine = (i: number, patch: Partial<Line>) => setLines((prev) => prev.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));

  const save = async () => {
    setFormError(null);
    if (!supplier) return setFormError('Escolha o fornecedor.');
    const purchaseDate = parseDateBR(date);
    if (!purchaseDate) return setFormError('Data da compra inválida. Use DD/MM/AAAA.');

    if (!firstDueISO) return setFormError('Data da 1ª parcela inválida. Use DD/MM/AAAA.');
    if (payTotal !== null && (!Number.isFinite(payAmount) || payAmount < 0 || !isCents(payAmount))) {
      return setFormError('Valor total a pagar inválido: use um valor a partir de zero, com até 2 casas decimais.');
    }

    const items: Record<string, unknown>[] = [];
    for (const [i, l] of lines.entries()) {
      const n = i + 1;
      if (!l.supply) return setFormError(`Item ${n}: escolha o insumo.`);
      const quantity = parseDecimal(l.quantity);
      const unit_price = parseDecimal(l.unit_price);
      if (!Number.isFinite(quantity) || quantity <= 0) return setFormError(`Item ${n}: quantidade deve ser maior que zero.`);
      if (!Number.isFinite(unit_price) || unit_price < 0) return setFormError(`Item ${n}: preço inválido.`);
      let expiry: string | undefined;
      if (l.expiry_date.trim()) {
        const parsed = parseDateBR(l.expiry_date);
        if (!parsed) return setFormError(`Item ${n}: validade inválida. Use DD/MM/AAAA.`);
        expiry = parsed;
      }
      items.push({ supply_id: l.supply.id, quantity, unit_price, batch_number: l.batch_number.trim() || undefined, expiry_date: expiry });
    }

    setSaving(true);
    try {
      const res = await api.post('/api/purchases', {
        supplier_id: supplier.id,
        purchase_date: purchaseDate,
        purchase_number: number.trim() || undefined,
        invoice_number: invoice.trim() || undefined,
        payment_method: method,
        notes: notes.trim() || undefined,
        items,
        installments: { count: n, first_due_date: firstDueISO, total_amount: payTotal === null ? undefined : payAmount },
      });
      const created = res.data.data ?? res.data;
      let message = `Compra registrada: ${formatBRL(created.total_amount ?? total)}. O estoque dos insumos foi atualizado.`;
      if (paidNow && created.id) {
        try {
          await api.put(`/api/purchases/${created.id}`, { payment_status: 'paid', payment_date: purchaseDate });
        } catch {
          message += ' Não foi possível marcar como paga; faça isso na lista.';
        }
      }
      setOpen(false);
      setNotice(message);
      await list.reset();
    } catch (e) {
      setFormError(errorMessage(e, 'Não foi possível registrar a compra.'));
    } finally {
      setSaving(false);
    }
  };

  // Pays every open installment (the API keeps the date of the ones already paid); `fail` shows the error in the list or the dialog
  const pay = async (p: Purchase, fail: (message: string) => void) => {
    setBusyId(p.id);
    setNotice(null);
    setError(null);
    setPayAllError(null);
    try {
      await api.put(`/api/purchases/${p.id}`, { payment_status: 'paid' });
      setPayingAll(null);
      setNotice(`Compra ${purchaseLabel(p)} marcada como paga.`);
      await list.refresh();
    } catch (e) {
      fail(errorMessage(e, 'Não foi possível atualizar a compra.'));
    } finally {
      setBusyId(null);
    }
  };
  const openInstallments = (p: Purchase) => (p.installments_count ?? 1) - (p.paid_installments ?? 0);

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await api.delete(`/api/purchases/${deleting.id}`);
      setDeleting(null);
      setNotice('Compra excluída e quantidades retiradas do estoque.');
      await list.refresh();
    } catch (e) {
      setDeleteError(errorMessage(e, 'Não foi possível excluir a compra.'));
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <Page
      title="Compras"
      subtitle="Compras de insumos dos fornecedores. Ao registrar, o estoque dos insumos aumenta."
      scroll={source.scroll}
      actions={<Button label="+ Nova compra" onPress={openForm} />}
    >
      <SearchTable
        source={source}
        placeholder="Fornecedor, insumo, nº da compra ou nota"
        noun="compras"
        messages={<Messages success={notice} error={error} />}
        columns={[
          {
            key: 'purchase',
            title: 'Compra',
            render: (p: Purchase) => (
              <>
                <Primary>{purchaseLabel(p)}</Primary>
                <Secondary>{formatDate(p.purchase_date)}</Secondary>
              </>
            ),
          },
          {
            key: 'supplier',
            title: 'Fornecedor',
            render: (p: Purchase) => (
              <>
                <Plain>{p.supplier_name ?? '—'}</Plain>
                <Secondary>{p.invoice_number ? `NF ${p.invoice_number}` : undefined}</Secondary>
              </>
            ),
          },
          { key: 'total', title: 'Total', width: 120, align: 'right', render: (p: Purchase) => <Plain>{formatBRL(p.total_amount)}</Plain> },
          {
            key: 'payment',
            title: 'Pagamento',
            width: 150,
            render: (p: Purchase) => (
              <>
                <Badge label={PURCHASE_PAYMENT_STATUS_LABEL[p.payment_status]} tone={PURCHASE_PAYMENT_STATUS_TONE[p.payment_status]} />
                {p.payment_method ? <Secondary>{PURCHASE_PAYMENT_LABEL[p.payment_method]}</Secondary> : null}
                {(p.installments_count ?? 1) > 1 ? <Secondary>{`${p.paid_installments ?? 0}/${p.installments_count} parcelas pagas`}</Secondary> : null}
              </>
            ),
          },
        ]}
        rowKey={(p) => p.id}
        emptyTitle="Nenhuma compra registrada"
        emptyHint="Use “Nova compra” para lançar a primeira."
        actions={(p) => (
          <>
            <Button label="Detalhes" variant="ghost" small onPress={() => setDetail(p)} />
            {p.payment_status !== 'paid' && p.payment_status !== 'cancelled' ? (
              (p.installments_count ?? 1) <= 1 ? (
                <Button label="Pagar" variant="ghost" small disabled={busyId === p.id} onPress={() => pay(p, setError)} />
              ) : (
                <Button label="Pagar tudo" variant="ghost" small disabled={busyId === p.id} onPress={() => { setPayAllError(null); setPayingAll(p); }} />
              )
            ) : null}
            {canDelete ? <Button label="Excluir" variant="ghost" small onPress={() => { setDeleteError(null); setDeleting(p); }} /> : null}
          </>
        )}
      />

      <Dialog
        visible={open}
        title="Nova compra"
        width={760}
        onClose={() => (saving ? undefined : setOpen(false))}
        footer={
          <>
            <Button label="Cancelar" variant="secondary" onPress={() => setOpen(false)} disabled={saving} />
            <Button label="Registrar compra" onPress={save} loading={saving} />
          </>
        }
      >
        {formError ? <View style={{ marginBottom: space.md }}><Banner message={formError} /></View> : null}
        <SearchPicker<Supplier>
          endpoint="/api/suppliers"
          value={supplier}
          onChange={setSupplier}
          label="Fornecedor *"
          placeholder="Buscar fornecedor pelo nome, CNPJ ou telefone"
          title={(s) => s.name}
          subtitle={(s) => s.contact_person || (s.phone ? formatPhone(s.phone) : undefined)}
          filter={(s) => s.active}
          emptyText="Nenhum fornecedor ativo encontrado. Cadastre em Fornecedores."
        />
        <TextField label="Data da compra" required value={date} onChangeText={setDate} mask="date" />
        <TextField label="Nº do pedido" value={number} onChangeText={setNumber} maxLength={50} />
        <TextField label="Nota fiscal" value={invoice} onChangeText={setInvoice} maxLength={50} />
        <SelectField label="Forma de pagamento" value={method} onChange={(v) => setMethod(v as PurchasePaymentMethod)} options={METHOD_OPTIONS} />

        <Text style={styles.section}>Itens</Text>
        {lines.map((l, i) => {
          const unit = l.supply?.unit_measure;
          return (
            <View key={i} style={styles.lineBox}>
              <SearchPicker<Supply>
                endpoint="/api/supplies"
                value={l.supply}
                onChange={(supply) => setLine(i, { supply })}
                label={`Insumo ${i + 1} *`}
                placeholder="Buscar insumo pelo nome"
                title={(s) => `${s.name} (${s.unit_measure})`}
                subtitle={(s) => (s.last_cost == null ? 'sem compra registrada' : `última compra ${formatBRL(s.last_cost)} / ${s.unit_measure}`)}
                filter={(s) => s.active && !lines.some((o, idx) => idx !== i && o.supply?.id === s.id)}
                emptyText="Nenhum insumo ativo encontrado. Cadastre em Insumos."
              />
              <TextField label={`Quantidade${unit ? ` (${unit})` : ''}`} required value={l.quantity} onChangeText={(v) => setLine(i, { quantity: v })} mask="decimal" placeholder="0" />
              <TextField label={`Preço unitário${unit ? ` (por ${unit})` : ''}`} required value={l.unit_price} onChangeText={(v) => setLine(i, { unit_price: v })} mask="decimal" placeholder="0,00" />
              <TextField label="Lote" value={l.batch_number} onChangeText={(v) => setLine(i, { batch_number: v })} maxLength={50} />
              <TextField label="Validade" value={l.expiry_date} onChangeText={(v) => setLine(i, { expiry_date: v })} mask="date" />
              <View style={styles.lineFooter}>
                <Text style={styles.muted}>Subtotal: {formatBRL(lineTotal(l))}</Text>
                {lines.length > 1 ? <Button label="Remover item" variant="ghost" small onPress={() => setLines((prev) => prev.filter((_, idx) => idx !== i))} /> : null}
              </View>
            </View>
          );
        })}
        <Button label="+ Adicionar item" variant="secondary" small onPress={() => setLines((prev) => [...prev, emptyLine()])} style={{ alignSelf: 'flex-start', marginBottom: space.lg }} />

        <TextField label="Observações" value={notes} onChangeText={setNotes} multiline />
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total dos itens</Text>
          <Text style={styles.totalValue}>{formatBRL(total)}</Text>
        </View>

        <Text style={[styles.section, { marginTop: space.lg }]}>Pagamento parcelado</Text>
        <SelectField label="Parcelas" value={count} onChange={setCount} options={COUNT_OPTIONS} />
        <TextField label="Data da 1ª parcela (fechamento)" required value={firstDueText} onChangeText={setFirstDue} mask="date" />
        <TextField
          label="Valor total a pagar (R$)"
          required
          value={payTotalText}
          onChangeText={setPayTotal}
          mask="decimal"
          placeholder="0,00"
          help="Igual ao total dos itens, a não ser que haja juros (cartão parcelado)."
        />
        {preview ? <Text style={styles.preview}>{preview}</Text> : null}
        <SwitchField
          label="Já foi pago"
          value={paidNow}
          onChange={setPaidNow}
          help={paidNow && n > 1 ? 'Todas as parcelas ficam marcadas como pagas.' : undefined}
        />
      </Dialog>

      {detail ? <PurchaseDetailDialog purchaseId={detail.id} initial={detail} onClose={() => setDetail(null)} onChanged={list.refresh} /> : null}

      <ConfirmDialog
        visible={deleting !== null}
        title="Excluir compra"
        message={deleting ? `Excluir a compra ${purchaseLabel(deleting)}? As quantidades saem do estoque dos insumos (com piso em zero).` : ''}
        loading={deleteBusy}
        error={deleteError}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />

      <ConfirmDialog
        visible={payingAll !== null}
        title="Pagar todas as parcelas?"
        message={
          payingAll
            ? openInstallments(payingAll) === 1
              ? `A parcela em aberto desta compra (${formatBRL(payingAll.total_amount - (payingAll.paid_amount ?? 0))}) fica marcada como paga hoje.`
              : `As ${openInstallments(payingAll)} parcelas em aberto desta compra (${formatBRL(payingAll.total_amount - (payingAll.paid_amount ?? 0))}) ficam marcadas como pagas hoje.`
            : ''
        }
        confirmLabel="Pagar tudo"
        confirmVariant="primary"
        loading={payingAll !== null && busyId === payingAll.id}
        error={payAllError}
        onConfirm={() => payingAll && pay(payingAll, setPayAllError)}
        onCancel={() => setPayingAll(null)}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  section: { fontSize: font.lg, fontWeight: '700', color: colors.ink, marginBottom: space.sm },
  lineBox: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: space.md, marginBottom: space.md },
  lineFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  muted: { fontSize: font.sm, color: colors.muted },
  preview: { fontSize: font.md, fontWeight: '600', color: colors.ink, marginBottom: space.md },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: space.md },
  totalLabel: { fontSize: font.lg, fontWeight: '700', color: colors.ink },
  totalValue: { fontSize: font.xl, fontWeight: '800', color: colors.ink },
});
