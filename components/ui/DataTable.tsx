import React from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { EmptyState } from './Feedback';
import { colors, radius, space } from '@/lib/theme';

export interface Column<T> {
  key: string;
  title: string;
  /** Fixed width in px; columns without it share the remaining space (min 140) */
  width?: number;
  align?: 'left' | 'right';
  render: (row: T) => React.ReactNode;
}

export interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  loading?: boolean;
  emptyTitle: string;
  emptyHint?: string;
  actions?: (row: T) => React.ReactNode;
  /** Inside a Card: no border of its own on wide screens */
  flat?: boolean;
}

const ACTIONS_WIDTH = 220;
const COMPACT_BREAKPOINT = 700;

/**
 * Table (cards below 700px). It has no pages: lists load 10 at a time with `useInfiniteList` and show a
 * `ListFooter` below the table (see docs/SCREENS.md).
 */
export function DataTable<T>({ columns, rows, rowKey, loading, emptyTitle, emptyHint, actions, flat }: DataTableProps<T>) {
  const { width: screenWidth } = useWindowDimensions();
  const compact = screenWidth < COMPACT_BREAKPOINT;
  // a right-aligned column followed by a left-aligned one needs some air between them
  const cell = (c: Column<T>, i: number) => [
    c.width ? { width: c.width } : { flex: 1, minWidth: 140 },
    i > 0 && columns[i - 1].align === 'right' && c.align !== 'right' ? { paddingLeft: space.lg } : null,
  ];
  const minWidth = columns.reduce((sum, c) => sum + (c.width ?? 140), 0) + (actions ? ACTIONS_WIDTH : 0) + space.lg * 2;

  if (compact) {
    return (
      <View style={styles.cards}>
        {loading && rows.length === 0 ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : rows.length === 0 ? (
          <View style={styles.card}>
            <EmptyState title={emptyTitle} hint={emptyHint} />
          </View>
        ) : (
          rows.map((row) => (
            <View key={rowKey(row)} style={[styles.card, styles.mobileCard, loading && styles.dim]}>
              {columns.map((c, i) => (
                <View key={c.key} style={i === 0 ? styles.mobileTitle : styles.mobileField}>
                  {i > 0 ? <Text style={styles.mobileLabel}>{c.title}</Text> : null}
                  <View style={i > 0 ? styles.mobileValue : undefined}>{c.render(row)}</View>
                </View>
              ))}
              {actions ? <View style={styles.mobileActions}>{actions(row)}</View> : null}
            </View>
          ))
        )}
      </View>
    );
  }

  return (
    <View style={[styles.card, flat && styles.flat]}>
      <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ minWidth: '100%' }}>
        <View style={{ minWidth, flexGrow: 1, width: '100%' }}>
          <View style={[styles.row, styles.headRow]}>
            {columns.map((c, i) => (
              <Text key={c.key} style={[styles.headText, cell(c, i), c.align === 'right' && styles.right]}>
                {c.title}
              </Text>
            ))}
            {actions ? <View style={{ width: ACTIONS_WIDTH }} /> : null}
          </View>

          {loading && rows.length === 0 ? (
            <View style={styles.loading}>
              <ActivityIndicator color={colors.primary} />
            </View>
          ) : rows.length === 0 ? (
            <EmptyState title={emptyTitle} hint={emptyHint} />
          ) : (
            rows.map((row, i) => (
              <View key={rowKey(row)} style={[styles.row, i < rows.length - 1 && styles.rowDivider, loading && styles.dim]}>
                {columns.map((c, ci) => (
                  <View key={c.key} style={[cell(c, ci), c.align === 'right' && styles.rightCell]}>
                    {c.render(row)}
                  </View>
                ))}
                {actions ? <View style={styles.actions}>{actions(row)}</View> : null}
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  flat: { borderWidth: 0, borderRadius: 0 },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.lg, paddingVertical: space.md, gap: space.md },
  headRow: { backgroundColor: colors.bg, borderBottomWidth: 1, borderBottomColor: colors.border, paddingVertical: space.sm },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.border },
  dim: { opacity: 0.6 },
  headText: { fontSize: 12, fontWeight: '700', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.4 },
  right: { textAlign: 'right' },
  rightCell: { alignItems: 'flex-end' },
  actions: { width: ACTIONS_WIDTH, flexDirection: 'row', justifyContent: 'flex-end', gap: space.xs },
  loading: { padding: space.xxl, alignItems: 'center' },
  cards: { gap: space.md },
  mobileCard: { padding: space.lg },
  mobileTitle: { marginBottom: space.sm },
  mobileField: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4, gap: space.md },
  mobileLabel: { fontSize: 12, fontWeight: '700', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.4 },
  mobileValue: { flexShrink: 1, alignItems: 'flex-end' },
  mobileActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: space.xs, marginTop: space.sm, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: space.sm },
});
