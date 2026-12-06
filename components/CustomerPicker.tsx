import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '@/lib/api';
import { fullName } from '@/lib/format';
import { formatPhone } from '@/lib/masks';
import { colors, font, radius, space } from '@/lib/theme';
import { Customer } from '@/lib/types';
import { useDebounced } from '@/lib/useInfiniteList';
import { Button } from './ui/Button';
import { TextField } from './ui/Inputs';

const RESULTS = 6;

/**
 * Picks an active customer by searching the API as the user types (any customer of the store can be found, not only
 * the first page). `value` null means no customer ("balcão").
 */
export function CustomerPicker({
  value,
  onChange,
  label = 'Cliente',
}: {
  value: Customer | null;
  onChange: (customer: Customer | null) => void;
  label?: string;
}) {
  const [search, setSearch] = useState('');
  const term = useDebounced(search.trim(), 300);
  const [found, setFound] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (value || !term) {
      setFound([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    api
      .get('/api/customers', { params: { page: 1, limit: RESULTS * 2, search: term } })
      .then((r) => !cancelled && setFound(((r.data.data ?? []) as Customer[]).filter((c) => c.active).slice(0, RESULTS)))
      .catch(() => !cancelled && setFailed(true))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [term, value]);

  if (value) {
    return (
      <View style={styles.wrap}>
        <Text style={styles.label}>{label}</Text>
        <View style={styles.chosen}>
          <View style={styles.grow}>
            <Text style={styles.name}>{fullName(value)}</Text>
            {value.phone ? <Text style={styles.muted}>{formatPhone(value.phone)}</Text> : null}
          </View>
          <Button
            label="Trocar"
            variant="ghost"
            small
            onPress={() => {
              setSearch('');
              onChange(null);
            }}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <TextField
        label={label}
        value={search}
        onChangeText={setSearch}
        placeholder="Buscar por nome ou telefone"
        help={term ? undefined : 'Deixe vazio para venda no balcão, sem cliente.'}
        autoComplete="off"
      />
      {loading ? <ActivityIndicator color={colors.primary} style={styles.gap} /> : null}
      {failed ? <Text style={styles.muted}>Não foi possível buscar os clientes.</Text> : null}
      {!loading && term && !failed && found.length === 0 ? <Text style={styles.muted}>Nenhum cliente ativo encontrado.</Text> : null}
      {found.map((c) => (
        <Pressable
          key={c.id}
          onPress={() => onChange(c)}
          accessibilityRole="button"
          accessibilityLabel={`Escolher ${fullName(c)}`}
          style={({ hovered }: any) => [styles.option, hovered && styles.optionHover]}
        >
          <Text style={styles.name}>{fullName(c)}</Text>
          {c.phone ? <Text style={styles.muted}>{formatPhone(c.phone)}</Text> : null}
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: space.md },
  label: { fontSize: font.sm, fontWeight: '600', color: colors.ink, marginBottom: space.xs },
  chosen: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.bg,
  },
  grow: { flex: 1 },
  name: { fontSize: font.md, color: colors.ink, fontWeight: '600' },
  muted: { fontSize: font.sm, color: colors.muted },
  gap: { marginVertical: space.sm },
  option: { paddingVertical: space.sm, paddingHorizontal: space.sm, borderRadius: radius.md, minHeight: 44, justifyContent: 'center' },
  optionHover: { backgroundColor: colors.bg },
});
