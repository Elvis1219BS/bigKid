# BigKid — Marketplace de servicios para el hogar (MVP)

Fecha: 2026-11-14 · Estado: borrador para aprobación

## 1. Intención

App móvil que conecta a personas que necesitan servicios del hogar (gasfitería/plomería, limpieza, electricidad, etc.) con proveedores que los ofrecen. El dueño del producto actúa como plataforma intermediaria (modelo Airbnb). Esta primera versión es un **MVP para validar** que los clientes piden servicios y que los proveedores responden, con pocos proveedores aprobados manualmente, lanzado en Lima (supuesto, a confirmar).

Éxito del MVP: clientes reales envían solicitudes, proveedores las aceptan y completan, y se dejan reseñas.

## 2. Objetivos, no-objetivos y anti-objetivos

**Objetivos**
- Registro de clientes y de proveedores (independientes con DNI o empresas con RUC) en una sola app.
- Catálogo por categoría y distrito; el cliente elige proveedor y le envía una solicitud.
- El proveedor acepta/rechaza y marca como completado; el cliente califica.
- El admin aprueba o bloquea proveedores antes de que aparezcan en el catálogo.

**No-objetivos (fuera del MVP)**
- Pagos dentro de la app y cobro automático de comisión (el cliente paga en efectivo/Yape directo al proveedor; el admin cobra la comisión al proveedor por fuera, usando lo registrado en la app).
- iOS (el MVP es solo Android; iOS en una fase posterior, lo que implicará Apple Sign-In y cuenta de Apple Developer).
- Chat interno (se coordina por WhatsApp/teléfono tras aceptar).
- Mapas, geolocalización, seguimiento en tiempo real.
- Modelo de pedido abierto (Uber) o cotizaciones múltiples.
- Panel de admin propio (se usa Supabase Studio).
- Multi-ciudad, multi-idioma (solo español, solo Lima).

**Anti-objetivos (sería un fracaso aunque funcione)**
- Exponer datos de contacto o dirección de un cliente a un proveedor que no aceptó su solicitud.
- Que aparezcan en el catálogo proveedores no aprobados.
- Un registro de proveedor tan largo que los proveedores abandonen.

## 3. Restricciones

- Presupuesto mínimo: planes gratuitos de Supabase y Expo hasta tener tracción; Google Play Developer ($25 único pago).
- Una sola app; el MVP se publica solo en Android (Play Store). El código es Expo, así que iOS queda abierto sin reescribir.
- Datos personales (DNI, teléfono, dirección) sujetos a la Ley 29733 de protección de datos personales (Perú): pedir consentimiento en el registro y no exponerlos más allá de lo necesario.

## 4. Enfoques considerados

**Modelo de marketplace**
- A) **Catálogo (Airbnb)** — *elegido*. El cliente navega proveedores y elige. Lo más simple, sirve a empresas e independientes, el admin puede poblar el catálogo a mano.
- B) Pedido abierto (Uber). Requiere asignación y notificaciones en tiempo real; si nadie acepta, mala experiencia. Posible fase 2.
- C) Cotizaciones. Más lento y más pantallas.

**Stack**
- 1) **Expo (React Native, TypeScript) + Supabase** — *elegido*. Auth, Postgres, Storage y permisos por fila (RLS) sin backend propio; Postgres encaja con datos relacionales y filtros.
- 2) Flutter + Firebase. Igual de rápido, pero Firestore complica relaciones y filtros combinados.
- 3) Expo + backend propio (NestJS + Postgres). Doble de trabajo sin beneficio para un MVP.

**Apps**: una sola app con selección de rol al registrarse — *elegido* — en vez de dos apps.

## 5. Diseño

### 5.1 Roles
- **Cliente**: busca y solicita servicios.
- **Proveedor**: tipo `independiente` (nombre, DNI 8 dígitos, foto) o `empresa` (razón social, RUC 11 dígitos, logo). Mismo perfil de servicios para ambos.
- **Admin**: el dueño; opera desde Supabase Studio.

Un usuario tiene un solo rol en el MVP (cliente o proveedor), elegido al registrarse.

### 5.2 Flujos

**Cliente**
1. Registro/login (email+contraseña o Google). Elige "Busco servicios". Nombre, teléfono y aceptación de la política de privacidad.
2. Elige categoría y distrito.
3. Lista de proveedores aprobados que cubren esa categoría y distrito: nombre, foto, precio referencial, calificación promedio y nº de reseñas.
4. Perfil del proveedor: descripción, servicios con precio referencial, distritos, reseñas.
5. Envía solicitud: categoría, descripción, fecha/hora deseada, dirección, distrito, fotos opcionales (máx. 3).
6. "Mis solicitudes" con estado. Puede cancelar mientras esté pendiente o aceptada. Al ser aceptada ve el teléfono del proveedor y un botón de WhatsApp.
7. Si una solicitud se rechaza o expira, botón "Elegir otro proveedor" que vuelve a la lista de esa categoría y distrito.
8. Puede marcar una solicitud aceptada como completada si el proveedor no lo hizo (sin monto; ver comisión).
9. Tras `completada`, puede dejar una reseña (1–5 estrellas + comentario), una por solicitud.
10. Puede eliminar su cuenta desde la app (Ley 29733 y requisito de Google Play).

**Proveedor**
1. Registro/login. Elige "Ofrezco servicios", luego tipo (independiente/empresa), datos correspondientes, teléfono y aceptación de la política de privacidad. Todo proveedor se registra él mismo; el admin puede ayudarle, pero no existen proveedores sin cuenta.
2. Arma perfil: descripción, foto/logo, categorías con precio referencial, distritos que cubre.
3. Queda en estado `pendiente` (ve un aviso "en revisión") hasta aprobación.
4. Ya aprobado: bandeja de solicitudes. Acepta o rechaza las pendientes.
5. Al aceptar ve teléfono y dirección del cliente y un botón para abrir WhatsApp.
6. Marca como completada ingresando el **monto cobrado al cliente** (obligatorio, en soles).
7. Puede eliminar su cuenta desde la app.

**Admin (Supabase Studio)**
- Cambia `providers.status` a `aprobado` / `bloqueado`. Al bloquear, sus solicitudes `pendiente` y `aceptada` pasan a `cancelada`.
- Gestiona categorías y distritos.
- Consulta solicitudes, reseñas y la vista de comisiones para cobrarlas por fuera.

### 5.2.1 Comisión
- Modelo: **porcentaje del monto de cada trabajo completado**.
- Al completar, el proveedor registra `final_price`. En ese momento se guarda en la solicitud la `commission_rate` vigente (tomada de una tabla de configuración de una fila, editable por el admin), para que un cambio de tasa no altere trabajos pasados.
- Vista `provider_commissions`: por proveedor y mes, suma de `final_price` y de `final_price * commission_rate`.
- Si la completa el cliente, `final_price` queda vacío y el proveedor puede llenarlo después; el admin ve esas solicitudes como "monto pendiente".

### 5.3 Estados de una solicitud

```
pendiente ──aceptar──▶ aceptada ──completar (proveedor o cliente)──▶ completada
    │                     │
    ├─rechazar─▶ rechazada │
    ├─48 h sin respuesta─▶ expirada
    └─cancelar─▶ cancelada ◀─cancelar (cliente) / bloqueo del proveedor
```
Transiciones válidas solo esas; las aplica la base de datos (no solo la app). La expiración la hace un job programado (pg_cron) cada hora.

### 5.4 Modelo de datos (Postgres)

- `profiles` (id = auth.users.id, role: `cliente|proveedor`, full_name, phone, consent_version, consent_at, created_at)
- `settings` (fila única: commission_rate, privacy_policy_version)
- `providers` (profile_id PK/FK, type: `independiente|empresa`, display_name, document_number, bio, photo_url, status: `pendiente|aprobado|bloqueado`)
- `categories` (id, name, icon)
- `districts` (id, name) — sembrada con los distritos de Lima Metropolitana
- `provider_services` (provider_id, category_id, price_from, description) PK compuesta
- `provider_districts` (provider_id, district_id) PK compuesta
- `service_requests` (id, client_id, provider_id, category_id, district_id, description, address, scheduled_at, status: `pendiente|aceptada|rechazada|cancelada|expirada|completada`, photo_urls[], final_price, commission_rate, completed_by, created_at, updated_at)
- `reviews` (request_id PK/FK, rating 1–5, comment, created_at)
- Vista `provider_ratings` (provider_id, avg_rating, review_count)
- Vista `provider_commissions` (provider_id, month, total_final_price, total_commission) — solo admin

Storage: bucket público `avatars` (fotos/logos), bucket privado `request-photos`.

### 5.5 Seguridad (RLS — límite de confianza)

- Catálogo: cualquiera autenticado ve solo `providers` con `status = aprobado`, y nunca `document_number`.
- Un proveedor no puede cambiar su propio `status` (solo admin/service role).
- `service_requests`: el cliente ve las suyas; el proveedor ve las dirigidas a él. Teléfono y dirección del cliente visibles al proveedor, y teléfono del proveedor visible al cliente, solo si `status IN (aceptada, completada)`.
- Transiciones de estado validadas en la BD (función/trigger): solo el proveedor acepta/rechaza; proveedor o cliente completan; solo el cliente cancela; expiración y cancelación por bloqueo solo vía sistema/admin. `final_price` solo lo escribe el proveedor, y `commission_rate` solo la BD.
- Comisiones y `settings` solo visibles/editables por admin.
- Eliminación de cuenta: Edge Function que borra el usuario de auth y anonimiza sus datos personales (nombre, teléfono, documento, dirección), conservando solicitudes y montos para la contabilidad de comisiones.
- Solo se puede crear solicitud a proveedores aprobados.
- Reseña: solo el cliente de esa solicitud, solo si está `completada`, una vez.
- Validación de DNI (8 dígitos) y RUC (11 dígitos, empieza en 10 o 20) en BD y app.

### 5.6 Notificaciones
Push con Expo Notifications: al proveedor cuando recibe una solicitud; al cliente cuando cambia el estado. Disparadas desde un Database Webhook/Edge Function de Supabase.

## 6. Decisiones del dueño
- MVP primero.
- Modelo catálogo (A).
- Proveedores independientes y empresas con RUC.
- Una sola app; Expo + Supabase.
- Pagos fuera de la app.
- Comisión: porcentaje de cada trabajo, con el monto registrado por el proveedor al completar.
- Lanzamiento solo en Android (Play Store).

## 7. Llamadas mías (corregibles)
- Login email+contraseña y Google (Apple Sign-In cuando llegue iOS).
- Sin chat; contacto por WhatsApp en ambos sentidos tras aceptar.
- Todo proveedor tiene cuenta propia; no hay proveedores "offline".
- Solicitudes pendientes expiran a las 48 h; el cliente puede elegir otro proveedor en un toque.
- El cliente puede marcar como completada si el proveedor no lo hace.
- Bloquear a un proveedor cancela sus solicitudes abiertas.
- Consentimiento: un checkbox en el registro, guardando versión y fecha. **El texto de la política de privacidad y el contacto para solicitudes de datos los provee el dueño antes del lanzamiento.**
- Eliminación de cuenta en la app, anonimizando en vez de borrar solicitudes.
- Admin vía Supabase Studio.
- Un rol por usuario.
- Máx. 3 fotos por solicitud.

## 8. Queda a criterio del constructor
- Librería de UI, navegación (expo-router sugerido), manejo de estado.
- Estructura de carpetas y estrategia de tests (al menos tests de las políticas RLS y transiciones de estado).
- Diseño visual.
