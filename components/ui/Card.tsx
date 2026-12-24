import React, { createContext, useContext } from 'react';
import { ActivityIndicator, Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { colors, font, radius, space } from '@/lib/theme';

/** Widest a form card gets (store, profile) */
export const FORM_WIDTH = 560;

// Inside a CardGrid a card fills its cell, the grid owns the spacing, and a compact grid makes its stats compact
const GridContext = createContext<{ compact: boolean } | null>(null);

interface CardProps {
  title?: string;
  /** Short help text below the title */
  hint?: string;
  children: React.ReactNode;
  /** Makes the whole card a link, with a hover border */
  onPress?: () => void;
  /** A form card: capped at FORM_WIDTH */
  narrow?: boolean;
  /** Layout only (e.g. the PDV checkout width) */
  style?: StyleProp<ViewStyle>;
}

/** White box with a border and an optional title: the block of every screen without a table (docs/SCREENS.md). */
export function Card({ title, hint, children, onPress, narrow, style }: CardProps) {
  const grid = useContext(GridContext);
  const base = [styles.card, grid ? styles.fill : styles.alone, narrow && styles.narrow, style];
  const body = (
    <>
      {title ? <Text style={styles.title}>{title}</Text> : null}
      {hint ? <Text style={[styles.hint, styles.cardHint]}>{hint}</Text> : null}
      {children}
    </>
  );
  if (!onPress) return <View style={base}>{body}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="link" style={({ hovered }: any) => [base, hovered && styles.hover]}>
      {body}
    </Pressable>
  );
}

interface GridProps {
  children: React.ReactNode;
  /** Narrowest a cell gets before the row wraps */
  min?: number;
  /** Cells capped at FORM_WIDTH (form cards side by side) */
  narrow?: boolean;
  /** Smaller gap and smaller stats, for dialogs */
  compact?: boolean;
}

/** Cards side by side with equal heights; wraps onto new rows when the screen is narrow. */
export function CardGrid({ children, min = 220, narrow, compact }: GridProps) {
  return (
    <GridContext.Provider value={compact ? COMPACT : NORMAL}>
      <View style={[styles.grid, compact && styles.gridCompact]}>
        {React.Children.toArray(children)
          .filter(Boolean)
          .map((child, i) => (
            <View key={(child as React.ReactElement).key ?? i} style={[styles.cell, { flexBasis: min }, narrow && styles.narrow]}>
              {child}
            </View>
          ))}
      </View>
    </GridContext.Provider>
  );
}

const COMPACT = { compact: true };
const NORMAL = { compact: false };

type Tone = 'default' | 'success' | 'warning' | 'danger' | 'muted';
const TONE_COLOR: Record<Tone, string> = {
  default: colors.ink,
  success: colors.success,
  warning: colors.warning,
  danger: colors.danger,
  muted: colors.muted,
};

interface StatProps {
  label: string;
  value: React.ReactNode;
  hint?: string;
  tone?: Tone;
  /** Shows a spinner in place of the value */
  loading?: boolean;
  onPress?: () => void;
  /** Highlighted border: the chosen one of a row of stats (e.g. the month of "Contas a pagar") */
  selected?: boolean;
}

/** One number with its label (and a hint below): dashboard, reports and dialog summaries. Put them in a CardGrid. */
export function StatCard({ label, value, hint, tone = 'default', loading, onPress, selected }: StatProps) {
  const compact = useContext(GridContext)?.compact ?? false;
  return (
    <Card onPress={onPress} style={[compact && styles.compact, selected && styles.selected]}>
      <Text style={[styles.label, compact && styles.labelCompact]}>{label}</Text>
      {loading ? (
        <ActivityIndicator color={colors.primary} style={styles.spinner} />
      ) : (
        <Text style={[styles.value, compact && styles.valueCompact, { color: TONE_COLOR[tone] }]}>{value}</Text>
      )}
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </Card>
  );
}

interface RowProps {
  title: string;
  /** Smaller text below the title */
  hint?: string;
  /** Right side: text, or a node such as a Badge */
  value?: React.ReactNode;
  tone?: Tone;
  /** Shown next to the title (e.g. a Badge) */
  badge?: React.ReactNode;
  /** Below the value: text (e.g. a margin), or a node such as a Badge */
  valueHint?: React.ReactNode;
  /** A group heading (e.g. a date) above the rows that follow */
  heading?: boolean;
}

/** One line of a list inside a Card: name, hint and a value on the right (reports, receivables). */
export function CardRow({ title, hint, value, tone = 'default', badge, valueHint, heading }: RowProps) {
  const right = typeof value === 'string' ? <Text style={[styles.rowValue, { color: TONE_COLOR[tone] }]}>{value}</Text> : value;
  return (
    <View style={[styles.row, heading && styles.rowHeading]}>
      <View style={styles.rowMain}>
        <View style={styles.rowTitleLine}>
          <Text style={[styles.rowTitle, heading && styles.rowTitleHeading]} numberOfLines={2}>
            {title}
          </Text>
          {badge}
        </View>
        {hint ? <Text style={styles.hint} numberOfLines={2}>{hint}</Text> : null}
      </View>
      {valueHint ? (
        <View style={styles.rowEnd}>
          {right}
          {typeof valueHint === 'string' ? <Text style={styles.hint}>{valueHint}</Text> : valueHint}
        </View>
      ) : (
        right
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: space.lg },
  alone: { marginBottom: space.lg },
  fill: { flexGrow: 1 },
  narrow: { maxWidth: FORM_WIDTH },
  hover: { borderColor: colors.primary },
  selected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  title: { fontSize: font.lg, fontWeight: '700', color: colors.ink, marginBottom: space.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg, marginBottom: space.lg },
  gridCompact: { gap: space.sm },
  cell: { flexGrow: 1 },
  compact: { padding: space.md },
  label: { fontSize: font.md, fontWeight: '600', color: colors.muted },
  labelCompact: { fontSize: font.sm },
  value: { fontSize: 28, fontWeight: '800', marginVertical: 2 },
  valueCompact: { fontSize: font.xl },
  hint: { fontSize: font.sm, color: colors.muted },
  cardHint: { marginTop: -space.sm, marginBottom: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm, borderTopWidth: 1, borderTopColor: colors.border },
  rowHeading: { backgroundColor: colors.bg, paddingHorizontal: space.sm, marginTop: space.sm, borderTopWidth: 0, borderRadius: radius.md },
  rowMain: { flex: 1 },
  rowTitleLine: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  rowTitle: { fontSize: font.md, fontWeight: '600', color: colors.ink, flexShrink: 1 },
  rowTitleHeading: { fontWeight: '700' },
  rowEnd: { alignItems: 'flex-end', gap: 2 },
  rowValue: { fontSize: font.md, fontWeight: '700' },
  spinner: { alignSelf: 'flex-start', marginVertical: space.sm },
});
