import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { api, errorMessage } from '@/lib/api';
import { formatBRL, isCents, parseDecimal, toInputNumber } from '@/lib/format';
import { tiersPreview } from '@/lib/pricing';
import { colors, font, space } from '@/lib/theme';
import { PriceTier, Product } from '@/lib/types';
import { Button } from './ui/Button';
import { Messages } from './ui/Feedback';
import { TextField } from './ui/Inputs';
import { Dialog } from './ui/Modal';

const MAX_TIERS = 10;

interface Row {
  key: number;
  min: string;
  price: string;
}

/** The rows as tiers, or the first problem found */
const toTiers = (rows: Row[]): { tiers: PriceTier[]; error?: string } => {
  const tiers = rows.map((r) => ({ min_quantity: parseDecimal(r.min), unit_price: r.price.trim() ? parseDecimal(r.price) : NaN }));
  const seen = new Set<number>();
  for (const t of tiers) {
    if (!Number.isInteger(t.min_quantity) || t.min_quantity < 2) return { tiers, error: 'A quantidade de cada faixa precisa ser um número inteiro a partir de 2.' };
    if (!(t.unit_price >= 0) || !isCents(t.unit_price)) return { tiers, error: `Informe o preço da faixa a partir de ${t.min_quantity} unidades.` };
    if (seen.has(t.min_quantity)) return { tiers, error: `Há duas faixas a partir de ${t.min_quantity} unidades.` };
    seen.add(t.min_quantity);
  }
  return { tiers };
};

interface Props {
  /** The product whose tiers are edited; null closes the dialog */
  product: Product | null;
  onClose: () => void;
  /** After saving (the list shows the new tiers) */
  onSaved: () => void;
}

/** Wholesale tiers of a "tiered" product: "from 10 units, R$ 9,00 each". Saving replaces all of them. */
export function ProductPriceTiersDialog({ product, onClose, onSaved }: Props) {
  const [rows, setRows] = useState<Row[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    setRows((product?.price_tiers ?? []).map((t, i) => ({ key: i, min: String(t.min_quantity), price: toInputNumber(t.unit_price) })));
  }, [product]);

  if (!product) return null;

  const { tiers, error: invalid } = toTiers(rows);
  const add = () => setRows((rs) => [...rs, { key: Math.max(-1, ...rs.map((r) => r.key)) + 1, min: '', price: '' }]);
  const change = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const remove = (key: number) => setRows((rs) => rs.filter((r) => r.key !== key));

  const save = async () => {
    if (invalid) return setError(invalid);
    setSaving(true);
    setError(null);
    try {
      await api.put(`/api/products/${product.id}/price-tiers`, { tiers });
      onSaved();
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      visible
      title={`Preço por quantidade — ${product.name}`}
      onClose={onClose}
      width={560}
      footer={
        <>
          <Button label="Cancelar" variant="secondary" onPress={onClose} disabled={saving} />
          <Button label="Salvar" onPress={save} loading={saving} />
        </>
      }
    >
      <Messages error={error} />
      <Text style={styles.help}>
        {`Preço de 1 unidade: ${formatBRL(product.price)} (altere no cadastro do produto). A quantidade soma todos os tamanhos do produto na venda.`}
      </Text>

      {rows.length === 0 ? <Text style={styles.muted}>Nenhuma faixa: o produto sai sempre pelo preço de 1 unidade.</Text> : null}
      {rows.map((r) => (
        <View key={r.key} style={styles.row}>
          <View style={styles.field}>
            <TextField label="A partir de (unidades)" mask="integer" value={r.min} onChangeText={(min) => change(r.key, { min })} placeholder="Ex.: 10" />
          </View>
          <View style={styles.field}>
            <TextField label="Preço de cada (R$)" mask="decimal" value={r.price} onChangeText={(price) => change(r.key, { price })} placeholder="0,00" />
          </View>
          <Button label="Remover" variant="ghost" small onPress={() => remove(r.key)} />
        </View>
      ))}

      <View style={styles.add}>
        <Button label="+ Adicionar faixa" variant="secondary" small onPress={add} disabled={rows.length >= MAX_TIERS} />
      </View>

      {rows.length > 0 && !invalid ? <Text style={styles.preview}>{tiersPreview(Number(product.price), tiers)}</Text> : null}
    </Dialog>
  );
}

const styles = StyleSheet.create({
  help: { fontSize: font.sm, color: colors.muted, marginBottom: space.md, lineHeight: 19 },
  muted: { fontSize: font.sm, color: colors.muted },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm, paddingTop: space.sm, borderTopWidth: 1, borderTopColor: colors.border },
  field: { flexGrow: 1, flexBasis: 160 },
  add: { alignSelf: 'flex-start', marginVertical: space.md },
  preview: { fontSize: font.md, fontWeight: '600', color: colors.ink },
});
