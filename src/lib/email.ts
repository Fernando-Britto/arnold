/**
 * Adaptador de correo transaccional (best-effort, sin dependencias).
 * Compatible con Resend por defecto. Sin `EMAIL_API_KEY` y `EMAIL_FROM` no envía: solo deja una
 * línea en el log. Nunca lanza: el alta de cliente no puede romperse porque falle el correo.
 *
 * Cuidado con el log: `html`/`text` pueden contener credenciales temporales y NUNCA se imprimen.
 */

export interface EnvioEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export type ResultadoEmail =
  | { enviado: true }
  | { enviado: false; motivo: "NO_CONFIGURADO" | "ERROR" | "TIMEOUT" };

export interface OpcionesEmail {
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

const URL_POR_DEFECTO = "https://api.resend.com/emails";
const TIMEOUT_POR_DEFECTO_MS = 5000;

export async function enviarEmail(
  envio: EnvioEmail,
  opciones: OpcionesEmail = {}
): Promise<ResultadoEmail> {
  const env = opciones.env ?? process.env;
  const apiKey = env.EMAIL_API_KEY;
  const from = env.EMAIL_FROM;

  if (!apiKey || !from) {
    console.info("[EMAIL] envío omitido: correo no configurado", {
      to: envio.to,
      subject: envio.subject,
    });
    return { enviado: false, motivo: "NO_CONFIGURADO" };
  }

  const url = env.EMAIL_API_URL ?? URL_POR_DEFECTO;
  const fetchImpl = opciones.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opciones.timeoutMs ?? TIMEOUT_POR_DEFECTO_MS);

  try {
    const respuesta = await fetchImpl(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [envio.to],
        subject: envio.subject,
        html: envio.html,
        text: envio.text,
      }),
      signal: controller.signal,
    });

    if (!respuesta.ok) {
      console.error("[EMAIL] el proveedor rechazó el envío", { status: respuesta.status });
      return { enviado: false, motivo: "ERROR" };
    }

    return { enviado: true };
  } catch (error) {
    if ((error as { name?: string } | null)?.name === "AbortError") {
      return { enviado: false, motivo: "TIMEOUT" };
    }
    // Solo el mensaje: el error del proveedor podría arrastrar el body con la contraseña.
    console.error(
      "[EMAIL] falló el envío",
      error instanceof Error ? error.message : "error desconocido"
    );
    return { enviado: false, motivo: "ERROR" };
  } finally {
    clearTimeout(timer);
  }
}
