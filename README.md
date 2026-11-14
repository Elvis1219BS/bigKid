# BigKid

Marketplace de servicios del hogar para Lima, Perú. El cliente busca un proveedor por categoría y distrito, envía una solicitud (con fotos), el proveedor la acepta y se coordinan por WhatsApp. Al terminar, el proveedor registra el monto y el cliente deja una reseña.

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
- **Al bloquear:** todas las solicitudes del proveedor en estado `pendiente` o `aceptada` pasan automáticamente a `cancelada`.
- **Cambiar DNI/RUC o tipo:** si un proveedor aprobado cambia `document_number` o `type`, vuelve solo a `pendiente` hasta que lo revises de nuevo.
- **Categorías y distritos:** edita las tablas de categorías y distritos directamente (agregar, renombrar, quitar).
- **Comisión:** tabla `settings` (una sola fila), columna `commission_rate` (hoy `0.10` = 10%). Cada solicitud guarda la tasa vigente al momento de completarse, así que cambiarla no afecta trabajos ya completados (sí a los pendientes o aceptados).
- **Comisiones por cobrar:** vista `provider_commissions`, una fila por proveedor y mes de trabajos `completada`: `provider_id`, `display_name`, `month`, `jobs`, `total_final_price`, `total_commission`, `jobs_missing_price`. Si `jobs_missing_price` > 0, hay trabajos completados sin monto registrado: la comisión está subestimada, pide el monto al proveedor.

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

Con el APK `preview` contra el backend hosted:

- [ ] Cliente entra con Google, busca por categoría y distrito.
- [ ] Cliente crea una solicitud con fotos.
- [ ] Proveedor recibe la notificación push, abre la solicitud y la acepta.
- [ ] Cliente ve el botón de WhatsApp y abre la conversación con el proveedor.
- [ ] Proveedor completa el trabajo con monto 150; el monto aparece en `provider_commissions` (comisión 15.00).
- [ ] Cliente deja reseña de 5 estrellas; el promedio del proveedor se actualiza.
- [ ] Expirar por SQL: `update service_requests set created_at = now() - interval '49 hours' where id = '<id>' and status = 'pendiente'; select expire_pending_requests();` y comprobar que el cliente ve "Elegir otro proveedor".
- [ ] Con una solicitud expirada, el proveedor pulsa Aceptar y ve "Esta solicitud ya no está disponible".
- [ ] Registro de proveedor con DNI inválido: se rechaza con mensaje claro.
- [ ] Login con Google funciona y vuelve a la app (`bigkid://`).
- [ ] Eliminar cuenta: la sesión se cierra y los datos personales se anonimizan. El mismo correo SÍ puede registrarse de nuevo como una cuenta nueva.
