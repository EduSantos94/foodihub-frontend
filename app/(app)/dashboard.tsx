import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { api, listPage } from '@/lib/api';
import { formatBRL } from '@/lib/format';
import { ReportOverview } from '@/lib/types';
import { CardGrid, StatCard } from '@/components/ui/Card';
import { Page } from '@/components/ui/Page';

interface Shortcut {
  key: string;
  title: string;
  hint: string;
  endpoint: string;
  href: string;
  platformOnly?: boolean;
}

const CARDS: Shortcut[] = [
  { key: 'products', title: 'Produtos', hint: 'Itens do cardápio', endpoint: '/api/products', href: '/products' },
  { key: 'categories', title: 'Categorias', hint: 'Agrupam os produtos', endpoint: '/api/categories', href: '/categories', platformOnly: true },
  { key: 'supplies', title: 'Insumos', hint: 'Ingredientes e materiais', endpoint: '/api/supplies', href: '/supplies' },
  { key: 'suppliers', title: 'Fornecedores', hint: 'De quem você compra', endpoint: '/api/suppliers', href: '/suppliers' },
  { key: 'customers', title: 'Clientes', hint: 'Quem compra de você', endpoint: '/api/customers', href: '/customers' },
];

export default function DashboardScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const [totals, setTotals] = useState<Record<string, number | null>>({});
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState<ReportOverview | null>(null);
  const platformAdmin = user?.is_platform_admin === true;
  const cards = useMemo(() => CARDS.filter((c) => !c.platformOnly || platformAdmin), [platformAdmin]);
  const canSeeReports = user?.role === 'admin' || user?.role === 'manager';

  const load = useCallback(async () => {
    setLoading(true);
    const entries = await Promise.all(
      cards.map(async (c) => {
        try {
          const res = await listPage(c.endpoint, 1, 1);
          return [c.key, res.pagination.total] as const;
        } catch {
          return [c.key, null] as const;
        }
      })
    );
    setTotals(Object.fromEntries(entries));
    setLoading(false);
  }, [cards]);

  useEffect(() => {
    load();
  }, [load]);

  // sales summary is only for admin/manager; if it fails the registry cards still work
  useEffect(() => {
    if (!canSeeReports) return;
    api
      .get('/api/reports/overview')
      .then((res) => setReport(res.data.data))
      .catch(() => undefined);
  }, [canSeeReports]);

  return (
    <Page title={`Olá${user?.first_name ? `, ${user.first_name}` : ''}`} subtitle="Comece pelos cadastros: eles alimentam vendas e estoque.">
      {report ? (
        <CardGrid>
          <StatCard
            label="Faturamento (30 dias)"
            value={formatBRL(report.summary.total_revenue)}
            hint={`${report.summary.total_sales} venda(s) · ticket médio ${formatBRL(report.summary.avg_ticket)}`}
            onPress={() => router.push('/reports' as any)}
          />
          <StatCard
            label="Estoque baixo"
            value={report.low_stock_products.filter((p) => p.amount <= 0).length + report.low_stock_supplies.filter((s) => s.amount <= 0).length}
            hint="zerados entre os mais baixos"
            onPress={() => router.push('/reports' as any)}
          />
        </CardGrid>
      ) : null}

      <CardGrid>
        {cards.map((c) => (
          <StatCard
            key={c.key}
            label={c.title}
            value={totals[c.key] ?? '—'}
            hint={c.hint}
            loading={loading && totals[c.key] === undefined}
            onPress={() => router.push(c.href as any)}
          />
        ))}
      </CardGrid>
    </Page>
  );
}
