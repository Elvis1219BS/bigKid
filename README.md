# BigKid

Marketplace de servicios del hogar para Lima, Perú. El cliente guarda sus direcciones, elige una categoría y ve los proveedores que atienden el distrito de su dirección activa. Cada proveedor tiene un catálogo de servicios con precio (`provider_offerings`). El cliente elige un servicio y envía una solicitud (con fotos); el proveedor responde de una de dos formas:

- **Cotiza directo:** envía un precio en la app; el cliente lo acepta o lo rechaza (máximo 2 cotizaciones por solicitud).
- **Propone una visita técnica con costo:** si el cliente la acepta, el proveedor visita y después cotiza en la app. Si se hace el trabajo, el costo de la visita se descuenta (la cotización ya lo incluye). Si no se hace (el cliente rechaza la cotización dos veces, cancela tras la visita o la cotización expira), se cobra solo la visita: la solicitud se cierra como `completada` con `outcome = 'solo_visita'` y `final_price` = costo de la visita.

El monto final es siempre la cotización aceptada; nadie lo edita. Tras el acuerdo, el cliente sigue el servicio en una línea de tiempo (en camino, en curso, terminado) que marca el proveedor, y al final deja una reseña. El contacto (teléfono, dirección, WhatsApp) solo se revela cuando el cliente acepta una cotización o una visita. La conversación ocurre por WhatsApp (enlace `wa.me`, sin chat en la app): el proveedor puede configurar un WhatsApp comercial (`providers.whatsapp`, opcional; si no, se usa su teléfono).

**Stack:** Expo SDK 58 (React Native, Expo Router, TypeScript) · Supabase (Postgres + RLS, Auth con Google, Storage, Edge Functions `notify` y `delete-account`, pg_cron, pg_net) · EAS Build para Android.

## Desarrollo local

Requisitos: Node 20+, Docker Desktop con integración WSL activada.

```bash
npm install
npx supabase start            # levanta Postgres/Auth/Storage locales y aplica las migraciones
cp .env.example .env          # completa EXPO_PUBLIC_SUPABASE_URL y EXPO_PUBLIC_SUPABASE_ANON_KEY
                              # (los valores salen de `npx supabase status`)
npx expo start
```

Pruebas:

```bash
npx tsc --noEmit
npm test
npx supabase test db
npx -y deno test --config supabase/functions/deno.json supabase/functions/notify/
```

## Webhook de notificaciones push

Un trigger (`service_requests_notify`, migración `20261114000006_notify_webhook.sql`) llama con `pg_net` a la función `notify` en cada INSERT/UPDATE de `service_requests`. Lee dos ajustes de la base de datos:

- `app.notify_url`: URL de la función.
- `app.service_role_key`: se envía como `Authorization: Bearer <key>`.

Si cualquiera está vacío, el trigger no hace nada (y nunca rompe la transacción de la solicitud).

Local (en Studio > SQL editor, o `psql`):

```sql
alter database postgres set app.notify_url = 'http://host.docker.internal:54321/functions/v1/notify';
alter database postgres set app.service_role_key = '<service role key de npx supabase status>';
```

Hosted:

```sql
alter database postgres set app.notify_url = 'https://<ref>.supabase.co/functions/v1/notify';
alter database postgres set app.service_role_key = '<service_role key del proyecto>';
```

Si `alter database` no está permitido en hosted, guarda esos dos valores en Supabase Vault y cambia la migración/función `notify_request_change()` para que lea `url` y `key` desde `vault.decrypted_secrets` en vez de `current_setting('app.notify_url')` / `current_setting('app.service_role_key')`. El resto del trigger no cambia.

## Panel de admin (Supabase Studio)

No hay panel propio: se administra desde Studio (local: http://127.0.0.1:54323; hosted: dashboard del proyecto), tabla por tabla.

- **Aprobar / bloquear proveedores:** tabla `providers`, columna `status` (`pendiente`, `aprobado`, `bloqueado`). Solo los `aprobado` aparecen en las búsquedas.
- **Al bloquear:** todas las solicitudes del proveedor que no estén en estado final (todo menos `completada`, `rechazada`, `cancelada`, `expirada`) pasan automáticamente a `cancelada`, y sus cotizaciones vigentes a `rechazada`.
- **Casos para revisar:** `service_requests.flagged = true` son casos de "Reportar problema" (el cliente lo usa si el trabajo lleva más de 48 h en curso; la solicitud queda `cancelada`). Filtra por `flagged = true` y contacta a ambas partes.
- **Resultado de una solicitud:** `service_requests.outcome` es `trabajo` (se hizo el trabajo) o `solo_visita` (cierre cobrando solo la visita). Es nulo mientras no está `completada`.
- **Cambiar DNI/RUC o tipo:** si un proveedor aprobado cambia `document_number` o `type`, vuelve solo a `pendiente` hasta que lo revises de nuevo.
- **Categorías y distritos:** edita las tablas de categorías y distritos directamente (agregar, renombrar, quitar).
- **Comisión:** tabla `settings` (una sola fila), columna `commission_rate` (hoy `0.10` = 10%). Cada solicitud guarda la tasa vigente al momento de completarse, así que cambiarla no afecta trabajos ya completados (sí a los que aún están en curso).
- **Comisiones por cobrar:** vista `provider_commissions`, una fila por proveedor y mes de solicitudes `completada`: `provider_id`, `display_name`, `month`, `jobs`, `total_final_price`, `total_commission`, `jobs_missing_price`, `visit_only_jobs`. El mes se calcula con `completed_at` en hora de Lima. `visit_only_jobs` cuenta los cierres con solo visita (incluidos en `jobs`; su monto es el costo de la visita). `jobs_missing_price` > 0 no debería ocurrir en v2 (el monto lo fija la base); si aparece, revisa esas filas.

## Despliegue (pasos para el dueño)

1. Crea un proyecto en https://supabase.com (región cercana, por ejemplo São Paulo).
2. Enlaza y sube la base de datos y funciones:
   ```bash
   npx supabase link --project-ref <ref>
   npx supabase db push
   npx supabase functions deploy notify
   npx supabase functions deploy delete-account
   ```
3. Google OAuth: en Google Cloud crea credenciales OAuth (Web) y, en Supabase > Authentication > Providers > Google, pega Client ID y Secret. En Authentication > URL Configuration agrega `bigkid://**` a Redirect URLs. En Google Cloud, el redirect autorizado es `https://<ref>.supabase.co/auth/v1/callback`.
4. Configura el webhook (sección anterior, versión hosted).
5. EAS:
   ```bash
   npm i -g eas-cli
   eas login
   eas init            # escribe extra.eas.projectId en app.json
   eas env:create --name EXPO_PUBLIC_SUPABASE_URL --value https://<ref>.supabase.co --environment preview --visibility plaintext
   eas env:create --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value <anon key> --environment preview --visibility plaintext
   # repite para --environment production
   ```
   Las variables no están en el repo; EAS las inyecta en el build según el perfil.
6. Build de prueba (APK para instalar en un teléfono): `eas build -p android --profile preview`
7. Build de producción (AAB para Play Console, prueba interna): `eas build -p android --profile production`

Para push en Android, configura FCM según https://docs.expo.dev/push-notifications/fcm-credentials/ (EAS pide las credenciales en el primer build).

## Pendientes del dueño antes de publicar

- Texto y URL de la política de privacidad: `extra.privacyPolicyUrl` en `app.json` (hoy un placeholder) y `settings.privacy_policy_version` (hoy `v1`; es la versión que se registra al aceptar en el registro. Subirla NO obliga a los usuarios existentes a aceptar de nuevo: el re-consentimiento no está implementado).
- Contacto para solicitudes de datos personales (Ley 29733), incluido en la política.
- Cuenta de Google Play Console (pago único de USD 25).
- Confirmar `android.package` (hoy `pe.bigkid.app`; no se puede cambiar después de publicar).
- Confirmar la tasa de comisión (hoy 0.10).

## Checklist de pruebas en el teléfono

Con el APK `preview` contra el backend hosted (usa dos teléfonos o dos cuentas: una cliente y una proveedor aprobado con servicios activos y distritos):

- [ ] Cliente entra con Google, agrega una dirección y la elige como activa; la búsqueda filtra por su distrito.
- [ ] Direcciones: agregar una segunda, cambiar la activa, borrar la activa (la más reciente pasa a ser la activa).
- [ ] Cotización directa: el cliente crea una solicitud con fotos desde un servicio; el proveedor recibe el push y cotiza; el cliente acepta; el proveedor avanza en camino, en curso y terminó. El monto final es la cotización; aparece en `provider_commissions` (con 150 y comisión 0.10, comisión 15.00). El cliente deja reseña de 5 estrellas y el promedio se actualiza.
- [ ] Visita, cotización y aceptación: el proveedor propone visita con costo; el cliente la acepta y ve el WhatsApp del proveedor; el proveedor marca visita en camino y visita realizada, y cotiza; el cliente acepta y el trabajo termina con `outcome = 'trabajo'`.
- [ ] Visita y rechazo doble: tras la visita el cliente rechaza la cotización, el proveedor vuelve a cotizar y el cliente rechaza otra vez; la solicitud se cierra `completada` con `outcome = 'solo_visita'` y `final_price` = costo de la visita (cuenta en `visit_only_jobs`).
- [ ] Cancelar tras la visita: el cliente cancela en `visita_realizada`; la app avisa que se cobrará la visita y queda cerrada con solo visita.
- [ ] Rechazo de la propuesta de visita: la solicitud queda `rechazada` y el cliente ve "Elegir otro proveedor".
- [ ] Servicios del proveedor: crear, editar y desactivar un servicio (no hay borrado); un servicio desactivado no se puede pedir. Configurar WhatsApp comercial y costo de visita en Cuenta.
- [ ] Pestañas negras en cliente (Inicio, Seguimiento, Historial, Cuenta) y proveedor (Solicitudes, En curso, Servicios, Cuenta); la línea de tiempo del Seguimiento muestra cada paso con su hora.
- [ ] Expirar por SQL (el plazo corre desde `status_changed_at`, no `created_at`): `update service_requests set status_changed_at = now() - interval '49 hours' where id = '<id>' and status in ('pendiente','visita_propuesta','cotizada'); select expire_pending_requests();` y comprobar que el cliente ve "Elegir otro proveedor". Si la cotización era posterior a la visita, el cierre es con solo visita.
- [ ] Con una solicitud expirada, el proveedor intenta responder y ve un mensaje de que ya no está disponible.
- [ ] Reportar problema: `update service_requests set started_at = now() - interval '49 hours' where id = '<id>' and status = 'en_curso';` el cliente ve "Reportar problema" y al usarlo la solicitud queda `cancelada` con `flagged = true`.
- [ ] Bloquear al proveedor en Studio (`providers.status = 'bloqueado'`): sus solicitudes no finales pasan a `cancelada`.
- [ ] Registro de proveedor con DNI inválido: se rechaza con mensaje claro.
- [ ] Login con Google funciona y vuelve a la app (`bigkid://`).
- [ ] Eliminar cuenta: la sesión se cierra y los datos personales se anonimizan (también se borran sus direcciones). El mismo correo SÍ puede registrarse de nuevo como una cuenta nueva.
