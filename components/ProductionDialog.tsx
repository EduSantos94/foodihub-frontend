import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { api, errorMessage } from '@/lib/api';
import { formatNumber, parseDecimal } from '@/lib/format';
import { colors, font, space } from '@/lib/theme';
import { Product, ProductionResult, ProductSize, Recipe, Supply } from '@/lib/types';
import { Button } from './ui/Button';
import { CardRow } from './ui/Card';
import { Badge, Banner, Messages } from './ui/Feedback';
import { SelectField, TextField } from './ui/Inputs';
import { Dialog } from './ui/Modal';

interface Props {
  /** The product made; null closes the dialog */
  product: Product | null;
  onClose: () => void;
  /** After registering (the list shows the new stock) */
  onDone: () => void;
}

const round4 = (n: number) => Math.round(n * 10000) / 10000;

/**
 * "Registrar produção": units of the product made now. They go into the product stock and, with a recipe, the recipe
 * supplies × size factor × quantity come out of the supplies stock (never below 0). Shows a preview and then the result.
 */
export function ProductionDialog({ product, onClose, onDone }: Props) {
  const [quantity, setQuantity] = useState('');
  const [sizeId, setSizeId] = useState('');
  const [sizes, setSizes] = useState<ProductSize[]>([]);
  const [items, setItems] = useState<Recipe['items']>([]);
  /** Current stock of each recipe supply, by id (missing when it could not be loaded) */
  const [stock, setStock] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProductionResult | null>(null);

  useEffect(() => {
    setQuantity('');
    setSizeId('');
    setItems([]);
    setSizes([]);
    setStock({});
    setError(null);
    setResult(null);
    if (!product) return;
    let cancelled = false;
    setLoading(true);
    Promise.all([api.get(`/api/products/${product.id}/sizes`), api.get(`/api/products/${product.id}/recipe`)])
      .then(async ([s, r]) => {
        if (cancelled) return;
        const recipe: Recipe = r.data.data;
        setSizes(((s.data.data ?? []) as ProductSize[]).filter((z) => z.active));
        setItems(recipe.items);
        // the stock is only for the preview: the response says what really ran out
        const supplies = await Promise.all(recipe.items.map((i) => api.get(`/api/supplies/${i.supply_id}`).then((x) => x.data.data as Supply, () => null)));
        if (!cancelled) setStock(Object.fromEntries(supplies.filter((x): x is Supply => x !== null).map((x) => [x.id, Number(x.amount)])));
      })
      .catch((e) => !cancelled && setError(errorMessage(e, 'Não foi possível carregar a ficha técnica.')))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [product]);

  if (!product) return null;

  const qty = parseDecimal(quantity);
  const validQty = Number.isInteger(qty) && qty >= 1 && qty <= 100000;
  const factor = Number(sizes.find((z) => z.id === sizeId)?.recipe_factor ?? 1);

  const save = async () => {
    if (!validQty) return setError('Informe uma quantidade inteira entre 1 e 100.000.');
    setSaving(true);
    setError(null);
    try {
      const res = await api.post(`/api/products/${product.id}/production`, { quantity: qty, product_size_id: sizeId || undefined });
      setResult(res.data.data);
      onDone();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const ranOut = result?.supplies.filter((s) => s.ran_out) ?? [];

  return (
    <Dialog
      visible
      title={`Registrar produção — ${product.name}`}
      onClose={onClose}
      width={560}
      footer={
        result ? (
          <Button label="Fechar" onPress={onClose} />
        ) : (
          <>
            <Button label="Cancelar" variant="secondary" onPress={onClose} disabled={saving} />
            <Button label="Registrar" onPress={save} loading={saving} disabled={loading} />
          </>
        )
      }
    >
      {result ? (
        <>
          <Messages success={`Produção registrada. Estoque de ${product.name}: ${formatNumber(result.product.amount)} un.`} />
          {ranOut.length > 0 ? <Banner message={`Zerou: ${ranOut.map((s) => s.supply_name).join(', ')}. Registre uma compra ou corrija o saldo em Insumos.`} /> : null}
          {!result.has_recipe ? <Text style={styles.muted}>Sem ficha técnica: os insumos ficaram como estavam.</Text> : null}
          {result.supplies.length > 0 ? <Text style={styles.title}>Insumos usados</Text> : null}
          {result.supplies.map((s) => (
            <CardRow
              key={s.supply_id}
              title={s.supply_name}
              hint={`usou ${formatNumber(s.used)} ${s.unit_measure}`}
              value={`saldo ${formatNumber(s.amount)} ${s.unit_measure}`}
              tone={s.ran_out ? 'danger' : 'default'}
              badge={s.ran_out ? <Badge label="zerou" tone="danger" /> : undefined}
            />
          ))}
        </>
      ) : (
        <>
          <Messages error={error} />
          <Text style={styles.help}>Quantas unidades você fez agora. Elas entram no estoque do produto; a venda não mexe nos insumos.</Text>
          <TextField label="Quantidade produzida" required mask="integer" value={quantity} onChangeText={setQuantity} placeholder="Ex.: 30" />
          {sizes.length > 0 ? (
            <SelectField
              label="Tamanho"
              value={sizeId}
              onChange={setSizeId}
              options={[{ value: '', label: 'Sem tamanho (fator 1)' }, ...sizes.map((z) => ({ value: z.id, label: `${z.name} (fator ${formatNumber(z.recipe_factor)})` }))]}
            />
          ) : null}
          {loading ? (
            <ActivityIndicator color={colors.primary} />
          ) : items.length === 0 ? (
            <Banner tone="info" message="Sem ficha técnica: só soma no estoque do produto; os insumos ficam como estão." />
          ) : (
            <>
              <Text style={styles.title}>Vai usar</Text>
              {items.map((i) => {
                const used = validQty ? round4(Number(i.quantity) * factor * qty) : null;
                const balance = stock[i.supply_id];
                const empties = used !== null && balance !== undefined && balance < used;
                return (
                  <CardRow
                    key={i.supply_id}
                    title={i.supply_name}
                    hint={balance === undefined ? undefined : `saldo ${formatNumber(balance)} ${i.unit_measure}`}
                    value={used === null ? '—' : `${formatNumber(used)} ${i.unit_measure}`}
                    tone={empties ? 'danger' : 'default'}
                    badge={empties ? <Badge label="vai zerar" tone="danger" /> : undefined}
                  />
                );
              })}
            </>
          )}
        </>
      )}
    </Dialog>
  );
}

const styles = StyleSheet.create({
  help: { fontSize: font.sm, color: colors.muted, marginBottom: space.md, lineHeight: 19 },
  muted: { fontSize: font.sm, color: colors.muted, marginVertical: space.sm },
  title: { fontSize: font.md, fontWeight: '600', color: colors.ink, marginTop: space.md, marginBottom: space.xs },
});
