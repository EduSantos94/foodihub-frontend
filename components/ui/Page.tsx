import React from 'react';
import { ScrollView, ScrollViewProps, StyleSheet, Text, View } from 'react-native';
import { colors, font, space } from '@/lib/theme';

interface Props {
  title: string;
  subtitle?: string;
  /** Buttons on the right of the title (e.g. "+ Nova venda") */
  actions?: React.ReactNode;
  children: React.ReactNode;
  /** Props for the scrolling view, e.g. `useSearchList().scroll` for infinite lists */
  scroll?: Partial<ScrollViewProps>;
  /** Uses the whole width (PDV); other screens are capped at 1200px and centered */
  fullWidth?: boolean;
}

/** The frame of every screen: scrolling page, title, subtitle and header buttons (docs/SCREENS.md). */
export function Page({ title, subtitle, actions, children, scroll, fullWidth }: Props) {
  return (
    <ScrollView style={styles.page} contentContainerStyle={[styles.content, !fullWidth && styles.capped]} {...scroll}>
      <View style={styles.header}>
        <View style={styles.heading}>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
        {actions}
      </View>
      {children}
    </ScrollView>
  );
}

/** Space between the blocks of a page (banners, filters, cards) */
export const pageGap = space.lg;

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  content: { padding: space.xl, paddingBottom: space.xxl * 2 },
  capped: { maxWidth: 1200, width: '100%', alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, flexWrap: 'wrap', marginBottom: space.lg },
  heading: { flex: 1, minWidth: 220 },
  title: { fontSize: font.xxl, fontWeight: '800', color: colors.ink },
  subtitle: { fontSize: font.md, color: colors.muted, marginTop: space.xs },
});
