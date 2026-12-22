import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { api, errorMessage } from '@/lib/api';
import { formatBRL, formatNumber, parseDecimal, toInputNumber } from '@/lib/format';
import { formatPercent, marginPercent, suggestedPrice } from '@/lib/pricing';
import { colors, font, space } from '@/lib/theme';
import { Product, Recipe, Supply } from '@/lib/types';
import { SearchPicker } from './SearchPicker';
import { Button } from './ui/Button';
import { CardGrid, CardRow, StatCard } from './ui/Card';
import { Messages } from './ui/Feedback';
import { TextField } from './ui/Inputs';
import { Dialog } from './ui/Modal';

interface Line {
  supply_id: string;
  name: string;
  unit: string;
  /** Price of the last purchase; null when never purchased */
  unit_cost: number | null;
  quantity: string;
}

const lineCost = (l: Line) => {
  const q = parseDecimal(l.quantity);
  return l.unit_cost === null || !(q > 0) ? null : l.unit_cost * q;
};

interface Props {
  /** The product whose recipe is edited; null closes the dialog */
  product: Product | null;
  onClose: () => void;
  /** After saving (the list shows the new cost and price) */
  onSaved: () => void;
}

/**
 * The optional recipe ("ficha técnica") of a product: the supplies it takes, the cost from their last purchase, the
 * margin and a price suggested by the % of profit the store wants. Saving writes the recipe and, if it changed, the price.
 */
export function ProductRecipeDialog({ product, onClose, onSaved }: Props) {
  const [lines, setLines] = useState<Line[]>([]);
  const [markup, setMarkup] = useState('');
  const [sizes, setSizes] = useState<Recipe['size_costs']>([]);
  const [price, setPrice] = useState(0);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLines([]);
    setMarkup('');
    setSizes([]);
    setError(null);
    if (!product) return;
    setPrice(Number(product.price));
    setLoading(true);
    let cancelled = false;
    api
      .get(`/api/products/${product.id}/recipe`)
      .then((r) => {
        if (cancelled) return;
        const recipe: Recipe = r.data.data;
        setLines(recipe.items.map((i) => ({ supply_id: i.supply_id, name: i.supply_name, unit: i.unit_measure, unit_cost: i.unit_cost, quantity: toInputNumber(i.quantity) })));
        setMarkup(recipe.markup_percent === null ? '' : toInputNumber(recipe.markup_percent));
        setSizes(recipe.size_costs ?? []);
      })
      .catch((e) => !cancelled && setError(errorMessage(e, 'Não foi possível carregar a ficha técnica.')))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [product]);

  if (!product) return null;

  const costs = lines.map(lineCost);
  const cost = lines.length > 0 && costs.every((c) => c !== null) ? costs.reduce((sum, c) => sum + c!, 0) : null;
  const markupValue = markup.trim() ? parseDecimal(markup) : null;
  const suggestion = cost !== null && markupValue !== null && markupValue >= 0 ? suggestedPrice(cost, markupValue) : null;
  const margin = cost === null ? null : marginPercent(price, cost);

  const add = (s: Supply | null) => s && setLines((ls) => [...ls, { supply_id: s.id, name: s.name, unit: s.unit_measure, unit_cost: s.last_cost, quantity: '' }]);
  const setQuantity = (id: string, quantity: string) => setLines((ls) => ls.map((l) => (l.supply_id === id ? { ...l, quantity } : l)));
  const remove = (id: string) => setLines((ls) => ls.filter((l) => l.supply_id !== id));

  const save = async () => {
    const missing = lines.find((l) => !(parseDecimal(l.quantity) > 0));
    if (missing) return setError(`Informe a quantidade de ${missing.name}.`);
    if (markupValue !== null && !(markupValue >= 0)) return setError('O % de lucro precisa ser um número.');
    setSaving(true);
    setError(null);
    try {
      const items = lines.map((l) => ({ supply_id: l.supply_id, quantity: parseDecimal(l.quantity) }));
      await api.put(`/api/products/${product.id}/recipe`, { items, markup_percent: markupValue });
      if (price !== Number(product.price)) await api.put(`/api/products/${product.id}`, { price });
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
      title={`Ficha técnica — ${product.name}`}
      onClose={onClose}
      width={640}
      footer={
        <>
          <Button label="Cancelar" variant="secondary" onPress={onClose} disabled={saving} />
          <Button label="Salvar" onPress={save} loading={saving} disabled={loading} />
        </>
      }
    >
      <Messages error={error} />
      {loading ? (
        <ActivityIndicator color={colors.primary} style={styles.gap} />
      ) : (
        <>
          <Text style={styles.help}>
            Opcional. Liste os insumos de uma unidade do produto, na unidade em que cada insumo é comprado (80 g de farinha
            comprada em kg = 0,08). O custo usa o preço da última compra de cada insumo.
          </Text>

          {lines.length === 0 ? <Text style={styles.muted}>Nenhum insumo na ficha.</Text> : null}
          {lines.map((l, i) => (
            <View key={l.supply_id} style={styles.line}>
              <View style={styles.lineName}>
                <Text style={styles.name}>{l.name}</Text>
                <Text style={[styles.muted, l.unit_cost === null && styles.warn]}>
                  {l.unit_cost === null ? 'Sem compra registrada: sem custo' : `${formatBRL(l.unit_cost)} / ${l.unit}`}
                </Text>
              </View>
              <View style={styles.qty}>
                <TextField label={`Quantidade (${l.unit})`} mask="decimal" value={l.quantity} onChangeText={(t) => setQuantity(l.supply_id, t)} placeholder="0,00" />
              </View>
              <Text style={styles.lineCost}>{costs[i] === null ? '—' : formatBRL(costs[i])}</Text>
              <Button label="Remover" variant="ghost" small onPress={() => remove(l.supply_id)} />
            </View>
          ))}

          <View style={styles.gap}>
            <SearchPicker<Supply>
              key={lines.length /* a fresh, empty search after each supply added */}
              endpoint="/api/supplies"
              value={null}
              onChange={add}
              label="Adicionar insumo"
              placeholder="Buscar insumo pelo nome"
              title={(s) => s.name}
              subtitle={(s) => (s.last_cost === null ? `${s.unit_measure} · sem compra registrada` : `${formatBRL(s.last_cost)} / ${s.unit_measure}`)}
              filter={(s) => s.active && !lines.some((l) => l.supply_id === s.id)}
              emptyText="Nenhum insumo ativo encontrado."
            />
          </View>

          <CardGrid min={150} compact>
            <StatCard label="Custo" value={cost === null ? '—' : formatBRL(cost)} hint={lines.length && cost === null ? 'falta o preço de um insumo' : undefined} />
            <StatCard label="Preço de venda" value={formatBRL(price)} hint={price !== Number(product.price) ? `antes ${formatBRL(product.price)}` : undefined} />
            <StatCard
              label="Margem"
              value={formatPercent(margin)}
              hint={cost === null ? undefined : `lucro de ${formatBRL(price - cost)}`}
              tone={margin !== null && margin < 0 ? 'danger' : 'default'}
            />
          </CardGrid>

          {sizes.length > 0 ? (
            <View style={styles.gap}>
              <Text style={styles.name}>Custo por tamanho</Text>
              {sizes.map((z) => (
                // follows the lines on screen: cost × factor of the size
                <CardRow key={z.size_id} title={z.name} hint={`fator ${formatNumber(z.recipe_factor)}`} value={cost === null ? '—' : formatBRL(cost * Number(z.recipe_factor))} />
              ))}
            </View>
          ) : null}

          <View style={styles.suggest}>
            <View style={styles.markup}>
              <TextField label="% de lucro sobre o custo" mask="decimal" value={markup} onChangeText={setMarkup} placeholder="Ex.: 100" />
            </View>
            <View style={styles.suggestion}>
              <Text style={styles.muted}>Preço sugerido</Text>
              <Text style={styles.name}>{suggestion === null ? '—' : formatBRL(suggestion)}</Text>
            </View>
            <Button label="Usar preço sugerido" variant="secondary" small disabled={suggestion === null || suggestion === price} onPress={() => setPrice(suggestion!)} />
          </View>
        </>
      )}
    </Dialog>
  );
}

const styles = StyleSheet.create({
  gap: { marginVertical: space.md },
  help: { fontSize: font.sm, color: colors.muted, marginBottom: space.md, lineHeight: 19 },
  muted: { fontSize: font.sm, color: colors.muted },
  warn: { color: colors.warning },
  name: { fontSize: font.md, fontWeight: '600', color: colors.ink },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm, paddingTop: space.sm, borderTopWidth: 1, borderTopColor: colors.border },
  lineName: { flexGrow: 1, flexBasis: 180 },
  qty: { width: 140 },
  lineCost: { width: 80, textAlign: 'right', fontSize: font.md, fontWeight: '700', color: colors.ink },
  suggest: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.md },
  markup: { width: 200 },
  suggestion: { minWidth: 120 },
});
