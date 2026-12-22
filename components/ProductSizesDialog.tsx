import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { api, errorMessage } from '@/lib/api';
import { formatNumber, parseDecimal, toInputNumber } from '@/lib/format';
import { ProductSize } from '@/lib/types';
import { colors, font, radius, space } from '@/lib/theme';
import { Button } from './ui/Button';
import { ActiveBadge, Banner } from './ui/Feedback';
import { TextField } from './ui/Inputs';
import { Dialog } from './ui/Modal';

interface Props {
  product: { id: string; name: string } | null;
  onClose: () => void;
}

const FACTOR_HELP = '1 = a ficha do produto. 1,5 = 50% a mais de cada insumo.';

/** The recipe factor typed in the form, or null (with the error shown) when it is not a number in (0, 100] */
const parseFactor = (text: string): number | null => {
  const n = text.trim() ? parseDecimal(text) : 1;
  return n > 0 && n <= 100 ? n : null;
};

/** Sizes (P, M, G...) of one product: list, add, change the recipe factor, activate/deactivate and remove. */
export function ProductSizesDialog({ product, onClose }: Props) {
  const [sizes, setSizes] = useState<ProductSize[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [factor, setFactor] = useState('1');
  /** The size whose recipe factor is being changed, and the typed value */
  const [editing, setEditing] = useState<{ id: string; factor: string } | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!product) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/api/products/${product.id}/sizes`);
      setSizes(res.data.data ?? []);
    } catch (err) {
      setError(errorMessage(err, 'Não foi possível carregar os tamanhos.'));
    } finally {
      setLoading(false);
    }
  }, [product]);

  useEffect(() => {
    setName('');
    setFactor('1');
    setEditing(null);
    setSizes([]);
    if (product) load();
  }, [product, load]);

  if (!product) return null;

  const add = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Informe o nome do tamanho.');
      return;
    }
    const recipe_factor = parseFactor(factor);
    if (recipe_factor === null) return setError('O fator da receita precisa ser maior que 0 e no máximo 100.');
    setAdding(true);
    setError(null);
    try {
      await api.post(`/api/products/${product.id}/sizes`, { name: trimmed, recipe_factor });
      setName('');
      setFactor('1');
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setAdding(false);
    }
  };

  const update = async (size: ProductSize, body: Partial<ProductSize>) => {
    setBusyId(size.id);
    setError(null);
    try {
      await api.put(`/api/products/${product.id}/sizes/${size.id}`, body);
      setEditing(null);
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const saveFactor = (size: ProductSize) => {
    const recipe_factor = parseFactor(editing?.factor ?? '');
    if (recipe_factor === null) return setError('O fator da receita precisa ser maior que 0 e no máximo 100.');
    update(size, { recipe_factor });
  };

  const remove = async (size: ProductSize) => {
    setBusyId(size.id);
    setError(null);
    try {
      await api.delete(`/api/products/${product.id}/sizes/${size.id}`);
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Dialog visible title={`Tamanhos — ${product.name}`} onClose={onClose} width={600} footer={<Button label="Fechar" variant="secondary" onPress={onClose} />}>
      {error ? (
        <View style={{ marginBottom: space.md }}>
          <Banner message={error} />
        </View>
      ) : null}

      <View style={styles.addRow}>
        <View style={{ flex: 1 }}>
          <TextField label="Novo tamanho" value={name} onChangeText={setName} placeholder="Ex.: P, M, G ou 500ml" maxLength={100} />
        </View>
        <View style={styles.factor}>
          <TextField label="Fator da receita" mask="decimal" value={factor} onChangeText={setFactor} placeholder="1" />
        </View>
        <View style={styles.addButton}>
          <Button label="Adicionar" onPress={add} loading={adding} />
        </View>
      </View>

      <Text style={styles.help}>Fator da receita: {FACTOR_HELP}</Text>

      {loading ? (
        <ActivityIndicator color={colors.primary} />
      ) : sizes.length === 0 ? (
        <Text style={styles.empty}>Nenhum tamanho cadastrado. O produto é vendido em tamanho único.</Text>
      ) : (
        sizes.map((s) => (
          <View key={s.id} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sizeName}>{s.name}</Text>
              {Number(s.recipe_factor) !== 1 ? <Text style={styles.help}>{`fator da receita ${formatNumber(s.recipe_factor)}`}</Text> : null}
            </View>
            {editing?.id === s.id ? (
              <>
                <View style={styles.factor}>
                  <TextField label="Fator da receita" mask="decimal" value={editing.factor} onChangeText={(t) => setEditing({ id: s.id, factor: t })} />
                </View>
                <Button label="Salvar" small disabled={busyId === s.id} onPress={() => saveFactor(s)} />
                <Button label="Cancelar" variant="ghost" small onPress={() => setEditing(null)} />
              </>
            ) : (
              <View>
                <ActiveBadge active={s.active} />
              </View>
            )}
            <View style={styles.rowActions}>
              {editing?.id === s.id ? null : <Button label="Fator" variant="ghost" small disabled={busyId === s.id} onPress={() => setEditing({ id: s.id, factor: toInputNumber(s.recipe_factor) })} />}
              <Button label={s.active ? 'Desativar' : 'Ativar'} variant="ghost" small disabled={busyId === s.id} onPress={() => update(s, { active: !s.active })} />
              <Button label="Excluir" variant="ghost" small disabled={busyId === s.id} onPress={() => remove(s)} />
            </View>
          </View>
        ))
      )}
    </Dialog>
  );
}

const styles = StyleSheet.create({
  addRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  addButton: { marginBottom: space.lg },
  empty: { color: colors.muted, fontSize: font.md, paddingVertical: space.md },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    borderRadius: radius.sm,
  },
  factor: { width: 130 },
  help: { fontSize: font.sm, color: colors.muted, marginBottom: space.sm },
  sizeName: { fontSize: font.md, fontWeight: '600', color: colors.ink },
  rowActions: { flexDirection: 'row' },
});
