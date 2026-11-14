# Bigkid v2: inicio del cliente, catálogo con precios, cotización, visita técnica y seguimiento

Fecha: 2026-11-14 · Estado: borrador para aprobación
Base: MVP descrito en `2026-11-14-marketplace-servicios-design.md` (rama `feat/mvp`, ya desplegado en Supabase `njwthjfyxflyydydzqxi` y probado como APK y en Expo Go).

## 1. Intención

Tras probar el MVP, el dueño pide:
1. Una pantalla de inicio del cliente más atractiva, con figuras y efectos, desde la que se pueda **guardar la dirección**, y con los servicios mostrados en una cuadrícula tipo **cubeta de hielo**, cada cuadro con un ícono minimalista.
2. Que los proveedores definan **precios por servicio** y **coticen cada caso**. Los precios finales quedan en la app. **No se compite con WhatsApp**: no hay chat ni costo de mensajería, y la conversación ocurre en el WhatsApp comercial del proveedor.
3. Que los casos que no se pueden cotizar con fotos pasen por una **visita técnica con costo**, para que el precio final siempre sea uno que el cliente aceptó en la app.
4. Una pestaña de **seguimiento del servicio** para el cliente, una vez cerrado el trato.

## 2. Objetivos, no-objetivos y anti-objetivos

**Objetivos**
- El inicio del cliente sigue el diseño B elegido en los bocetos: un bloque negro arriba con el saludo y la dirección activa, una cuadrícula de 2 columnas con cuadros grandes y un ícono de línea por categoría, y una barra de pestañas inferior **negra**.
- El cliente gestiona **direcciones guardadas** y elige la activa. El distrito de la dirección activa filtra la búsqueda.
- El proveedor gestiona un **catálogo de servicios** (categoría, nombre, precio, descripción y activo), un **WhatsApp comercial** y un **costo de visita técnica** por defecto.
- Ante una solicitud, el proveedor **cotiza directo** o **propone una visita técnica** con su costo. Después de la visita, cotiza en la app.
- **El monto final es siempre igual a la cotización aceptada**, salvo en el cierre con solo visita (5.1).
- **Seguimiento** con línea de tiempo. Cada paso lo marca el proveedor y se notifica por push.
- Botón "Escribir por WhatsApp" en ambos sentidos, mediante un enlace `wa.me` con un mensaje prellenado que menciona la solicitud, sin costo.

**No-objetivos**: chat en la app, API de WhatsApp Business, mapa o GPS, pagos en la app, contraofertas del cliente, edición del monto final.

**Anti-objetivos**
- Que el cliente pague un monto que no aceptó en la app.
- Que el contacto (teléfono, dirección, WhatsApp) se revele antes de que el cliente acepte una cotización o una visita.
- Que el inicio vuelva a ser una lista larga de distritos.

## 3. Restricciones

- Mismo stack: Expo SDK 58 + expo-router (rutas en `src/app/`), Supabase. Las reglas viven en Postgres (RLS, permisos por columna y RPCs `security definer`) y la app no escribe `service_requests` directamente.
- Sin dependencias nuevas de UI: `@expo/vector-icons` (incluido con Expo) y `Animated` o `react-native-reanimated` (ya instalado). Debe funcionar en Expo Go (iOS) y como APK.
- Paleta de marca de `src/components/ui.tsx`.
- **El dueño autorizó borrar los datos de prueba** de la nube: solicitudes, cotizaciones, servicios ofrecidos y reseñas. Se conservan las cuentas, los perfiles, los proveedores, las categorías y los distritos. Las migraciones ya aplicadas no se editan: todo cambio va en migraciones nuevas.

## 4. Enfoques considerados

- **Ampliar la máquina de estados de `service_requests` y agregar una tabla `quotes`.** *Elegido.* Reutiliza las RPCs, las notificaciones, la expiración y las comisiones ya probadas.
- Mantener los estados del MVP y agregar una columna `progreso`. Se descartó porque habría dos campos que deben mantenerse coherentes.
- Para la cotización: **tarjeta en la app más WhatsApp por enlace**, *elegida*. Acordar por WhatsApp y registrar después se descartó porque no deja registro. La API de WhatsApp Business se descartó por su costo.
- Para los casos complejos: **visita técnica con costo, descontado si se hace el trabajo** (*elegida por el dueño*). Se descartaron: sumar el costo de la visita siempre, la visita gratis, y permitir que el monto final difiera de la cotización con confirmación del cliente.

## 5. Diseño

### 5.1 Estados de una solicitud

```
                 ┌─cotizar(prov)──────────────────────────────▶ cotizada ─aceptar(cli)─▶ confirmada ─▶ en_camino ─▶ en_curso ─terminar(prov)─▶ completada
pendiente ───────┤                                                ▲  │ rechazar(cli): re-cotización si quedan intentos (≤2), si no cierre
                 └─proponer_visita(prov, costo)─▶ visita_propuesta ─aceptar(cli)─▶ visita_agendada ─▶ visita_en_camino ─▶ visita_realizada ─cotizar(prov)─┘
pendiente ─rechazar(prov)─▶ rechazada        visita_propuesta ─rechazar(cli)─▶ rechazada
```
- **Flujo directo**: si el cliente rechaza la cotización y quedan intentos, vuelve a `pendiente`. Si no quedan, pasa a `rechazada`.
- **Flujo con visita**: si el cliente rechaza la cotización posterior a la visita y quedan intentos, vuelve a `visita_realizada`. Si no quedan, se produce el **cierre con solo visita**: estado `completada`, `final_price = visit_fee`, `outcome = 'solo_visita'`. Lo mismo pasa si el cliente cancela en `visita_realizada` o en `cotizada` después de la visita. La reseña está permitida.
- **Costo de la visita (opción a)**: si el cliente acepta la cotización posterior a la visita, el precio cotizado **ya incluye** la visita. Al terminar, `final_price = quoted_price` y `outcome = 'trabajo'`.
- **Monto final**: `complete_request` no recibe monto. Lo fija la base: `quoted_price`, o `visit_fee` en el cierre con solo visita. La comisión es `final_price * commission_rate`, como hoy.
- **Cancelación del cliente**: permitida, sin costo, en `pendiente`, `cotizada` (flujo directo), `visita_propuesta`, `visita_agendada`, `visita_en_camino`, `confirmada` y `en_camino`. Después de la visita, cancelar equivale al cierre con solo visita. No se puede cancelar en `en_curso`.
- **Trabajo trabado**: si una solicitud lleva más de 48 h en `en_curso` (desde `started_at`), el cliente ve "Reportar problema". Al usarlo la solicitud pasa a `cancelada` con `flagged = true`, para revisión del admin.
- **Expiración (cron horario)**:
  - `pendiente` sin acción del proveedor durante 48 h desde que entró en ese estado (`status_changed_at`; el plazo se reinicia si vuelve a `pendiente`) → `expirada`.
  - `cotizada` o `visita_propuesta` sin respuesta del cliente durante 48 h → `expirada`. Si es una cotización posterior a la visita → cierre con solo visita.
  - En todos los casos la cotización vigente pasa a `expirada`.
- **Bloqueo o eliminación del proveedor**: cancela todos los estados no terminales.
- Estados terminales: `completada`, `rechazada`, `cancelada`, `expirada`. El estado `aceptada` del MVP desaparece. El cliente ya no completa: solo lo hace el proveedor o el sistema.

### 5.2 Modelo de datos (migración nueva; antes se borran los datos de prueba)

- `provider_offerings`: id, provider_id, category_id, name (3–60 caracteres), price (> 0 y ≤ 100000), description (≤ 300 caracteres, opcional), active (por defecto true), created_at. **Sin borrado**: no se otorga permiso de delete y solo se desactiva. Reemplaza a `provider_services`, que se elimina.
- `providers`: se agregan `whatsapp` (opcional, formato `^\+519\d{8}$`) y `visit_fee` (opcional, mayor que 0 y como máximo 1000). Ambos los edita el propio proveedor.
- `client_addresses`: id, client_id, label (1–30 caracteres), address, district_id, reference (opcional), is_default, created_at. Como máximo una predeterminada por cliente (índice único parcial). **La dirección activa es la predeterminada**: elegirla en el inicio la marca como predeterminada (RPC `set_default_address`). Si se borra la predeterminada, pasa a serlo la más reciente. CRUD solo de las propias direcciones.
- `service_requests`:
  - se agregan `offering_id`, `offering_name` y `offering_price` (estos dos últimos guardan el nombre y el precio del momento);
  - `address_id` es opcional y `address` sigue siendo una copia del texto;
  - se agregan `visit_fee` (el valor acordado), `quoted_price`, `final_price` (ya existe), `outcome` (`trabajo|solo_visita`, opcional), `flagged` (por defecto false) y `status_changed_at`;
  - marcas de tiempo por paso: `visit_scheduled_at`, `visit_on_way_at`, `visited_at`, `confirmed_at`, `on_way_at`, `started_at`, `completed_at`;
  - el enum `request_status` queda con: `pendiente, visita_propuesta, visita_agendada, visita_en_camino, visita_realizada, cotizada, confirmada, en_camino, en_curso, completada, rechazada, cancelada, expirada`.
- `quotes`: id, request_id, price (> 0 y ≤ 100000), note (≤ 200 caracteres), after_visit (bool), status (`vigente|aceptada|rechazada|reemplazada|expirada`), created_at. Como máximo 2 cotizaciones por solicitud, contando juntas las directas y las posteriores a la visita. Las partes pueden leerlas y solo se escriben vía RPC.
- Mes de la comisión: se calcula con `completed_at` en hora de Lima (cambia la vista `provider_commissions`).

### 5.3 RPCs (todas `security definer`, `search_path=public`, con verificación de `auth.uid()` nulo y ejecutables solo por `authenticated`)

| RPC | Quién | Desde → hasta |
|---|---|---|
| `create_request(p_offering_id, p_description, p_address_id, p_scheduled_at, p_photo_urls)` | cliente | → `pendiente`. El servicio debe estar activo y el proveedor aprobado y cubriendo el distrito de la dirección. Se mantienen las validaciones de fotos y fecha. |
| `send_quote(p_request_id, p_price, p_note)` | proveedor | `pendiente`/`visita_realizada` → `cotizada`. Falla con `limite_cotizaciones` si ya hay 2. Las cotizaciones vigentes anteriores pasan a `reemplazada`. |
| `propose_visit(p_request_id, p_fee)` | proveedor | `pendiente` → `visita_propuesta`. `p_fee` por defecto es `providers.visit_fee`. Falla con `costo_visita_requerido` si no hay costo. |
| `respond_quote(p_request_id, p_accept)` | cliente | `cotizada` → `confirmada` (registra `quoted_price` y `confirmed_at`), o reglas de rechazo (5.1). |
| `respond_visit(p_request_id, p_accept)` | cliente | `visita_propuesta` → `visita_agendada` o `rechazada`. |
| `advance_request(p_request_id, p_to)` | proveedor | `visita_agendada→visita_en_camino→visita_realizada`, `confirmada→en_camino→en_curso`, con su marca de tiempo. |
| `complete_request(p_request_id)` | proveedor | `en_curso` → `completada`: `final_price = quoted_price`, `outcome='trabajo'`, se registra la comisión vigente y `completed_at`. |
| `cancel_request(p_request_id)` | cliente | según 5.1, con cierre con solo visita cuando corresponde. |
| `report_problem(p_request_id)` | cliente | `en_curso` con más de 48 h → `cancelada`, `flagged=true`. |
| `reject_request(p_request_id)` | proveedor | `pendiente` → `rechazada`. |
| `get_request_contact` | partes | revela el contacto en `visita_agendada` o después (estados no terminales posteriores a la aceptación, más `completada`): el teléfono y la dirección del cliente, y el WhatsApp (o en su defecto el teléfono) del proveedor. |
| `search_providers(p_category_id, p_district_id)` | autenticado | proveedores aprobados con al menos un servicio activo en la categoría y cobertura en el distrito, con `min_price`, `visit_fee` y su calificación. |
| `set_default_address(p_address_id)` | cliente | marca su dirección como predeterminada. |

- `transition_request` y `set_final_price` se eliminan. Se actualizan `anonymize_user`, `expire_pending_requests`, el bloqueo en cascada y `provider_reviews` (la reseña sigue permitida solo en `completada`, incluido el cierre con solo visita).
- Códigos de error nuevos, con su texto en español en `errorMessage`: `limite_cotizaciones`, `costo_visita_requerido`, `servicio_no_disponible`, `direccion_invalida`.

### 5.4 Notificaciones

El trigger existente en `service_requests` basta: un INSERT es una solicitud nueva y un UPDATE que vuelve a `pendiente` o a `visita_realizada` es un rechazo de cotización. `notify/message.ts` mapea:

| Evento | Destinatario | Título |
|---|---|---|
| INSERT | proveedor | Nueva solicitud |
| → cotizada | cliente | Tienes una cotización |
| → visita_propuesta | cliente | Te proponen una visita técnica |
| → visita_agendada | proveedor | Visita aceptada |
| → visita_en_camino / en_camino | cliente | Tu proveedor va en camino |
| → visita_realizada (desde visita_en_camino) | cliente | Visita realizada: pronto recibirás la cotización |
| cotizada → pendiente / visita_realizada | proveedor | Cotización rechazada |
| → confirmada | proveedor | Cotización aceptada |
| → en_curso | cliente | Trabajo iniciado |
| → completada | cliente | Servicio terminado: deja tu reseña (en el cierre con solo visita: "Visita cerrada") |
| → rechazada / expirada | cliente y proveedor; excepción: rechazada tras rechazo del cliente (desde cotizada/visita_propuesta) avisa solo al proveedor | como hoy |
| → cancelada | ambos | como hoy |

### 5.5 App: cliente

- **Pestañas inferiores negras**: Inicio · Seguimiento · Historial · Cuenta. Cuenta incluye las direcciones, los ajustes y la eliminación de cuenta.
- **Inicio (diseño B)**: bloque negro con "Hola, {nombre}", "¿Qué necesitas arreglar hoy?", un aro decorativo y la **dirección activa** como selector (lista de direcciones con "+ Agregar dirección"). Debajo, una cuadrícula de 2 columnas con un cuadro por categoría (ícono de línea y nombre, sombra inferior que se hunde al tocar). Si no hay dirección, se invita a agregar una antes de buscar.
- **Proveedores de una categoría**: filtrados por el distrito de la dirección activa. Cada uno muestra "Desde S/ {min_price}", "Visita S/ {visit_fee}" (si tiene) y su calificación. Si nadie atiende el distrito, aparece el aviso "Aún no hay proveedores en {distrito}".
- **Perfil del proveedor**: sus servicios activos de la categoría y sus reseñas. Al elegir un servicio se abre "Nueva solicitud" (el servicio queda fijo, con descripción obligatoria, hasta 3 fotos, día y hora, y la dirección activa, que se puede cambiar).
- **Seguimiento**: solicitudes en estados no terminales. El detalle muestra una tarjeta de acción según el estado: cotización vigente → [Aceptar] [Rechazar] con el precio y la nota; visita propuesta → [Aceptar visita S/ X] [Rechazar]. Muestra también la **línea de tiempo** de los pasos que aplican (con visita o sin ella), cada uno con su hora; "Escribir por WhatsApp" desde que hay contacto; "Cancelar" cuando se permite (avisando si se cobrará la visita); y "Reportar problema" cuando aplica.
- **Historial**: las solicitudes terminales. Una `completada` sin reseña muestra el formulario. Una `rechazada` o `expirada` muestra **"Elegir otro proveedor"**, que crea una solicitud nueva en la misma categoría con la descripción y las fotos prellenadas (las fotos se reutilizan por su ruta; no hace falta una RPC de clonado).

### 5.6 App: proveedor

- Pestañas negras: Solicitudes (`pendiente`, `visita_propuesta`, `cotizada`) · En curso (estados de visita, `confirmada`, `en_camino`, `en_curso`) · Servicios · Cuenta (perfil, distritos, WhatsApp comercial, costo de visita y ajustes).
- **Solicitud nueva**: el servicio, la descripción, las fotos, la fecha y el precio del servicio guardado. Acciones: **Cotizar** (precio prellenado con `offering_price` y nota opcional), **Proponer visita** (costo prellenado con su `visit_fee`) y **Rechazar**. Si ya envió algo, ve el estado "esperando respuesta". Si se lo rechazaron y queda un intento, puede volver a cotizar.
- **En curso**: la misma línea de tiempo, con un botón grande para el siguiente paso ("Voy en camino a la visita" → "Visita realizada" → "Enviar cotización" → … → "Voy en camino" → "Empecé el trabajo" → "Terminé"). "Terminé" muestra el monto final (igual a la cotización) solo como confirmación, sin poder editarlo. Incluye "WhatsApp del cliente".
- **Servicios**: lista con alta, edición y activar/desactivar.

### 5.7 Marca y efectos

- Ícono por categoría, en un mapa de constantes en la app según el nombre de la categoría, con un ícono genérico si no hay coincidencia. Ejemplos: Carpintería → `hammer-screwdriver`, Cerrajería → `key-variant`, Gasfitería → `water-outline`, Electricidad → `flash-outline`, Limpieza → `broom`, Pintura → `format-paint`, Jardinería → `leaf`.
- Al tocar un cuadro: escala de 0.97 y la sombra baja. Círculos suaves de fondo en el inicio y el login. Entrada suave del bloque negro. Todo con APIs ya instaladas.

## 6. Decisiones del dueño
- El inicio del cliente usa el diseño B, con la barra inferior en negro.
- Precio por servicio en un catálogo del proveedor, más la descripción y las fotos para cotizar.
- El contacto va por el WhatsApp comercial, sin chat en la app y sin costo de mensajería.
- La cotización es una tarjeta en la app y los precios finales se registran en la app.
- Los casos particulares van a una **visita técnica con costo**. Si se hace el trabajo, el costo se descuenta (va incluido en la cotización). Si no, se cobra solo la visita.
- Pestaña de seguimiento.
- Se amplía la máquina de estados.
- Se autoriza borrar los datos de prueba de la nube.

## 7. Decisiones mías (corregibles)
- Máximo 2 cotizaciones por solicitud (las directas y las posteriores a la visita cuentan juntas).
- Monto final igual a la cotización aceptada, sin posibilidad de editarlo.
- Cancelación sin costo hasta "en camino". Después de la visita, cancelar equivale a pagar solo la visita.
- "Reportar problema" tras 48 h en curso, con la marca para revisión del admin.
- Expiración a las 48 h en cada espera, con el plazo que se reinicia al volver a `pendiente`.
- Si el cliente rechaza una visita propuesta, la solicitud se cierra como `rechazada`.
- Varias direcciones por cliente. La activa es la predeterminada y elegirla la persiste.
- Los servicios del catálogo solo se desactivan, nunca se borran. La cotización se prellena con el precio guardado.
- "Elegir otro proveedor" crea una solicitud nueva con la descripción y las fotos prellenadas.
- WhatsApp comercial opcional, con el teléfono como respaldo. Costo de visita por defecto en el perfil, ajustable por solicitud.
- Mes de la comisión calculado con `completed_at`.

## 8. Queda a criterio del constructor
- La estructura de componentes, las animaciones concretas y la distribución dentro de las pestañas.
- Cómo eliminar o renombrar los objetos del MVP en las migraciones nuevas, con las pruebas pgTAP reescritas para la nueva máquina de estados (cubriendo los dos flujos, los límites, las expiraciones, el cierre con solo visita y la revelación del contacto).
