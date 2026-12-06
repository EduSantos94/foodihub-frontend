import React from 'react';
import { ResourcePage, ResourceConfig } from '@/components/ResourcePage';
import { EmptyState } from '@/components/ui/Feedback';
import { Plain, Primary, Secondary } from '@/components/ui/Cell';
import { useAuth } from '@/contexts/AuthContext';
import { formatBRL, formatDate } from '@/lib/format';
import { Withdrawal } from '@/lib/types';

/** Owner withdrawals (pró-labore): money the owners take out of the store, kept apart from purchases. */
const config: ResourceConfig<Withdrawal> = {
  title: 'Retiradas (pró-labore)',
  subtitle:
    'Dinheiro que os sócios tiram da loja: distribuição de lucro e despesas pessoais pagas pelo caixa. Fica separado das compras, para o custo dos produtos continuar certo.',
  singular: 'retirada',
  feminine: true,
  endpoint: '/api/withdrawals',
  search: { placeholder: 'Descrição, categoria ou observação', plural: 'retiradas' },
  itemName: (w) => `${w.description} de ${formatDate(w.withdrawn_on)}`,
  emptyHint: 'Use “Nova retirada” para registrar a primeira.',
  columns: () => [
    { key: 'date', title: 'Data', width: 120, render: (w) => <Plain>{formatDate(w.withdrawn_on)}</Plain> },
    {
      key: 'description',
      title: 'Descrição',
      render: (w) => (
        <>
          <Primary>{w.description}</Primary>
          <Secondary>{w.category ?? ''}</Secondary>
        </>
      ),
    },
    { key: 'amount', title: 'Valor', width: 140, align: 'right', render: (w) => <Plain>{formatBRL(w.amount)}</Plain> },
  ],
  fields: [
    { key: 'withdrawn_on', label: 'Data', required: true, mask: 'date', read: (w: Withdrawal) => formatDate(w.withdrawn_on) },
    { key: 'description', label: 'Descrição', required: true, maxLength: 255, placeholder: 'Ex.: Distribuição de lucro' },
    { key: 'category', label: 'Categoria', maxLength: 100, placeholder: 'Ex.: Empresa, Pessoal' },
    { key: 'amount', label: 'Valor (R$)', type: 'decimal', required: true },
    { key: 'notes', label: 'Observações', type: 'textarea' },
  ],
};

export default function WithdrawalsScreen() {
  const { user } = useAuth();
  if (user?.role !== 'admin' && user?.role !== 'manager') {
    return <EmptyState title="Acesso restrito" hint="Somente administradores e gerentes veem as retiradas." />;
  }
  return <ResourcePage config={config} canWrite />;
}
