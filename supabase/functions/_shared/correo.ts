// Plantilla del correo. Solo nombre del grupo, nombre del participante y su amigo secreto (D7).

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function asunto(grupo: string) {
  return `${grupo}: tu amigo secreto`;
}

export function texto(grupo: string, nombre: string, amigo: string) {
  return `${grupo} · Amigo secreto\n\nHola ${nombre},\nel sorteo ya se hizo. Te toca regalarle a:\n\n${amigo}\n\nShh, es secreto. No se lo cuentes a nadie hasta el intercambio.`;
}

export function html(grupo: string, nombre: string, amigo: string) {
  const g = esc(grupo), n = esc(nombre), a = esc(amigo);
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:0;background:#8f1d21;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#8f1d21;">
<tr><td align="center" style="padding:28px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;background:#ffffff;border-radius:18px;overflow:hidden;">
<tr><td align="center" style="background:#1f5a3d;padding:30px 24px 26px;">
<div style="font-family:Georgia,'Times New Roman',serif;font-size:15px;letter-spacing:6px;color:#e2b13c;">&#10022; &#10022; &#10022;</div>
<div style="font-family:Georgia,'Times New Roman',serif;font-size:36px;line-height:1.1;color:#ffffff;margin-top:10px;">${g}</div>
<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#cfe6d8;margin-top:8px;">Amigo secreto</div>
</td></tr>
<tr><td style="height:6px;background:#e2b13c;font-size:0;line-height:0;">&nbsp;</td></tr>
<tr><td style="padding:30px 28px 10px;font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:1.55;color:#1d1414;">
<p style="margin:0 0 6px;">Hola <strong>${n}</strong>,</p>
<p style="margin:0;">el sorteo ya se hizo. Te toca regalarle a:</p>
</td></tr>
<tr><td align="center" style="padding:18px 28px 8px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border:2px dashed #e2b13c;border-radius:14px;background:#fbf6ea;">
<tr><td align="center" style="padding:22px 36px;">
<div style="font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#8f1d21;letter-spacing:1px;">TU AMIGO SECRETO</div>
<div style="font-family:Georgia,'Times New Roman',serif;font-size:38px;line-height:1.15;color:#8f1d21;margin-top:6px;">${a}</div>
</td></tr></table>
</td></tr>
<tr><td align="center" style="padding:22px 28px 30px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#6d5e5c;">
Shh, es secreto. No se lo cuentes a nadie hasta el intercambio.
</td></tr>
<tr><td align="center" style="background:#8f1d21;padding:16px 24px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#f3d9d9;">Feliz Navidad &#10022;</td></tr>
</table></td></tr></table></body></html>`;
}
