import React from 'react';
import { ResourcePage, ResourceConfig } from '@/components/ResourcePage';
import { CardGrid, StatCard } from '@/components/ui/Card';
import { ActiveBadge, EmptyState } from '@/components/ui/Feedback';
import { Plain, Primary } from '@/components/ui/Cell';
import { useAuth } from '@/contexts/AuthContext';
import { formatBRL } from '@/lib/format';
import { FixedCost } from '@/lib/types';

/** Monthly fixed costs (gas, rent, labor): the profit report takes the share of the days of its period. */
const config: ResourceConfig<FixedCost> = {
  title: 'Custos fixos',
  subtitle: 'Gás, aluguel, mão de obra e outros gastos de todo mês. O relatório de lucro desconta a parte dos dias do período.',
  singular: 'custo fixo',
  endpoint: '/api/fixed-costs',
  search: { placeholder: 'Nome do custo', plural: 'custos fixos' },
  itemName: (c) => c.name,
  emptyHint: 'Use “Novo custo fixo” para cadastrar o gás, o aluguel ou a mão de obra.',
  columns: () => [
    { key: 'name', title: 'Custo', render: (c) => <Primary>{c.name}</Primary> },
    { key: 'monthly_amount', title: 'Valor por mês', width: 160, align: 'right', render: (c) => <Plain>{formatBRL(c.monthly_amount)}</Plain> },
    { key: 'active', title: 'Situação', width: 100, render: (c) => <ActiveBadge active={c.active} /> },
  ],
  fields: [
    { key: 'name', label: 'Nome', required: true, maxLength: 100, placeholder: 'Ex.: Gás, Aluguel, Mão de obra' },
    { key: 'monthly_amount', label: 'Valor por mês (R$)', type: 'decimal', required: true, placeholder: '0,00' },
    { key: 'active', label: 'Ativo', type: 'switch', editOnly: true, help: 'Inativo não entra no relatório de lucro.' },
  ],
};

export default function FixedCostsScreen() {
  const { user } = useAuth();
  if (user?.role !== 'admin' && user?.role !== 'manager') {
    return <EmptyState title="Acesso restrito" hint="Somente administradores e gerentes veem os custos fixos." />;
  }
  return (
    <ResourcePage
      config={config}
      canWrite
      summary={(extra) => (
        <CardGrid min={200}>
          <StatCard label="Total por mês (ativos)" loading={!extra.summary} value={formatBRL(extra.summary?.monthly_total)} hint="Entra no relatório de lucro, proporcional aos dias do período." />
        </CardGrid>
      )}
    />
  );
}
