# FoodiHub frontend

Expo 58 + Expo Router app (React 19, React Native 0.88, react-native-web). It is **web/desktop first**: it is shipped
as a static SPA (`app.json` → `web.output: "single"`) served by nginx, and it also runs on mobile. It talks to the API in
the sibling repo `../backend` (see `../backend/CLAUDE.md` and `../backend/docs/FOODIHUB_CONTEXT.md` for business rules).

## Workspace

- This repo sits next to `../backend` (a separate git repo with its own `CLAUDE.md`). The parent folder is not a repo.
  A change that spans both repos needs two commits.
- `docker-compose.yml` joins the external network `foodihub_network`. Create it once with `docker network create foodihub_network`.
- Ports: web `3000` (Docker/nginx), Expo dev web `8081`, API `3333`.
- Production is described in `../backend/deploy/` (Caddy serves this app and the API from the same origin).

## Commands

```bash
npm install
npm run web                 # Expo dev server for the web (http://localhost:8081)
npm start                   # Expo dev server (all platforms)
npm run build               # expo export --platform web -> dist/
npx tsc --noEmit            # type check (no lint or test setup exists)
docker compose up -d --build   # nginx on http://localhost:3000
```

The API address is `EXPO_PUBLIC_API_URL` (default `http://localhost:3333`). It is inlined **at build time**, so the
Docker image has to be rebuilt to change it. The `VITE_FOODIHUB_API_URL` in `docker-compose.yml` is a leftover that does nothing.

## Structure

- `app/(auth)/` holds `login` and `register`. `app/(app)/` holds the authenticated screens. `(app)/_layout.tsx` shows a sidebar
  at widths ≥ `DESKTOP_BREAKPOINT` (900px) and a top bar with a burger menu below that.
- `contexts/AuthContext.tsx` stores the token and user in `AsyncStorage` (`userToken`) and logs out on any 401 (via
  `setUnauthorizedHandler`). `user.role` (`admin|manager|staff`) and `user.is_platform_admin` drive what the UI shows.
  Support access: a platform admin can "Entrar na loja" from `stores`; `enterStore(id)`/`exitStore()` swap the token and user
  (`POST /api/admin/stores/:id/enter` and `/exit`) and open the dashboard. `storeId` (read from the JWT payload) keys the
  `(app)` layout, so switching stores remounts every screen. While `user.acting_as` is set, `components/ActingAsBanner.tsx`
  shows a fixed strip with "Voltar para minha loja". `access-history` ("Histórico de acessos", platform only) lists those
  entries and changes from `GET /api/admin/audit-logs`, filtered by store (`?store_id=`, linked from each store row).
- `lib/api.ts` provides the axios instance with the bearer token, `listPage()` for paginated endpoints, and `errorMessage()`
  (shows the API's `error` field in Portuguese UI).
- `lib/types.ts` holds the API types (keep them in step with `backend/src/types/index.ts`). `lib/theme.ts` holds the colors,
  font and spacing tokens. `lib/format.ts` covers money and number parsing and formatting.
- `lib/masks.ts` holds the input masks and validation (`phone`, `cnpj` with alphanumeric support, `cpf`, `cep`, `uf`, `date`,
  `decimal`, `signedDecimal`, `integer`). They mirror the backend's `utils/brazil.ts`. Values go to the API with only digits/alphanumerics.
- `components/ui/` provides the primitives: `Page` (frame of every screen), `SearchTable` (search + table + load more),
  `Button`, `TextField`/`SelectField`/`SwitchField`, `Dialog`/`ConfirmDialog`, `DataTable` (becomes cards below 700px),
  `ListFooter`/`LinkText`, `Card`/`CardGrid`/`StatCard`/`CardRow`, `Banner`/`Messages`/badges, and `Cell` (`Primary`/`Secondary`/`Plain`).
- `lib/useInfiniteList.ts` loads a list endpoint 10 at a time (`useSearchList`, `useInfiniteList`, `useDebounced`).
- `components/ResourcePage.tsx` is a **config-driven CRUD page**. Most simple screens (`suppliers`, `supplies`,
  `categories`, `products`, `customers`, `users`, `stores`, `fixed-costs`) are just a `ResourceConfig` (columns + fields + endpoint).
  Extend it through `rowActions`, `headerActions`, `remote` select options, `lookups`, `noCreate`/`noDelete`, `summary` (a total from the
  list response, e.g. the monthly total of `fixed-costs`), and a field's `showIf` or `help` as a function of the form values.
- Hand-written screens: `pdv` (point of sale), `sales`, `purchases`, `reports` (on top, `components/ProfitReport.tsx`:
  estimated profit of a chosen period from `GET /api/reports/profit`, by month and by product, before and after the
  fixed costs of `fixed-costs`), `dashboard`, `integrations`,
  `receivables` ("Recebíveis": aiqfome weekly payouts and card machine receivables, with the payout dialog; the card
  machine delay and fee are set in `store`; a credit sale in N installments lands as N monthly entries),
  `payables` ("Contas a pagar": purchase installments by month and the overdue ones, `GET /api/payables`; a purchase
  can be split in up to 24 installments at "Nova compra", the PDV credit card in up to 12; the split rule is mirrored
  in `lib/installments.ts`, and `components/PurchaseDetailDialog.tsx` pays or reopens each installment),
  and the `IntegrationWebhooksDialog`, `ProductSizesDialog`, `ProductRecipeDialog` ("ficha técnica": cost and suggested
  price, math in `lib/pricing.ts`, and the cost of each size: recipe cost × the size's `recipe_factor`), `ProductionDialog`
  ("Registrar produção": units made go into the product stock and, with a recipe, take the supplies × size factor out
  of stock, `POST /api/products/:id/production`) and `ProductPriceTiersDialog` (wholesale tiers, `PUT /api/products/:id/price-tiers`)
  components.
- Price modes (`Product.price_mode`): `fixed`, `open` ("preço combinado": the PDV asks the price when the product is
  added, the cart line can be tapped to change it, and the item is sent with `unit_price`, the one case where the client
  sends a price) and `tiered` (wholesale: the tier is picked by the quantity of the product summed over the whole sale,
  all sizes). `unitPriceFor` in `lib/pricing.ts` mirrors the backend rule, so the cart shows the price the sale saves.
- Spreadsheet import: `lib/spreadsheet.ts` (xlsx) and `lib/csv.ts` parse files in the browser. `components/ImportDialog.tsx`
  maps columns to fields and calls the API with `dry_run: true` first, then for real.

## Conventions

- **Screens are built from shared pieces** (`Page`, `SearchTable`, `SearchPicker`, status tones, formatters): every list
  has a search field and loads 10 at a time. Read `docs/SCREENS.md` before creating or changing a screen, list, picker
  or the list endpoint behind it, and extend a piece rather than copying its code or styles into a screen.
- All user-facing text is **Brazilian Portuguese** (dates DD/MM/AAAA, R$). Identifiers and comments are in English.
- Use the `@/` path alias (e.g. `@/lib/api`). Style with `StyleSheet.create` and tokens from `lib/theme.ts`, not ad hoc colors.
- Prefer adding a `ResourceConfig` (or extending `ResourcePage`) over writing a new CRUD screen.
- Hiding a menu item or a button is UX only. The backend enforces permissions; mirror its rules (e.g. cancel sale and
  delete purchase are admin/manager only; categories are writable only by platform admins).
- Add new screens to `SECTIONS` in `components/Sidebar.tsx` and gate them with `roles: [...]` or `platformOnly: true`.

## Agent skills

`docs/agents/` holds settings that the engineering skills read; it does not contain subagents. Subagents live in `.claude/agents/`.

Subagents and workflow: `frontend-builder` implements screens, and `frontend-reviewer` reviews UX and the API contract
with `../backend` (read-only). Before opening a PR to `main`, run `/revisar-pr` on the feature branch: it runs the type
check, the build when needed, and `frontend-reviewer` on the whole branch.

### Issue tracker

Issues are tracked in this repo's GitHub Issues, using the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Uses the five default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root, created when first needed. See `docs/agents/domain.md`.
