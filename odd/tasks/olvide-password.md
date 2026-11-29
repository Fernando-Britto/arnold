# Olvidé mi contraseña

## Objetivo

Permitir que cualquier usuario recupere su contraseña por correo con un link de un solo uso, sin
revelar si el email existe.

## Estado ya aplicado

- `prisma/schema.prisma`: modelo `PasswordResetToken` (`tokenHash` único, `expiresAt`, `usedAt`).
- Migración `20261118130000_password_reset_token` aplicada; cliente Prisma regenerado.
- Ya existe el adaptador de correo (`src/lib/email.ts`) y `APP_URL` en `.env.example`.

## Alcance

- `POST /api/auth/forgot-password` público: responde 200 siempre; si el usuario existe y está activo,
  invalida tokens previos, crea uno nuevo y envía el link.
- `POST /api/auth/reset-password` público: valida token (no usado, no vencido), cambia la contraseña,
  apaga `debeCambiarPassword`, marca el token como usado y revoca los refresh tokens del usuario.
- Página `/cuenta/recuperar` con dos modos: pedir link (sin token) y definir contraseña (con `?token=`).
- Link "¿Olvidaste tu contraseña?" en `/login`.
- Rate limit por IP y rutas públicas.

## Fuera de alcance

- Reenvío automático, recuperación por SMS y notificaciones al usuario.
- Revocar access tokens ya emitidos (siguen válidos hasta 24 h; se revoca la cadena de refresh).

## Criterios de aceptación

- Un email desconocido recibe la misma respuesta 200 que uno existente y no se envía nada.
- El token se guarda hasheado (SHA-256), vence a los 30 minutos y no se puede reusar.
- Al pedir un link nuevo, los tokens anteriores sin usar quedan invalidados.
- Con un token válido y una contraseña de 8+ caracteres, el login funciona con la nueva.
- Token vencido, usado o inexistente → 400 con mensaje genérico.
- Las dos rutas y la página funcionan sin sesión; el resto sigue protegido.

## Checks

- `npx jest src/api/password-reset src/app/api/auth/forgot-password src/app/api/auth/reset-password src/app/cuenta/recuperar src/lib/emails/recuperar-password src/lib/access-decision src/proxy.test.ts src/app/login`
- `npx tsc --noEmit`
