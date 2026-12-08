// Envío con la API de Gmail (HTTPS), usando el refresh token de la cuenta de la app.
// Credenciales: secretos de Edge Functions o, si no están, la tabla public.config (solo service_role).

export type GmailCred = { clientId: string; clientSecret: string; refreshToken: string; from: string };

let token: { valor: string; vence: number } | null = null;

async function accessToken(c: GmailCred): Promise<string> {
  if (token && token.vence > Date.now() + 60_000) return token.valor;
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: c.clientId,
      client_secret: c.clientSecret,
      refresh_token: c.refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`token: ${j.error_description ?? j.error ?? r.status}`);
  token = { valor: j.access_token, vence: Date.now() + j.expires_in * 1000 };
  return token.valor;
}

const b64 = (s: string) => {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};
const b64url = (s: string) => b64(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const encabezado = (s: string) => `=?UTF-8?B?${b64(s)}?=`;
const lineas = (s: string) => b64(s).replace(/.{76}/g, "$&\r\n");

function mime(from: string, to: string, asunto: string, texto: string, html: string) {
  const borde = "b" + crypto.randomUUID().replace(/-/g, "");
  return [
    `From: ${encabezado("Amigo secreto")} <${from}>`,
    `To: <${to}>`,
    `Subject: ${encabezado(asunto)}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${borde}"`,
    "",
    `--${borde}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    lineas(texto),
    `--${borde}`,
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    lineas(html),
    `--${borde}--`,
    "",
  ].join("\r\n");
}

/** Devuelve "enviado" o "error: …" (nunca lanza). */
export async function enviarGmail(c: GmailCred, to: string, asunto: string, texto: string, html: string): Promise<string> {
  try {
    const at = await accessToken(c);
    const r = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
      method: "POST",
      headers: { Authorization: `Bearer ${at}`, "Content-Type": "application/json" },
      body: JSON.stringify({ raw: b64url(mime(c.from, to, asunto, texto, html)) }),
    });
    if (r.ok) return "enviado";
    const j = await r.json().catch(() => ({}));
    return `error: ${j.error?.message ?? r.status}`.slice(0, 200);
  } catch (e) {
    return `error: ${(e as Error).message}`.slice(0, 200);
  }
}
