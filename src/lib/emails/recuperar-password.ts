/**
 * Plantilla del correo de recuperación de contraseña.
 * Simple a propósito: sin assets externos, sin frameworks y con todo el texto escapado.
 */

export interface DatosRecuperarPassword {
  nombre: string;
  urlRecuperar: string;
  minutos: number;
}

function escaparHtml(valor: string): string {
  return valor
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function emailRecuperarPassword(datos: DatosRecuperarPassword): {
  subject: string;
  html: string;
  text: string;
} {
  const nombre = escaparHtml(datos.nombre);
  const urlRecuperar = escaparHtml(datos.urlRecuperar);

  const text = [
    `Hola ${datos.nombre},`,
    "",
    "Pediste recuperar tu contraseña.",
    "",
    `Abrí este link para elegir una nueva: ${datos.urlRecuperar}`,
    "",
    `El link vence en ${datos.minutos} minutos y se puede usar una sola vez.`,
    "Si no lo pediste, ignorá este correo.",
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="es">
  <body style="font-family: Arial, Helvetica, sans-serif; color: #222; line-height: 1.5;">
    <p>Hola ${nombre},</p>
    <p>Pediste recuperar tu contraseña.</p>
    <p><a href="${urlRecuperar}">Elegir una nueva contraseña</a></p>
    <p>El link vence en ${datos.minutos} minutos y se puede usar una sola vez.</p>
    <p>Si no lo pediste, ignorá este correo.</p>
  </body>
</html>`;

  return { subject: "Recuperá tu contraseña de Arnold", html, text };
}
