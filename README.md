# Amigo secreto

Sorteo de amigo secreto por correo. Cada participante recibe su amigo secreto en su correo; nadie más lo ve.

- `supabase/functions/_shared/sorteo.ts`: algoritmo y reglas (ver `docs/adr-0001-amigo-secreto.md`). Tests: `npm test`.
- `supabase/functions/sorteo`: Edge Function que sortea, verifica, guarda y envía con Resend.
- `app/`: Next.js (login con Google vía Supabase Auth, editor del sorteo, resultado).

Variables (ver `.env.example`): solo URL y publishable key de Supabase, ambas públicas.
Secretos (solo en Supabase, Edge Functions): `RESEND_API_KEY`, opcional `RESEND_FROM`.
