"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase, type Sorteo } from "@/lib/supabase";
import { entrarConGoogle, useSesion } from "@/lib/useSesion";

export default function Inicio() {
  const { sesion, cargando } = useSesion();
  const router = useRouter();
  const [sorteos, setSorteos] = useState<Sorteo[] | null>(null);
  const [nombre, setNombre] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!sesion) return;
    supabase
      .from("sorteo")
      .select("*")
      .order("creado", { ascending: false })
      .then(({ data, error }) => {
        if (error) setError("No se pudieron cargar tus sorteos.");
        setSorteos((data as Sorteo[]) ?? []);
      });
  }, [sesion]);

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    const n = nombre.trim();
    if (!n) return;
    const { data, error } = await supabase.from("sorteo").insert({ nombre: n }).select("id").single();
    if (error) return setError("No se pudo crear el sorteo.");
    router.push(`/s/${data.id}`);
  }

  return (
    <>
      <header>
        <h1>Amigo secreto</h1>
        <p>Cada uno recibe su amigo secreto por correo. Nadie más lo ve.</p>
      </header>

      {cargando ? null : !sesion ? (
        <section className="card">
          <h2>Organiza un sorteo</h2>
          <p className="hint">Entra con tu cuenta de Google para crear y guardar tus sorteos.</p>
          <button className="grande" onClick={() => entrarConGoogle()}>Entrar con Google</button>
        </section>
      ) : (
        <>
          <section className="card">
            <h2>Nuevo sorteo</h2>
            <p className="hint">El nombre aparece como título en el correo, por ejemplo "Navidad Berger".</p>
            <form className="acciones" onSubmit={crear}>
              <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre del grupo"
                maxLength={80} aria-label="Nombre del grupo" style={{ flex: "1 1 200px" }} />
              <button disabled={!nombre.trim()}>Crear</button>
            </form>
            {error && <p className="err">{error}</p>}
          </section>

          <section className="card">
            <h2>Mis sorteos</h2>
            {sorteos === null ? (
              <p className="hint">Cargando…</p>
            ) : sorteos.length === 0 ? (
              <p className="hint">Todavía no tienes sorteos.</p>
            ) : (
              <ul className="lista">
                {sorteos.map((s) => (
                  <li key={s.id}>
                    <a href={`/s/${s.id}`}>{s.nombre}</a>
                    <span className={`tag ${s.estado === "enviado" ? "enviado" : ""}`}>
                      {s.estado === "enviado" ? "Enviado" : "Borrador"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="pie">
            <a href="/privacidad" style={{ color: "#f3d9d9" }}>Privacidad</a> · {sesion.user.email} ·{" "}
            <button onClick={() => supabase.auth.signOut()}>Salir</button>
          </div>
        </>
      )}
    </>
  );
}
