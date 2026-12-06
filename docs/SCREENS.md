# Padrão de telas

Toda tela de lista do FoodiHub funciona do mesmo jeito. Siga este guia ao criar ou alterar uma tela; o
`frontend-reviewer` confere cada item da [checklist](#checklist).

## A lista padrão

- **Busca no topo.** O campo é `TextField label="Buscar"`, com um placeholder que diz o que é buscado (por exemplo
  "Nome, telefone ou e-mail"). O texto passa por `useDebounced` e é enviado à API como `?search=`.
- **Rolagem infinita de 10 em 10.** O próximo bloco carrega perto do fim da página. Abaixo da tabela fica o `ListFooter`,
  com "12 de 40 fornecedores" e o botão "Carregar mais" como reserva. Não há páginas numeradas: o `DataTable` não tem
  paginação.
- **Estados.** Mostre o carregamento (`loading` do `DataTable`), o vazio com dica e o erro em `Banner` com
  "Tentar novamente". Se a busca não acha nada, o texto diz isso: "Nenhum fornecedor encontrado para “x”".
- **Depois de uma ação na lista:**
  - criar ou importar chama `list.reset()`, que volta ao topo;
  - editar, excluir ou mudar status chama `list.refresh()`, que recarrega o que já está na tela e mantém a rolagem.
- **Nomes de outros registros vêm da API.** A resposta da lista traz o nome junto (`customer_name`, `supplier_name`).
  Montar um mapa id → nome a partir da primeira página de outro endpoint esconde nomes quando há mais de 100 registros.
- **Registro relacionado é link.** Um nome que tem cadastro próprio usa `LinkText` e abre o detalhe dele, como o
  cliente na tela de Vendas, que abre o `CustomerHistoryDialog`.

## Como montar

**CRUD simples: um `ResourceConfig`** (`components/ResourcePage.tsx`). `search: { placeholder, plural }` é
obrigatório, e o `ResourcePage` cuida do resto: busca, rolagem, rodapé e recarregar. Modelo: `app/(app)/suppliers.tsx`.
Telas que recebem uma busca de fora (um link com `?q=`) passam `initialSearch`, como em `app/(app)/customers.tsx`.

**Tela escrita à mão** (com fluxo próprio, como `sales.tsx` e `purchases.tsx`):

```tsx
const [search, setSearch] = useState('');
const term = useDebounced(search.trim());
const params = useMemo(() => ({ status: status || undefined, search: term || undefined }), [status, term]);
const list = useInfiniteList<Purchase>('/api/purchases', params, { fallbackError: 'Não foi possível carregar as compras.' });
const scroll = useScrollToLoad(list);

<ScrollView style={styles.page} contentContainerStyle={styles.content} {...scroll}>
  <TextField label="Buscar" placeholder="Fornecedor, insumo, nº da compra ou nota" value={search} onChangeText={setSearch} />
  <DataTable rows={list.rows} loading={list.loading} ... />
  <ListFooter shown={list.rows.length} total={list.total} hasMore={list.hasMore}
              loadingMore={list.loadingMore} onLoadMore={list.loadMore} noun="compras" />
</ScrollView>
```

Filtros extras, como o status das vendas, entram em `params`. Mudar `params` recomeça a lista do primeiro bloco.
`list.extra` traz os campos da resposta além de `data` e `pagination`, como o `summary` do histórico do cliente.

**Lista dentro de um diálogo** (o histórico do cliente): `useInfiniteList` mais `ListFooter`, sem `useScrollToLoad`.
O diálogo rola por conta própria, então o botão "Carregar mais" é quem carrega.

**Seletor com muitos registros** (escolher um cliente ou um produto): busque na API enquanto a pessoa digita
(`?search=&limit=8`). Use o `SearchPicker` (`components/SearchPicker.tsx`), como no seletor de produto do diálogo "Itens"; para
cliente já existe o `CustomerPicker`, usado no PDV. A grade de
produtos do PDV também busca na API e avisa quando há mais produtos do que os mostrados. `listPage(endpoint, 1, 100)` só vale para listas que
continuam pequenas, como categorias ou unidades.

## O que o backend precisa

O endpoint da lista aceita `?search=` com o helper `applySearch` (`../backend/src/utils/search.ts`): cada palavra
precisa aparecer em alguma das colunas, sem diferença de acentos ou maiúsculas, e telefone e CNPJ também batem pelos
dígitos. A ordenação termina no `id`, para a rolagem não repetir nem pular registros com a mesma data. Um teste em
`../backend/src/__integration__/lists.int.test.ts` cobre a busca nova.

## Checklist

Uma tela de lista está pronta quando:

1. Tem o campo "Buscar" no topo, com placeholder do que é buscado, e o endpoint aceita `search`.
2. Carrega com `useInfiniteList` (ou `ResourcePage`) e mostra o `ListFooter`.
3. Criar chama `reset`, e editar ou excluir chama `refresh`.
4. Nomes de registros relacionados vêm na resposta da lista, nunca de um mapa da primeira página de outro endpoint.
5. Nomes com cadastro próprio são `LinkText` e abrem o detalhe.
6. Seletores de listas que crescem buscam na API.
7. Loading, vazio (com e sem busca) e erro aparecem em português.
8. A tela funciona abaixo de 700px, onde a tabela vira cards.
