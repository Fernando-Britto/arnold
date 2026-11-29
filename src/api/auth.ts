import { Prisma, Rol } from '@prisma/client';
import { prisma } from '@/lib/db';
import { comparePassword, createJWT, hashPassword } from '@/lib/auth';
import { recordAccessAttempt, type AuditContext } from '@/lib/audit';
import { findRefreshTokenByValue, issueRefreshToken, revokeRefreshChain } from '@/lib/refresh-token';

export { AUTH_COOKIE_NAME } from '@/lib/auth';
export const SESSION_TTL_SECONDS = 60 * 60 * 24; // 24h (spec)

export function authCookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict' as const,
    path: '/',
    maxAge,
  };
}

const ERRORS = {
  VALIDATION_ERROR: { status: 400, message: 'Email y contraseña son obligatorios', recoverable: true },
  AUTH_INVALID: { status: 401, message: 'Email o contraseña incorrectos', recoverable: true },
  AUTH_DISABLED: { status: 403, message: 'Cuenta deshabilitada. Contactá al administrador.', recoverable: false },
} as const;

type ErrorCode = keyof typeof ERRORS;
export type LoginResult =
  | { status: 200; token: string; refreshToken?: string; body: { success: true; role: Rol; debeCambiarPassword: boolean } }
  | { status: 400 | 401 | 403; body: { code: ErrorCode; message: string; recoverable: boolean } };

export type RefreshResult =
  | { status: 204; accessToken: string; refreshToken: string }
  | { status: 401; body: { code: 'AUTH_INVALID'; message: string; recoverable: boolean } };

function fail(code: ErrorCode): LoginResult {
  const { status, message, recoverable } = ERRORS[code];
  return { status, body: { code, message, recoverable } };
}

// Hash falso para igualar el tiempo de respuesta cuando el usuario no existe
let dummyHash: Promise<string> | null = null;
const getDummyHash = () => (dummyHash ??= hashPassword('arnold-dummy-password'));

const UNKNOWN_CONTEXT: AuditContext = { ip: 'unknown', userAgent: 'unknown' };

export async function handleLoginRequest(body: unknown, context: AuditContext = UNKNOWN_CONTEXT): Promise<LoginResult> {
  const { email, password } = (body ?? {}) as Record<string, unknown>;
  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password?.trim()) {
    return fail('VALIDATION_ERROR');
  }

  const usuario = await prisma.usuario.findFirst({
    where: { email: { equals: email.trim().toLowerCase(), mode: 'insensitive' }, deletedAt: null },
  });

  const valid = await comparePassword(password, usuario ? usuario.password : await getDummyHash());
  // Auditoría (P-15): cada intento queda en AuditoriaAcceso; si la cuenta existe se atribuye al usuario apuntado
  if (!usuario || !valid) {
    await recordAccessAttempt({
      usuarioId: usuario?.id ?? null, accion: 'LOGIN', resultado: 'DENY', motivo: 'AUTH_INVALID', context,
    });
    return fail('AUTH_INVALID');
  }
  if (usuario.estado !== 'ACTIVO') {
    // después de validar password: no filtra estados
    await recordAccessAttempt({
      usuarioId: usuario.id, accion: 'LOGIN', resultado: 'DENY', motivo: 'AUTH_DISABLED', context,
    });
    return fail('AUTH_DISABLED');
  }

  const token = createJWT(usuario.id, SESSION_TTL_SECONDS, {
    rol: usuario.rol, email: usuario.email, nombre: usuario.nombre,
  });
  // P-20: emisión del refresh token. Es aditivo: si falla, el login (access token) igual prospera.
  let refreshToken: string | undefined;
  try {
    refreshToken = (await issueRefreshToken(usuario.id)).token;
  } catch (error) {
    console.error('[AUTH] no se pudo emitir el refresh token:', error);
  }
  await recordAccessAttempt({ usuarioId: usuario.id, accion: 'LOGIN', resultado: 'ALLOW', context });
  return {
    status: 200,
    token,
    refreshToken,
    body: { success: true, role: usuario.rol, debeCambiarPassword: usuario.debeCambiarPassword },
  };
}

export type ChangePasswordResult =
  | { status: 200; body: { success: true } }
  | { status: 400 | 401; body: { code: string; message: string; recoverable: boolean } };

const CHANGE_PASSWORD_ERRORS = {
  REQUIRED: { code: 'VALIDATION_ERROR', message: 'Completá la contraseña actual y la nueva', recoverable: true },
  TOO_SHORT: { code: 'VALIDATION_ERROR', message: 'La contraseña nueva debe tener al menos 8 caracteres', recoverable: true },
  TOO_LONG: { code: 'VALIDATION_ERROR', message: 'La contraseña nueva es demasiado larga', recoverable: true },
  SAME: { code: 'VALIDATION_ERROR', message: 'La contraseña nueva debe ser distinta de la actual', recoverable: true },
  INVALID_SESSION: { code: 'AUTH_INVALID', message: 'Sesión inválida', recoverable: true },
  WRONG_CURRENT: { code: 'AUTH_INVALID', message: 'La contraseña actual no es correcta', recoverable: true },
} as const;

function changePasswordFail(
  error: (typeof CHANGE_PASSWORD_ERRORS)[keyof typeof CHANGE_PASSWORD_ERRORS],
  status: 400 | 401
): ChangePasswordResult {
  return { status, body: { ...error } };
}

/**
 * POST /api/auth/password: el usuario autenticado cambia su propia contraseña.
 * No revoca tokens ni sesiones: el cambio aplica a la sesión actual y las próximas.
 * Las contraseñas nunca se recortan; solo se rechaza una que sea todo espacios.
 */
export async function handleChangePassword(input: {
  usuarioId: string;
  actual: unknown;
  nueva: unknown;
}): Promise<ChangePasswordResult> {
  const { usuarioId, actual, nueva } = input;
  if (
    typeof actual !== 'string' || typeof nueva !== 'string' ||
    !actual.trim() || !nueva.trim()
  ) {
    return changePasswordFail(CHANGE_PASSWORD_ERRORS.REQUIRED, 400);
  }
  if (nueva.length < 8) return changePasswordFail(CHANGE_PASSWORD_ERRORS.TOO_SHORT, 400);
  if (nueva.length > 72) return changePasswordFail(CHANGE_PASSWORD_ERRORS.TOO_LONG, 400);
  if (nueva === actual) return changePasswordFail(CHANGE_PASSWORD_ERRORS.SAME, 400);

  const usuario = await prisma.usuario.findUnique({ where: { id: usuarioId } });
  if (!usuario || usuario.deletedAt || usuario.estado !== 'ACTIVO') {
    return changePasswordFail(CHANGE_PASSWORD_ERRORS.INVALID_SESSION, 401);
  }

  const valid = await comparePassword(actual, usuario.password);
  if (!valid) return changePasswordFail(CHANGE_PASSWORD_ERRORS.WRONG_CURRENT, 401);

  const hashed = await hashPassword(nueva);
  await prisma.usuario.update({
    where: { id: usuarioId },
    data: { password: hashed, debeCambiarPassword: false },
  });
  return { status: 200, body: { success: true } };
}

const REFRESH_ERROR = {
  status: 401 as const,
  body: { code: 'AUTH_INVALID' as const, message: 'Sesión de refresco inválida. Iniciá sesión de nuevo.', recoverable: true },
};

/**
 * POST /api/auth/refresh (P-20). Verifica el refresh token contra la base y, si es válido, rota:
 * revoca el token usado, emite uno nuevo y renueva el access token. Si el token presentado ya
 * estaba revocado, asume robo y revoca toda la cadena vigente del usuario. 204 en éxito, 401 en
 * cualquier fallo (token ausente/expirado/revocado, usuario inexistente, deshabilitado o borrado).
 *
 * W: toda la secuencia read → check → issue → revoke corre dentro de UNA transacción Serializable.
 * Con el nivel por defecto dos requests concurrentes con el mismo token podían leer `revokedAt`
 * en null a la vez y emitir dos pares válidos, anulando la detección de reuso. Serializable hace
 * que una gane y la otra falle con P2034 (conflicto de serialización) → se trata como error.
 */
export async function handleRefreshRequest(refreshToken: string | undefined | null): Promise<RefreshResult> {
  const now = new Date();
  if (!refreshToken || !refreshToken.trim()) return REFRESH_ERROR;

  try {
    return await prisma.$transaction(
      async (tx) => {
        const stored = await findRefreshTokenByValue(refreshToken, now, tx);
        if (!stored) return REFRESH_ERROR;

        // Reuso de un token ya rotado o revocado: se corta toda la cadena del usuario.
        if (stored.revokedAt) {
          await revokeRefreshChain(stored.usuarioId, now, tx);
          return REFRESH_ERROR;
        }

        // Mismas validaciones que el proxy: el usuario debe existir y estar activo.
        const usuario = await tx.usuario.findUnique({ where: { id: stored.usuarioId } });
        if (!usuario || usuario.estado !== 'ACTIVO' || usuario.deletedAt) return REFRESH_ERROR;

        const issued = await issueRefreshToken(usuario.id, now, tx);
        await tx.refreshToken.update({
          where: { id: stored.id },
          data: { revokedAt: now, replacedByTokenId: issued.id },
        });
        const accessToken = createJWT(usuario.id, SESSION_TTL_SECONDS, {
          rol: usuario.rol, email: usuario.email, nombre: usuario.nombre,
        });
        return { status: 204, accessToken, refreshToken: issued.token };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );
  } catch (error) {
    // P2034: dos rotaciones concurrentes chocaron bajo Serializable. La que pierde no emite
    // token; se responde como refresh inválido (el cliente vuelve a loguearse).
    if ((error as { code?: string }).code === 'P2034') return REFRESH_ERROR;
    throw error;
  }
}
