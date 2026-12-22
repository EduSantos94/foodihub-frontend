import React, { useMemo, useState } from 'react';
import { ResourcePage, ResourceConfig } from '@/components/ResourcePage';
import { ProductPriceTiersDialog } from '@/components/ProductPriceTiersDialog';
import { ProductRecipeDialog } from '@/components/ProductRecipeDialog';
import { ProductSizesDialog } from '@/components/ProductSizesDialog';
import { ProductionDialog } from '@/components/ProductionDialog';
import { Button } from '@/components/ui/Button';
import { ActiveBadge, Badge } from '@/components/ui/Feedback';
import { Plain, Primary, Secondary } from '@/components/ui/Cell';
import { LinkText } from '@/components/ui/ListFooter';
import { formatBRL } from '@/lib/format';
import { formatPercent, marginPercent, priceModeSummary } from '@/lib/pricing';
import { PRICE_MODE_LABEL, PriceMode, Product } from '@/lib/types';

/** Under the price: the recipe cost and margin, a link that opens the recipe ("ficha técnica") */
const costLabel = (p: Product) =>
  !p.has_recipe ? 'ficha técnica' : p.cost === null ? 'ficha incompleta' : `custo ${formatBRL(p.cost)} · ${formatPercent(marginPercent(Number(p.price), p.cost))}`;

const PRICE_HELP: Partial<Record<PriceMode, string>> = { open: 'Sugestão: o preço é combinado na hora da venda', tiered: 'Preço de 1 unidade' };

/** A dialog opened from a column: the recipe ("ficha técnica"), the wholesale tiers or the production */
type ProductDialog = 'recipe' | 'tiers' | 'production';

/** `open` shows one of the product's dialogs; `reload` refreshes the list after it is saved */
const makeConfig = (open: (dialog: ProductDialog, p: Product, reload: () => void) => void): ResourceConfig<Product> => ({
  title: 'Produtos',
  subtitle: 'O que você vende. Cada venda desconta a quantidade em estoque; “Registrar produção” soma o que você fez e baixa os insumos da ficha técnica.',
  singular: 'produto',
  endpoint: '/api/products',
  search: { placeholder: 'Nome ou descrição', plural: 'produtos' },
  itemName: (p) => p.name,
  lookups: { category_id: { endpoint: '/api/categories', label: (c) => c.name } },
  columns: (lookups, ctx) => [
    {
      key: 'name',
      title: 'Produto',
      render: (p) => (
        <>
          <Primary>{p.name}</Primary>
          <Secondary>{p.description}</Secondary>
        </>
      ),
    },
    { key: 'category', title: 'Categoria', width: 160, render: (p) => <Plain>{p.category_id ? lookups.category_id?.get(p.category_id) : ''}</Plain> },
    {
      key: 'price',
      title: 'Preço e custo',
      width: 190,
      render: (p) => {
        const mode = priceModeSummary(p);
        return (
          <>
            {p.price_mode === 'open' && Number(p.price) === 0 ? null : <Plain>{formatBRL(p.price)}</Plain>}
            {p.price_mode === 'tiered' ? (
              <LinkText label={mode!} hint="Abre o preço por quantidade do produto" onPress={() => open('tiers', p, ctx.reload)} />
            ) : mode ? (
              <Secondary>{mode}</Secondary>
            ) : null}
            <LinkText label={costLabel(p)} hint="Abre a ficha técnica do produto" muted={!p.has_recipe} onPress={() => open('recipe', p, ctx.reload)} />
          </>
        );
      },
    },
    {
      key: 'amount',
      title: 'Estoque',
      width: 150,
      align: 'right',
      render: (p) => (
        <>
          {Number(p.amount) > 0 ? <Plain>{`${p.amount} un`}</Plain> : <Badge label="Sem estoque" tone="danger" />}
          <LinkText label="Registrar produção" hint="Soma no estoque e baixa os insumos da ficha técnica" onPress={() => open('production', p, ctx.reload)} />
        </>
      ),
    },
    { key: 'active', title: 'Situação', width: 100, render: (p) => <ActiveBadge active={p.active} /> },
  ],
  fields: [
    { key: 'name', label: 'Nome', required: true, maxLength: 255 },
    { key: 'description', label: 'Descrição', type: 'textarea' },
    {
      key: 'price_mode',
      label: 'Tipo de preço',
      type: 'select',
      defaultValue: 'fixed',
      options: Object.entries(PRICE_MODE_LABEL).map(([value, label]) => ({ value, label })),
      help: (v) => (v.price_mode === 'tiered' ? 'Depois de salvar, clique em “Atacado” na lista para definir as faixas.' : undefined),
    },
    { key: 'price', label: 'Preço (R$)', type: 'decimal', required: true, placeholder: '0,00', help: (v) => PRICE_HELP[v.price_mode as PriceMode] },
    { key: 'amount', label: 'Quantidade em estoque', type: 'integer', defaultValue: '0', help: 'Cada venda desconta daqui. Com 0, o produto não pode ser vendido.' },
    { key: 'category_id', label: 'Categoria', type: 'select', remote: { endpoint: '/api/categories', label: (c) => c.name, emptyLabel: 'Sem categoria', filter: (c) => c.active } },
    { key: 'active', label: 'Ativo', type: 'switch', editOnly: true },
  ],
});

export default function ProductsScreen() {
  const [sizesFor, setSizesFor] = useState<Product | null>(null);
  const [dialog, setDialog] = useState<{ kind: ProductDialog; product: Product; reload: () => void } | null>(null);
  const config = useMemo(() => makeConfig((kind, product, reload) => setDialog({ kind, product, reload })), []);
  const dialogProduct = (kind: ProductDialog) => (dialog?.kind === kind ? dialog.product : null);
  return (
    <>
      <ResourcePage
        config={config}
        canWrite
        rowActions={(p) => <Button label="Tamanhos" variant="ghost" small onPress={() => setSizesFor(p)} />}
      />
      <ProductSizesDialog product={sizesFor} onClose={() => setSizesFor(null)} />
      <ProductRecipeDialog product={dialogProduct('recipe')} onClose={() => setDialog(null)} onSaved={() => dialog?.reload()} />
      <ProductionDialog product={dialogProduct('production')} onClose={() => setDialog(null)} onDone={() => dialog?.reload()} />
      <ProductPriceTiersDialog product={dialogProduct('tiers')} onClose={() => setDialog(null)} onSaved={() => dialog?.reload()} />
    </>
  );
}
