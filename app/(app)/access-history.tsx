import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { useSearchList } from '@/lib/useInfiniteList';
import { AuditLogEntry, Store } from '@/lib/types';
import { Badge, EmptyState } from '@/components/ui/Feedback';
import { Plain, Primary, Secondary } from '@/components/ui/Cell';
import { SelectField } from '@/components/ui/Inputs';
import { Page } from '@/components/ui/Page';
import { SearchTable } from '@/components/ui/SearchTable';

/** The screen of each route segment the support access may change (`entity_type` comes from the path) */
const ENTITY_LABEL: Record<string, string> = {
  sales: 'Vendas', products: 'Produtos', customers: 'Clientes', supplies: 'Insumos', suppliers: 'Fornecedores',
  purchases: 'Compras', users: 'Usuários', stores: 'Loja', integrations: 'Integrações', categories: 'Categorias',
  'fixed-costs': 'Custos fixos', withdrawals: 'Retiradas', receivables: 'Recebíveis', images: 'Imagens',
};
const ACTION: Record<string, { label: string; tone: 'success' | 'neutral' | 'warning' | 'danger' }> = {
  LOGIN: { label: 'Entrou na loja', tone: 'success' },
  LOGOUT: { label: 'Saiu da loja', tone: 'neutral' },
  CREATE: { label: 'Criou', tone: 'warning' },
  UPDATE: { label: 'Alterou', tone: 'warning' },
  DELETE: { label: 'Excluiu', tone: 'danger' },
};

const whatLabel = (l: AuditLogEntry) =>
  l.entity_type === 'support_access' ? null : `${ACTION[l.action]?.label ?? l.action} em ${ENTITY_LABEL[l.entity_type] ?? l.entity_type}`;

export default function AccessHistoryScreen() {
  const { user } = useAuth();
  const params = useLocalSearchParams<{ store_id?: string }>();
  const [storeId, setStoreId] = useState(params.store_id ?? '');
  const [stores, setStores] = useState<Store[]>([]);
  const source = useSearchList<AuditLogEntry>('/api/admin/audit-logs', {
    filters: { store_id: storeId || undefined },
    fallbackError: 'Não foi possível carregar o histórico.',
  });
  useEffect(() => setStoreId(params.store_id ?? ''), [params.store_id]);
  useEffect(() => {
    api.get('/api/admin/stores', { params: { limit: 100 } }).then((r) => setStores(r.data.data)).catch(() => setStores([]));
  }, []);

  if (user?.is_platform_admin !== true) {
    return <EmptyState title="Acesso restrito" hint="Somente o administrador do sistema vê o histórico de acessos." />;
  }
  return (
    <Page
      title="Histórico de acessos"
      subtitle="Quando o administrador da plataforma entrou em cada loja, saiu e o que alterou lá dentro. Só a plataforma vê este histórico."
      scroll={source.scroll}
    >
      <SearchTable
        source={source}
        placeholder="Loja, pessoa ou o que foi feito"
        noun="registros"
        rowKey={(l: AuditLogEntry) => l.id}
        emptyTitle="Nenhum acesso registrado"
        emptyHint="As entradas pelo botão “Entrar na loja” aparecem aqui."
        filters={
          <View style={styles.store}>
            <SelectField
              label="Loja"
              value={storeId}
              onChange={setStoreId}
              options={[{ value: '', label: 'Todas as lojas' }, ...stores.map((s) => ({ value: s.id, label: s.name }))]}
            />
          </View>
        }
        columns={[
          { key: 'when', title: 'Quando', width: 150, render: (l: AuditLogEntry) => <Plain>{formatDateTime(l.created_at)}</Plain> },
          {
            key: 'who',
            title: 'Quem',
            render: (l: AuditLogEntry) => (
              <>
                <Primary>{l.user_name || 'Usuário removido'}</Primary>
                <Secondary>{l.user_email ?? ''}</Secondary>
              </>
            ),
          },
          { key: 'store', title: 'Loja', render: (l: AuditLogEntry) => <Plain>{l.store_name ?? 'Loja removida'}</Plain> },
          {
            key: 'what',
            title: 'O que',
            render: (l: AuditLogEntry) => (
              <>
                <View style={styles.badge}>
                  <Badge label={ACTION[l.action]?.label ?? l.action} tone={ACTION[l.action]?.tone ?? 'neutral'} />
                </View>
                {whatLabel(l) ? <Plain>{whatLabel(l)}</Plain> : null}
                <Secondary>{l.entity_type === 'support_access' ? (l.ip_address ? `IP ${l.ip_address}` : '') : (l.description ?? '')}</Secondary>
              </>
            ),
          },
        ]}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  store: { flexBasis: 240, flexGrow: 0, minWidth: 200 },
  badge: { alignSelf: 'flex-start', marginBottom: 2 },
});
