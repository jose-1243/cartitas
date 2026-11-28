// Configuración del panel. Copiá este archivo como config.js y completá los valores.
// La publishable/anon key es pública: la seguridad real vive en RLS y en la Edge Function.
window.CACHETONCITA_CONFIG = {
  supabaseUrl: "https://TU-PROYECTO.supabase.co",
  supabaseKey: "TU_PUBLISHABLE_KEY",
  lettersBucket: "letters",
  sendFunctionName: "send-letter-notification"
};
