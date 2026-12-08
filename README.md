# Amigo secreto

Sorteo de amigo secreto por correo. Cada participante recibe su amigo secreto en su correo; nadie más lo ve.

- `supabase/functions/_shared/sorteo.ts`: algoritmo y reglas (ver `docs/adr-0001-amigo-secreto.md`). Tests: `npm test`.
- `supabase/functions/sorteo`: Edge Function que sortea, verifica, guarda y envía con la API de Gmail (cuenta de la app).
- `app/`: Next.js (login con Google vía Supabase Auth, editor del sorteo, resultado).

Variables (ver `.env.example`): solo URL y publishable key de Supabase, ambas públicas.
Credenciales de Gmail (client id/secret, refresh token, remitente): secretos de Edge Functions `GMAIL_*` o tabla `public.config` (sin políticas, solo service role).
