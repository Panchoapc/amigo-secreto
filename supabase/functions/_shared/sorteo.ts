// Núcleo del sorteo de amigo secreto. Funciones puras, sin dependencias.
// Reglas (ADR-0001 rev. 2):
//   R1 biyección, R2 sin autorregalo (siempre)
//   O1 parejas, O2 sin regalos mutuos (opcionales)

export type Id = string;
export type Asignacion = Record<Id, Id>; // de -> para

export interface Reglas {
  parejas: [Id, Id][]; // vacío si O1 está apagada
  sinMutuos: boolean; // O2
}

export interface Chequeos {
  total: number;
  todosRegalanUnaVez: boolean;
  todosRecibenUnaVez: boolean;
  sinAutorregalo: boolean;
  parejasRespetadas: boolean;
  sinMutuos: boolean;
  ok: boolean;
}

export class SorteoImposible extends Error {
  constructor() {
    super("Con estas reglas no existe un sorteo posible.");
  }
}

const clave = (a: Id, b: Id) => (a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`);

function prohibidos(reglas: Reglas): Set<string> {
  return new Set(reglas.parejas.map(([a, b]) => clave(a, b)));
}

function puede(de: Id, para: Id, excl: Set<string>): boolean {
  return de !== para && !excl.has(clave(de, para));
}

function barajar<T>(xs: T[], rng: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Backtracking. Con rng ordena candidatos al azar; sin rng es determinista. */
function buscar(ids: Id[], reglas: Reglas, rng?: () => number): Asignacion | null {
  const excl = prohibidos(reglas);
  const opciones = (p: Id) => ids.filter((q) => puede(p, q, excl));
  const orden = [...(rng ? barajar(ids, rng) : ids)].sort(
    (a, b) => opciones(a).length - opciones(b).length,
  );
  const asig: Asignacion = {};
  const usados = new Set<Id>();
  const paso = (i: number): boolean => {
    if (i === orden.length) return true;
    const p = orden[i];
    const cands = opciones(p).filter(
      (q) => !usados.has(q) && !(reglas.sinMutuos && asig[q] === p),
    );
    for (const q of rng ? barajar(cands, rng) : cands) {
      asig[p] = q;
      usados.add(q);
      if (paso(i + 1)) return true;
      usados.delete(q);
      delete asig[p];
    }
    return false;
  };
  return paso(0) ? asig : null;
}

/** ¿Existe al menos una asignación válida? Exacto. */
export function factible(ids: Id[], reglas: Reglas): boolean {
  if (ids.length < 2 || new Set(ids).size !== ids.length) return false;
  return buscar(ids, reglas) !== null;
}

/**
 * Sortea con muestreo por rechazo: baraja una permutación completa y la acepta
 * solo si cumple todas las reglas, así cada asignación válida es igual de probable.
 * Los intentos fallidos son invisibles. Lanza SorteoImposible solo si ninguna
 * asignación cumple las reglas (eso se debe validar antes, con factible()).
 */
export function sortear(
  ids: Id[],
  reglas: Reglas,
  rng: () => number = Math.random,
  maxIntentos = 10_000,
): Asignacion {
  if (!factible(ids, reglas)) throw new SorteoImposible();
  for (let i = 0; i < maxIntentos; i++) {
    const receptores = barajar(ids, rng);
    const asig: Asignacion = {};
    ids.forEach((p, k) => (asig[p] = receptores[k]));
    if (verificar(asig, ids, reglas).ok) return asig;
  }
  // Respaldo para reglas muy restrictivas: válido, aunque no perfectamente uniforme.
  return buscar(ids, reglas, rng)!;
}

/**
 * Revisa una asignación contra las reglas. Implementación independiente de
 * sortear(): se corre antes de enviar los correos.
 */
export function verificar(asig: Asignacion, ids: Id[], reglas: Reglas): Chequeos {
  const participantes = new Set(ids);
  const de = Object.keys(asig);
  const para = Object.values(asig);

  const todosRegalanUnaVez =
    de.length === participantes.size && de.every((x) => participantes.has(x));
  const conteo = new Map<Id, number>();
  for (const x of para) conteo.set(x, (conteo.get(x) ?? 0) + 1);
  const todosRecibenUnaVez =
    conteo.size === participantes.size &&
    [...participantes].every((x) => conteo.get(x) === 1);

  const sinAutorregalo = de.every((x) => asig[x] !== x);

  const parejasRespetadas = reglas.parejas.every(
    ([a, b]) => asig[a] !== b && asig[b] !== a,
  );

  const sinMutuos = !reglas.sinMutuos || de.every((x) => asig[asig[x]] !== x);

  const ok =
    todosRegalanUnaVez && todosRecibenUnaVez && sinAutorregalo && parejasRespetadas && sinMutuos;
  return {
    total: participantes.size,
    todosRegalanUnaVez,
    todosRecibenUnaVez,
    sinAutorregalo,
    parejasRespetadas,
    sinMutuos,
    ok,
  };
}

/** Sortea y verifica hasta que todo dé OK. Es lo que usa el servidor. */
export function sortearVerificado(
  ids: Id[],
  reglas: Reglas,
  rng: () => number = Math.random,
): { asignacion: Asignacion; chequeos: Chequeos } {
  for (let i = 0; i < 5; i++) {
    const asignacion = sortear(ids, reglas, rng);
    const chequeos = verificar(asignacion, ids, reglas);
    if (chequeos.ok) return { asignacion, chequeos };
  }
  throw new Error("No se obtuvo un sorteo verificado (no debería ocurrir).");
}

// ---------- Validación de la configuración (R3, R4, D9) ----------

export const normalizarNombre = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface Participante {
  id: Id;
  nombre: string;
  email: string;
}

/** Devuelve mensajes de una línea; lista vacía = se puede sortear. */
export function problemas(ps: Participante[], reglas: Reglas): string[] {
  const out: string[] = [];
  if (ps.length < 3) out.push("Se necesitan al menos 3 participantes.");
  const vistos = new Map<string, string>();
  for (const p of ps) {
    if (!p.nombre.trim()) out.push("Hay un participante sin nombre.");
    const n = normalizarNombre(p.nombre);
    if (n && vistos.has(n))
      out.push(`"${p.nombre}" está repetido. Diferéncialos, por ejemplo "${p.nombre} (mamá)".`);
    vistos.set(n, p.nombre);
    if (!EMAIL.test(p.email.trim())) out.push(`Revisa el correo de ${p.nombre || "un participante"}.`);
  }
  if (out.length === 0 && !factible(ps.map((p) => p.id), reglas))
    out.push("Con estas parejas no hay sorteo posible. Agrega a alguien o quita una pareja.");
  return out;
}
