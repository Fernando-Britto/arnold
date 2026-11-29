import { createHash, randomBytes } from "crypto";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { enviarEmail } from "@/lib/email";
import { emailRecuperarPassword } from "@/lib/emails/recuperar-password";
import { revokeRefreshChain } from "@/lib/refresh-token";

/** Vigencia del link de recuperación. */
export const RESET_TTL_MINUTOS = 30;

export type ResultadoSimple =
  | { status: 200; body: { success: true } }
  | { status: 400; body: { code: "VALIDATION_ERROR"; message: string } };

const ERROR_TOKEN_GENERICO = "El link no es válido o venció. Pedí uno nuevo.";

const ok = (): ResultadoSimple => ({ status: 200, body: { success: true } });
const errorValidacion = (message: string): ResultadoSimple => ({
  status: 400,
  body: { code: "VALIDATION_ERROR", message },
});

const sha256 = (valor: string) => createHash("sha256").update(valor).digest("hex");

/**
 * POST /api/auth/forgot-password. Anti-enumeración: siempre responde 200, exista o no el email.
 * Si el usuario está activo, invalida los tokens previos sin usar, crea uno nuevo (guarda solo el
 * SHA-256) y envía el link. Nunca se loguea el token ni la URL.
 */
export async function solicitarResetPassword(input: { email: unknown }): Promise<ResultadoSimple> {
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  if (!email) return ok();

  const usuario = await prisma.usuario.findFirst({
    where: { email: { equals: email, mode: "insensitive" }, deletedAt: null },
  });
  if (!usuario || usuario.estado !== "ACTIVO") return ok();

  const now = new Date();
  const token = randomBytes(32).toString("base64url");
  const tokenHash = sha256(token);
  const expiresAt = new Date(now.getTime() + RESET_TTL_MINUTOS * 60_000);

  await prisma.$transaction(async (tx) => {
    await tx.passwordResetToken.updateMany({
      where: { usuarioId: usuario.id, usedAt: null },
      data: { usedAt: now },
    });
    await tx.passwordResetToken.create({
      data: { usuarioId: usuario.id, tokenHash, expiresAt },
    });
  });

  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const urlRecuperar = `${base}/cuenta/recuperar?token=${encodeURIComponent(token)}`;

  await enviarEmail({
    to: usuario.email,
    ...emailRecuperarPassword({
      nombre: usuario.nombre,
      urlRecuperar,
      minutos: RESET_TTL_MINUTOS,
    }),
  });

  return ok();
}

/**
 * POST /api/auth/reset-password. Valida el token (no usado, no vencido), cambia la contraseña,
 * apaga `debeCambiarPassword`, marca el token como usado y revoca la cadena de refresh (best-effort).
 */
export async function resetPassword(input: {
  token: unknown;
  nueva: unknown;
}): Promise<ResultadoSimple> {
  const { token, nueva } = input;
  if (
    typeof token !== "string" || !token ||
    typeof nueva !== "string" || !nueva
  ) {
    return errorValidacion(ERROR_TOKEN_GENERICO);
  }
  if (nueva.length < 8) {
    return errorValidacion("La contraseña nueva debe tener al menos 8 caracteres");
  }
  if (nueva.length > 72) {
    return errorValidacion("La contraseña nueva es demasiado larga");
  }

  const now = new Date();
  const fila = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: sha256(token) },
    include: { usuario: true },
  });

  const invalido =
    !fila ||
    fila.usedAt !== null ||
    fila.expiresAt <= now ||
    !fila.usuario ||
    fila.usuario.deletedAt !== null ||
    fila.usuario.estado !== "ACTIVO";
  if (invalido) return errorValidacion(ERROR_TOKEN_GENERICO);

  const hashed = await hashPassword(nueva);

  await prisma.$transaction(async (tx) => {
    await tx.usuario.update({
      where: { id: fila.usuarioId },
      data: { password: hashed, debeCambiarPassword: false },
    });
    await tx.passwordResetToken.update({
      where: { id: fila.id },
      data: { usedAt: now },
    });
  });

  // Best-effort: la contraseña ya cambió; si falla la revocación no se rompe la respuesta.
  try {
    await revokeRefreshChain(fila.usuarioId);
  } catch (error) {
    console.error(
      "[PASSWORD_RESET] no se pudieron revocar los refresh tokens:",
      error instanceof Error ? error.message : "error desconocido"
    );
  }

  return ok();
}
