import { describe, expect, it } from "vitest";
import { factible, problemas, sortear, sortearVerificado, verificar, type Reglas } from "./sorteo";

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);
const sin: Reglas = { parejas: [], sinMutuos: false };

// rng con semilla para que los tests sean reproducibles
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function* permutaciones<T>(xs: T[]): Generator<T[]> {
  if (xs.length <= 1) return yield xs;
  for (let i = 0; i < xs.length; i++)
    for (const r of permutaciones([...xs.slice(0, i), ...xs.slice(i + 1)])) yield [xs[i], ...r];
}
function validasFuerzaBruta(ps: string[], reglas: Reglas) {
  const out: Record<string, string>[] = [];
  for (const perm of permutaciones(ps)) {
    const a: Record<string, string> = {};
    ps.forEach((p, i) => (a[p] = perm[i]));
    if (verificar(a, ps, reglas).ok) out.push(a);
  }
  return out;
}

describe("propiedades: todo sorteo cumple las reglas", () => {
  const casos: [string, number, Reglas][] = [
    ["n=3 sin opciones", 3, sin],
    ["n=3 sin mutuos", 3, { parejas: [], sinMutuos: true }],
    ["n=4 2 parejas + sin mutuos", 4, { parejas: [["p0", "p1"], ["p2", "p3"]], sinMutuos: true }],
    ["n=13 6 parejas (Navidad Berger)", 13, {
      parejas: [["p0","p1"],["p2","p3"],["p4","p5"],["p6","p7"],["p9","p10"],["p11","p12"]],
      sinMutuos: true,
    }],
    ["n=40 sin opciones", 40, sin],
    ["n=40 20 parejas + sin mutuos", 40, {
      parejas: Array.from({ length: 20 }, (_, i) => [`p${2 * i}`, `p${2 * i + 1}`] as [string, string]),
      sinMutuos: true,
    }],
  ];
  for (const [nombre, n, reglas] of casos) {
    it(nombre, () => {
      const rng = mulberry32(n);
      for (let k = 0; k < 1000; k++) {
        const { asignacion, chequeos } = sortearVerificado(ids(n), reglas, rng);
        expect(chequeos.ok).toBe(true);
        expect(verificar(asignacion, ids(n), reglas).ok).toBe(true);
      }
    });
  }
});

describe("factible coincide con fuerza bruta (n <= 7)", () => {
  it("casos aleatorios de parejas y opciones", () => {
    const rng = mulberry32(42);
    for (let k = 0; k < 300; k++) {
      const n = 2 + Math.floor(rng() * 6); // 2..7
      const ps = ids(n);
      const parejas: [string, string][] = [];
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++) if (rng() < 0.3) parejas.push([ps[i], ps[j]]);
      const reglas = { parejas, sinMutuos: rng() < 0.5 };
      expect(factible(ps, reglas)).toBe(validasFuerzaBruta(ps, reglas).length > 0);
    }
  });
  it("imposibles conocidos", () => {
    expect(factible(ids(3), { parejas: [["p0", "p1"]], sinMutuos: false })).toBe(false);
    expect(factible(ids(2), { parejas: [], sinMutuos: true })).toBe(false);
    expect(() => sortear(ids(3), { parejas: [["p0", "p1"]], sinMutuos: false })).toThrow();
  });
});

describe("uniformidad", () => {
  it("n=4 sin opciones: 9 asignaciones válidas, cada una ~1/9", () => {
    const ps = ids(4);
    expect(validasFuerzaBruta(ps, sin)).toHaveLength(9);
    const rng = mulberry32(7);
    const N = 90_000;
    const cuenta = new Map<string, number>();
    for (let k = 0; k < N; k++) {
      const a = sortear(ps, sin, rng);
      const key = ps.map((p) => a[p]).join(",");
      cuenta.set(key, (cuenta.get(key) ?? 0) + 1);
    }
    expect(cuenta.size).toBe(9);
    for (const c of cuenta.values()) expect(Math.abs(c - N / 9)).toBeLessThan(N / 9 * 0.06);
  });
});

describe("verificar detecta asignaciones malas", () => {
  const ps = ids(4);
  it("autorregalo", () => expect(verificar({ p0: "p0", p1: "p2", p2: "p3", p3: "p1" }, ps, sin).sinAutorregalo).toBe(false));
  it("alguien recibe dos", () => expect(verificar({ p0: "p1", p1: "p0", p2: "p1", p3: "p2" }, ps, sin).todosRecibenUnaVez).toBe(false));
  it("falta alguien", () => expect(verificar({ p0: "p1", p1: "p2", p2: "p0" }, ps, sin).todosRegalanUnaVez).toBe(false));
  it("pareja", () => expect(verificar({ p0: "p1", p1: "p2", p2: "p3", p3: "p0" }, ps, { parejas: [["p0", "p1"]], sinMutuos: false }).parejasRespetadas).toBe(false));
  it("mutuo", () => expect(verificar({ p0: "p1", p1: "p0", p2: "p3", p3: "p2" }, ps, { parejas: [], sinMutuos: true }).sinMutuos).toBe(false));
});

describe("problemas de configuración", () => {
  const p = (id: string, nombre: string, email = `${id}@x.cl`) => ({ id, nombre, email });
  it("nombres repetidos con tildes y mayúsculas", () =>
    expect(problemas([p("a", "José"), p("b", "jose "), p("c", "Ana")], sin)[0]).toMatch(/repetido/));
  it("correo malo", () => expect(problemas([p("a", "A", "malo"), p("b", "B"), p("c", "C")], sin)[0]).toMatch(/correo/));
  it("imposible por parejas", () =>
    expect(problemas([p("a", "A"), p("b", "B"), p("c", "C")], { parejas: [["a", "b"]], sinMutuos: false })[0]).toMatch(/no hay sorteo posible/));
  it("ok", () => expect(problemas([p("a", "A"), p("b", "B"), p("c", "C")], sin)).toEqual([]));
});
