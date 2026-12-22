import React, { useMemo, useState } from 'react';
import { ResourcePage, ResourceConfig } from '@/components/ResourcePage';
import { ActiveBadge, EmptyState } from '@/components/ui/Feedback';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/Modal';
import { maskCnpj } from '@/lib/cnpj';
import { formatPhone } from '@/lib/masks';
import { Plain, Primary, Secondary } from '@/components/ui/Cell';
import { LinkText } from '@/components/ui/ListFooter';
import { router } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { api, errorMessage } from '@/lib/api';
import { formatBRL, formatDateTime, formatNumber } from '@/lib/format';
import { Store } from '@/lib/types';

/** `enter` opens the "Entrar na loja" confirmation; the store the user is in has no such link */
const makeConfig = (currentStoreId: string | null, enter: (s: Store) => void): ResourceConfig<Store> => ({
  title: 'Lojas',
  subtitle: 'Todas as lojas da plataforma. Novas lojas entram pelo cadastro público.',
  singular: 'loja',
  feminine: true,
  endpoint: '/api/admin/stores',
  search: { placeholder: 'Nome, e-mail, cidade ou CNPJ', plural: 'lojas' },
  noCreate: true,
  itemName: (s) => s.name,
  columns: () => [
    {
      key: 'name',
      title: 'Loja',
      render: (s) => (
        <>
          <Primary>{s.name}</Primary>
          <Secondary>{maskCnpj(s.document)}</Secondary>
          {s.id === currentStoreId ? null : <LinkText label="Entrar na loja" hint="Ver e alterar esta loja como administrador dela" onPress={() => enter(s)} />}
          <LinkText label="Ver histórico" hint="Acessos do administrador da plataforma a esta loja" muted onPress={() => router.push({ pathname: '/access-history', params: { store_id: s.id } } as any)} />
        </>
      ),
    },
    {
      key: 'contact',
      title: 'Contato',
      render: (s) => (
        <>
          <Plain>{s.email}</Plain>
          <Secondary>{[s.phone ? formatPhone(s.phone) : '', [s.city, s.state].filter(Boolean).join(' / ')].filter(Boolean).join(' · ')}</Secondary>
        </>
      ),
    },
    {
      key: 'revenue',
      title: 'Últimos 30 dias',
      width: 140,
      render: (s) => (
        <>
          <Plain>{formatBRL(s.stats?.revenue_30d ?? 0)}</Plain>
          <Secondary>{`${formatNumber(s.stats?.sales_30d ?? 0)} ${s.stats?.sales_30d === 1 ? 'venda' : 'vendas'}`}</Secondary>
        </>
      ),
    },
    { key: 'last_sale', title: 'Última venda', width: 140, render: (s) => <Plain>{formatDateTime(s.stats?.last_sale_at)}</Plain> },
    { key: 'users', title: 'Usuários', width: 90, render: (s) => <Plain>{formatNumber(s.stats?.users_count ?? 0)}</Plain> },
    { key: 'active', title: 'Situação', width: 100, render: (s) => <ActiveBadge active={s.active} /> },
  ],
  fields: [
    { key: 'name', label: 'Nome', required: true, maxLength: 255 },
    { key: 'email', label: 'E-mail', type: 'email', required: true },
    { key: 'phone', label: 'Telefone', mask: 'phone' },
    { key: 'document', label: 'CNPJ', required: true, mask: 'cnpj' },
    { key: 'address', label: 'Endereço' },
    { key: 'city', label: 'Cidade' },
    { key: 'state', label: 'UF', mask: 'uf' },
    { key: 'zip_code', label: 'CEP', mask: 'cep' },
  ],
});

export default function StoresScreen() {
  const { user, storeId, enterStore } = useAuth();
  const [entering, setEntering] = useState<Store | null>(null);
  const [enterLoading, setEnterLoading] = useState(false);
  const [enterError, setEnterError] = useState<string | null>(null);
  const config = useMemo(() => makeConfig(storeId, (s) => { setEnterError(null); setEntering(s); }), [storeId]);
  if (user?.is_platform_admin !== true) {
    return <EmptyState title="Acesso restrito" hint="Somente o administrador do sistema gerencia as lojas." />;
  }
  return (
    <>
      <ResourcePage
        config={config}
        canWrite
        rowActions={(store, { reload, notify, fail }) => (
          <Button
            label={store.active ? 'Desativar' : 'Ativar'}
            variant="ghost"
            small
            onPress={async () => {
              try {
                await api.patch(`/api/admin/stores/${store.id}/${store.active ? 'deactivate' : 'activate'}`);
                notify(`Loja ${store.name} ${store.active ? 'desativada' : 'ativada'}.`);
                reload();
              } catch (e) {
                fail(errorMessage(e, 'Não foi possível alterar a loja.'));
              }
            }}
          />
        )}
      />
      <ConfirmDialog
        visible={entering !== null}
        title="Entrar na loja"
        message={
          entering
            ? `Você vai ver e alterar a loja “${entering.name}” como administrador dela. A entrada e cada alteração ficam registradas. O acesso vale por 2 horas.`
            : ''
        }
        confirmLabel="Entrar"
        confirmVariant="primary"
        loading={enterLoading}
        error={enterError}
        onCancel={() => setEntering(null)}
        onConfirm={async () => {
          setEnterLoading(true);
          try {
            await enterStore(entering!.id); // the screen remounts in the dashboard on success
          } catch (e) {
            setEnterError(errorMessage(e, 'Não foi possível entrar na loja.'));
            setEnterLoading(false);
          }
        }}
      />
    </>
  );
}
