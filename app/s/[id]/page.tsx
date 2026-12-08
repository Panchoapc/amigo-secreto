"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { llamar, supabase, type Fila, type Sorteo } from "@/lib/supabase";
import { entrarConGoogle, useSesion } from "@/lib/useSesion";
import { normalizarNombre, problemas, type Chequeos } from "@/lib/sorteo";

const EMAIL = /[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+/;
const nueva = (): Fila => ({ id: crypto.randomUUID(), nombre: "", email: "" });
const vacia = (f: Fila) => !f.nombre.trim() && !f.email.trim();
const completa = (f: Fila) => !!f.nombre.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim());

export default function PaginaSorteo() {
  const { id } = useParams<{ id: string }>();
  const { sesion, cargando } = useSesion();
  const [s, setS] = useState<Sorteo | null>(null);
  const [filas, setFilas] = useState<Fila[]>([]);
  const [parejas, setParejas] = useState<[string, string][]>([]);
  const [noEncontrado, setNoEncontrado] = useState(false);

  const cargar = useCallback(async () => {
    const { data: so } = await supabase.from("sorteo").select("*").eq("id", id).maybeSingle();
    if (!so) return setNoEncontrado(true);
    const { data: ps } = await supabase.from("participante")
      .select("id,nombre,email,estado_envio").eq("sorteo_id", id).order("orden");
    const { data: ex } = await supabase.from("exclusion").select("a,b").eq("sorteo_id", id);
    setS(so as Sorteo);
    setFilas([...((ps as Fila[]) ?? []), ...(so.estado === "borrador" ? [nueva()] : [])]);
    setParejas((ex ?? []).map((e) => [e.a, e.b]));
  }, [id]);

  useEffect(() => { if (sesion) cargar(); }, [sesion, cargar]);

  if (cargando) return null;
  if (!sesion)
    return (
      <section className="card">
        <h2>Entra para ver este sorteo</h2>
        <button className="grande" onClick={() => entrarConGoogle(`/s/${id}`)}>Entrar con Google</button>
      </section>
    );
  if (noEncontrado)
    return <section className="card"><h2>No encontramos este sorteo</h2><a href="/">Volver</a></section>;
  if (!s) return <section className="card"><p className="hint">Cargando…</p></section>;

  return s.estado === "enviado" ? (
    <Resultado s={s} filas={filas} setFilas={setFilas} />
  ) : (
    <Editor s={s} setS={setS} filas={filas} setFilas={setFilas} parejas={parejas} setParejas={setParejas}
      alEnviar={cargar} />
  );
}

// ---------------------------------------------------------------- Editor

function Editor(props: {
  s: Sorteo; setS: (s: Sorteo) => void;
  filas: Fila[]; setFilas: (f: Fila[] | ((f: Fila[]) => Fila[])) => void;
  parejas: [string, string][]; setParejas: (p: [string, string][]) => void;
  alEnviar: () => Promise<void>;
}) {
  const { s, setS, filas, setFilas, parejas, setParejas } = props;
  const [pegar, setPegar] = useState(false);
  const [texto, setTexto] = useState("");
  const [pa, setPa] = useState("");
  const [pb, setPb] = useState("");
  const [confirmar, setConfirmar] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const [guardado, setGuardado] = useState<"ok" | "guardando" | "error">("ok");

  const usadas = filas.filter((f) => !vacia(f));
  const reglas = useMemo(
    () => ({ parejas: s.parejas ? parejas : [], sinMutuos: s.sin_mutuos }),
    [s.parejas, s.sin_mutuos, parejas],
  );
  const probs = useMemo(() => problemas(usadas, reglas), [usadas, reglas]);
  const conNombre = usadas.filter((f) => f.nombre.trim());

  // ---- guardado automático (serializado, con espera)
  const cola = useRef(Promise.resolve());
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const ultimo = useRef({ s, filas, parejas });
  ultimo.current = { s, filas, parejas };

  const guardar = useCallback(() => {
    cola.current = cola.current.then(async () => {
      const { s, filas, parejas } = ultimo.current;
      setGuardado("guardando");
      try {
        const vistos = new Set<string>();
        const validas = filas.filter((f) => {
          const n = normalizarNombre(f.nombre);
          if (!completa(f) || vistos.has(n)) return false;
          vistos.add(n);
          return true;
        });
        const ids = validas.map((f) => f.id);
        const r1 = await supabase.from("sorteo")
          .update({ nombre: s.nombre.trim() || "Sin nombre", parejas: s.parejas, sin_mutuos: s.sin_mutuos }).eq("id", s.id);
        if (r1.error) throw r1.error;
        const r2 = await supabase.from("exclusion").delete().eq("sorteo_id", s.id);
        if (r2.error) throw r2.error;
        const qDel = supabase.from("participante").delete().eq("sorteo_id", s.id);
        const r3 = await (ids.length ? qDel.not("id", "in", `(${ids.join(",")})`) : qDel);
        if (r3.error) throw r3.error;
        if (validas.length) {
          const r4 = await supabase.from("participante").upsert(validas.map((f, i) => ({
            id: f.id, sorteo_id: s.id, nombre: f.nombre.trim(), nombre_norm: normalizarNombre(f.nombre),
            email: f.email.trim().toLowerCase(), orden: i,
          })));
          if (r4.error) throw r4.error;
        }
        const ex = parejas.filter(([a, b]) => ids.includes(a) && ids.includes(b))
          .map(([a, b]) => (a < b ? { sorteo_id: s.id, a, b } : { sorteo_id: s.id, a: b, b: a }));
        if (ex.length) {
          const r5 = await supabase.from("exclusion").insert(ex);
          if (r5.error) throw r5.error;
        }
        setGuardado("ok");
      } catch {
        setGuardado("error");
      }
    });
    return cola.current;
  }, []);

  const pedirGuardado = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(guardar, 700);
  }, [guardar]);

  const primera = useRef(true);
  useEffect(() => {
    if (primera.current) { primera.current = false; return; }
    pedirGuardado();
  }, [s, filas, parejas, pedirGuardado]);

  // ---- edición
  function editar(i: number, campo: "nombre" | "email", v: string) {
    setFilas((fs) => {
      const nuevo = fs.map((f, k) => (k === i ? { ...f, [campo]: v } : f));
      return vacia(nuevo[nuevo.length - 1]) ? nuevo : [...nuevo, nueva()];
    });
  }
  function quitar(i: number) {
    const fid = filas[i].id;
    setFilas((fs) => { const r = fs.filter((_, k) => k !== i); return r.length && vacia(r[r.length - 1]) ? r : [...r, nueva()]; });
    setParejas(parejas.filter(([a, b]) => a !== fid && b !== fid));
  }
  function agregarLista() {
    const nuevas: Fila[] = [];
    for (const linea of texto.split(/\n/)) {
      const m = linea.match(EMAIL);
      const email = m ? m[0] : "";
      const nombre = linea.replace(email, "").replace(/[<>,;:\t|]+/g, " ").replace(/\s+/g, " ").trim();
      if (nombre || email) nuevas.push({ id: crypto.randomUUID(), nombre, email });
    }
    setFilas((fs) => [...fs.filter((f) => !vacia(f)), ...nuevas, nueva()]);
    setTexto("");
    setPegar(false);
  }
  function agregarPareja() {
    if (!pa || !pb || pa === pb) return;
    if (parejas.some(([a, b]) => (a === pa && b === pb) || (a === pb && b === pa))) return;
    setParejas([...parejas, [pa, pb]]);
    setPa(""); setPb("");
  }
  const nombreDe = (fid: string) => filas.find((f) => f.id === fid)?.nombre || "?";

  async function sortearYEnviar() {
    setConfirmar(false);
    setEnviando(true);
    setError("");
    try {
      clearTimeout(timer.current);
      await guardar();
      await llamar({ accion: "sortear", sorteoId: s.id });
      await props.alEnviar();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  const listos = probs.length === 0 && guardado !== "error";

  return (
    <>
      <header>
        <h1>{s.nombre || "Sorteo"}</h1>
        <p><a href="/" style={{ color: "#fff" }}>Mis sorteos</a></p>
      </header>

      <section className="card">
        <h2>Nombre del grupo</h2>
        <input value={s.nombre} maxLength={80} onChange={(e) => setS({ ...s, nombre: e.target.value })}
          aria-label="Nombre del grupo" />
      </section>

      <section className="card">
        <h2>Participantes</h2>
        <p className="hint">Nombre y correo de cada uno. Ahí le llega su amigo secreto.</p>
        {filas.map((f, i) => {
          const malEmail = !!f.email.trim() && !completa({ ...f, nombre: "x" });
          return (
            <div className="fila" key={f.id}>
              <input value={f.nombre} placeholder="Nombre" maxLength={80} aria-label="Nombre"
                onChange={(e) => editar(i, "nombre", e.target.value)} />
              <input className={`email ${malEmail ? "mal" : ""}`} value={f.email} placeholder="correo@ejemplo.cl"
                type="email" inputMode="email" autoComplete="off" aria-label="Correo"
                onChange={(e) => editar(i, "email", e.target.value)} />
              {vacia(f) ? <span /> : <button className="x" onClick={() => quitar(i)} aria-label="Quitar">×</button>}
            </div>
          );
        })}
        {pegar ? (
          <>
            <textarea rows={5} value={texto} onChange={(e) => setTexto(e.target.value)}
              placeholder={"Una persona por línea:\nAna ana@correo.cl\nPedro, pedro@correo.cl"} />
            <div className="acciones">
              <button onClick={agregarLista} disabled={!texto.trim()}>Agregar</button>
              <button className="sec" onClick={() => setPegar(false)}>Cancelar</button>
            </div>
          </>
        ) : (
          <div className="acciones"><button className="sec" onClick={() => setPegar(true)}>Pegar una lista</button></div>
        )}
      </section>

      <section className="card">
        <h2>Opciones</h2>
        <label className="check">
          <input type="checkbox" checked={s.parejas} onChange={(e) => setS({ ...s, parejas: e.target.checked })} />
          <span>Hay parejas que no se pueden regalar entre sí</span>
        </label>
        {s.parejas && (
          <div style={{ paddingLeft: 32 }}>
            {parejas.length > 0 && (
              <ul className="lista">
                {parejas.map(([a, b], i) => (
                  <li key={a + b}>
                    <span>{nombreDe(a)} + {nombreDe(b)}</span>
                    <button className="x" aria-label="Quitar pareja"
                      onClick={() => setParejas(parejas.filter((_, k) => k !== i))}>×</button>
                  </li>
                ))}
              </ul>
            )}
            <div className="acciones">
              {[pa, pb].map((v, k) => (
                <select key={k} value={v} onChange={(e) => (k ? setPb : setPa)(e.target.value)}
                  aria-label={`Persona ${k + 1}`} style={{ flex: "1 1 140px" }}>
                  <option value="">Elegir…</option>
                  {conNombre.map((f) => <option key={f.id} value={f.id}>{f.nombre}</option>)}
                </select>
              ))}
              <button onClick={agregarPareja} disabled={!pa || !pb || pa === pb}>Unir</button>
            </div>
          </div>
        )}
        <label className="check">
          <input type="checkbox" checked={s.sin_mutuos} onChange={(e) => setS({ ...s, sin_mutuos: e.target.checked })} />
          <span>Nadie se regala mutuamente (si a Ana le toca Pedro, a Pedro no le toca Ana)</span>
        </label>
      </section>

      <section className="card">
        <button className="grande oro" disabled={!listos || enviando} onClick={() => setConfirmar(true)}>
          {enviando ? "Enviando correos… no cierres la página" : "Sortear y enviar"}
        </button>
        {probs.length > 0 && usadas.length > 0 && <p className="err">{probs[0]}</p>}
        {guardado === "error" && <p className="err">No se pudieron guardar los cambios. Revisa tu conexión.</p>}
        {error && <p className="err">{error}</p>}
        <p className="hint" style={{ marginTop: 10, marginBottom: 0 }}>
          {guardado === "guardando" ? "Guardando…" : guardado === "ok" ? "Cambios guardados." : ""}
        </p>
      </section>

      {confirmar && (
        <div className="modal" role="dialog" aria-modal="true">
          <div className="card">
            <h2>¿Sortear y enviar?</h2>
            <p className="hint">
              Se van a enviar {usadas.length} correos, uno a cada persona con su amigo secreto. Después ya no se
              puede editar el sorteo.
            </p>
            <div className="acciones">
              <button className="sec" onClick={() => setConfirmar(false)}>Cancelar</button>
              <button onClick={sortearYEnviar}>Sortear y enviar</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------- Resultado

function Resultado({ s, filas, setFilas }: {
  s: Sorteo; filas: Fila[]; setFilas: (f: Fila[] | ((f: Fila[]) => Fila[])) => void;
}) {
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [error, setError] = useState("");
  const v = s.verificacion as Chequeos | null;
  const enviados = filas.filter((f) => f.estado_envio === "enviado").length;

  async function reenviar(f: Fila) {
    setOcupado(f.id);
    setError("");
    try {
      const r = await llamar<{ id: string; estado: string }>({ accion: "reenviar", sorteoId: s.id, participanteId: f.id });
      setFilas((fs) => fs.map((x) => (x.id === f.id ? { ...x, estado_envio: r.estado } : x)));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(null);
    }
  }

  return (
    <>
      <header>
        <h1>{s.nombre}</h1>
        <p><a href="/" style={{ color: "#fff" }}>Mis sorteos</a></p>
      </header>

      <section className="card">
        <h2>{enviados === filas.length ? "Listo, todos recibieron su correo" : `${enviados} de ${filas.length} correos enviados`}</h2>
        <p className="hint">Nadie, ni tú, puede ver quién le tocó a quién.</p>
        <ul className="lista">
          {filas.map((f) => {
            const ok = f.estado_envio === "enviado";
            return (
              <li key={f.id}>
                <span>
                  {f.nombre}
                  <br />
                  <small className="hint">{f.email}</small>
                  {!ok && f.estado_envio && <><br /><small className="err">{f.estado_envio.replace(/^error: /, "")}</small></>}
                </span>
                <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <span className={`tag ${ok ? "enviado" : "error"}`}>{ok ? "Enviado" : "No enviado"}</span>
                  <button className="sec" disabled={ocupado !== null} onClick={() => reenviar(f)}>
                    {ocupado === f.id ? "…" : "Reenviar"}
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
        {error && <p className="err">{error}</p>}
      </section>

      {v && (
        <section className="card">
          <h2>Verificación del sorteo</h2>
          <p className="hint">Revisado automáticamente antes de enviar los correos.</p>
          <ul className="chequeos">
            <li className="ok">✓ {v.total} participantes</li>
            {v.todosRegalanUnaVez && <li className="ok">✓ Cada uno le regala a una sola persona</li>}
            {v.todosRecibenUnaVez && <li className="ok">✓ Cada uno recibe un solo regalo</li>}
            {v.sinAutorregalo && <li className="ok">✓ Nadie se regala a sí mismo</li>}
            {s.parejas && v.parejasRespetadas && <li className="ok">✓ Ninguna pareja se regala entre sí</li>}
            {s.sin_mutuos && v.sinMutuos && <li className="ok">✓ Nadie se regala mutuamente</li>}
          </ul>
        </section>
      )}
    </>
  );
}
