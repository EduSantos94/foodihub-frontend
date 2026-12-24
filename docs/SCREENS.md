# Padrão de telas

Toda tela do FoodiHub é montada com as mesmas peças. Siga este guia ao criar ou alterar uma tela; o
`frontend-reviewer` confere cada item da [checklist](#checklist). Se uma peça não atende, estenda a peça (uma prop
nova e opcional) em vez de copiar código ou estilo para a tela.

## As peças

| Peça | Onde | Para quê |
|---|---|---|
| `Page` | `components/ui/Page.tsx` | A moldura de toda tela: rolagem, título, subtítulo e botões do cabeçalho. `fullWidth` só no PDV. |
| `useSearchList` | `lib/useInfiniteList.ts` | Busca (enviada como `?search=`), filtros extras e carregamento de 10 em 10 ao rolar. |
| `SearchTable` | `components/ui/SearchTable.tsx` | A lista inteira: campo "Buscar", filtros, erro com "Tentar novamente", tabela, vazio e o rodapé "12 de 40". |
| `ResourcePage` | `components/ResourcePage.tsx` | CRUD por configuração, já montado com `Page` + `SearchTable`. |
| `Card` / `CardGrid` / `StatCard` / `CardRow` | `components/ui/Card.tsx` | O bloco branco com título (e `hint` de ajuda), cards lado a lado com a mesma altura, um número com rótulo (início, relatórios, resumos) e uma linha de lista dentro do card (nome, detalhe e valor; `heading` agrupa por data). `narrow` para formulários, `CardGrid compact` em diálogos. Uma `DataTable` dentro de um `Card` usa `flat`. |
| `Messages` | `components/ui/Feedback.tsx` | Os avisos de sucesso, erro e informação acima do conteúdo. |
| `SearchPicker` / `CustomerPicker` | `components/` | Escolher um registro buscando na API enquanto a pessoa digita. |
| `LinkText` | `components/ui/ListFooter.tsx` | Nome que abre o cadastro de outro registro. |
| `*_TONE`, `*_LABEL` | `lib/types.ts` | Texto e cor de cada status (`<Badge label={STATUS_LABEL[s]} tone={STATUS_TONE[s]} />`). |
| `formatBRL`, `formatDate`, `formatDateTime`, `recordLabel` | `lib/format.ts` | Dinheiro, data, data e hora, e o nome de uma venda ou compra ("V-12" ou "#3fa2…"). |

Cores, fontes e espaços vêm de `lib/theme.ts`. O `StyleSheet` de uma tela guarda só o que é dela (as barras de um
gráfico, o carrinho do PDV); moldura, cabeçalho, busca, cards e avisos já estão nas peças.

## Como montar

**CRUD simples: um `ResourceConfig`.** `search: { placeholder, plural }` é obrigatório, e o `ResourcePage` cuida do
resto. Modelo: `app/(app)/suppliers.tsx`. Uma busca vinda de fora (link com `?q=`) entra por `initialSearch`, como em
`app/(app)/customers.tsx`.

Um link numa célula que abre um diálogo (o nome do cliente, o custo do produto) usa `makeConfig(abrir)` com `useMemo`
na tela; as colunas recebem `(lookups, ctx)`, e `ctx.reload` recarrega a lista depois que o diálogo salva. Modelo:
`app/(app)/products.tsx`, onde a coluna "Preço e custo" abre a ficha técnica (`ProductRecipeDialog`) e, nos produtos
com preço por quantidade, as faixas de atacado (`ProductPriceTiersDialog`). Uma ajuda que muda com o formulário (a do
preço muda com o "Tipo de preço") é um `help` em forma de função.

**PDV e preço do produto.** O preço de cada linha do carrinho sai de `unitPriceFor` (`lib/pricing.ts`), a mesma regra
do backend: no preço combinado o PDV pede o valor num diálogo ao adicionar, a linha pode ser tocada para mudar e o item
vai com `unit_price`; no atacado a faixa vale pela soma do produto na venda (todos os tamanhos) e a linha mostra
"atacado: R$ 9,00 cada".

**Tela escrita à mão** (com fluxo próprio). Modelo: `app/(app)/purchases.tsx`.

```tsx
const source = useSearchList<Sale>('/api/sales', { filters: { status: status || undefined }, fallbackError: 'Não foi possível carregar as vendas.' });

<Page title="Vendas" subtitle="Acompanhe pedidos, pagamentos e entregas." scroll={source.scroll} actions={<Button label="+ Nova venda" … />}>
  <SearchTable
    source={source}
    placeholder="Cliente, nº da venda ou do pedido aiqfome"
    noun="vendas"
    filters={<SelectField label="Status" … />}
    messages={<Messages success={notice} error={error} />}
    columns={…}
    rowKey={(s) => s.id}
    emptyTitle="Nenhuma venda registrada"
    emptyHint="Use “Nova venda” para registrar a primeira."
    actions={(s) => …}
  />
</Page>
```

- Mudar um filtro ou a busca recomeça a lista do topo.
- Depois de criar ou importar, chame `source.list.reset()`, que volta ao topo. Depois de editar, excluir ou mudar
  status, chame `source.list.refresh()`, que recarrega o que está na tela e mantém a rolagem.
- `source.list.extra` traz os campos da resposta além de `data` e `pagination`, como o `summary` do histórico do cliente.
  No `ResourcePage`, a prop `summary={(extra) => …}` mostra esses campos acima da lista (o total por mês em
  `app/(app)/fixed-costs.tsx`).

**Tela sem lista** (perfil, loja, relatórios): a `Page` com `Card`s, `CardGrid` para pôr cards lado a lado e `StatCard`
para números; `Messages` para os avisos. Um formulário fica num `Card narrow`. Modelo: o lucro dos relatórios (`components/ProfitReport.tsx`), com o seletor de período (`monthStartISO`, `addDaysISO` e `parseDateBR` de `lib/format.ts`) e `CardRow` com `valueHint` (a margem, ou um `Badge`, abaixo do valor).

**Lista dentro de um diálogo** (o histórico do cliente): `useInfiniteList` mais `ListFooter`. O diálogo rola por
conta própria, então o botão "Carregar mais" é quem carrega.

**Escolher um registro** (cliente, produto, fornecedor): `SearchPicker`, ou o `CustomerPicker` para cliente. Ele busca
na API, então qualquer registro aparece, por maior que seja a lista. `listPage(endpoint, 1, 100)` só vale para listas
que continuam pequenas, como categorias.

**Lojas e o acesso de suporte** (`app/(app)/stores.tsx`, só admin da plataforma): a lista traz `stats` de cada loja
(faturamento e vendas dos últimos 30 dias, última venda, usuários). A ação "Entrar na loja" pede confirmação
(`ConfirmDialog` com `confirmVariant="primary"`) e chama `enterStore(id)` do `AuthContext`, que troca o token e o usuário,
vai para o painel e remonta a área `(app)` (o layout tem `key` pelo `storeId` do token), então nenhuma tela guarda dados
da loja anterior. Enquanto `user.acting_as` existir, `components/ActingAsBanner.tsx` fica no topo, no desktop e no
celular, com "Voltar para minha loja" (`exitStore()`). A ação some na linha da loja em que se está.

**Histórico de acessos** (`app/(app)/access-history.tsx`, só admin da plataforma): `SearchTable` sobre `GET /api/admin/audit-logs`, com filtro de loja (`SelectField`, aceita `?store_id=` vindo do link “Ver histórico” da tela Lojas) e busca. Colunas Quando, Quem, Loja e O que (selo da ação, tela alterada e “método + caminho”).

**Parcelas e contas a pagar.** A regra das parcelas (centavos que sobram na 1ª, vencimento mês a mês mantendo o dia,
31/01 → 28/02) está em `lib/installments.ts`, espelho do `services/installments.ts` do backend; a prévia da "Nova
compra" ("12x de R$ 100,00 · 1ª em …, última em …") e as "Parcelas" do PDV no crédito (1x a 12x) usam ela. Os
detalhes de uma compra são o `components/PurchaseDetailDialog.tsx` (itens e parcelas com "Marcar como paga" /
"Desfazer"), aberto em Compras e em `app/(app)/payables.tsx` ("Contas a pagar", admin/gerente): cartão de atrasadas,
os 12 meses em `StatCard` (`selected` marca o mês escolhido) e a `DataTable` das parcelas do mês, de `GET /api/payables`.

## O que o backend precisa

O endpoint da lista aceita `?search=` com o helper `applySearch` (`../backend/src/utils/search.ts`): cada palavra
precisa aparecer em alguma das colunas, sem diferença de acentos ou maiúsculas, e telefone e CNPJ também batem pelos
dígitos. A ordenação termina no `id`, para a rolagem não repetir nem pular registros com a mesma data. A lista traz o
nome dos registros relacionados (`customer_name`, `supplier_name`). Um teste em
`../backend/src/__integration__/lists.int.test.ts` cobre a busca nova.

## Checklist

Uma tela está pronta quando:

1. Usa a `Page`, e uma lista usa `SearchTable` (ou `ResourcePage`) com placeholder do que é buscado; o endpoint aceita `search`.
2. Criar chama `reset`, e editar ou excluir chama `refresh`.
3. Nomes de registros relacionados vêm na resposta da lista, nunca de um mapa da primeira página de outro endpoint.
4. Nomes com cadastro próprio são `LinkText` e abrem o detalhe.
5. Escolher um registro de uma lista que cresce usa `SearchPicker`.
6. Status usam os `*_LABEL` e `*_TONE` de `lib/types.ts`, e datas e valores usam `lib/format.ts`.
7. O `StyleSheet` da tela não repete moldura, cabeçalho, busca, cards ou avisos, e usa os tokens de `lib/theme.ts`.
8. Loading, vazio e erro aparecem em português, e a tela funciona abaixo de 700px, onde a tabela vira cards.
