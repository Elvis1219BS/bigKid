# BigKid MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Android app (Expo) + Supabase backend for a catalog-style home-services marketplace: clients pick an approved provider by category and district, send a request, provider accepts/rejects/completes with final price, client reviews; admin approves providers and reads commissions in Supabase Studio.

**Architecture:** All business rules live in Postgres: tables + RLS + column grants + `security definer` RPCs for every state change; the app never updates `service_requests` directly. Two Edge Functions (push notifications, account deletion). One Expo Router app with role-based route groups `(client)` and `(provider)`.

**Tech Stack:** Expo (latest stable SDK via `create-expo-app@latest`, TypeScript, expo-router), `@supabase/supabase-js`, `@react-native-async-storage/async-storage`, `expo-web-browser`, `expo-image-picker`, `expo-notifications`; Supabase CLI (local stack, migrations, pgTAP via `supabase test db`, `pg_cron`, Deno Edge Functions); jest-expo for app unit tests; EAS Build for Android.

**Spec:** `docs/superpowers/specs/2026-11-14-marketplace-servicios-design.md`

## Global Constraints

- UI copy in Spanish (Perú). Single city: Lima Metropolitana (43 districts seeded).
- Android only for MVP (Play Store). No Apple Sign-In.
- Login: email+password and Google (Supabase OAuth via `expo-web-browser`, works in Expo Go).
- One role per user: `cliente` or `proveedor`. Admin = Supabase Studio (service role), no admin role in app.
- Provider types: `independiente` (DNI: exactly 8 digits) | `empresa` (RUC: 11 digits starting `10` or `20`).
- Phones stored E.164 Peru mobile: `^\+519\d{8}$`.
- Request statuses: `pendiente|aceptada|rechazada|cancelada|expirada|completada`. Pending expires after 48 h (pg_cron hourly).
- Max 3 photos per request. `final_price` in soles, `> 0` and `<= 100000`.
- Commission = `final_price * commission_rate`, rate stamped on the request at completion from `settings` (initial value `0.10` — placeholder, owner edits in Studio).
- No in-app payments, no chat, no maps.
- Client address, client phone and provider phone are only revealed to the other party when status is `aceptada` or `completada`. `providers.document_number` is never readable by other users.
- Every select from `service_requests` / `providers` in the app must list columns explicitly (column-level grants make `select('*')` fail).

## Review Focus

1. Phone typed as `987 654 321`, `987-654-321`, `51987654321` or `+51 987654321` → normalized to `+51987654321`; landlines/short numbers rejected with a Spanish message. (Task 7 test)
2. Provider taps "Aceptar" on a request that meanwhile expired or was cancelled → RPC raises `transicion_invalida`, app shows "Esta solicitud ya no está disponible" and refreshes, no crash. (Task 3 test + Task 10 handling)
3. Approved provider with zero services or zero districts → not returned by catalog search. (Task 2 test)
4. Provider deletes their account with open requests → those requests become `cancelada`, provider disappears from catalog, past reviews and commission totals remain. (Task 5 test)
5. Double submit of review or completion (double tap) → second call fails cleanly (PK / transition check), only one row/transition recorded. (Task 4 test)

---

## File Structure

```
supabase/
  config.toml
  seed.sql                                  # categories, 43 Lima districts
  migrations/
    20261114000001_schema.sql               # enums, tables, constraints, settings row
    20261114000002_catalog_rls.sql          # profiles/providers/services/districts RLS + grants + search_providers
    20261114000003_requests.sql             # service_requests RLS/grants + RPCs
    20261114000004_reviews_views_jobs.sql   # reviews, views, expiry cron, block cascade
    20261114000005_account.sql              # anonymize_user, push token column
  tests/database/
    00000-helpers.sql                       # tests.create_user / tests.authenticate_as (committed, not rolled back)
    01-schema.test.sql
    02-catalog.test.sql
    03-requests.test.sql
    04-reviews-jobs.test.sql
    05-account.test.sql
  functions/
    notify/index.ts, notify/message.ts, notify/message.test.ts
    delete-account/index.ts
app/                                        # expo-router routes
  _layout.tsx                               # session + profile gate → routes by role
  login.tsx
  onboarding/role.tsx, onboarding/client.tsx, onboarding/provider.tsx
  (client)/_layout.tsx, (client)/index.tsx, (client)/providers.tsx,
  (client)/provider/[id].tsx, (client)/request/new.tsx,
  (client)/requests.tsx, (client)/request/[id].tsx
  (provider)/_layout.tsx, (provider)/index.tsx, (provider)/request/[id].tsx, (provider)/profile.tsx
  settings.tsx
src/lib/
  supabase.ts      # client singleton
  validators.ts    # isValidDni, isValidRuc, normalizePeruPhone
  whatsapp.ts      # whatsappUrl
  requests.ts      # typed RPC wrappers + statusLabel + errorMessage
  push.ts          # registerPushToken
src/types/db.ts    # generated: supabase gen types typescript --local
__tests__/validators.test.ts, whatsapp.test.ts, requests.test.ts
eas.json, app.json
```

---

### Task 0: Bootstrap repo, Expo app and local Supabase

**Files:**
- Create: whole Expo scaffold at repo root, `supabase/config.toml`, `.gitignore`, `__tests__/smoke.test.ts`

**Interfaces:**
- Produces: `npm test` (jest-expo), `npx supabase start`, `npx supabase test db`.

- [ ] **Step 1:** `git init`; `npx create-expo-app@latest . --template default` (TypeScript + expo-router); remove example screens/components.
- [ ] **Step 2:** Install deps: `npx expo install @supabase/supabase-js @react-native-async-storage/async-storage expo-web-browser expo-image-picker expo-notifications expo-linking` and dev `jest-expo jest @testing-library/react-native @types/jest`; `"test": "jest"` with `preset: "jest-expo"` in package.json.
- [ ] **Step 3:** `npx supabase init`; enable `pg_cron` extension in first migration (Task 1). Add `.env` with `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` (gitignored) and `.env.example`.
- [ ] **Step 4:** Write `__tests__/smoke.test.ts` (`expect(1).toBe(1)`); run `npm test` → PASS. Run `npx supabase start` → stack up.
- [ ] **Step 5:** Commit `chore: bootstrap expo app and supabase`.

---

### Task 1: Schema, constraints, seed and test helpers

**Files:**
- Create: `supabase/migrations/20261114000001_schema.sql`, `supabase/seed.sql`, `supabase/tests/database/00000-helpers.sql`, `supabase/tests/database/01-schema.test.sql`

**Interfaces:**
- Produces (types): enums `user_role('cliente','proveedor')`, `provider_type('independiente','empresa')`, `provider_status('pendiente','aprobado','bloqueado')`, `request_status('pendiente','aceptada','rechazada','cancelada','expirada','completada')`.
- Produces (tables):
  - `profiles(id uuid pk, role user_role not null, full_name text not null, phone text not null check phone ~ '^\+519\d{8}$', consent_version text not null, consent_at timestamptz not null default now(), expo_push_token text, created_at)` — **no FK to auth.users** (profile survives auth deletion, anonymized). On anonymization `phone` is set to `'+51900000000'`.
  - `providers(profile_id uuid pk references profiles, type provider_type not null, display_name text not null, document_number text, bio text, photo_url text, status provider_status not null default 'pendiente', created_at)` with check: `document_number is null and status='bloqueado'` OR (`type='independiente' and document_number ~ '^\d{8}$'`) OR (`type='empresa' and document_number ~ '^(10|20)\d{9}$'`).
  - `categories(id serial pk, name text unique not null, icon text)`, `districts(id serial pk, name text unique not null)`.
  - `provider_services(provider_id uuid references providers, category_id int references categories, price_from numeric(10,2) not null check > 0, description text, pk(provider_id, category_id))`.
  - `provider_districts(provider_id, district_id, pk both)`.
  - `service_requests(id uuid pk default gen_random_uuid(), client_id uuid not null references profiles, provider_id uuid not null references providers, category_id int not null, district_id int not null, description text not null, address text, scheduled_at timestamptz not null, status request_status not null default 'pendiente', photo_urls text[] not null default '{}' check cardinality <= 3, final_price numeric(10,2) check (final_price > 0 and final_price <= 100000), commission_rate numeric(5,4), completed_by user_role, created_at, updated_at)`.
  - `settings(id boolean pk default true check id, commission_rate numeric(5,4) not null default 0.10, privacy_policy_version text not null default 'v1')` with one inserted row.
- Produces (test helpers, `tests` schema): `tests.create_user(p_role user_role, p_phone text default '+51987654321') returns uuid` (inserts auth.users + profiles), `tests.authenticate_as(p_uid uuid) returns void` (sets `role=authenticated` and `request.jwt.claims` `{"sub":uid,"role":"authenticated"}` locally), `tests.create_approved_provider(p_category int, p_district int) returns uuid`.
- Storage: buckets `avatars` (public) and `request-photos` (private; objects readable by the request's client and provider, insert by authenticated into folder `<auth.uid()>/`).

- [ ] **Step 1:** Write `01-schema.test.sql` (pgTAP, `begin; select plan(n); ... rollback;`):
  - `throws_ok` inserting provider type `independiente` with document `'1234567'` (7 digits) and with `'123456789'`.
  - `lives_ok` independiente `'12345678'`; empresa `'20123456789'` lives; empresa `'30123456789'` throws.
  - `throws_ok` profile phone `'987654321'`; `lives_ok` `'+51987654321'`.
  - `throws_ok` request with 4 photo urls; `throws_ok` `final_price = 0`.
  - `is((select count(*) from districts), 43::bigint)`; `ok((select count(*) from categories) >= 5)`.
- [ ] **Step 2:** `npx supabase test db` → FAIL (relations missing).
- [ ] **Step 3:** Write migration + seed (categories: Gasfitería, Electricidad, Limpieza, Pintura, Carpintería, Cerrajería, Jardinería; the 43 districts of Lima province) + helpers file.
- [ ] **Step 4:** `npx supabase db reset && npx supabase test db` → PASS.
- [ ] **Step 5:** Commit `feat(db): schema, constraints, seed`.

---

### Task 2: Catalog RLS, grants and search

**Files:**
- Create: `supabase/migrations/20261114000002_catalog_rls.sql`, `supabase/tests/database/02-catalog.test.sql`

**Interfaces:**
- Consumes: Task 1 tables, helpers.
- Produces:
  - RLS on all tables. `profiles`: select/update own row only; insert own (`id = auth.uid()`). Column update grant excludes `role`, `id`.
  - `providers`: select where `status='aprobado' or profile_id=auth.uid()`; insert own; update own. Column grants for `authenticated`: select all columns **except `document_number`**; insert/update `(type, display_name, document_number, bio, photo_url)` only — never `status`.
  - `provider_services`, `provider_districts`: select if parent provider approved or own; insert/update/delete own.
  - `categories`, `districts`: select for authenticated.
  - RPC `search_providers(p_category_id int, p_district_id int) returns table(provider_id uuid, display_name text, photo_url text, price_from numeric, avg_rating numeric, review_count bigint)` — `security definer`, only `status='aprobado'` providers having that category in `provider_services` and that district in `provider_districts`; order `avg_rating desc nulls last, review_count desc`. (Ratings come from `provider_ratings` created in Task 4; until then left-join a stub returning nulls — Task 4 replaces the function via `create or replace`.)

- [ ] **Step 1:** Write `02-catalog.test.sql`:
  - As client: pending provider not visible in `providers`; approved one visible.
  - As client: `throws_ok('select document_number from providers')` (permission denied).
  - As provider (own row): `throws_ok` `update providers set status='aprobado'`.
  - `search_providers(cat, dist)` returns approved provider with matching service+district; excludes pending; excludes approved provider with no `provider_districts` rows (Review Focus 3); excludes approved provider with no service in that category.
  - As client: cannot read another user's `profiles` row (`is_empty`).
- [ ] **Step 2:** Run `npx supabase test db` → FAIL.
- [ ] **Step 3:** Write migration.
- [ ] **Step 4:** `npx supabase db reset && npx supabase test db` → PASS.
- [ ] **Step 5:** Commit `feat(db): catalog rls and search`.

---

### Task 3: Requests, state machine RPCs, contact reveal

**Files:**
- Create: `supabase/migrations/20261114000003_requests.sql`, `supabase/tests/database/03-requests.test.sql`

**Interfaces:**
- Consumes: Tasks 1–2.
- Produces:
  - `service_requests` RLS select: `client_id = auth.uid() or provider_id = auth.uid()`. Column select grant excludes `address`. **No insert/update grants** for authenticated — all writes via RPCs below.
  - `create_request(p_provider_id uuid, p_category_id int, p_district_id int, p_description text, p_address text, p_scheduled_at timestamptz, p_photo_urls text[]) returns uuid` — caller must be role `cliente`; provider must be `aprobado` and offer `p_category_id`; else raise `'proveedor_no_disponible'`.
  - `transition_request(p_request_id uuid, p_to request_status, p_final_price numeric default null) returns void` — allowed (else raise `'transicion_invalida'`):
    - provider: `pendiente→aceptada`, `pendiente→rechazada`, `aceptada→completada` (requires `p_final_price`, else raise `'monto_requerido'`).
    - client: `pendiente→cancelada`, `aceptada→cancelada`, `aceptada→completada` (final_price stays null).
    - On `completada`: set `commission_rate = (select commission_rate from settings)`, `completed_by` = caller role. Always set `updated_at = now()`. Lock row with `select ... for update`.
  - `set_final_price(p_request_id uuid, p_price numeric) returns void` — only that request's provider, only when `status='completada' and final_price is null`.
  - `get_request_contact(p_request_id uuid) returns table(client_name text, client_phone text, provider_phone text, address text)` — caller must be a party; client always gets `address`; phones and provider-side address only when status in (`aceptada`,`completada`), otherwise nulls.

- [ ] **Step 1:** Write `03-requests.test.sql`:
  - Client creates request to approved provider → row status `pendiente`; to pending provider → `throws_ok(..., 'proveedor_no_disponible')`.
  - As provider: `select address from service_requests` → permission denied; `get_request_contact` while pendiente → all phone/address nulls.
  - Provider accepts → `get_request_contact` as provider returns client phone + address; as client returns provider phone.
  - Client cannot accept (`transicion_invalida`); provider cannot cancel (`transicion_invalida`).
  - Provider completes without price → `monto_requerido`; with `150` → status `completada`, `commission_rate = 0.10`, `completed_by='proveedor'`.
  - Review Focus 2: set request to `expirada` (as postgres), provider `transition_request(..,'aceptada')` → `transicion_invalida`.
  - Client completes accepted request → `final_price` null; provider `set_final_price(id, 80)` works once; second call throws.
  - Unrelated third user: `get_request_contact` throws / returns empty; sees no rows in `service_requests`.
- [ ] **Step 2:** `npx supabase test db` → FAIL.
- [ ] **Step 3:** Write migration.
- [ ] **Step 4:** `npx supabase db reset && npx supabase test db` → PASS.
- [ ] **Step 5:** Commit `feat(db): request state machine and contact reveal`.

---

### Task 4: Reviews, rating/commission views, expiry job, block cascade

**Files:**
- Create: `supabase/migrations/20261114000004_reviews_views_jobs.sql`, `supabase/tests/database/04-reviews-jobs.test.sql`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces:
  - `reviews(request_id uuid pk references service_requests, rating int not null check between 1 and 5, comment text, created_at)`. RLS: select for authenticated; insert only via RPC.
  - `create_review(p_request_id uuid, p_rating int, p_comment text) returns void` — caller is the request's client and status `completada`; else `'resena_no_permitida'`. PK prevents duplicates.
  - View `provider_ratings(provider_id, avg_rating numeric(3,2), review_count bigint)`; `search_providers` replaced to join it.
  - View `provider_commissions(provider_id, display_name, month date, jobs bigint, total_final_price numeric, total_commission numeric, jobs_missing_price bigint)` grouped by `date_trunc('month', updated_at)` over `completada`; `revoke all ... from anon, authenticated`.
  - `expire_pending_requests() returns int` — sets `pendiente` older than `created_at + interval '48 hours'` to `expirada`; returns count. Scheduled `cron.schedule('expire-requests', '0 * * * *', 'select expire_pending_requests()')`.
  - Trigger on `providers` `after update of status` when new status `bloqueado`: their `pendiente`/`aceptada` requests → `cancelada`.

- [ ] **Step 1:** Write `04-reviews-jobs.test.sql`:
  - Review on `aceptada` request → `resena_no_permitida`; on completada → lives; second review same request → throws (Review Focus 5); rating 6 → throws.
  - Second `transition_request(id,'completada', 150)` on already completed → `transicion_invalida` (Review Focus 5).
  - `provider_ratings` returns correct avg for 2 reviews (4 and 5 → 4.50).
  - Request with `created_at = now() - interval '49 hours'` → `expire_pending_requests()` returns 1, status `expirada`; one at 47 h untouched.
  - Blocking provider (as postgres) → its pendiente and aceptada requests become `cancelada`, completada untouched.
  - As authenticated: `select * from provider_commissions` → permission denied; as postgres: totals for completions 100 and 200 at 0.10 → `total_commission = 30.00`.
- [ ] **Step 2:** `npx supabase test db` → FAIL.
- [ ] **Step 3:** Write migration.
- [ ] **Step 4:** `npx supabase db reset && npx supabase test db` → PASS.
- [ ] **Step 5:** Commit `feat(db): reviews, views, expiry and block cascade`.

---

### Task 5: Account deletion

**Files:**
- Create: `supabase/migrations/20261114000005_account.sql`, `supabase/tests/database/05-account.test.sql`, `supabase/functions/delete-account/index.ts`

**Interfaces:**
- Consumes: Tasks 1–4.
- Produces:
  - `anonymize_user(p_uid uuid) returns void` (`security definer`, `revoke execute from anon, authenticated` — only service role): cancels the user's open requests (as client or provider: `pendiente`/`aceptada` → `cancelada`); profile `full_name='Usuario eliminado'`, `phone='+51900000000'`, `expo_push_token=null`; if provider: `status='bloqueado'`, `document_number=null`, `bio=null`, `photo_url=null`, delete `provider_services`/`provider_districts`; null `address` on all their requests as client. Reviews and `final_price`/`commission_rate` kept.
  - Edge Function `delete-account` (POST, requires user JWT): resolves user from `Authorization` header, calls `anonymize_user` with service-role client, then `auth.admin.deleteUser(uid)`; returns `{ ok: true }` or 4xx/5xx JSON `{ error }`.

- [ ] **Step 1:** Write `05-account.test.sql` (Review Focus 4): provider with one pendiente, one aceptada, one completada (price 100) and a review → `anonymize_user` → open ones `cancelada`, completada keeps price and review, provider absent from `search_providers`, `document_number` null, profile name `Usuario eliminado`. As authenticated: `anonymize_user` → permission denied.
- [ ] **Step 2:** `npx supabase test db` → FAIL.
- [ ] **Step 3:** Write migration and Edge Function.
- [ ] **Step 4:** `npx supabase test db` → PASS. Manual: `npx supabase functions serve`, create a user, `curl -X POST -H "Authorization: Bearer <user jwt>" localhost:54321/functions/v1/delete-account` → `{"ok":true}` and user gone from `auth.users`.
- [ ] **Step 5:** Commit `feat: account deletion with anonymization`.

---

### Task 6: Push notification function

**Files:**
- Create: `supabase/functions/notify/message.ts`, `supabase/functions/notify/message.test.ts`, `supabase/functions/notify/index.ts`; Database Webhook on `service_requests` INSERT/UPDATE → `notify` (configure in a migration with `supabase_functions.http_request` trigger or in Studio; document in README).

**Interfaces:**
- Produces: `buildNotification(type: 'INSERT'|'UPDATE', record: {status: string; client_id: string; provider_id: string}, old: {status: string} | null): { to: 'client'|'provider'; title: string; body: string } | null`. `index.ts` looks up the target's `profiles.expo_push_token` and POSTs to `https://exp.host/--/api/v2/push/send`; no token → no-op 200.

- [ ] **Step 1:** Write `message.test.ts` (Deno): INSERT → `{to:'provider', title:'Nueva solicitud'}`; UPDATE pendiente→aceptada → `{to:'client', title:'Solicitud aceptada'}`; →rechazada → client "Solicitud rechazada"; →expirada → client "Solicitud expirada"; →cancelada by client → provider "Solicitud cancelada"; →completada → client "Trabajo completado" with body inviting review; UPDATE with same status (e.g. final_price set) → `null`.
- [ ] **Step 2:** `deno test supabase/functions/notify/` → FAIL.
- [ ] **Step 3:** Implement `message.ts` and `index.ts`.
- [ ] **Step 4:** `deno test supabase/functions/notify/` → PASS.
- [ ] **Step 5:** Commit `feat: push notifications on request changes`.

---

### Task 7: App core libs: Supabase client, validators, WhatsApp, request helpers

**Files:**
- Create: `src/lib/supabase.ts`, `src/lib/validators.ts`, `src/lib/whatsapp.ts`, `src/lib/requests.ts`, `src/types/db.ts` (generated), `__tests__/validators.test.ts`, `__tests__/whatsapp.test.ts`, `__tests__/requests.test.ts`

**Interfaces:**
- Produces:
  - `supabase` — `createClient<Database>(url, anonKey, { auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false } })`.
  - `isValidDni(s: string): boolean`, `isValidRuc(s: string): boolean`, `normalizePeruPhone(input: string): string | null`.
  - `whatsappUrl(e164: string, text?: string): string` → `https://wa.me/51987654321?text=<encoded>`.
  - `statusLabel(s: RequestStatus): string` → `pendiente:'Pendiente'`, `aceptada:'Aceptada'`, `rechazada:'Rechazada'`, `cancelada:'Cancelada'`, `expirada:'Expirada'`, `completada:'Completada'`.
  - `errorMessage(e: { message?: string }): string` maps `transicion_invalida`→`'Esta solicitud ya no está disponible'`, `proveedor_no_disponible`→`'Este proveedor ya no está disponible'`, `monto_requerido`→`'Ingresa el monto cobrado'`, `resena_no_permitida`→`'No puedes reseñar esta solicitud'`, default `'Ocurrió un error, intenta de nuevo'`.
  - Typed wrappers: `createRequest(input)`, `transitionRequest(id, to, finalPrice?)`, `setFinalPrice(id, price)`, `getRequestContact(id)`, `createReview(id, rating, comment)`, `searchProviders(categoryId, districtId)` — each `supabase.rpc(...)`, throwing on `error`.

- [ ] **Step 1:** Write tests:
  - `normalizePeruPhone`: `'987 654 321'`, `'987-654-321'`, `'51987654321'`, `'+51 987654321'` → `'+51987654321'`; `'014567890'`, `'98765432'`, `'887654321'`, `''` → `null` (Review Focus 1).
  - `isValidDni('12345678')` true, `'1234567'` false, `'1234567a'` false; `isValidRuc('20123456789')` true, `'10123456789'` true, `'30123456789'` false, `'2012345678'` false.
  - `whatsappUrl('+51987654321', 'Hola')` → `'https://wa.me/51987654321?text=Hola'`.
  - `errorMessage({message:'... transicion_invalida ...'})` → `'Esta solicitud ya no está disponible'`; unknown → default.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Generate types `npx supabase gen types typescript --local > src/types/db.ts`; implement libs.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat(app): core libs`.

---

### Task 8: Auth, onboarding and role routing

**Files:**
- Create: `app/_layout.tsx`, `app/login.tsx`, `app/onboarding/role.tsx`, `app/onboarding/client.tsx`, `app/onboarding/provider.tsx`, `app/settings.tsx`, `src/lib/push.ts`

**Interfaces:**
- Consumes: Task 7 libs.
- Produces:
  - Root gate: no session → `/login`; session but no `profiles` row → `/onboarding/role`; role `cliente` → `/(client)`; role `proveedor` → `/(provider)`.
  - Login: email+password sign-up/sign-in; "Continuar con Google" via `supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: Linking.createURL('/'), skipBrowserRedirect: true } })` + `WebBrowser.openAuthSessionAsync` + `exchangeCodeForSession` / `setSession`.
  - Client onboarding: full name, phone (validated with `normalizePeruPhone`), consent checkbox linking privacy policy URL (from `app.json` `extra.privacyPolicyUrl`, placeholder) → insert `profiles` with `consent_version` from `settings.privacy_policy_version`.
  - Provider onboarding: same + type toggle, display name (razón social for empresa), DNI/RUC (validated), bio, photo (upload to `avatars/<uid>/...`) → insert `profiles` + `providers`.
  - `registerPushToken(): Promise<void>` — asks permission, gets Expo push token, updates `profiles.expo_push_token`; called after profile exists.
  - Settings: logout; "Eliminar mi cuenta" with confirmation → `supabase.functions.invoke('delete-account')` → sign out.

- [ ] **Step 1:** Implement screens.
- [ ] **Step 2:** Manual verification on Android emulator (`npx expo start --android`) against local Supabase: sign up as client → lands on client home; second account as provider with DNI `1234567` shows error, `12345678` succeeds → provider home shows "en revisión"; Google login opens browser and returns; delete account returns to login and user no longer exists in Studio.
- [ ] **Step 3:** `npm test` → PASS (no regressions).
- [ ] **Step 4:** Commit `feat(app): auth, onboarding, settings`.

---

### Task 9: Provider area: profile editing, pending notice, inbox, request detail

**Files:**
- Create: `app/(provider)/_layout.tsx`, `app/(provider)/index.tsx`, `app/(provider)/profile.tsx`, `app/(provider)/request/[id].tsx`

**Interfaces:**
- Consumes: Task 7 wrappers, Task 2 grants (explicit column lists).
- Produces:
  - `index`: if own `providers.status='pendiente'` → banner "Tu perfil está en revisión"; `bloqueado` → "Tu cuenta está suspendida". Inbox list of own requests grouped Pendientes / Aceptadas / Historial with `statusLabel`; pull to refresh.
  - `profile`: edit bio/photo; toggle categories with `price_from`; multi-select districts (writes `provider_services` / `provider_districts`).
  - `request/[id]`: description, photos (signed URLs from `request-photos`), scheduled date; pendiente → Aceptar / Rechazar; aceptada → contact block from `getRequestContact` (name, phone, address, "Abrir WhatsApp" via `whatsappUrl`) + "Marcar completado" asking monto (must parse as number > 0); completada without price → "Registrar monto" (`setFinalPrice`). Errors shown with `errorMessage` then refetch (Review Focus 2).

- [ ] **Step 1:** Implement screens.
- [ ] **Step 2:** Manual verification: approve provider in Studio; add 2 categories + 3 districts; with a client-created request (via SQL or Task 10), accept → contact visible + WhatsApp opens; in Studio set another request to `expirada`, then tap Aceptar on stale screen → "Esta solicitud ya no está disponible" and list refreshes; complete with monto `150`.
- [ ] **Step 3:** Commit `feat(app): provider area`.

---

### Task 10: Client area: catalog, request creation, my requests, review

**Files:**
- Create: `app/(client)/_layout.tsx`, `app/(client)/index.tsx`, `app/(client)/providers.tsx`, `app/(client)/provider/[id].tsx`, `app/(client)/request/new.tsx`, `app/(client)/requests.tsx`, `app/(client)/request/[id].tsx`

**Interfaces:**
- Consumes: Task 7 wrappers.
- Produces:
  - `index`: category grid + district picker (persist last district in AsyncStorage) → `providers?category=&district=`.
  - `providers`: `searchProviders` list (name, photo, "Desde S/ X", stars + count); empty state "Aún no hay proveedores en tu distrito para este servicio".
  - `provider/[id]`: bio, services with prices, districts, reviews; "Solicitar servicio" → `request/new?provider=&category=&district=`.
  - `request/new`: description (required), date/time (future only), address (required), up to 3 photos via `expo-image-picker` uploaded to `request-photos/<uid>/<uuid>.jpg` → `createRequest`.
  - `requests`: list with `statusLabel`.
  - `request/[id]`: pendiente/aceptada → "Cancelar"; aceptada → provider phone + WhatsApp + "Marcar como completado"; rechazada/expirada → "Elegir otro proveedor" → `providers` with same category/district; completada without review → 1–5 stars + comment → `createReview`; disable submit buttons while in flight (Review Focus 5).

- [ ] **Step 1:** Implement screens.
- [ ] **Step 2:** Manual end-to-end on emulator with two accounts (client + approved provider): search → request with 2 photos → provider receives push and accepts → client sees phone/WhatsApp → provider completes with 150 → client reviews 5★ → rating shows in list. Expire a request via SQL `update ... set created_at = now() - interval '49 hours'; select expire_pending_requests();` → "Elegir otro proveedor" works.
- [ ] **Step 3:** `npm test` and `npx supabase test db` → PASS.
- [ ] **Step 4:** Commit `feat(app): client area`.

---

### Task 11: Android release build

**Files:**
- Create/Modify: `eas.json`, `app.json` (name "BigKid", `android.package` e.g. `pe.bigkid.app` — owner confirms, `scheme: "bigkid"`, notification icon, `extra.privacyPolicyUrl`), `README.md` (setup, Studio admin how-to: approve/block providers, edit `settings.commission_rate`, read `provider_commissions`).

- [ ] **Step 1:** Create hosted Supabase project; `npx supabase link` and `npx supabase db push`; deploy functions; configure Google OAuth provider and redirect URL `bigkid://`; set webhook to hosted `notify`.
- [ ] **Step 2:** `eas build -p android --profile preview` → install APK on a real device; repeat the Task 10 end-to-end against hosted backend.
- [ ] **Step 3:** `eas build -p android --profile production` (AAB) ready for Play Console internal testing. Blocked on owner: privacy policy text/URL, data-request contact, Play developer account.
- [ ] **Step 4:** Commit `chore: android release config and admin readme`.
