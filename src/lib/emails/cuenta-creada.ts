/**
 * Plantilla del correo de bienvenida al crear una cuenta.
 * Simple a propósito: sin assets externos, sin frameworks y con todo el texto escapado.
 */
import type { EnvioEmail } from "@/lib/email";

export interface DatosCuentaCreada {
  nombre: string;
  email: string;
  passwordTemporal: string;
  urlLogin: string;
}

function escaparHtml(valor: string): string {
  return valor
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function emailCuentaCreada(datos: DatosCuentaCreada): Omit<EnvioEmail, "to"> {
  const nombre = escaparHtml(datos.nombre);
  const email = escaparHtml(datos.email);
  const passwordTemporal = escaparHtml(datos.passwordTemporal);
  const urlLogin = escaparHtml(datos.urlLogin);

  const text = [
    `Hola ${datos.nombre},`,
    "",
    "Tu cuenta en Arnold ya está creada.",
    "",
    `Email de acceso: ${datos.email}`,
    `Contraseña temporal: ${datos.passwordTemporal}`,
    "",
    `Ingresá desde: ${datos.urlLogin}`,
    "",
    "Por seguridad, cambiá la contraseña la primera vez que ingreses.",
    "Si no esperabas este correo, ignoralo.",
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="es">
  <body style="font-family: Arial, Helvetica, sans-serif; color: #222; line-height: 1.5;">
    <p>Hola ${nombre},</p>
    <p>Tu cuenta en Arnold ya está creada.</p>
    <p>
      <strong>Email de acceso:</strong> ${email}<br />
      <strong>Contraseña temporal:</strong>
    </p>
    <pre style="font-family: monospace; font-size: 16px; background: #f4f4f4; padding: 12px; border-radius: 4px;">${passwordTemporal}</pre>
    <p><a href="${urlLogin}">Ingresá a tu cuenta</a></p>
    <p>Por seguridad, cambiá la contraseña la primera vez que ingreses.</p>
    <p>Si no esperabas este correo, ignoralo.</p>
  </body>
</html>`;

  return { subject: "Tu cuenta en Arnold", html, text };
}
