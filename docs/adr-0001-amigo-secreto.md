# ADR-0001: Amigo secreto v2

- Estado: aceptado (rev. 2)
- Fecha: 2026-12-08
- Autor: Francisco Pieper

## Contexto

La v1 fue un artifact de claude.ai hecho a la rápida para la Navidad Berger 2026. Ahora se quiere una versión que pueda usar otro organizador, partiendo por la suegra, que no tiene cuenta de Claude. Los participantes no están juntos al momento del sorteo: cada uno se entera de su amigo secreto solo por correo.

## Reglas

### Núcleo (siempre activas)

- **R1. Biyección:** cada participante regala exactamente a 1 persona y recibe de exactamente 1 persona.
- **R2. Sin autorregalo:** `asignado(p) != p`.
- **R3. Nombres únicos:** dos nombres no pueden ser iguales ignorando mayúsculas, tildes y espacios. La interfaz sugiere diferenciarlos, por ejemplo "Dominique (mamá)".
- **R4. Correo:** cada participante tiene un correo válido y recibe solo su propia asignación.

### Opcionales (checkbox, apagadas por defecto)

- **O1. Parejas:** son pares {a, b} que prohíben a→b y b→a.
- **O2. Sin regalos mutuos:** si a→b, entonces no b→a.

## Decisiones

- **D1. Sorteo silencioso:** se baraja y se acepta la primera asignación que cumpla las reglas activas. Esto es un muestreo por rechazo, así que el resultado es uniforme entre todas las asignaciones válidas. Los intentos fallidos nunca se muestran: el usuario solo ve "Listo".
- **D2. Imposibilidad antes de sortear:** si las reglas activas hacen imposible el sorteo (por ejemplo, 3 personas y 2 de ellas son pareja), ningún reintento lo arregla. Esto se detecta en vivo mientras se configura, con un backtracking exacto: el botón "Sortear" queda desactivado y aparece una línea que dice qué agregar o quitar. Nunca aparece un error después de sortear.
- **D3. Verificación doble:** después de sortear y antes de enviar, una función `verificar()` independiente de la que sortea revisa R1, R2, O1 y O2. Si algo falla, se vuelve a sortear en silencio. El resultado de la verificación se guarda y se muestra como una lista de chequeos sin nombres, para que un tercero pueda confirmar que el sorteo está bien.
- **D4. Secreto:** ninguna pantalla muestra las asignaciones. No hay "Ver todo" ni historial con resultados.
- **D5. Reenvío:** el organizador puede reenviarle a un participante su propio correo sin ver qué dice.
- **D6. Solo correo:** no existe el modo "pasar el celular".
- **D7. Contenido del correo:** solo el nombre del amigo secreto y el nombre del grupo. Sin monto ni fecha.
- **D8. Datos:** no hay nombres ni correos escritos en el código.
- **D9. Mínimo:** 3 participantes.

## Implementaciones

- **Opción A (artifact):** ver `plan-opcion-a-artifact.md`. Sirve para la suegra este año, con Francisco como el que envía.
- **Opción B (Vercel):** ver `plan-opcion-b-vercel.md`. Es la app autónoma para cualquier organizador, con login de Google.
- **Compartido:** las reglas y `sorteo.ts` (D1 a D3) son idénticos en las dos opciones.
