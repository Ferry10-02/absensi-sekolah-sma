import { createApp } from "./app.js";
import { env, isSupabaseConfigured } from "./config/env.js";
import { getSupabaseAdmin } from "./config/supabase.js";
import { initWhatsAppBotIfSavedSession } from "./services/whatsapp-bot.service.js";

const app = createApp();

app.listen(env.PORT, () => {
  console.info(
    `[SIPSI Backend] Server berjalan di http://localhost:${env.PORT} (NODE_ENV=${env.NODE_ENV})`,
  );
  if (!isSupabaseConfigured()) {
    console.warn(
      "[SIPSI Backend] PERINGATAN: SUPABASE_URL / ANON_KEY / SERVICE_ROLE_KEY belum diisi di .env. Endpoint /api/health aktif, namun endpoint database akan mengembalikan HTTP 503 sampai Supabase dikonfigurasi.",
    );
  } else {
    // Hangatkan koneksi TLS Supabase di background agar login/request pertama tidak lambat
    void getSupabaseAdmin()
      .from("classes")
      .select("id")
      .limit(1)
      .then(() => undefined, () => undefined);
  }
  initWhatsAppBotIfSavedSession();
});
