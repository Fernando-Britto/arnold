import { NextRequest, NextResponse } from "next/server";
import { solicitarResetPassword } from "@/api/password-reset";
import { readJsonBody } from "@/lib/request-body";

const RESPUESTA = {
  success: true as const,
  message: "Si el email está registrado, te enviamos un link para recuperar tu contraseña.",
};

/** POST /api/auth/forgot-password: público y anti-enumeración, responde 200 siempre. */
export async function POST(request: NextRequest) {
  const parsed = await readJsonBody<{ email?: unknown }>(request);
  if (parsed.ok) {
    try {
      await solicitarResetPassword({ email: parsed.body.email });
    } catch {
      // Anti-enumeración: un fallo interno no cambia la respuesta ni revela nada.
    }
  }
  return NextResponse.json(RESPUESTA, { status: 200 });
}
