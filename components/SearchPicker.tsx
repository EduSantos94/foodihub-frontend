import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '@/lib/api';
import { colors, font, radius, space } from '@/lib/theme';
import { useDebounced } from '@/lib/useInfiniteList';
import { Button } from './ui/Button';
import { TextField } from './ui/Inputs';

const RESULTS = 6;

export interface SearchPickerProps<T extends { id: string }> {
  /** List endpoint that takes `?search=` (e.g. /api/customers) */
  endpoint: string;
  value: T | null;
  onChange: (row: T | null) => void;
  label: string;
  placeholder: string;
  /** Main text of a row and of the chosen value */
  title: (row: T) => string;
  /** Second line (phone, price and stock...) */
  subtitle?: (row: T) => string | undefined;
  /** Rows that cannot be chosen are hidden (e.g. inactive ones) */
  filter?: (row: T) => boolean;
  /** Help under the field while nothing is typed */
  help?: string;
  /** Text when the search finds nothing */
  emptyText: string;
  /** Text the search starts with (e.g. the name that came in a file) */
  initialSearch?: string;
}

/**
 * Picks one record by searching the API as the user types, so any record can be found however long the list is
 * (the picker of docs/SCREENS.md). `value` null means nothing chosen.
 */
export function SearchPicker<T extends { id: string }>({
  endpoint, value, onChange, label, placeholder, title, subtitle, filter, help, emptyText, initialSearch = '',
}: SearchPickerProps<T>) {
  const [search, setSearch] = useState(initialSearch);
  useEffect(() => setSearch(initialSearch), [initialSearch]);
  const term = useDebounced(search.trim(), 300);
  const [found, setFound] = useState<T[]>([]);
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
      .get(endpoint, { params: { page: 1, limit: RESULTS * 2, search: term } })
      .then((r) => {
        if (cancelled) return;
        const rows = (r.data.data ?? []) as T[];
        setFound((filter ? rows.filter(filter) : rows).slice(0, RESULTS));
      })
      .catch(() => !cancelled && setFailed(true))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // filter is a render-time function; the search depends only on the endpoint and the text
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endpoint, term, value]);

  if (value) {
    const sub = subtitle?.(value);
    return (
      <View style={styles.wrap}>
        <Text style={styles.label}>{label}</Text>
        <View style={styles.chosen}>
          <View style={styles.grow}>
            <Text style={styles.name}>{title(value)}</Text>
            {sub ? <Text style={styles.muted}>{sub}</Text> : null}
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
      <TextField label={label} value={search} onChangeText={setSearch} placeholder={placeholder} help={term ? undefined : help} autoComplete="off" />
      {loading ? <ActivityIndicator color={colors.primary} style={styles.gap} /> : null}
      {failed ? <Text style={styles.muted}>Não foi possível buscar. Tente de novo.</Text> : null}
      {!loading && term && !failed && found.length === 0 ? <Text style={styles.muted}>{emptyText}</Text> : null}
      {found.map((row) => {
        const sub = subtitle?.(row);
        return (
          <Pressable
            key={row.id}
            onPress={() => onChange(row)}
            accessibilityRole="button"
            accessibilityLabel={`Escolher ${title(row)}`}
            style={({ hovered }: any) => [styles.option, hovered && styles.optionHover]}
          >
            <Text style={styles.name}>{title(row)}</Text>
            {sub ? <Text style={styles.muted}>{sub}</Text> : null}
          </Pressable>
        );
      })}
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
