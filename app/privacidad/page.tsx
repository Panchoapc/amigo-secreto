export const metadata = { title: "Privacidad · Amigo secreto" };

export default function Privacidad() {
  return (
    <section className="card">
      <h2>Política de privacidad</h2>
      <p>Amigo secreto es una app sin fines comerciales para sortear un amigo secreto y avisarle a cada participante por correo.</p>
      <p><strong>Qué datos usamos.</strong> De quien organiza: su nombre y correo de Google, solo para iniciar sesión. De los participantes: el nombre y el correo que ingresa el organizador.</p>
      <p><strong>Para qué.</strong> Solo para hacer el sorteo y enviarle a cada participante el nombre de su amigo secreto. No vendemos ni compartimos datos, no hay publicidad y no se envían otros correos.</p>
      <p><strong>Quién los ve.</strong> El organizador ve la lista de participantes, pero no las asignaciones. Las asignaciones solo las conoce cada participante (en su correo) y el desarrollador de la app, para resolver problemas.</p>
      <p><strong>Borrado.</strong> El organizador puede pedir que se borren sus sorteos escribiendo a fpieperc@gmail.com.</p>
      <p><a href="/">Volver</a></p>
    </section>
  );
}
