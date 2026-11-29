# Correo de bienvenida al crear la cuenta

## Objetivo

Al crear un cliente, enviarle un correo con su email de acceso, la contraseña temporal y la
indicación de cambiarla. El envío es best-effort: nunca rompe ni revierte el alta.

## Problema

Hoy `ClienteRepository.create` genera `TempPass-XXXXXXXX` y el recepcionista lo lee en un modal
(`tempPasswordModal`). No existe ningún canal de correo en el proyecto y el cliente depende de que
recepción le transmita la clave a mano.

## Alcance

- Adaptador de correo `src/lib/email.ts` sin dependencias: POST HTTP compatible con Resend,
  configurable por entorno. Sin `EMAIL_API_KEY`/`EMAIL_FROM` es dry-run (loguea y no envía).
- Plantilla `src/lib/emails/cuenta-creada.ts` (asunto, texto plano y HTML).
- Enganche en `handleClienteCreate` después del alta exitosa.
- Variables nuevas documentadas en `.env.example`.
- Tests del adaptador, de la plantilla y del enganche.

## Fuera de alcance

- Flujo de cambio de contraseña (no existe pantalla ni endpoint; el correo solo lo indica).
- Reintentos, colas, proveedor SMTP propio ni tracking.
- Enviar la contraseña por canales que no sean el email del cliente.

## Tareas

- [ ] T1 · Adaptador `enviarEmail` (config, dry-run, timeout, errores contenidos).
- [ ] T2 · Plantilla `emailCuentaCreada` con escape de HTML.
- [ ] T3 · `handleClienteCreate` envía tras el alta, sin afectar la respuesta.
- [ ] T4 · `.env.example` documentado.
- [ ] T5 · Tests: adaptador, plantilla, handler.
- [ ] T6 · Verificación: jest de las suites afectadas y `tsc --noEmit`.

## Criterios de aceptación

- Sin configuración de correo, el alta funciona igual y se loguea que el envío se omitió (sin
  imprimir la contraseña).
- Con configuración, se hace un POST al proveedor con `from`, `to`, `subject`, `html`, `text`.
- Un fallo o timeout del proveedor no cambia la respuesta del alta.
- El correo contiene la contraseña temporal, el link de login y la indicación de cambiarla.

## Checks

- `npx jest src/lib/email.test.ts src/lib/emails/cuenta-creada.test.ts src/api/clientes.test.ts`
- `npx tsc --noEmit`
