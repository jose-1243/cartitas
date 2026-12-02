# Panel web · Cartas secretas

Panel privado, estático (HTML/CSS/JS, sin build step) para escribir cartas, programarlas,
publicarlas y aprobar dispositivos. Al publicar, llama a la Edge Function
`send-letter-notification`, que envía el push por Firebase Cloud Messaging. La app Android
no integra Firebase directamente: solo recibe el FCM y sincroniza el buzón.

## 1. Preparar Supabase

1. Abrí el proyecto en <https://supabase.com/dashboard>.
2. **SQL Editor** → pegá y ejecutá [`../supabase/secret_letters.sql`](../supabase/secret_letters.sql).
   Es idempotente: se puede volver a ejecutar.
3. **SQL Editor** → pegá y ejecutá [`../supabase/secret_letters_open_panel.sql`](../supabase/secret_letters_open_panel.sql).
   El panel no tiene login: este script crea las políticas `open_panel_*` que dejan
   leer/escribir como `anon`.

   > ⚠️ Con estas políticas, cualquiera que tenga la URL del panel y la publishable key
   > puede leer, editar y borrar las cartas. No lo uses si el buzón debe ser privado.

4. **SQL Editor** → pegá y ejecutá [`../supabase/secret_letters_sin_firebase.sql`](../supabase/secret_letters_sin_firebase.sql).
   Le da permiso al panel (`anon`) para ejecutar `publish_due_letters()`. El push lo
   envía después la Edge Function, no este script.

5. **SQL Editor** → pegá y ejecutá [`../supabase/calendar_letters.sql`](../supabase/calendar_letters.sql) y después
   [`../supabase/calendar_letters_open_panel.sql`](../supabase/calendar_letters_open_panel.sql).
   Crean la tabla `calendar_letters` (una fila por día, 1–31), habilitan la edición desde
   el panel y agregan la tabla a Realtime para que la app abierta se actualice al instante.

6. **SQL Editor** → pegá y ejecutá [`../supabase/beta_photos.sql`](../supabase/beta_photos.sql).
   Crea el permiso `photo_allowed`, la tabla `beta_photo_requests` y el bucket privado `beta_photos`.
7. **Authentication → Providers → Anonymous sign-ins**: habilitado (lo usa la app Android).
8. Desplegá la Edge Function `beta-photo` con el mismo secreto `FIREBASE_SERVICE_ACCOUNT_JSON`
   que usa `send-letter-notification` y el secreto `FIREBASE_PROJECT_NUMBER` con el número
   de proyecto de Firebase (`267720222602`).
9. **Radio Cachetoncita**: ejecutá [`../supabase/radio.sql`](../supabase/radio.sql) (crea la sesión
   compartida, la cola, Realtime y las funciones de invitar/aceptar). Después desplegá
   `radio-search` y `radio-invite`:

   ```powershell
   supabase functions deploy radio-search radio-invite
   ```

   La búsqueda por nombre funciona sin configurar nada (usa la búsqueda pública de
   YouTube). Si además querés usar la API oficial, creá una clave gratuita de
   **YouTube Data API v3** en Google Cloud y guardala como secreto del servidor:

   ```powershell
   supabase secrets set YOUTUBE_API_KEY=...
   ```

   La clave nunca va al APK ni al panel, y no es obligatoria.

## 2. Configurar el panel

```powershell
Copy-Item web\config.example.js web\config.js
```

Editá `web/config.js`:

```js
window.CACHETONCITA_CONFIG = {
  supabaseUrl: "https://<proyecto>.supabase.co",
  supabaseKey: "<publishable key>",
  lettersBucket: "letters"
};
```

`web/config.js` está en `.gitignore`. La publishable key es pública: la seguridad real
está en RLS. **Nunca** pongas la `service_role` acá.

## 3. Servir el panel

No abras `index.html` con doble clic si podés evitarlo; usá un servidor local:

```powershell
# Opción A: Python
python -m http.server 5173 --directory web

# Opción B: Node
npx --yes serve web -l 5173
```

Abrí <http://localhost:5173>. El panel también puede publicarse como sitio estático
(Netlify, Vercel, GitHub Pages, Cloudflare Pages). Ojo: el panel no pide login, así que
cualquiera con la URL puede administrar las cartas. Si lo publicás, protegé la URL
(p. ej. una contraseña en el hosting) o volvé al modo con login.

`index.html` referencia `app.js?v=<fecha>`. El navegador cachea `app.js` con muchas ganas:
si cambiás el panel y no ves los cambios (por ejemplo, seguís recibiendo errores de una
versión anterior), hacé una recarga forzada (Ctrl+Shift+R) y, si está publicado, redesplegá
`web/`. Al publicar cambios, actualizá ese `?v=` en `index.html`.

## 4. Flujo de uso

1. **Dispositivos**: abrí la app Android con conexión; va a registrarse como pendiente.
   Aprobá el teléfono desde el panel. Cada instalación nueva crea una fila propia, así que
   después de varias pruebas vas a ver aparatos viejos: usá **Borrar** para sacarlos de la
   lista (deja de recibir cartas y pedidos de foto; no toca las cartas ya enviadas).
   El borrado pasa por la función `beta-photo` (`x-action: delete-device`), que usa la
   service role, así que no necesita políticas nuevas en la tabla.
2. **Nueva carta**: escribí título, asunto y contenido. Podés adjuntar una imagen
   (máx. 12 MB) y un audio (máx. 24 MB).
3. **Guardar** deja la carta en el estado elegido. **Publicar** la deja visible en el
   buzón y dispara el aviso push inmediato; si el envío falla, el panel lo indica.
4. Las cartas **programadas** se publican solas al tocar **Revisar programadas** (o por
   cron) y el panel también dispara el aviso push por cada una.
5. El panel no muestra historial de envíos; el estado queda en `secret_letter_attempts`.

## 5. Calendario de diciembre

La pestaña **Calendario** edita las cartas de los días 1–31 que muestra la app.

1. Elegí un día de la lista (los días sin carta dicen “Sin carta”).
2. Escribí **Título** y **Mensaje**, dejá **Visible en la app** tildado y tocá
   **Guardar y publicar**.
3. Si destildás **Visible en la app**, la app deja de usar esa carta y vuelve al texto
   que trae instalado. **Quitar y usar el texto de la app** borra la fila completa.

La app escucha la tabla por Realtime mientras está en primer plano: el cambio se ve en
segundos, sin cerrar ni reinstalar nada. Si la app está en segundo plano, se actualiza al
volver a abrirla.

> El panel no tiene login: cualquiera con la URL y la publishable key puede editar estas
> cartas. El texto de los días no publicados también queda legible con esa clave.

## 6. Radio Cachetoncita

La pestaña **Radio** es la consola de la emisora compartida de ustedes dos. Muestra en
vivo la sesión (apagada, invitación enviada, EN VIVO), quién está conectado, la canción
que suena y la cola completa.

- **Agregar canción**: pegá el enlace, tocá **Verificar** (consulta el `oEmbed` oficial de
  YouTube y completa título, artista y portada) y guardá en la cola.
- **Poner ahora**: cambia la canción en los dos teléfonos, pero solo si la radio está
  EN VIVO. Si está apagada, la canción espera en la cola.
- **Editar**: abre la canción en el formulario para corregir título, dedicatoria, categoría
  o portada.
- **Terminar sesión**: apaga la radio para los dos y marca lo que sonaba como “ya sonó”.

La cola usa Realtime: lo que cambies acá aparece en el teléfono sin recargar la app.

Detalle completo del diseño y las limitaciones de YouTube: [`../docs/RADIO.md`](../docs/RADIO.md).

## 7. Fotos en la beta

En **Dispositivos**, aprobá el teléfono y tocá **Autorizar foto**. Después, en **Fotos**,
elegí ese dispositivo y tocá **Pedir foto**. La beta abre la cámara, muestra el aviso
temporal “pensando en ti 😳” y sube la imagen. Si abrís el aviso durante la captura, aparece
una animación pixelada 3D. La foto se ve 10 segundos y se borra del Storage y de la tabla.

La notificación se cancela al subir la foto o, como máximo, 10 segundos después de creada.
El envío FCM usa `FIREBASE_PROJECT_NUMBER` porque el ID alfanumérico del service account
(`jose-469912`) devuelve `PERMISSION_DENIED`; el número correcto es `267720222602`.

## 8. Cómo llega el aviso al celular

El panel llama a `supabase.functions.invoke("send-letter-notification", ...)` justo
después de publicar. La Edge Function usa el service account de Firebase guardado en
`FIREBASE_SERVICE_ACCOUNT_JSON` y envía un mensaje FCM v1 al token registrado por el
dispositivo aprobado. El servicio `CachetoncitaFirebaseMessagingService` de la app
muestra la notificación y sincroniza el buzón, con la app abierta o en segundo plano.

Si FCM falla o no hay token, queda como respaldo `LettersSyncWorker`: sincronización cada
15 minutos y notificación local al detectar cartas nuevas. Al abrir la app también se
sincroniza al instante.

Consecuencias prácticas:

- El aviso push llega en segundos cuando la publicación sale del panel.
- Hace falta el permiso de notificaciones y un dispositivo aprobado con token FCM.
- La notificación nunca incluye el contenido: solo título, asunto y `letter_id`.

## 9. Programación automática

En **Database → Extensions** habilitá `pg_cron` y `pg_net`, y después, en el SQL Editor
(reemplazá `<PROJECT_REF>` y `<CRON_SECRET>`):

```sql
select cron.unschedule('publish-due-secret-letters')
where exists (select 1 from cron.job where jobname = 'publish-due-secret-letters');

select cron.schedule(
  'publish-due-secret-letters',
  '* * * * *',
  $$
  select net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/send-letter-notification',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', '<CRON_SECRET>'
    ),
    body := '{"mode":"process_due"}'::jsonb
  );
  $$
);
```

`process_due` publica las vencidas y envía los push en la misma función. Si antes había un
cron que solo llamaba a `publish_due_letters()`, reemplazalo con este. Para revisar:

```sql
select jobid, jobname, schedule, active from cron.job;
```

## 10. Seguridad

- Sin login, `anon` puede leer/escribir cartas, los días del calendario y la cola de la
  radio (políticas `open_panel_*` y `radio_*`). Es una decisión consciente para este panel:
  la URL y la publishable key deben tratarse como secretas.
- `anon` también puede ejecutar `publish_due_letters()`, que solo publica cartas cuya
  `scheduled_at` ya pasó.
- Las destinatarias solo ven cartas `published` dirigidas a ellas (o globales) y solo
  si tienen un dispositivo aprobado.
- El bucket `letters` es privado; las URLs son firmadas y caducan.
- La `service_role` no se usa en ningún lado del panel.
