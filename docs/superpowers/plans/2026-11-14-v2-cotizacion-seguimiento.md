# Bigkid v2 (catálogo, cotización, visita técnica, seguimiento) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the MVP's fixed-price/accept flow with provider catalogs, in-app quotes, optional paid technical visits, a tracking timeline, saved client addresses and a redesigned black-tab UI.

**Architecture:** New migration(s) after `20261114000009` wipe test request data, replace `provider_services` with `provider_offerings`, add `client_addresses` and `quotes`, rebuild the `request_status` enum and replace the request RPCs; every state change stays in `security definer` RPCs. The app gets `Tabs` layouts per role, a pure `timelineSteps` helper, and screens rebuilt on the existing house components.

**Tech Stack:** Expo SDK 58 + expo-router (`src/app/`), `@expo/vector-icons` (ships with Expo), `react-native` `Animated`, Supabase (Postgres, pgTAP via `npx supabase test db`, Deno Edge Function `notify`), jest-expo.

**Spec:** `docs/superpowers/specs/2026-11-14-v2-cotizacion-seguimiento-design.md`

## Global Constraints

- Commit messages must NOT contain any `Co-Authored-By` / Claude attribution trailer. Never push (the owner pushes).
- Never edit applied migrations `20261114000001`…`20261114000009`; add new files `20261114000010_*.sql` onward.
- Test data may be deleted (requests, quotes, offerings/services, reviews); keep auth users, profiles, providers, categories, districts, settings.
- All RPCs: `security definer`, `set search_path = public`, first statement raises `'acceso_denegado'` if `auth.uid() is null`, `revoke execute ... from public, anon`, `grant execute ... to authenticated`. Tables: RLS on, explicit column grants, no `select *` from the app on `providers`/`service_requests`.
- Request statuses exactly: `pendiente, visita_propuesta, visita_agendada, visita_en_camino, visita_realizada, cotizada, confirmada, en_camino, en_curso, completada, rechazada, cancelada, expirada`.
- Max 2 quotes per request (direct + post-visit combined). Prices: `> 0` and `<= 100000`; `visit_fee`: `> 0` and `<= 1000`.
- `final_price` is set only by the DB: `quoted_price` on work completion (`outcome='trabajo'`), `visit_fee` on visit-only close (`outcome='solo_visita'`). Commission rate stamped from `settings` at completion; commission month = `date_trunc('month', completed_at at time zone 'America/Lima')`.
- Contact (client phone + address, provider `whatsapp` else phone) revealed only in `visita_agendada, visita_en_camino, visita_realizada, cotizada (after visit), confirmada, en_camino, en_curso, completada` — i.e. once the client has accepted a visit or a quote.
- Expiry 48 h: `pendiente` from `status_changed_at`; `cotizada`/`visita_propuesta` from `status_changed_at`; post-visit `cotizada` expiry ⇒ visit-only close.
- New error codes and Spanish texts: `limite_cotizaciones` → 'Ya enviaste el máximo de 2 cotizaciones', `costo_visita_requerido` → 'Configura el costo de la visita', `servicio_no_disponible` → 'Este servicio ya no está disponible', `direccion_invalida` → 'Elige una dirección válida'.
- UI: Spanish (Perú); brand tokens from `src/components/ui.tsx` (`colors.ink #111111`, `colors.paper #F5F4EF`); bottom tab bar background `colors.ink`, active tint `colors.paper`, inactive tint `colors.muted`; no new npm dependencies.
- Must run in Expo Go (iOS) and as an Android APK.

## Review Focus

1. Double tap on "Aceptar cotización" / "Aceptar visita" → second call fails `transicion_invalida`, one transition recorded. (Task 2 test)
2. Provider deactivates an offering while a request on it is pending → that request still quotes/completes using the snapshot; new `create_request` on it fails `servicio_no_disponible`. (Task 2 test)
3. Client cancels after the visit was done (state `visita_realizada` or post-visit `cotizada`) → `completada`, `outcome='solo_visita'`, `final_price = visit_fee`, commission stamped. (Task 2 test)
4. Post-visit `cotizada` left 48 h unanswered → visit-only close, not `expirada`. (Task 3 test)
5. Client with no saved address opens Inicio → black block shows "Agrega tu dirección" CTA and category taps route to the address form instead of an empty search. (Task 6 manual check + `homeTarget` unit test)

---

## File Structure

```
supabase/migrations/
  20261114000010_v2_schema.sql        # wipe test data, enum rebuild, offerings, addresses, quotes, new columns, grants/RLS
  20261114000011_v2_request_rpcs.sql  # create_request … report_problem, get_request_contact; drop old RPCs
  20261114000012_v2_catalog_jobs.sql  # search_providers, set_default_address, expiry, block cascade, anonymize, commissions view, provider_reviews
supabase/tests/database/
  02-catalog.test.sql        (rewrite for offerings/addresses grants)
  03-requests.test.sql       (rewrite for v2 state machine)
  04-reviews-jobs.test.sql   (rewrite: expiry, cascade, commissions)
  05-account.test.sql        (update for new statuses/columns)
  07-provider-reviews.test.sql (update fixtures)
  00000-helpers.sql          (add helpers below)
supabase/functions/notify/message.ts, message.test.ts
src/lib/requests.ts        # types, wrappers, statusLabel, errorMessage (rewrite)
src/lib/timeline.ts        # timelineSteps, clientActions, providerActions
src/lib/categoryIcons.ts   # categoryIcon(name)
src/lib/home.ts            # homeTarget(addressCount)
src/components/ui.tsx      # + tabOptions, Cube, BgCircles
src/components/Timeline.tsx
src/app/(client)/_layout.tsx  → Tabs: index, tracking, history, account (+ hidden detail routes)
src/app/(client)/index.tsx, tracking.tsx, history.tsx, account.tsx, addresses.tsx,
  providers.tsx, provider/[id].tsx, request/new.tsx, request/[id].tsx
src/app/(provider)/_layout.tsx → Tabs: index, active, services, account (+ hidden detail routes)
src/app/(provider)/index.tsx, active.tsx, services.tsx, account.tsx, request/[id].tsx
  (profile.tsx merged into account.tsx and removed)
__tests__/timeline.test.ts, requests.test.ts (update), categoryIcons.test.ts, home.test.ts
```
Removed: `src/app/(client)/requests.tsx` (replaced by tracking/history), `src/lib/inbox.ts` grouping if unused (keep `parseAmount`/`amountError`).

---

### Task 1: v2 schema migration

**Files:**
- Create: `supabase/migrations/20261114000010_v2_schema.sql`
- Modify: `supabase/tests/database/00000-helpers.sql`, `supabase/tests/database/02-catalog.test.sql`, `supabase/tests/database/01-schema.test.sql` (enum/column asserts only)

**Interfaces:**
- Produces tables/columns exactly as spec §5.2: `provider_offerings(id bigserial, provider_id, category_id, name, price, description, active, created_at)`; `providers.whatsapp`, `providers.visit_fee`; `client_addresses(id bigserial, client_id, label, address, district_id, reference, is_default, created_at)` with unique partial index on `(client_id) where is_default`; `quotes(id bigserial, request_id, price, note, after_visit, status quote_status, created_at)`; `service_requests` new columns `offering_id, offering_name, offering_price, address_id, visit_fee, quoted_price, outcome request_outcome, flagged, status_changed_at, visit_scheduled_at, visit_on_way_at, visited_at, confirmed_at, on_way_at, started_at, completed_at`; enums `request_status` (13 values above), `quote_status('vigente','aceptada','rechazada','reemplazada','expirada')`, `request_outcome('trabajo','solo_visita')`. Drops `provider_services`.
- Grants: `provider_offerings` select (all cols) where provider approved or own, insert/update own (no delete grant); `client_addresses` select/insert/update/delete own only (no direct update of `is_default` — granted columns `label, address, district_id, reference`); `quotes` select for request parties only, no writes; `service_requests` select all columns except `address` (as today, include new columns); `providers` update grant adds `whatsapp, visit_fee`.
- Helpers added to `00000-helpers.sql`: `tests.create_offering(p_provider uuid, p_category int, p_price numeric default 80) returns bigint`, `tests.create_address(p_client uuid, p_district int) returns bigint` (default address).

- [ ] **Step 1:** Rewrite `02-catalog.test.sql` assertions for v2: client sees active+inactive offerings of approved provider only (not of pending provider); provider cannot `delete from provider_offerings` (42501); provider cannot insert offering for another provider; offering price 0 and 100001 throw 23514; client CRUD own address, cannot read another client's address; second `is_default=true` row for same client throws 23505; `providers.whatsapp = '987654321'` throws 23514; `visit_fee = 1001` throws 23514. Keep the existing non-offering catalog assertions.
- [ ] **Step 2:** `npx supabase db reset && npx supabase test db` → FAIL (relations missing). Other files (03–07) will also fail until Tasks 2–3; note it, don't fix them here.
- [ ] **Step 3:** Write the migration: `delete from reviews; delete from service_requests; drop table provider_services cascade;` then drop functions/views depending on `request_status` (they're recreated in Tasks 2–3), rebuild the enum (rename old type, create new, alter column `using 'pendiente'::request_status`, drop old type), create new tables/columns/grants/RLS.
- [ ] **Step 4:** `npx supabase db reset && npx supabase test db -- supabase/tests/database/00000-helpers.sql supabase/tests/database/01-schema.test.sql supabase/tests/database/02-catalog.test.sql` (or run all and confirm 01/02 pass) → PASS for 01, 02.
- [ ] **Step 5:** Commit `feat(db): v2 schema (offerings, addresses, quotes, status enum)`.

---

### Task 2: v2 request RPCs and state machine

**Files:**
- Create: `supabase/migrations/20261114000011_v2_request_rpcs.sql`
- Rewrite: `supabase/tests/database/03-requests.test.sql`

**Interfaces:**
- Consumes: Task 1 schema and helpers.
- Produces (signatures exact; all `returns void` unless noted):
  - `create_request(p_offering_id bigint, p_description text, p_address_id bigint, p_scheduled_at timestamptz, p_photo_urls text[]) returns uuid` — copies `address`, `district_id` from the client's own address (else `direccion_invalida`), snapshots `offering_name/price`, `category_id`, `provider_id`; errors `servicio_no_disponible` (inactive offering / provider not approved / district not covered), `fecha_invalida`, `datos_incompletos` (empty description, >3 photos, foreign photo path).
  - `send_quote(p_request_id uuid, p_price numeric, p_note text)` — provider; from `pendiente` (after_visit=false) or `visita_realizada` (after_visit=true) → `cotizada`; prior `vigente` → `reemplazada`; `limite_cotizaciones` when 2 exist; `monto_invalido` for bad price.
  - `propose_visit(p_request_id uuid, p_fee numeric default null)` — provider; `pendiente` → `visita_propuesta`; fee = coalesce(p_fee, providers.visit_fee) else `costo_visita_requerido`; stores `visit_fee`.
  - `respond_quote(p_request_id uuid, p_accept boolean)` — client; accept: quote `aceptada`, `quoted_price`, `confirmed_at`, → `confirmada`; reject: quote `rechazada`, then back to `pendiente`/`visita_realizada` if quotes < 2, else `rechazada` (direct) or visit-only close (after visit).
  - `respond_visit(p_request_id uuid, p_accept boolean)` — client; → `visita_agendada` (+`visit_scheduled_at`) or `rechazada`.
  - `advance_request(p_request_id uuid, p_to request_status)` — provider; only `visita_agendada→visita_en_camino→visita_realizada`, `confirmada→en_camino→en_curso`, stamping `visit_on_way_at/visited_at/on_way_at/started_at`.
  - `complete_request(p_request_id uuid)` — provider; `en_curso` → `completada`, `final_price=quoted_price`, `outcome='trabajo'`, `commission_rate`, `completed_at`.
  - `cancel_request(p_request_id uuid)` — client; free cancel in `pendiente, cotizada(after_visit=false), visita_propuesta, visita_agendada, visita_en_camino, confirmada, en_camino` → `cancelada`; in `visita_realizada` or post-visit `cotizada` → visit-only close; else `transicion_invalida`.
  - `report_problem(p_request_id uuid)` — client; `en_curso` with `started_at < now() - interval '48 hours'` → `cancelada`, `flagged=true`; else `transicion_invalida`.
  - `reject_request(p_request_id uuid)` — provider; `pendiente` → `rechazada`.
  - `get_request_contact(p_request_id uuid) returns table(client_name text, client_phone text, provider_phone text, address text)` — reveal per Global Constraints; `provider_phone = coalesce(providers.whatsapp, profiles.phone)`.
  - Internal helper `close_visit_only(p_request_id uuid)` (not granted): `completada`, `outcome='solo_visita'`, `final_price=visit_fee`, commission, `completed_at`; any `vigente` quote → `rechazada`.
  - Every status change sets `status_changed_at = now()` and `updated_at = now()`; all use `select … for update`.
  - Drops `transition_request`, `set_final_price`.

- [ ] **Step 1:** Rewrite `03-requests.test.sql` covering: direct happy path (create → send_quote 90 → respond_quote true → contact revealed → advance en_camino → en_curso → complete → `final_price=90`, `outcome='trabajo'`, `commission_rate=0.10`); visit path (propose_visit 30 → respond_visit true → contact revealed → advance ×2 → send_quote 250 (after_visit) → accept → … complete → `final_price=250`); reject paths (direct reject once → back to `pendiente`, second reject → `rechazada`; post-visit reject twice → `completada`, `outcome='solo_visita'`, `final_price=30`); `limite_cotizaciones` on 3rd quote; `costo_visita_requerido` when provider has no `visit_fee` and none passed; contact NOT revealed in `pendiente`, `cotizada` (direct), `visita_propuesta`; Review Focus 1 (second `respond_quote` → `transicion_invalida`); Review Focus 2 (deactivate offering after create → `send_quote` still works; new `create_request` on it → `servicio_no_disponible`); Review Focus 3 (cancel in `visita_realizada` → solo_visita close with `final_price=30` and commission stamped); `report_problem` fails before 48 h and succeeds after (set `started_at` back); role checks (client can't send_quote, provider can't respond_quote, third party gets `acceso_denegado`/`transicion_invalida`); `create_request` with another client's address → `direccion_invalida`.
- [ ] **Step 2:** `npx supabase db reset && npx supabase test db` → 03 FAILS.
- [ ] **Step 3:** Write the migration.
- [ ] **Step 4:** `npx supabase db reset && npx supabase test db` → 01, 02, 03 PASS.
- [ ] **Step 5:** Commit `feat(db): v2 request state machine with quotes and technical visits`.

---

### Task 3: catalog search, addresses RPC, jobs, cascade, anonymize, commissions

**Files:**
- Create: `supabase/migrations/20261114000012_v2_catalog_jobs.sql`
- Rewrite/update: `supabase/tests/database/04-reviews-jobs.test.sql`, `05-account.test.sql`, `07-provider-reviews.test.sql`

**Interfaces:**
- Consumes: Tasks 1–2.
- Produces:
  - `search_providers(p_category_id int, p_district_id int) returns table(provider_id uuid, display_name text, photo_url text, min_price numeric, visit_fee numeric, avg_rating numeric, review_count bigint)` — approved, ≥1 active offering in category, covers district; order `avg_rating desc nulls last, review_count desc`.
  - `set_default_address(p_address_id bigint)` — own address only else `direccion_invalida`; unsets others then sets it.
  - Trigger on `client_addresses` after delete: if deleted row was default, promote the client's newest remaining address.
  - `expire_pending_requests() returns int` — per Global Constraints (48 h from `status_changed_at`); post-visit `cotizada` ⇒ `close_visit_only`; vigente quotes → `expirada`. Cron unchanged name `expire-requests`.
  - Block cascade trigger and `anonymize_user`: cancel all non-terminal statuses; `anonymize_user` also nulls `providers.whatsapp`, deletes `client_addresses` of the user, sets `provider_offerings.active=false`.
  - `provider_commissions` view recreated with month from `completed_at` (Lima), columns unchanged plus `visit_only_jobs bigint`.
  - `create_review` / `provider_reviews` unchanged semantics (only `completada`), recreated if dropped in Task 1.

- [ ] **Step 1:** Update tests: `search_providers` returns `min_price` = lowest active offering price (offerings 80 and 120 → 80), excludes provider whose only offering is inactive, includes `visit_fee`; `set_default_address` switches default and rejects another client's id; deleting default promotes newest; expiry: `pendiente` 49 h → `expirada`, 47 h untouched, `visita_propuesta` 49 h → `expirada`, Review Focus 4 (post-visit `cotizada` 49 h → `completada` `solo_visita`); blocking provider cancels `en_curso` too; anonymize clears addresses/whatsapp and deactivates offerings; commissions view sums `trabajo` + `solo_visita` with Lima month; reviews allowed on `solo_visita` completion.
- [ ] **Step 2:** `npx supabase db reset && npx supabase test db` → FAIL.
- [ ] **Step 3:** Write the migration.
- [ ] **Step 4:** `npx supabase db reset && npx supabase test db` → ALL files PASS.
- [ ] **Step 5:** `npx supabase gen types typescript --local > src/types/db.ts`; commit `feat(db): v2 search, addresses, expiry, cascade, commissions`.

---

### Task 4: notifications for v2 events

**Files:**
- Modify: `supabase/functions/notify/message.ts`, `supabase/functions/notify/message.test.ts`

**Interfaces:**
- Produces: `buildNotifications(type: 'INSERT'|'UPDATE', record: { status: string; client_id: string; provider_id: string; outcome?: string | null }, old: { status: string } | null): { to: 'client'|'provider'; title: string; body: string }[]` (keep existing export name if already plural; adapt `index.ts` only if the name changes).
- Mapping exactly spec §5.4 table; same-status UPDATE → `[]`; `completada` with `outcome='solo_visita'` → client title 'Visita cerrada'.

- [ ] **Step 1:** Tests for every row of spec §5.4 (titles verbatim), including `cotizada→pendiente` and `cotizada→visita_realizada` → provider 'Cotización rechazada', and `visita_en_camino→visita_realizada` → client 'Visita realizada: pronto recibirás la cotización'.
- [ ] **Step 2:** `npx -y deno test --config supabase/functions/deno.json supabase/functions/notify/` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Same command → PASS.
- [ ] **Step 5:** Commit `feat(notify): v2 quote, visit and tracking notifications`.

---

### Task 5: app domain helpers

**Files:**
- Rewrite: `src/lib/requests.ts`; Create: `src/lib/timeline.ts`, `src/lib/categoryIcons.ts`, `src/lib/home.ts`
- Tests: `__tests__/requests.test.ts` (update), `__tests__/timeline.test.ts`, `__tests__/categoryIcons.test.ts`, `__tests__/home.test.ts`

**Interfaces:**
- Consumes: Task 3 generated types (`src/types/db.ts`).
- Produces:
  - `RequestStatus` (generated enum); `statusLabel(s)` → `pendiente 'Pendiente'`, `visita_propuesta 'Visita propuesta'`, `visita_agendada 'Visita agendada'`, `visita_en_camino 'En camino a la visita'`, `visita_realizada 'Visita realizada'`, `cotizada 'Cotización enviada'`, `confirmada 'Confirmada'`, `en_camino 'En camino'`, `en_curso 'En curso'`, `completada 'Completada'`, `rechazada 'Rechazada'`, `cancelada 'Cancelada'`, `expirada 'Expirada'`.
  - `ACTIVE_STATUSES` (the 9 non-terminal) and `isActive(s): boolean`.
  - `errorMessage(e)` — existing mappings + the 4 new codes (Global Constraints).
  - Wrappers (each `supabase.rpc`, throw on error): `createRequest({offeringId, description, addressId, scheduledAt, photoUrls}) => Promise<string>`, `sendQuote(id, price, note?)`, `proposeVisit(id, fee?)`, `respondQuote(id, accept)`, `respondVisit(id, accept)`, `advanceRequest(id, to)`, `completeRequest(id)`, `cancelRequest(id)`, `reportProblem(id)`, `rejectRequest(id)`, `getRequestContact(id)`, `searchProviders(categoryId, districtId)`, `setDefaultAddress(addressId)`, `createReview(...)`, `providerReviews(...)` (keep).
  - `timelineSteps(r: { status: RequestStatus; visit_fee: number | null; visit_scheduled_at: string|null; visit_on_way_at: string|null; visited_at: string|null; confirmed_at: string|null; on_way_at: string|null; started_at: string|null; completed_at: string|null; outcome: string|null }): { key: string; label: string; at: string | null; done: boolean; current: boolean }[]` — visit flow (visit_fee not null) labels: 'Visita aceptada', 'En camino a la visita', 'Visita realizada', 'Cotización aceptada', 'En camino', 'En curso', 'Terminado'; direct: 'Cotización aceptada', 'En camino', 'En curso', 'Terminado'; `done` = timestamp set; `current` = first not-done step while active; `solo_visita` truncates after 'Visita realizada' and appends 'Cerrado (solo visita)'.
  - `clientActions(status, afterVisitQuote: boolean, startedAt: string|null, now = new Date()): ('aceptar_cotizacion'|'rechazar_cotizacion'|'aceptar_visita'|'rechazar_visita'|'cancelar'|'cancelar_paga_visita'|'reportar')[]` per spec §5.1.
  - `providerNext(status): { label: string; to?: RequestStatus; action: 'advance'|'complete'|'quote' } | null` — `visita_agendada → {label:'Voy en camino a la visita', to:'visita_en_camino', action:'advance'}`, `visita_en_camino → 'Visita realizada'`, `visita_realizada → {label:'Enviar cotización', action:'quote'}`, `confirmada → 'Voy en camino'`, `en_camino → 'Empecé el trabajo'`, `en_curso → {label:'Terminé', action:'complete'}`.
  - `categoryIcon(name: string): string` — map from spec §5.7, case/accent-insensitive, fallback `'tools'`.
  - `homeTarget(addressCount: number): 'add_address' | 'search'`.

- [ ] **Step 1:** Tests: every `statusLabel`; each new `errorMessage` code; `timelineSteps` for direct `en_camino` with `confirmed_at`+`on_way_at` set (first two done, current = 'En curso'), visit `visita_realizada` (3 done, current 'Cotización aceptada'), `solo_visita` completion (ends with 'Cerrado (solo visita)'); `clientActions` for `cotizada` (direct → aceptar/rechazar/cancelar; after visit → aceptar/rechazar/cancelar_paga_visita), `en_curso` started 47 h ago → `[]`, 49 h → `['reportar']`; `providerNext` for all 6 states and `pendiente → null`; `categoryIcon('Gasfitería')==='water-outline'`, `categoryIcon('GASFITERIA')==='water-outline'`, unknown → `'tools'`; `homeTarget(0)==='add_address'`, `homeTarget(2)==='search'`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement (mock `@/lib/supabase` in tests as existing `requests.test.ts` does).
- [ ] **Step 4:** `npm test` and `npx tsc --noEmit` → PASS (screens may now have type errors from removed wrappers; fix only by deleting/adjusting call sites minimally — full screens come in Tasks 6–8; if a screen can't compile, stub it to a placeholder that Tasks 6–8 replace).
- [ ] **Step 5:** Commit `feat(app): v2 domain helpers (status, timeline, actions, icons)`.

---

### Task 6: UI kit + client shell, Inicio (design B) and addresses

**Files:**
- Modify: `src/components/ui.tsx` (add `tabOptions`, `Cube`, `BgCircles`); Create: `src/components/Timeline.tsx`
- Rewrite: `src/app/(client)/_layout.tsx`, `src/app/(client)/index.tsx`; Create: `src/app/(client)/account.tsx`, `src/app/(client)/addresses.tsx`; Delete: `src/app/(client)/requests.tsx`

**Interfaces:**
- Consumes: Task 5 (`categoryIcon`, `homeTarget`, `setDefaultAddress`, `timelineSteps`).
- Produces:
  - `tabOptions` (for `Tabs screenOptions`): `headerStyle paper`, `headerTintColor ink`, `headerShadowVisible:false`, `tabBarStyle:{ backgroundColor: colors.ink, borderTopWidth: 0 }`, `tabBarActiveTintColor: colors.paper`, `tabBarInactiveTintColor: colors.muted`, `sceneStyle:{ backgroundColor: colors.paper }`.
  - `Cube({ icon: string; label: string; onPress })` — square-ish card (`aspectRatio 1.3`), `MaterialCommunityIcons` size 32 ink, bottom shadow (`borderBottomWidth: 3, borderColor: ink`), press → `Animated` scale 0.97.
  - `BgCircles()` — 2 absolutely-positioned low-opacity (0.06) ink circles; used on Inicio and login.
  - `Timeline({ steps })` — renders `timelineSteps` output (filled ink dot ✓ for done, ring for current, grey for pending, time `HH:mm` es-PE).
  - Client `Tabs`: `index` (title 'Inicio', icon `home-outline`), `tracking` ('Seguimiento', `progress-clock`), `history` ('Historial', `history`), `account` ('Cuenta', `account-outline`); hidden (`href: null`): `providers`, `provider/[id]`, `request/new`, `request/[id]`, `addresses`.
  - Inicio: black hero (`colors.ink`, radius 20) with 'Hola, {first name}', '¿Qué necesitas arreglar hoy?', decorative ring, address selector (default address label + text, or 'Agrega tu dirección'); 2-column `Cube` grid of categories; tap → if `homeTarget(n)==='add_address'` push `/addresses` else push providers with `category` and default address `district`.
  - `addresses.tsx`: list own addresses (default marked), tap → `setDefaultAddress` and back; form to add (label, address, district picker as searchable list, reference); delete.
  - `account.tsx`: links to addresses, settings content (reuse current `settings.tsx` logout/delete) — `src/app/settings.tsx` stays for provider/onboarding use.

- [ ] **Step 1:** Add `__tests__/home.test.ts` already covered in Task 5; no new unit tests (UI). 
- [ ] **Step 2:** Implement components and screens.
- [ ] **Step 3:** `npx tsc --noEmit`, `npm test`, `npx expo export --platform android` (then `rm -rf dist`) → PASS.
- [ ] **Step 4:** Commit `feat(app): client tabs, home design B and saved addresses`.

---

### Task 7: client flow — providers, offering request, tracking, history

**Files:**
- Rewrite: `src/app/(client)/providers.tsx`, `src/app/(client)/provider/[id].tsx`, `src/app/(client)/request/new.tsx`, `src/app/(client)/request/[id].tsx`; Create: `src/app/(client)/tracking.tsx`, `src/app/(client)/history.tsx`

**Interfaces:**
- Consumes: Tasks 5–6.
- Produces:
  - providers list: `searchProviders(category, district)`; row shows name, photo, 'Desde S/ {min_price}', 'Visita S/ {visit_fee}' if not null, stars; empty: 'Aún no hay proveedores en {distrito}'.
  - provider profile: active offerings of the category (`provider_offerings` select `id, name, price, description` filtered `provider_id`, `category_id`, `active`), reviews; tapping an offering → `request/new?offering=<id>` (+ optional `description`, `photos` params for prefill).
  - new request: shows offering name/price, description, ≤3 photos (existing upload code), day/hour pickers (existing `schedule.ts`), address picker (default preselected) → `createRequest` → replace to `request/[id]`.
  - tracking: own requests where `isActive(status)` (explicit column list incl. timestamps), card per request with `statusLabel`, tap → detail.
  - detail: vigente quote card (select from `quotes` `price, note, after_visit, status` where `status='vigente'`) with buttons per `clientActions`; visit card ('Visita técnica S/ {visit_fee}') for `visita_propuesta`; `Timeline` once accepted; WhatsApp button (`getRequestContact` → `whatsappUrl(provider_phone, 'Hola, vengo de Bigkid por la solicitud #' + id.slice(0,8))`); cancel (confirm dialog; `cancelar_paga_visita` text 'Se cobrará la visita de S/ {visit_fee}'); 'Reportar problema'; terminal: review form for `completada` without review, 'Elegir otro proveedor' for `rechazada|expirada` → providers with same category + `description`/`photos` params.
  - history: own requests not active, newest first.
  - Every action button disabled while in flight (useRef guard), errors via `errorMessage` + reload.

- [ ] **Step 1:** Implement screens.
- [ ] **Step 2:** `npx tsc --noEmit`, `npm test`, `npx expo export --platform android` (`rm -rf dist`) → PASS.
- [ ] **Step 3:** Commit `feat(app): client offerings, quotes, visit, tracking and history`.

---

### Task 8: provider flow — tabs, requests, active work, services, account

**Files:**
- Rewrite: `src/app/(provider)/_layout.tsx`, `src/app/(provider)/index.tsx`, `src/app/(provider)/request/[id].tsx`; Create: `src/app/(provider)/active.tsx`, `src/app/(provider)/services.tsx`, `src/app/(provider)/account.tsx`; Delete: `src/app/(provider)/profile.tsx` (move its photo/bio/districts editing into `account.tsx`).

**Interfaces:**
- Consumes: Tasks 5–6 (`tabOptions`, `Timeline`, `providerNext`, wrappers).
- Produces:
  - Tabs: `index` ('Solicitudes', `inbox-outline`), `active` ('En curso', `progress-wrench`), `services` ('Servicios', `toolbox-outline`), `account` ('Cuenta', `account-outline`); hidden: `request/[id]`. Pending-approval / blocked banner stays on `index`.
  - `index`: own requests in `pendiente, visita_propuesta, cotizada`. `active`: `visita_agendada, visita_en_camino, visita_realizada, confirmada, en_camino, en_curso`.
  - detail: offering snapshot, description, photos, date; `pendiente` → [Cotizar] (modal: price prefilled `offering_price`, note ≤200, validated with existing `amountError`) [Proponer visita] (fee prefilled `providers.visit_fee`, editable) [Rechazar]; `visita_propuesta`/`cotizada` → 'Esperando respuesta del cliente' + current quote/visit; quote rejected with 1 attempt left shows [Cotizar] again; active states → `Timeline` + big button from `providerNext` (quote action opens Cotizar modal; complete shows confirm 'Monto final S/ {quoted_price}'), WhatsApp del cliente.
  - services: list own offerings (all), add/edit (category picker from categories, name 3–60, price via `amountError`, description ≤300), toggle active.
  - account: photo, bio, `whatsapp` (normalized with `normalizePeruPhone`, optional), `visit_fee` (optional, ≤1000), districts multi-select (existing logic), settings/logout/delete (existing helpers).

- [ ] **Step 1:** Implement screens.
- [ ] **Step 2:** `npx tsc --noEmit`, `npm test`, `npx expo export --platform android` (`rm -rf dist`) → PASS.
- [ ] **Step 3:** Commit `feat(app): provider tabs, quoting, visits, services catalog`.

---

### Task 9 (controller, not a subagent): deploy to the cloud project and smoke

- [ ] **Step 1:** `npx supabase db push --remote --yes` (applies 000010–000012; wipes test requests/reviews/services as authorized), `npx supabase functions deploy notify --use-api --yes`.
- [ ] **Step 2:** Restart Expo Go tunnel with `.env.hosted`; give the owner the QR and the on-device checklist: direct quote flow, visit flow with rejection (visit-only close), tracking timeline, addresses, provider services CRUD, black tabs on both roles.
- [ ] **Step 3:** Update README sections (flow, admin: `flagged` requests, `outcome`, commissions `visit_only_jobs`) and commit `docs: v2 flow and admin notes`.
