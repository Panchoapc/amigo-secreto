# Plan opción B: app web autónoma en Vercel

Referencia: ADR-0001 rev. 2.

## Idea

Cualquier organizador entra con Google, arma su sorteo y aprieta "Sortear y enviar". Cada participante recibe su amigo secreto por correo y nadie más lo ve, ni el organizador ni Francisco desde la app.

## Stack

- **Next.js (App Router) en Vercel:** una sola app, con server actions para sortear y enviar.
- **Supabase:**
  - Auth con el proveedor Google, pidiendo solo los permisos básicos (openid, email y profile). No requiere la verificación de permisos sensibles de Google.
  - Postgres con RLS.
- **Resend:** envía desde un dominio propio (por ejemplo, `sorteo@dominio.cl`) con reply-to al correo del organizador. Requiere un dominio verificado por DNS.
- **Costo:** dominio (~US$10 al año). Vercel, Supabase y Resend en sus planes gratuitos (confirmar los límites vigentes antes de lanzar).

## Pantallas

1. **Entrar:** botón "Entrar con Google".
2. **Mis sorteos:** lista y botón "Nuevo sorteo".
3. **Sorteo:**
   - Nombre del grupo.
   - Participantes: filas de nombre y correo, con agregar y quitar, y la opción de pegar una lista separada por comas o saltos de línea.
   - Checkbox "Hay parejas que no se pueden regalar entre sí": al marcarlo, aparecen selectores de a dos.
   - Checkbox "Nadie se regala mutuamente".
   - Validación en vivo (R3, R4, D2, D9) con mensajes de una línea.
   - Botón "Sortear y enviar", que pide confirmación ("Se enviarán N correos").
4. **Listo:**
   - Estado del envío por persona (enviado o error, con botón para reintentar).
   - Chequeos de la verificación (D3): "N personas, todos reciben 1 regalo, nadie se regala a sí mismo…".
   - Botón "Reenviar a…" (D5).

Después de sortear, el sorteo queda cerrado: para cambiar algo, se hace un sorteo nuevo.

## Esquema

```sql
sorteo(id uuid pk, owner_id uuid -> auth.users, nombre text,
       parejas bool, sin_mutuos bool, estado text check (estado in ('borrador','enviado')),
       verificacion jsonb, creado timestamptz, enviado timestamptz)
participante(id uuid pk, sorteo_id fk, nombre text, nombre_norm text, email text,
             estado_envio text, unique(sorteo_id, nombre_norm))
exclusion(sorteo_id fk, a uuid fk participante, b uuid fk participante, check (a < b))
asignacion(sorteo_id fk, de uuid fk participante, para uuid fk participante,
           primary key(sorteo_id, de), unique(sorteo_id, para))
```

RLS:

- `sorteo`, `participante` y `exclusion`: CRUD solo si `owner_id = auth.uid()`, y solo cuando `estado = 'borrador'`.
- `asignacion`: sin políticas para usuarios. Solo la service role la lee y la escribe desde el servidor, así que el cliente nunca puede leerla.
- Las restricciones `primary key(de)` y `unique(para)` hacen cumplir R1 en la base de datos.

## Módulos

- **`lib/sorteo.ts`:** funciones puras, compartidas con la opción A.
  - `factible(participantes, reglas): boolean`: backtracking exacto. Se usa en vivo en el cliente y otra vez en el servidor.
  - `sortear(participantes, reglas): Asignacion`: muestreo por rechazo (D1), con backtracking aleatorio de respaldo después de 10.000 intentos.
  - `verificar(asignacion, participantes, reglas): Chequeos`: implementación independiente de `sortear`.
- **`app/actions/sortear.ts`:** server action. Pasos:
  1. Verifica que el usuario sea dueño y que el estado sea `borrador`.
  2. Revisa `factible`.
  3. Repite `sortear` y `verificar` hasta que todos los chequeos den OK.
  4. Inserta las asignaciones en una transacción y marca el sorteo como `enviado`.
  5. Manda los correos con Resend (batch), con una clave de idempotencia por participante.
  6. Guarda el estado de envío por participante y devuelve solo los estados y los chequeos.
- **`app/actions/reenviar.ts`:** reenvía el correo de un participante sin devolver el contenido.
- **`emails/amigo-secreto.tsx`:** plantilla con React Email, con el diseño navideño de la v1 y el título "Amigo secreto {grupo}".

## Tests

- **Propiedades:** 1.000 sorteos por caso (n = 3, 4, 13 y 40, con y sin parejas, con y sin O2). Cada resultado pasa `verificar`.
- **Casos imposibles:** n = 3 con 1 pareja, y n = 4 con 2 parejas y O2 activo (debe ser factible: comprobar que `factible` lo reconoce). `factible` devuelve false solo cuando corresponde, comparado contra fuerza bruta para n ≤ 8.
- **Uniformidad:** para n = 4 sin opciones hay 9 asignaciones válidas, cada una con frecuencia aproximada de 1/9 en 90.000 sorteos.
- **RLS:** un usuario autenticado no puede leer `asignacion` ni el sorteo de otro usuario.

## Pasos

1. Crear el proyecto en Supabase, el proveedor Google (cliente OAuth en Google Cloud con permisos básicos) y el esquema con RLS.
2. `lib/sorteo.ts` con sus tests.
3. Pantallas 1 a 3 con la validación en vivo.
4. Server action de sorteo y envío, con el dominio verificado en Resend.
5. Pantalla 4, reenvío y prueba de punta a punta con 4 correos propios.
6. Deploy en Vercel y prueba real con la suegra.

## Esfuerzo

De 1 a 2 días.

## Riesgos

- **Correos en spam:** los primeros envíos desde un dominio nuevo pueden caer en spam. Para mitigarlo: SPF, DKIM y DMARC configurados, y avisar al grupo que revise la carpeta de spam.

## Decisión: visibilidad de las asignaciones

- **Sin cifrado.** El desarrollador (Francisco) puede leer la tabla `asignacion` desde Supabase para auditar que el sorteo funciona.
- **Organizador y participantes nunca las ven.** No hay ninguna política RLS ni ninguna pantalla que las exponga. El reenvío (D5) se mantiene.
