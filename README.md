# Panel web · Cartas secretas

Panel privado, estático (HTML/CSS/JS, sin build step) para escribir cartas, programarlas,
publicarlas, aprobar dispositivos y revisar el historial de notificaciones.

## 1. Preparar Supabase

1. Abrí el proyecto en <https://supabase.com/dashboard>.
2. **SQL Editor** → pegá y ejecutá [`../supabase/secret_letters.sql`](../supabase/secret_letters.sql).
   Es idempotente: se puede volver a ejecutar.
3. **SQL Editor** → pegá y ejecutá [`../supabase/secret_letters_open_panel.sql`](../supabase/secret_letters_open_panel.sql).
   El panel no tiene login: este script crea las políticas `open_panel_*` que dejan
   leer/escribir como `anon`.

   > ⚠️ Con estas políticas, cualquiera que tenga la URL del panel y la publishable key
   > puede leer, editar y borrar las cartas. No lo uses si el buzón debe ser privado.

4. **Authentication → Providers → Anonymous sign-ins**: habilitado (lo usa la app Android).

## 2. Configurar el panel

```powershell
Copy-Item web\config.example.js web\config.js
```

Editá `web/config.js`:

```js
window.CACHETONCITA_CONFIG = {
  supabaseUrl: "https://<proyecto>.supabase.co",
  supabaseKey: "<publishable key>",
  lettersBucket: "letters",
  sendFunctionName: "send-letter-notification"
};
```

`web/config.js` está en `.gitignore`. La publishable key es pública: la seguridad real
está en RLS y en la Edge Function. **Nunca** pongas la `service_role` acá.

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
   Aprobá el teléfono desde el panel.
2. **Nueva carta**: escribí título de notificación, asunto y contenido. Podés adjuntar
   una imagen (máx. 12 MB) y un audio (máx. 24 MB).
3. **Guardar** deja la carta en el estado elegido. **Publicar y notificar** la publica y
   llama a la Edge Function.
4. Las cartas **programadas** se publican cuando `publish_due_letters()` las encuentra
   vencidas (ver programación abajo). El envío de la notificación lo hace el despachador.
5. **Historial** muestra cada intento de FCM. Si falló, **Reintentar notificación** crea
   un intento nuevo; el Edge Function es idempotente y nunca marca dos `sent`.

## 5. Edge Function

Desplegá `supabase/functions/send-letter-notification` y configurá sus secretos. Ver
[`../docs/CARTAS_SECRETAS.md`](../docs/CARTAS_SECRETAS.md). El panel invoca la función
con la anon key (no hay sesión) y la función acepta tanto la anon key como un JWT de
administradora. Requiere redesplegar la función para aplicar ese cambio.

## 6. Programación automática

La opción más simple es `pg_cron` + `pg_net` llamando a la Edge Function cada minuto.
La función puede publicar las cartas vencidas y enviar la notificación. También podés
programar solo `publish_due_letters()` y dejar que el panel envíe a mano. Ver la guía.

## 7. Seguridad

- Sin login, `anon` puede leer/escribir cartas (políticas `open_panel_*`). Es una
decisión consciente para este panel: la URL y la publishable key deben tratarse
como secretas.
- Las destinatarias solo ven cartas `published` dirigidas a ellas (o globales) y solo
  si tienen un dispositivo aprobado.
- El bucket `letters` es privado; las URLs son firmadas y caducan.
- La notificación nunca incluye el contenido: solo título, asunto y `letter_id`.
- La `service_role` y la clave de Firebase viven únicamente en los secretos de la
  Edge Function.
