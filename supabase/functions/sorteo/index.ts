// Edge Function "sorteo". Acciones:
//   { accion: "sortear", sorteoId }                    -> sortea, verifica, guarda y envía
//   { accion: "reenviar", sorteoId, participanteId }   -> reenvía el correo de una persona
// Nunca devuelve asignaciones: solo chequeos y estados de envío (D4).
// Correos: API de Gmail con la cuenta de la app (ver _shared/gmail.ts).
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { problemas, sortearVerificado, type Reglas } from "../_shared/sorteo.ts";
import { asunto, html, texto } from "../_shared/correo.ts";
import { enviarGmail, type GmailCred } from "../_shared/gmail.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const URL_ = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
// Secretos de Edge Functions (se aceptan nombres cortados por el dashboard) o tabla public.config.
const env = Deno.env.toObject();
const deEnv = (prefijo: string) => Object.entries(env).find(([k]) => k.startsWith(prefijo))?.[1];

type P = { id: string; nombre: string; email: string };

async function credenciales(admin: SupabaseClient): Promise<GmailCred | null> {
  const { data } = await admin.from("config").select("clave,valor");
  const cfg = Object.fromEntries((data ?? []).map((r) => [r.clave, r.valor]));
  const c = {
    clientId: deEnv("GMAIL_CLIENT_ID") ?? cfg.gmail_client_id,
    clientSecret: deEnv("GMAIL_CLIENT_SEC") ?? cfg.gmail_client_secret,
    refreshToken: deEnv("GMAIL_REFRESH") ?? cfg.gmail_refresh_token,
    from: deEnv("GMAIL_FR") ?? cfg.gmail_from,
  };
  return c.clientId && c.clientSecret && c.refreshToken && c.from ? (c as GmailCred) : null;
}

function enviarUno(cred: GmailCred, grupo: string, p: P, amigo: string): Promise<string> {
  return enviarGmail(cred, p.email, asunto(grupo), texto(grupo, p.nombre, amigo), html(grupo, p.nombre, amigo));
}

const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function cargar(user: SupabaseClient, sorteoId: string) {
  const { data: s } = await user.from("sorteo").select("*").eq("id", sorteoId).maybeSingle();
  if (!s) return null; // no existe o no es del usuario (RLS)
  const { data: ps } = await user.from("participante").select("id,nombre,email").eq("sorteo_id", sorteoId).order("orden");
  const { data: ex } = s.parejas
    ? await user.from("exclusion").select("a,b").eq("sorteo_id", sorteoId)
    : { data: [] as { a: string; b: string }[] };
  return { s, ps: (ps ?? []) as P[], ex: ex ?? [] };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const { accion, sorteoId, participanteId } = await req.json();
    const user = createClient(URL_, ANON, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
    const admin = createClient(URL_, SERVICE);
    const cred = await credenciales(admin);
    if (!cred) return json({ error: "Falta configurar el envío de correos." }, 503);

    const d = await cargar(user, sorteoId);
    if (!d) return json({ error: "Sorteo no encontrado." }, 404);
    const { s, ps, ex } = d;
    const porId = new Map(ps.map((p) => [p.id, p]));

    if (accion === "sortear") {
      if (s.estado !== "borrador") return json({ error: "Este sorteo ya se hizo." }, 409);
      const reglas: Reglas = { parejas: ex.map((e) => [e.a, e.b] as [string, string]), sinMutuos: s.sin_mutuos };
      const probs = problemas(ps, reglas);
      if (probs.length) return json({ error: probs[0], problemas: probs }, 422);

      const { asignacion, chequeos } = sortearVerificado(ps.map((p) => p.id), reglas);
      const { data: guardado, error } = await admin.rpc("guardar_sorteo", {
        p_sorteo: sorteoId, p_asignacion: asignacion, p_verificacion: chequeos,
      });
      if (error) throw error;
      if (!guardado) return json({ error: "Este sorteo ya se hizo." }, 409);

      const envios: { id: string; nombre: string; estado: string }[] = [];
      for (const p of ps) {
        const estado = await enviarUno(cred, s.nombre, p, porId.get(asignacion[p.id])!.nombre);
        await admin.from("participante").update({ estado_envio: estado }).eq("id", p.id);
        envios.push({ id: p.id, nombre: p.nombre, estado });
        await pausa(300);
      }
      return json({ chequeos, envios });
    }

    if (accion === "reenviar") {
      if (s.estado !== "enviado") return json({ error: "El sorteo aún no se hace." }, 409);
      const p = porId.get(participanteId);
      if (!p) return json({ error: "Participante no encontrado." }, 404);
      const { data: a } = await admin.from("asignacion").select("para")
        .eq("sorteo_id", sorteoId).eq("de", participanteId).single();
      const estado = await enviarUno(cred, s.nombre, p, porId.get(a!.para)!.nombre);
      await admin.from("participante").update({ estado_envio: estado }).eq("id", p.id);
      return json({ id: p.id, estado });
    }

    return json({ error: "Acción desconocida." }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: "Algo falló en el servidor. Intenta de nuevo." }, 500);
  }
});
