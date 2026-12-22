import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/Button';
import { errorMessage } from '@/lib/api';
import { colors, font, space } from '@/lib/theme';

/** Fixed strip shown while a platform admin is inside another store (support access) */
export function ActingAsBanner() {
  const { user, exitStore } = useAuth();
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!user?.acting_as) return null;

  const leave = async () => {
    setLeaving(true);
    setError(null);
    try {
      await exitStore();
    } catch (e) {
      setError(errorMessage(e, 'Não foi possível voltar para a sua loja.'));
      setLeaving(false);
    }
  };

  return (
    <View accessibilityRole="alert" style={styles.banner}>
      <View style={styles.texts}>
        <Text style={styles.text}>
          Você está na <Text style={styles.strong}>{user.acting_as.store_name}</Text> como administrador da plataforma. As
          alterações ficam registradas.
        </Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>
      <Button label="Voltar para minha loja" variant="secondary" small loading={leaving} onPress={leave} />
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    backgroundColor: colors.warningSoft,
    borderBottomWidth: 1,
    borderBottomColor: colors.warning,
  },
  texts: { flex: 1, minWidth: 220 },
  text: { fontSize: font.sm, color: colors.warning },
  strong: { fontWeight: '700' },
  error: { fontSize: font.sm, color: colors.danger, marginTop: 2 },
});
