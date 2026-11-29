# Cambio de contraseña (y primer ingreso)

## Objetivo

Que el socio creado por recepción pueda cambiar la `TempPass-...` recibida por correo, y que el
primer ingreso lo obligue a hacerlo.

## Estado ya aplicado

- `prisma/schema.prisma`: `Usuario.debeCambiarPassword Boolean @default(false)`.
- Migración `20261118120000_usuario_debe_cambiar_password` aplicada con `prisma migrate deploy`.
- Cliente Prisma regenerado.

## Alcance

- `POST /api/auth/password` autenticado: verifica la actual, valida la nueva y la guarda.
- Página `/cuenta/contrasena` para todos los roles, con entrada desde el pie del rail.
- El alta de socio marca `debeCambiarPassword = true`; el cambio lo apaga.
- El login devuelve el flag y redirige; el proxy bloquea el resto hasta que se cambie.

## Fuera de alcance

- Política de complejidad avanzada (solo mínimo 8 y distinta de la actual).
- Revocar todas las sesiones al cambiar (se mantiene la sesión actual).
- Recuperación de contraseña olvidada.

## Criterios de aceptación

- Un socio recién creado, al ingresar, cae en `/cuenta/contrasena` y no puede usar el resto.
- Con la contraseña actual correcta y una nueva válida, el cambio responde 200 y el flag queda en
  `false`; la próxima navegación funciona normal.
- Contraseña actual incorrecta → 401; nueva corta o igual a la actual → 400.
- Cualquier rol puede cambiar su propia contraseña desde el pie del rail.
- El endpoint no es público y no entra en el rate limit de auth público.

## Checks

- `npx jest src/api/auth.test.ts src/app/api/auth/password src/proxy.test.ts src/app/login src/app/cuenta/contrasena src/components/layout/staff-rail.test.tsx src/domains/cliente`
- `npx tsc --noEmit`
