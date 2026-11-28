# Panel web · Cartas secretas

Panel privado, estático (HTML/CSS/JS, sin build step) para escribir cartas, programarlas,
publicarlas, aprobar dispositivos y revisar el historial de notificaciones.

## 1. Preparar Supabase

1. Abrí el proyecto en <https://supabase.com/dashboard>.
2. **SQL Editor** → pegá y ejecutá [`../supabase/secret_letters.sql`](../supabase/secret_letters.sql).
   Es idempotente: se puede volver a ejecutar.
3. **Authentication → Providers → Anonymous sign-ins**: habilitado (lo usa la app Android).
4. **Authentication → Settings**: desactivá el registro público de usuarios.
5. **Authentication → Users**: creá el usuario administrador (correo + contraseña).
6. Copiá su UUID y ejecutá en el SQL Editor:

   ```sql
   insert into public.admin_users (user_id, email)
   values ('<UUID_DEL_ADMIN>', 'admin@ejemplo.com')
   on conflict (user_id) do update
      set email = excluded.email, is_active = true;
   ```

   Sin esta fila el panel rechaza el acceso aunque el login sea correcto.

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
(Netlify, Vercel, GitHub Pages, Cloudflare Pages). Si lo publicás, restringí el acceso
con la allowlist de `admin_users`; no hay registro público.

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
con la sesión de la administradora; la función verifica el JWT y la allowlist.

## 6. Programación automática

La opción más simple es `pg_cron` + `pg_net` llamando a la Edge Function cada minuto.
La función puede publicar las cartas vencidas y enviar la notificación. También podés
programar solo `publish_due_letters()` y dejar que el panel envíe a mano. Ver la guía.

## 7. Seguridad

- Solo `authenticated` con fila activa en `admin_users` puede leer/escribir cartas.
- Las destinatarias solo ven cartas `published` dirigidas a ellas (o globales) y solo
  si tienen un dispositivo aprobado.
- El bucket `letters` es privado; las URLs son firmadas y caducan.
- La notificación nunca incluye el contenido: solo título, asunto y `letter_id`.
- La `service_role` y la clave de Firebase viven únicamente en los secretos de la
  Edge Function.
