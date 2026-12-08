// Edge Function "sorteo". Acciones:
//   { accion: "sortear", sorteoId }                    -> sortea, verifica, guarda y envía
//   { accion: "reenviar", sorteoId, participanteId }   -> reenvía el correo de una persona
// Nunca devuelve asignaciones: solo chequeos y estados de envío (D4).
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { problemas, sortearVerificado, type Reglas } from "../_shared/sorteo.ts";
import { asunto, html, texto } from "../_shared/correo.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const URL_ = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const RESEND = Deno.env.get("RESEND_API_KEY") ?? Deno.env.get("RESEND_API_KE"); // el dashboard cortó el nombre
const FROM = Deno.env.get("RESEND_FROM") ?? "Amigo secreto <onboarding@resend.dev>";

type P = { id: string; nombre: string; email: string };

async function enviarUno(sorteoId: string, grupo: string, p: P, amigo: string): Promise<string> {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${RESEND}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `${sorteoId}-${p.id}-${Date.now() >> 16}`,
    },
    body: JSON.stringify({
      from: FROM,
      to: [p.email],
      subject: asunto(grupo),
      html: html(grupo, p.nombre, amigo),
      text: texto(grupo, p.nombre, amigo),
    }),
  });
  if (r.ok) return "enviado";
  const err = await r.json().catch(() => ({}));
  return `error: ${err.message ?? r.status}`.slice(0, 200);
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
    if (!RESEND) return json({ error: "Falta configurar el envío de correos." }, 503);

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
        const estado = await enviarUno(sorteoId, s.nombre, p, porId.get(asignacion[p.id])!.nombre);
        await admin.from("participante").update({ estado_envio: estado }).eq("id", p.id);
        envios.push({ id: p.id, nombre: p.nombre, estado });
        await pausa(550); // límite de Resend: ~2 correos por segundo
      }
      return json({ chequeos, envios });
    }

    if (accion === "reenviar") {
      if (s.estado !== "enviado") return json({ error: "El sorteo aún no se hace." }, 409);
      const p = porId.get(participanteId);
      if (!p) return json({ error: "Participante no encontrado." }, 404);
      const { data: a } = await admin.from("asignacion").select("para")
        .eq("sorteo_id", sorteoId).eq("de", participanteId).single();
      const estado = await enviarUno(sorteoId, s.nombre, p, porId.get(a!.para)!.nombre);
      await admin.from("participante").update({ estado_envio: estado }).eq("id", p.id);
      return json({ id: p.id, estado });
    }

    return json({ error: "Acción desconocida." }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: "Algo falló en el servidor. Intenta de nuevo." }, 500);
  }
});
