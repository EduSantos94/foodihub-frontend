import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, font, space } from '@/lib/theme';
import { Button } from './Button';

/** Below an infinite list: how many are shown, a spinner while the next page loads, and a manual fallback. */
export function ListFooter({
  shown,
  total,
  hasMore,
  loadingMore,
  onLoadMore,
  noun = 'registros',
}: {
  shown: number;
  total: number;
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
  noun?: string;
}) {
  if (total === 0) return null;
  return (
    <View style={styles.footer}>
      <Text style={styles.text}>{`${shown} de ${total} ${noun}`}</Text>
      {loadingMore ? (
        <ActivityIndicator color={colors.primary} />
      ) : hasMore ? (
        <Button label="Carregar mais" variant="secondary" small onPress={onLoadMore} />
      ) : null}
    </View>
  );
}

/** Text that looks and acts like a link (e.g. a customer's name that opens their history). */
export function LinkText({ label, onPress, hint }: { label: string; onPress: () => void; hint?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityHint={hint} hitSlop={4} style={styles.linkBox}>
      {({ hovered }: any) => <Text style={[styles.link, hovered && styles.linkHover]}>{label}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.md, paddingVertical: space.lg, flexWrap: 'wrap' },
  text: { fontSize: font.sm, color: colors.muted },
  linkBox: { alignSelf: 'flex-start' },
  link: { fontSize: font.md, color: colors.primary, fontWeight: '600' },
  linkHover: { textDecorationLine: 'underline' },
});
