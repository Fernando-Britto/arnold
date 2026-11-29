import { NextRequest, NextResponse } from "next/server";
import { handleChangePassword } from "@/api/auth";
import { extractUserFromRequest } from "@/lib/auth";
import { readJsonBody } from "@/lib/request-body";
import { registrarOperacion } from "@/lib/audit";

/** POST /api/auth/password: cambio de contraseña del usuario autenticado. */
export async function POST(request: NextRequest) {
  const user = extractUserFromRequest(request);
  if (!user) {
    return NextResponse.json(
      { code: "UNAUTHORIZED", message: "Token de autenticación inválido o faltante" },
      { status: 401 }
    );
  }

  const parsed = await readJsonBody<{ actual?: unknown; nueva?: unknown }>(request);
  if (!parsed.ok) return parsed.response;

  const result = await handleChangePassword({
    usuarioId: user.id,
    actual: parsed.body.actual,
    nueva: parsed.body.nueva,
  });

  if (result.status === 200) {
    // Best-effort: nunca se guardan contraseñas en el detalle.
    await registrarOperacion({
      tipoOperacion: "MODIFICACION",
      responsableId: user.id,
      detalles: { campo: "password" },
    });
  }

  return NextResponse.json(result.body, { status: result.status });
}
