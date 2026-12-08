"use client";
import { createClient } from "@supabase/supabase-js";

export const supabase = createClient(
  // Valores públicos (la publishable key está hecha para ir en el navegador).
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://fhyfjefefhsyuxuqkqjk.supabase.co",
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_uma0WY27bm-bqjgMJU_lAA_pmVnrXCM",
  { auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true } },
);

export type Sorteo = {
  id: string;
  nombre: string;
  parejas: boolean;
  sin_mutuos: boolean;
  estado: "borrador" | "enviado";
  verificacion: null | {
    total: number;
    todosRegalanUnaVez: boolean;
    todosRecibenUnaVez: boolean;
    sinAutorregalo: boolean;
    parejasRespetadas: boolean;
    sinMutuos: boolean;
    ok: boolean;
  };
  creado: string;
  enviado: string | null;
};

export type Fila = { id: string; nombre: string; email: string; estado_envio?: string };

/** Llama a la Edge Function "sorteo" y devuelve el JSON o lanza con el mensaje del servidor. */
export async function llamar<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("sorteo", { body });
  if (error) {
    let msg = "No se pudo completar. Intenta de nuevo.";
    try {
      const j = await (error as { context?: Response }).context?.json();
      if (j?.error) msg = j.error;
    } catch {}
    throw new Error(msg);
  }
  return data as T;
}
