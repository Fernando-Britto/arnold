# Registro de decisiones — ARNOLD MVP Core

**Actualizado**: 2026-11-18 · **Plan**: [`sdd-tasks-tdd.md`](./sdd-tasks-tdd.md) · **Estado actual**: [`../PROJECT-STATUS.md`](../PROJECT-STATUS.md)

Este documento registra **por qué** el proyecto se desvió del plan original durante `sdd-apply`, qué
alternativas se descartaron y qué quedó pendiente. El plan dice *qué* se hace; acá queda el *porqué*.

> **Registro unificado.** Este archivo reúne el registro de Fernando (D-01…D-16, FX-01…FX-10, P-01…P-14, L-01…L-06) y el
> del segundo desarrollador (ADR-01…ADR-13 y su addendum), más los cambios de las ramas `fix/clientes-update-transaccion`
> y `docs/unificar-documentacion`. La tabla de [§7](#7-concordancia-con-el-registro-adr) dice dónde quedó cada ADR.
> Donde las dos fuentes **se contradicen**, no se eligió en silencio: queda anotado (ver D-07 y [§4](#4-supuestos-sin-confirmar)).

- **Origen**: quién tomó la decisión. "Fernando" = autor del proyecto. "Dev 2" = segundo desarrollador (registro ADR). "Claude" = propuesta del asistente
  (confirmada por Fernando salvo que se indique lo contrario).
- **Verificado**: lo que se comprobó con evidencia (tests, schema, documentación instalada, logs) frente a lo
  que es un supuesto. Los supuestos están marcados como tales y listados en [§4](#4-supuestos-sin-confirmar).

---

## 1. Decisiones

### D-01 · T-021 crece de 400 a 1.806 LOC y se reparte en 7 PRs
- **Contexto**: el plan estimaba T-021a (250 LOC) + T-021b (150 LOC). T-020 solo había construido
  `OperationCard` y `ActivityColumn`. Faltaban `QuickActions`, `AlertasCard`, `AforoHoyCard`, `CajaCard`, las
  derivaciones de dominio (aforo, alertas de vencimiento, personal en turno, agregación) y, más adelante, la
  API de datos. El plan nunca los asignó a ninguna tarea.
- **Decisión**: respetar el límite duro de **≤400 LOC por PR** repartiendo el trabajo en PRs encadenados, en
  vez de aflojar la regla.
- **Resultado medido** (líneas agregadas, tests incluidos):

  | PR | Contenido | LOC |
  |---|---|---|
  | PR-009-A1 | Dominio: `computeAforo`, `computeAlertasVencimiento`, `computePersonalEnTurno`, `aggregateHomeInterno` | 260 |
  | PR-009-A2 | Componentes: `QuickActions`, `AlertasCard`, `AforoHoyCard`, `CajaCard` | 309 |
  | PR-009-A3 | Contrato `src/api/home-interno.ts` + página (Filas 1–3) | 365 |
  | PR-009-B | Row_Gestion + Col_Actividad + integración (+31 de refactor de nombres) | 336 |
  | PR-009-C1 | `gym-time` (hora argentina, turno) | 54 |
  | PR-009-C2 | Armado del payload desde Prisma + test de contrato | 389 |
  | PR-009-C3 | Ruta `GET /api/home-interno` | 62 |
  | | **Total T-021 (sin correcciones)** | **1.806** (plan: 400) |

- **Consecuencia**: el pronóstico de carga del plan subestimó T-021 por un factor de ~4,5. Ver lección L-01.
- **Origen**: Claude midió el desvío al implementar A3; Fernando aplicó los parches.

### D-02 · Home_Interno: el servidor entrega hechos crudos y las reglas viven en el dominio
- **Decisión**: `GET /api/home-interno` devuelve datos crudos más `ahora` (el reloj del servidor). Toda regla de
  negocio (período de gracia, "hoy" en hora argentina, feed de 24 h, porcentajes) corre en
  `aggregateHomeInterno`, una función pura.
- **Por qué**: se prueba sin base de datos; todas las tarjetas se calculan contra el mismo instante; hay un solo
  contrato (`HomeInternoDTO`) compartido por cliente y servidor.
- **Descartado**: que la API devuelva el view-model terminado (mezcla reglas con consultas y obliga a probarlas
  contra Prisma).
- **Salvaguarda**: un test de contrato pasa el payload serializado por `fetchHomeInternoData` y
  `aggregateHomeInterno` y reproduce los números de la spec.

### D-03 · Cuando la spec y el diseño (SVG) difieren, gana la spec
- Solo se muestra la alerta **"Vencimiento"** (el diseño dibuja tres tipos: falta de pago, por vencer,
  inactividad; la spec define uno).
- Se **omite** "+12% vs ayer" en Caja: no existe fuente de datos ni criterio en la spec.
- "Cierre de Caja" es **solo el disparador**; el flujo que crea `CierreDeCaja` no existe todavía.
- Mismo criterio que se había tomado con `INGRESO` en T-020. **Origen**: Claude propuso; Fernando confirmó.

### D-04 · Valores por defecto de configuración
- La spec solo documenta `periodoGracia = 0`. Se asumió `diasInactividad = 15` (el ejemplo de la propia spec)
  y, si falta `capacidadMaxima`, se muestra **"Aforo no configurado"** en vez de inventar una capacidad.
- Falta confirmar con el negocio (ver [§4](#4-supuestos-sin-confirmar)).

### D-05 · "Hoy" se calcula en hora argentina, y Caja incluye TARJETA
- `America/Argentina/Buenos_Aires`, constante `GYM_TIME_ZONE`. Como Argentina no tiene horario de verano, el
  inicio del día usa un offset fijo de −03:00.
- `MetodoPago` tiene tres valores en el schema; `computeCajaHoy` sumaba dos. `CajaCard` muestra una línea
  "Tarjeta" para que las partes sumen el total. Ver FX-01 y FX-02.

### D-06 · Controles sin permiso: visibles pero deshabilitados, con tooltip
- **Decisión**: "Nuevo Socio", el "Ver" de Alertas, la card "Socios inactivos" y las 4 cards de Row_Gestion se
  renderizan siempre, pero quedan **deshabilitadas** con el tooltip *"Sin acceso con tu rol"* cuando
  `ROLE_GATE_MATRIX` no deja abrir el destino.
- **Por qué**: la spec exige renderizar las 4 cards (AC-001); un clic que termina en redirección es peor
  experiencia que un control inactivo con explicación.
- **Descartado**: ocultar las cards (rompe AC-001) y dejarlas clickeables (callejón sin salida).
- **Origen**: Claude propuso; Fernando confirmó ("queda el tooltip" y "mejor solucionar y no arrastrar problemas").

### D-07 · `middleware.ts` pasa a `proxy.ts` (runtime Node)
- **Evidencia** (documentación de Next 16.2.12 instalada en `node_modules`): la convención `middleware` quedó
  deprecada; sigue corriendo en runtime **Edge**, y el nuestro importaba `jsonwebtoken` y Prisma, que necesitan
  Node. `proxy.ts` corre en Node.
- **Alcance de la afirmación**: se identificó el **riesgo** leyendo la documentación y el código; el fallo en
  ejecución **no se reprodujo**. Fernando lo corrigió preventivamente en T-026c.
- **Origen**: Claude detectó; Fernando implementó.
- **Discrepancia entre fuentes**: el registro de Dev 2 (ADR-04) afirma que sí se reprodujo: con `npm run dev`,
  `POST /api/auth/login` devolvía 500 con mensajes de "edge runtime" y "crypto", sin que los tests lo detectaran
  (mockeaban todo). Fernando documentó que el fallo no se reprodujo. **No hay un log que zanje la duda**; ver
  [§4](#4-supuestos-sin-confirmar) (supuesto 6). La decisión no cambia: `proxy.ts` es la convención correcta de
  Next 16 y corre en Node.

### D-08 · Autenticación (T-026): cookie de sesión, y desvíos de la spec `authentication-login`
- **Implementado por Fernando** (revisado por Claude en `main`): login/logout, cookie `authToken` `httpOnly`,
  `SameSite=Strict` (`Secure` en producción), 24 h; JWT con `jti`; `JWT_SECRET` obligatorio en producción; hash
  simulado para igualar tiempos de respuesta con email inexistente; el estado de la cuenta se revisa **después**
  de validar la contraseña; los handlers priorizan la cookie sobre el header `Bearer`, y una cookie inválida no
  cae al `Bearer`.
- **Desvíos respecto de la spec**: (1) la cookie se llama `authToken`, no `Authorization`; (2) en su momento **no había refresh
  token ni tabla `TokenRevocation`**: el `jti` se generaba pero nada lo consultaba, así que el logout solo borraba la
  cookie y un token robado seguía válido hasta las 24 h.
- **Pendiente original**: migración de `TokenRevocation` si se quiere revocación real (ver [§3](#3-pendientes-abiertos)).
- **Actualización**: la revocación se implementó en D-34 (T-027) y el refresh con rotación en D-57 (P-20): ambos desvíos quedaron saldados.

### D-09 · RN-06 y Clientes: el Recepcionista lee solo `GET /api/membresias/activas`
- **Conflicto real entre dos specs**: RN-06 dice que Membresías es solo del Administrador; la spec de Clientes
  (AC-004) dice que el Recepcionista asigna una membresía activa desde un desplegable.
- **Decisión**: endpoint dedicado de lectura mínima (`id`, `nombre`, `precio`, `estado`; sin conteos ni datos de
  gestión), permitido a Administrador y Recepcionista. `/membresias` y `/api/membresias` siguen siendo solo de
  Administrador; los tests RN-06 verifican caso por caso lo que el Recepcionista **sigue sin poder hacer**.
- **Descartado**: (a) abrir `/api/membresias?activeOnly=true` al Recepcionista con un chequeo dentro del handler
  (afloja RN-06 y expone más datos); (b) `Promise.allSettled` en la página (el recepcionista vería la lista
  pero no podría asignar membresía).
- Las dos matrices de permisos (`authorization.ts`, `role-gating.ts`) se mantienen alineadas por
  `matrix-consistency.test.ts`.

### D-10 · `GET /api/home-interno`: supuestos que la spec no define
- Turnos (hora argentina): **Mañana 06–14, Tarde 14–22, Noche 22–06** (`src/lib/gym-time.ts`).
- Barras de aforo: franjas de **2 h entre 06 y 22** con las entradas `PERMITIDO` de hoy.
- "Activo" = una entrada `PERMITIDO` dentro de `ventanaAforoMinutos` (default 90), porque `Asistencia` **no tiene
  hora de salida**.
- "Baja de socio" = `Usuario` con rol `SOCIO` y `deletedAt` en las últimas 24 h.
- Feed: hasta 50 eventos de las últimas 24 h; un solo recorrido del padrón alimenta "cuotas por vencer" y
  "socios inactivos" (la última cuota y la última asistencia por socio).
- **Verificado**: el endpoint responde `200` contra la base de desarrollo (log de Fernando) y, el 2026-10-10 (P-02), Fernando comparó los números con
  datos reales y están bien. **No verificado**: los turnos y franjas contra la operación del gimnasio (supuestos, [§4](#4-supuestos-sin-confirmar)).

### D-11 · Editar un cliente: escritura anidada atómica — **reemplazada por [D-26](#d-26--editar-un-cliente-transacción-en-vez-de-escritura-anidada)**
- `nombre` y `email` se envían como `usuario: { update: {...} }` **dentro** de `socio.update`: una sola
  sentencia, sin estado intermedio. Solo se envía lo que cambió.
- **Descartado**: dos sentencias dentro de `$transaction` (válido, pero la escritura anidada ya es atómica y no
  necesita transacción explícita).
- Se mantiene `any` en `updateData` porque el input de Prisma no admite mezclar `membresiaAsignadaId` con
  `usuario` anidado; la **guarda dirigida por `schema.prisma`** (ver L-03) cubre los nombres de campos.

### D-12 · Estrategia de verificación y sus límites
- El entorno del asistente **no puede generar el cliente de Prisma** (`binaries.prisma.sh` responde 403), así
  que no hay tipos reales ni base de datos.
- **Compensación**: stub de `@prisma/client` fuera del repo para correr Jest; tests con Prisma simulado que
  fijan qué se consulta; un script que valida cada modelo, campo, relación y valor de enum usado contra
  `schema.prisma` (41 verificaciones en `home-interno-data.ts`: 32 campos/relaciones y 9 valores de enum, todas correctas); y validación real por
  Fernando en su máquina.
- **Consecuencia**: `tsc` en el entorno del asistente reporta unos 14 errores `implicitly any` en
  `home-interno-data.ts` que son un **artefacto** (sin el cliente generado los resultados son `any`). En la
  máquina de Fernando deberían desaparecer. **Confirmado el 2026-10-08**: `npx prisma generate && npx tsc --noEmit` sin errores (P-01).

### D-13 · Flujo de trabajo con Git
- Una rama por tarea, creada desde `main` actualizado; PR y merge. Cuando las ramas están encadenadas,
  mergear la última trae todo (historia lineal).
- El asistente entrega parches (`git format-patch`) que se aplican con `git am` sobre `main`; antes de entregar
  se verifica que apliquen en un clon limpio y que la suite pase.
- Conventional Commits con referencia `(T-xxx, PR-xxx)`; los más recientes están en español.

### D-14 · Criterio de lint del checklist TDD
- En su momento el ítem "`npm run lint` clean" **no se cumplía a nivel repositorio**: había 115 errores y 41 warnings
  preexistentes en 52 archivos. Se interpretaba como **"sin errores nuevos en los archivos tocados"** hasta saldar
  la deuda. Cada PR de este trabajo lo cumplió.
- **Actualización 2026-10-16**: la deuda se saldó (commit `7f15382`): `npx eslint .` da 0 errores y 0 avisos; el checklist ya se cumple tal cual (P-12).

### D-15 · Numeración de PRs y tareas nuevas
- `PR-009-C` estaba asignado en el plan a T-023b (utilidades). Se usó para la API de Home_Interno, así que
  **T-023b pasa a `PR-009-D`**.
- Tareas agregadas durante `apply`: **T-021c** (API de Home_Interno) y **T-026a/b/c** (autenticación, de
  Fernando). El resto de los cambios se registran como defectos (FX) y no como tareas.

### D-16 · Fixture compartido anticipa T-024
- `tests/fixtures/home-interno-data.ts` sirve a los tests de página de T-021a/b. **No reemplaza** a T-024
  (factories de Ejercicio, Rutina, Cliente, Membresía, Usuario), que se hizo después ([D-38](#d-38--t-024-factories-de-datos-de-prueba)).

### D-17 · Política de acceso del proxy: JSON en la API, redirect en las páginas
- **Origen**: Dev 2 (ADR-05). **Contexto**: la spec `rbac-middleware` pedía redirigir sin sesión y un 403 que nombraba
  el rol requerido, lo que contradice su propia propiedad de seguridad ("no filtra requisitos de rol"). Además la UI
  hace `fetch` a `/api/*`: un redirect HTML rompe el `response.json()`.
- **Decisión**: la decisión vive en una función pura, `decideAccess` (`src/lib/access-decision.ts`), con tests;
  `src/proxy.ts` solo la aplica. Orden: autenticación → autorización → rate limit.

| Situación | `/api/*` | Página |
|---|---|---|
| Sin cookie | 401 JSON `UNAUTHENTICATED` | 307 a `/login?from=<ruta>` (la raíz va a `/login` sin `from`) |
| Token inválido/vencido o usuario no `ACTIVO` | 401 JSON `TOKEN_INVALID` | 307 a `/login?from=<ruta>` |
| Rol sin permiso | 403 JSON `FORBIDDEN`, mensaje genérico | Redirect al home del rol (`/home-socio` o `/home-interno`) |
| `/login`, `/api/auth/login`, `/api/auth/logout` | Públicas (evita bucles de redirect) | — |

- **Rate limit**: login 8 por minuto por IP (excedido → 429 `RATE_LIMITED`); resto de la API 100 por minuto por
  usuario, agrupado por ruta base; las páginas no cuentan (los prefetch no deben consumir cuota).
- **Descartado**: responder siempre con redirect (rompe el `fetch`); un 403 que nombre los roles permitidos (filtra
  información); exigir sesión válida para el logout (si la sesión venció no podría limpiar la cookie).
- **Consecuencia**: el proxy consulta la base en cada petición protegida para verificar que el usuario siga `ACTIVO`;
  es lo único que corta el acceso de alguien deshabilitado porque no hay revocación de tokens (P-06, P-11).

### D-18 · Los handlers toman la identidad de la cookie; el Bearer es solo respaldo
- **Origen**: Dev 2 (ADR-07), implementado junto con FX-07. **Contexto**: los handlers solo leían `Authorization:
  Bearer` y el navegador manda la cookie. Además el proxy valida únicamente la cookie: si el handler priorizara el
  header, podría actuar con otra identidad (p. ej. un JWT vigente de un usuario ya desactivado).
- **Decisión**: `authHeaderFromRequest` / `extractUserFromRequest` (`src/lib/auth.ts`): cookie primero, Bearer como
  respaldo, y **nunca** headers `x-user-*` (se eliminaron los que el proxy ponía en la respuesta; ningún handler los
  usaba). Una cookie inválida no cae al Bearer.
- **Descartado**: que el proxy reenvíe la identidad en `x-user-*` (falsificable si un camino se salta el proxy); que
  cada handler valide el JWT con otra fuente.

### D-19 · Sesión en el cliente: `SessionUser`, `AuthProvider` en el layout, logout real
- **Origen**: Dev 2 (ADR-09). **Contexto**: `AuthProvider` usaba el tipo `Usuario` completo (incluye el hash), no
  estaba montado en el layout (`useAuth()` lanza error sin proveedor) y `logout` era un `console.log`.
- **Decisión**: tipo `SessionUser { id, nombre, email, rol }` (nunca viaja el hash); `getSessionUser()` solo en
  servidor (valida firma, expiración, campos y rol); el layout raíz monta `AuthProvider` con `initialUser`
  (`lang="es"`, título "Arnold Gym"); `/` redirige según la sesión; `logout()` llama a `/api/auth/logout` y
  **navega a `/login` aunque falle la red** (con `catch` explícito: un `try/finally` sin `catch` dejaba un rechazo sin
  manejar). La navegación va por `navigateTo()` (envuelve `window.location.assign`) para poder mockearla; el login
  hace una carga completa para que el layout relea la cookie.

### D-20 · Tema claro forzado
- **Origen**: Dev 2 (ADR-10). `globals.css` era el del template y pasaba a fondo `#0a0a0a` con el modo oscuro del
  sistema; el diseño existe solo en claro y la pantalla salía negra. Se eliminó el bloque
  `@media (prefers-color-scheme: dark)` (`200c13b`). **Descartado**: soportar modo oscuro (no hay diseño).

### D-21 · Convenciones de prueba que salieron de T-026
- **Origen**: Dev 2 (ADR-11); refuerza L-05.
1. Los tests de rutas que verifican cookies usan `/** @jest-environment node */` y `jest.unmock('next/server')`:
   `tests/setup.ts` mockea `next/server` globalmente sin cookies.
2. Todo cambio que toque proxy, auth o rutas de API se prueba además con `npm run dev` + `curl`/navegador. Los tests
   con mocks no ven el runtime Edge, ni handlers que ignoran la cookie, ni `params` asíncrono.
3. `npx tsc --noEmit` se corre **después** de haber levantado el servidor de desarrollo: Next genera tipos en
   `.next/dev/types` y ahí aparecen errores que antes no se veían.
4. Un resumen de trabajo ("N tests nuevos", "verifica los flags de la cookie") no se acepta sin la salida real de
   tests, `tsc` y `eslint`.

### D-22 · Una sola matriz de permisos, derivada de RN-06
- **Origen**: Dev 2 (ADR-06). **Contexto**: dos fuentes que se contradecían: `ROLE_PERMISSIONS`
  (`src/lib/authorization.ts`, usada por el proxy) y `ROLE_GATE_MATRIX` (`src/middleware/role-gating.ts`, usada por
  la UI). En la práctica solo el Administrador podía usar la app: no existía `/api/clientes` para otro rol y las
  páginas no estaban definidas (FX-11).
- **Decisión**: la fuente de verdad es `authorization.ts`, con páginas y APIs según los specs de cada CRUD y de los
  homes. `ROLE_GATE_MATRIX` se mantiene alineada (la usa Home_Interno para deshabilitar controles, D-06) y dos tests
  lo garantizan: `matrix-consistency.test.ts` (ambas coinciden) y `rn06-spec.test.ts` (ambas coinciden con los specs).
- **Cambios concretos**: el **Recepcionista pierde Ejercicios** (el spec lo limita a Administrador e Instructor,
  AC-007) y **gana Clientes completo**, incluido DELETE; el **Socio pierde `GET /api/rutinas`** (su rutina llega por
  `/api/home-socio`); se agregan `/home-interno`, `/home-socio`, `/api/home-interno`, `/api/home-socio`,
  `/api/clientes` y las páginas CRUD; `GET /api/membresias/activas` tiene entrada propia por la coincidencia por
  prefijo (D-09).
- **Consecuencia**: los controles finos ("solo el Administrador aprueba un override") se siguen chequeando dentro del
  handler.

### D-23 · Reglas del login y de la cookie de sesión
- **Origen**: Dev 2 (ADR-03 y ADR-08); complementa D-08.
- **Cookie `authToken`**: `HttpOnly`, `SameSite=Strict`, `Path=/`, `Max-Age=86400`, y `Secure` solo en producción
  (para que funcione en `http://localhost`). JWT de 24 h con `jti` (queda listo para una revocación futura).
  `JWT_SECRET` se lee en tiempo de ejecución y no tiene valor por defecto en producción (FX-10). Logout borra la
  cookie (`Max-Age=0`) y es ruta pública. **Refresh token y revocación se difirieron entonces** (propuesta T-027, requería
  migración; P-06). **Actualización**: revocación en D-34 y refresh con rotación en D-57; ya no están diferidos.
- **Login**: el email se normaliza (`trim`, minúsculas) y se excluyen usuarios con `deletedAt`; se compara siempre la
  contraseña (hash falso si el usuario no existe, para igualar tiempos); el **estado de la cuenta se evalúa después de
  la contraseña** (quien no la conoce no descubre qué cuentas están bloqueadas) y cualquier estado distinto de
  `ACTIVO` devuelve `AUTH_DISABLED` (403); mensajes en español con el sobre `{ code, message, recoverable }`.
- **Los Socios también pueden iniciar sesión** (el spec original hablaba solo de personal). La respuesta es
  `{ success: true, role }` y el cliente decide el destino con `homeRouteForRole` (Socio → `/home-socio`, el resto →
  `/home-interno`); el spec original devolvía `{ redirectTo }`.
- **Consecuencia**: un token robado vale hasta 24 h aunque el usuario cierre sesión; lo mitiga la consulta a la base
  del proxy (D-17).

### D-24 · T-026 (login, sesión, proxy, RBAC) se agrega fuera del plan original
- **Origen**: Dev 2 (ADR-02). **Contexto**: el plan tenía utilidades JWT (T-023a) y un middleware de roles (T-022),
  pero ninguna tarea que emitiera una sesión ni una pantalla de login; con el home terminado a nivel UI, ninguna
  pantalla se podía usar con un login real.
- **Decisión**: T-026 en 3 PRs encadenados: PR-011-A (API de login y logout), PR-011-B (página de login, usuario de
  sesión, logout) y PR-011-C (proxy, matriz RBAC unificada, credenciales en handlers). Los arreglos al probar la app
  real fueron commits aparte. **Diferidos**: refresh y revocación (T-027), log de accesos denegados (T-029), `?from=`. **Actualización**: los tres se
  resolvieron después — revocación D-34, log D-32, `?from=` P-09; y el refresh en D-57.
- Refuerza L-07. El reparto de T-021 en PR-009-A1…A3 / B / C1…C3 está en D-01 y D-15.

### D-25 · Alcance documentado de las pantallas de inicio
- **Origen**: Dev 2 (ADR-13). Los límites conscientes están en la cabecera de cada `page.tsx` y resumidos en el plan
  (T-019 y T-021b): botones sin destino, listas filtradas inexistentes, recuperación ante `AGGREGATION_TIMEOUT`,
  indicador "+12% vs ayer" sin fuente de datos y tipos de alerta no definidos en el spec. Home_Socio sigue contra un
  mock (P-05).

### D-26 · Editar un cliente: transacción en vez de escritura anidada
- **Origen**: Dev 2 detectó el problema al revisar el diff; Claude lo confirmó en el código y lo implementó. **Reemplaza
  a D-11.**
- **Problema**: D-11 enviaba `usuario: { update }` (campo de relación) junto con `membresiaAsignadaId` (clave suelta)
  en el mismo `data`. Prisma tipa `update` como `XOR<UpdateInput, UncheckedUpdateInput>` y no deja mezclar ambas
  formas; el `any` de `updateData` silenciaba justo el error del compilador. El caso del formulario completo
  (nombre + email + membresía) quedaba en riesgo. Nada lo detectaba: los tests usan Prisma simulado y la guarda por
  schema solo comprueba que los **nombres** existan en `Socio`.
- **Decisión**: `nombre` y `email` salen de `socio.update`; las dos escrituras van en una
  `prisma.$transaction(async (tx) => …)` (primero `tx.usuario.update`, después `tx.socio.update` con el `include`),
  tipadas con `Prisma.SocioUncheckedUpdateInput` y `Prisma.UsuarioUpdateInput`, **sin `any`**. Solo se escribe lo que
  cambió; el email se normaliza (`trim`, minúsculas) como en el login; `P2002` se traduce a
  `VALIDATION_DUPLICATE_EMAIL`.
- **Descartado**: la escritura anidada con `membresiaAsignada: { connect }` (válida, pero obliga a reescribir el
  armado del `data`); mantener `any` (esconde el error).
- **Tests**: el de atomicidad verifica una sola llamada a `$transaction`; casos nuevos para nombre + membresía sin
  la clave `usuario`, orden usuario → socio, email duplicado y propagación del error. El mock de `$transaction` de
  `src/api/clientes.test.ts` ahora le pasa al callback el Prisma simulado.
- **Verificado contra la base real el 2026-10-10** (P-21). Además, la consulta de clientes con `Usuario` y `Socio` desfasados (restos de FX-09) devolvió
  0 filas el 2026-10-11.

### D-27 · `EstadoCuenta` (UI) ↔ `EstadoCuota` (Prisma): mapeo alineado con el enum
- **Origen**: Claude; lo destapó el error `ts(2322)` al quitar el `any` (D-26). El enum de Prisma es
  `AL_DIA | VENCIDA | PENDIENTE`, pero `mapEstadoCuentaToEstadoCuota` devolvía `string` y producía `"VENCIDO"` y
  `"DENEGADO"`, que **no existen**: pasar un cliente a Inactivo o Bloqueado habría fallado en ejecución (FX-14).
- **Primera decisión (2026-10-07)**: la función devuelve el tipo literal `"AL_DIA" | "VENCIDA" | "PENDIENTE"` y la inversa
  se alinea: Activo ↔ `AL_DIA`, Inactivo ↔ `VENCIDA`, Bloqueado ↔ `PENDIENTE`. Era lo más cercano que ofrecía el enum,
  pero esos valores describen **pagos**, no el estado de la cuenta, y `PENDIENTE` como "Bloqueado" era engañoso.
- **Decisión vigente (2026-10-08, FX-17)**: se agregan `INACTIVA` y `BLOQUEADA` al enum `EstadoCuota` (migración
  `20261008190000_add_estado_cuota_inactiva_bloqueada`). Activo ↔ `AL_DIA`, Inactivo ↔ `INACTIVA`, Bloqueado ↔ `BLOQUEADA`.
  Al leer, los valores de pago que ya existían (`VENCIDA`, `PENDIENTE`; el seed deja un socio en `VENCIDA`) se muestran
  como Inactivo. **Actualización D-50 (P-24)**: `VENCIDA`/`PENDIENTE` se eliminaron del enum y el label de `AL_DIA` pasó a "Activa"; ya no hay valores de pago que leer.
- **Por qué solo estos dos valores (alcance)**: la spec `clientes-crud` define tres estados de cuenta distintos
  (Bloqueado en rojo y separado de la membresía, ligado al control de acceso), así que no se unificaron Inactivo y Bloqueado.
  Para el alcance actual alcanza con darle a cada estado de la pantalla su propio valor; hoy `estadoCuota` solo lo usa la
  pantalla de Clientes. **El resto queda para más adelante** (P-24): los estados propios de pagos (cuota vencida, pago
  pendiente) cuando existan esos flujos, y separar el estado de la cuenta del estado de la cuota si el check-in
  (`member-access-check`) pasa a depender de él.
- **Descartado**: unificar Bloqueado con Inactivo (pierde un estado que la spec distingue); un campo separado en `Socio`
  para el estado de la cuenta (correcto conceptualmente pero más invasivo de lo que pide el alcance actual).
- **Tests**: mapeo de ida y vuelta para los tres estados, `VENCIDA`/`PENDIENTE` leídos como Inactivo y valor guardado
  `INACTIVA` al editar. **Se aplica con** `npx prisma migrate deploy`.

### D-28 · Campos numéricos vacíos en el formulario de Rutinas
- **Origen**: Dev 2 (P-17); corregido por Claude. `parseInt("")` daba `NaN` al borrar "Frecuencia Semanal" o
  "Duración Estimada", y el `NaN` quedaba como valor del input.
- **Decisión**: el `onChange` guarda `""` si el campo está vacío y `parseInt(valor, 10)` si no; el valor se convierte
  con `Number()` al validar, así un campo vacío cae en la validación existente ("Debe estar entre 1 y 7" / "Debe ser
  mayor a 0"). Ver FX-15.

### D-29 · `GET /api/home-socio` (T-028, cierra P-05)
- **Origen**: Claude; Fernando pidió empezar por P-05.
- **Decisión**: tres piezas, cada una con su commit: reglas nuevas en `src/domains/home-socio` (`computeProgresoActual`) y
  `toGymWallClock` en `src/lib/gym-time.ts`; `src/api/home-socio-data.ts` arma el payload desde Prisma para UN socio; la ruta
  `src/app/api/home-socio/route.ts` solo autentica y delega.
- **Identidad**: sale siempre de la cookie/Bearer (`extractUserFromRequest`), nunca de la URL: un socio no puede pedir datos
  de otro. Solo rol `SOCIO` (403 para el resto, aunque el Administrador pase el proxy); 404 `SOCIO_NOT_FOUND` si el usuario
  no tiene fila en `Socio`; 500 genérico con el detalle en el log del servidor.
- **Hora del gimnasio**: las funciones de racha/semana usan `getUTC*`; para que "día" signifique día argentino, el builder les
  pasa fechas corridas -3 h (`toGymWallClock`). Sin eso, una entrada a las 22:30 contaría como el día siguiente.
- **AC-005**: el aforo reutiliza `buildAforoHoras` y la misma ventana `ventanaAforoMinutos` que Home_Interno.
- **Supuestos sin confirmar**: ver §4, puntos 8 a 11.
- **Límite conocido**: el footer de máquina de `Tarjeta_Detalle` (RN-05) no tiene datos: `Ejercicio` no se relaciona con
  `Maquina` en el schema. El payload no trae estado de máquina.

### D-30 · Script de seed de desarrollo (cierra P-08)
- **Origen**: Claude; Fernando pidió seguir con P-08 tras T-028.
- **Decisión**: `prisma/seed-data.ts` (lógica, recibe Prisma por parámetro y se prueba con un Prisma simulado en
  `tests/prisma-seed.test.ts`) y `prisma/seed.ts` (runner). Se corre con `npm run seed` (`prisma db seed`, configurado en
  `package.json#prisma.seed`, con `prisma/tsconfig.json` propio para que ts-node use CommonJS en cualquier sistema).
- **Repetible**: usuarios/empleados/socios con `upsert` por clave única; membresías, ejercicios, rutinas, máquinas,
  configuración y regla de progresión solo si faltan; asistencias, progreso, pagos, cuotas y sesiones se borran y recrean
  **solo para los 2 socios del seed** (siempre con filtro `socioId in [...]`), con fechas relativas a "ahora".
- **Seguridad**: se niega a correr con `NODE_ENV=production`; la contraseña se guarda hasheada (bcrypt, 10 rondas, como el
  login); al volver a correr, los usuarios del seed vuelven a quedar ACTIVO y con la contraseña del seed; solo muestra el
  host de `DATABASE_URL`, nunca las credenciales. Todos los emails son `@arnold.test`.
- **Datos**: socio 1 al día con rutina activa, progreso, asistencias y un pago de hoy; socio 2 con la cuota vencida y sin
  visitas recientes (dispara las alertas de Home_Interno). Capacidad 60, ventana de aforo 90 min.
- **Verificado**: Fernando lo corrió contra la base de desarrollo y Home_Interno coincide con los datos del seed (D-35; P-08). El asistente no pudo correrlo
  (no genera el cliente de Prisma): lo cubren los tests con Prisma simulado.

### D-31 · Robustez del módulo Clientes (cierra P-03 y P-04)
- **Origen**: Claude; Fernando pidió seguir con lo que Claude considerara óptimo.
- **P-04**: `ClienteRepository.create()` crea `Usuario` y `Socio` dentro de un mismo `$transaction` (mismo patrón que `update()`
  y `delete()`): si el Socio falla no queda un `Usuario` huérfano. Un `P2002` (duplicado por carrera) ya no es un 500: se mapea a
  `VALIDATION_DUPLICATE_DNI` o `VALIDATION_DUPLICATE_EMAIL` (400) según el campo (`meta.target`; sin `target` se asume email).
  Antes, un email repetido en el alta daba 500 porque solo se chequeaba el DNI.
- **P-03**: `src/app/clientes/page.tsx` usa `Promise.allSettled`. Si falla solo la carga de membresías, la lista de clientes se ve,
  aparece un aviso (`role="alert"`) y el formulario queda sin poder crear/editar (ya deshabilitaba el botón sin membresías
  activas). Si fallan los clientes se muestra el error de siempre.
- **Test corregido**: `tests/api/clientes.route.test.ts` simulaba `$transaction` pasando un `tx` vacío; ahora el `tx` expone
  `usuario` y `socio`, como el cliente interactivo real.

### D-32 · Auditoría de accesos: login y accesos denegados (T-029, cierra P-15)
- **Origen**: Claude; Fernando pidió seguir con lo siguiente tras D-31.
- **Qué se registra** (tabla `AuditoriaAcceso`):
  - `LOGIN`/`ALLOW` en un login correcto, y `LOGIN`/`DENY` con `motivo` `AUTH_INVALID` (email desconocido o contraseña mala) o
    `AUTH_DISABLED` (cuenta deshabilitada con la contraseña correcta). Los 400 por body inválido no se registran.
  - `ACCESS_DENIED`/`DENY` cuando un usuario **con sesión válida** pide una ruta o acción que su rol no permite (el 403 de la API
    y el redirect a su home en las páginas). `motivo` = `MÉTODO /ruta` (sin query string).
- **Acción nueva** `ACCESS_DENIED` en el enum `AccionAcceso`: migración `20261008120000_add_access_denied_action`
  (`ALTER TYPE ... ADD VALUE`). **Hay que aplicarla** (`npx prisma migrate dev` y `npx prisma generate`).
- **Qué NO se registra, a propósito**: los 401 sin sesión o con token inválido. No hay actor al que atribuirlos y cualquiera podría
  inundar la tabla con requests anónimos (solo el login está limitado por IP). Los fallos de login sí se registran porque ya pasan por
  el límite de 8 por minuto por IP.
- **Anti-inundación**: como mucho 10 filas `ACCESS_DENIED` por usuario y minuto (`checkRateLimit`, ruta `audit:access-denied`).
- **Auditar nunca rompe la request**: `src/lib/audit.ts` no lanza; si la base falla deja el detalle en el log del servidor.
- **IP y user-agent**: IP de Vercel, o `x-forwarded-for`/`x-real-ip` fuera de Vercel (mejor esfuerzo, falseable sin proxy confiable);
  user-agent recortado a 255. El rate limit se arregla aparte (D-33).
- **Diferencias con la spec `access-audit-logging`**: `motivo` en código y no en inglés libre; el login fallido se atribuye al
  usuario apuntado cuando la cuenta existe (la spec dice `usuario_id: null`), útil para detectar fuerza bruta.
- **Pendiente**: el check-in (`CHECK_IN`/`MANUAL_DENY`) y la consulta de logs a Administrador (`/admin/audit-log`) no existen todavía.
- **Verificado contra la base (2026-10-08)**: la migración está aplicada y `AuditoriaAcceso` tiene filas `LOGIN/DENY` (`AUTH_INVALID`),
  `LOGIN/ALLOW` y `ACCESS_DENIED/DENY` con `motivo` `GET /clientes`; el `usuarioId` se completa cuando la cuenta existe y queda
  vacío si el email no existe. En local `ipAddress` guarda `::1` o `::ffff:127.0.0.1` (Next en desarrollo agrega `x-forwarded-for`),
  a diferencia del límite de login, que usa `unknown` (D-33). Los `429` del límite no generan filas.

### D-33 · IP del cliente para el límite de login (cierra P-16)
- **Origen**: Claude; Fernando pidió seguir con P-16 tras D-32.
- **Problema**: `ipAddress` de `@vercel/functions` devuelve vacío fuera de Vercel, así que todos compartían la clave `unknown` y el
  login quedaba en 8 intentos por minuto **en total** (un atacante podía bloquear a todos).
- **Decisión**: `src/lib/client-ip.ts` con dos funciones, porque el riesgo es distinto.
  - `getTrustedClientIp` (límite de login, un control de seguridad): usa la IP de Vercel; fuera de Vercel **no** confía en
    `x-forwarded-for`/`x-real-ip` salvo que se declare `TRUST_PROXY_HEADERS=true` (valor exacto). Motivo: esos headers los
    controla el cliente cuando la app recibe tráfico directo; confiar en ellos permitiría saltear el límite cambiando el header.
    Sin confianza devuelve `unknown` (fail-closed: el contador es global pero no se puede evadir) y en producción avisa una vez por log.
  - `getBestEffortClientIp` (auditoría, evidencia): acepta los headers igual; lo peor es una IP mal atribuida.
- **Qué hay que hacer al desplegar fuera de Vercel**: si hay un proxy/balanceador propio que sobrescribe `x-forwarded-for`, definir
  `TRUST_PROXY_HEADERS=true`. Si no lo hay, dejarlo sin definir y asumir el límite global.
- **Límite que sigue**: el límite por IP depende de la infraestructura; en desarrollo local todos son `unknown` (da igual: un solo usuario).
- **Cambia**: `src/proxy.ts` (límite de login) y `src/lib/audit.ts` (reutiliza la función de mejor esfuerzo). Sin migración.
- **Verificado (2026-10-08)**: 10 `POST /api/auth/login` seguidos con credenciales falsas contra `npm run dev` dan 8 × `401` y 2 × `429`;
  repetido tras vencer la ventana de 60 s da lo mismo. La pantalla `/login` solo muestra "Demasiados intentos" con el `429`.

### D-34 · Revocación de tokens en el logout (T-027, cierra P-06)
- **Origen**: Claude; Fernando pidió seguir con lo pendiente tras D-33.
- **Problema**: el JWT es sin estado y dura 24 h. El logout solo borraba la cookie: una copia robada del token seguía valiendo.
- **Decisión**: tabla `TokenRevocation` (`jti` como clave, `usuarioId`, `expiraEn`, `revocadoEn`; migración
  `20261008230000_add_token_revocation`). `POST /api/auth/logout` lee el token de la cookie y guarda su `jti`; el proxy consulta
  esa tabla **en paralelo** con la consulta del usuario (no suma latencia) y trata un token revocado como sesión inválida:
  `401 TOKEN_INVALID` en la API y redirect a `/login` en las páginas. Como el proxy corre en todas las rutas, cubre toda la API.
- **Limpieza**: cada fila guarda el vencimiento del token (ya no pasaría `verifyJWT`); el logout borra las vencidas.
- **Logout siempre cierra la sesión del navegador**: responde 200 y borra la cookie aunque no haya sesión, el token sea inválido
  o falle la base al revocar (en ese caso el error queda en el log). Un token revocado no genera `ACCESS_DENIED`: es sesión inválida.
- **Límites**: (1) solo se revoca el token de la sesión que cierra; no hay "cerrar todas las sesiones". (2) Deshabilitar o borrar
  un usuario ya cortaba el acceso (el proxy mira `estado` y `deletedAt`). (3) `extractUserFromRequest` en los handlers no consulta
  revocaciones: confía en que el proxy ya las filtró. (4) **El refresh con rotación se implementó después (P-20, D-57)**.
- **Verificado contra la base (2026-10-09)**: con dos tokens de Socio, `GET /api/clientes` daba `403` antes del logout y `401 TOKEN_INVALID` después de
  `POST /api/auth/logout`. Se probó el endpoint con `curl`; el botón de FX-19 no se probó aparte.

### D-35 · Home_Interno: consultas planas en una sola ronda (P-07)
- **Origen**: Claude; Fernando pidió resolver P-07 y después P-22.
- **Diagnóstico** (por lectura del código y de los logs; **no se pudo medir contra la base real**): `buildHomeInternoPayload` hacía
  14 consultas visibles, pero cada relación anidada de Prisma es **otra consulta, encadenada** (padre y después hijo): en total
  unas 25, con cadenas de hasta 4 pasos (pago → socio → usuario → membresía) y con `config` esperando antes de lanzar las
  otras 13. Con la base lejos (~0,1–0,4 s por viaje) el camino crítico eran ~5 viajes seguidos; en frío, además, cada consulta
  paralela puede abrir su propia conexión.
- **Decisión**: ninguna consulta anida relaciones; son 14 consultas planas que salen **todas juntas** (una sola ronda) y el cruce
  (nombre del socio, plan, rutina) se hace en memoria. Detalle:
  - los pagos (caja y feed de 24 h) salen de **una** consulta de 36 h;
  - la última cuota y la última visita por socio se agregan en la base con `groupBy` + `_max` (una fila por socio) en vez de traer
    el historial con `take: 1` anidado;
  - el personal en turno es una consulta sobre `Usuario` con filtro por la relación `empleado` (un JOIN);
  - `clientes` y `membresias` ya no son `count()` aparte: salen de las listas de socios y de planes que se traen igual;
  - la ventana de aforo se **recorta a 6 h** (`MAX_VENTANA_AFORO_MIN`): así la consulta de asistencias no espera a `config`.
- **Guardias en el test** (`src/api/home-interno-data.test.ts`): "todas las consultas salen juntas" (ninguna espera a otra) y "ninguna
  consulta anida relaciones en `select`". El test de contrato (JSON → dominio → números de la spec) se mantiene.
- **Contrato**: el JSON de `/api/home-interno` no cambia. Cambio de datos de prueba: el feed y la caja salen de la misma lista de pagos.
- **Medición**: la ruta responde `Server-Timing: datos;dur=<ms>` (tiempo de armado de datos, sin el proxy).
- **Costo conocido**: se traen todos los socios y usuarios-socio en cada llamada (una fila corta por socio); con decenas de miles
  de socios habría que paginar o cachear.
- **Sin migración.** Preview feature `relationJoins` de Prisma **descartada**: sigue siendo preview en 6.19 y no se pudo probar.
- **Medición (2026-10-09, `curl` a `npm run dev`, 6 pedidos, personal)**: `Server-Timing datos` entre 546 y 1547 ms (mediana ≈ 980; alterna
  ~0,6 s y ~1,4 s); en la terminal `application-code` 0,55–1,55 s (2,8 s en frío), `proxy.ts` 0,6–1,9 s (mediana ≈ 1,4 s) y total por request de
  1,2 a 4,2 s. El contenido de la respuesta es coherente con el seed (cuotas, última asistencia por socio, personal en turno, contadores).
- **Lectura**: (1) el armado de datos y el proxy tardan parecido, y ambos son idas y vueltas a la base: la variación entre pedidos apunta a
  la red o al pool, no al código; (2) no hay un "antes" medido en las mismas condiciones (las mediciones previas son de otra sesión), así
  que **no se puede afirmar cuánto mejoró** el cambio. Lo que sí garantizan los tests es que pasó de ~5 viajes seguidos a 1.
- **`npm run db:latency` (2026-10-09)**: base `db.<ref>.supabase.co:5432` (conexión directa, sin parámetros). Una consulta sola: 193–310 ms (mediana 212).
  14 a la vez: mediana 203 ms (1,0× una sola; el máximo, 2120 ms, es el primer lote: abrir las conexiones del pool). Primera consulta con la
  conexión en frío: 2178 ms. **Lectura**: la red es moderada (cada viaje seguido cuesta ~0,2 s), el pool paraleliza bien y lo caro es *abrir* una
  conexión (~2,2 s). No hace falta tocar `connection_limit`. Con las conexiones abiertas, armar Home_Interno debería costar ~1 viaje (0,2–0,4 s),
  pero en `npm run dev` se mide 0,55–1,55 s y el proxy 0,6–1,9 s: **esa diferencia no sale de la base**.
- **`npm run bench:home-interno` (2026-10-09)**: corre el mismo armado de datos y la misma verificación de sesión del proxy **fuera de Next**
  (solo lee; usa `tsconfig-paths`, que estaba en el lock como dependencia transitiva de ESLint y ahora está declarada en `devDependencies`).
  Resultado: armado de Home_Interno — primera corrida (conexiones en frío) 2107 ms; siguientes 381–437 ms (mediana 405, ≈ 1,9 viajes de ~210 ms).
  Verificación de sesión — primera 426 ms; siguientes 198–416 ms (mediana 207, ≈ 1 viaje).
- **Conclusión (P-07)**: fuera de Next el armado tarda ~0,4 s de forma pareja y la sesión ~0,2 s; en `npm run dev` esos mismos pasos medían 0,55–1,55 s y
  0,6–1,9 s. Los 0,2–1,1 s (armado) y 0,4–1,7 s (sesión) de más **no son de la base ni del código**: son del servidor de desarrollo (causa probable, no
  verificada: el proxy y las rutas corren en contextos separados, cada uno con su cliente de Prisma, más compilación y recarga). Lo que sí es
  del código —cadenas de consultas y espera a `config`— ya está resuelto. Quedan costos que son de la infraestructura: ~0,2 s por viaje a la base
  y ~2,1 s para abrir una conexión nueva (en frío), que se paga en la primera request de cada proceso.
- **Para el despliegue** (anotado, sin probar): en un entorno serverless (Vercel) cada instancia abre sus propias conexiones y cada una cuesta ~2 s en
  frío, con hasta 14 consultas en paralelo por request. Hay que evaluar el pooler de Supabase (modo transaction, puerto 6543, `pgbouncer=true`,
  `connection_limit=1`). **Falta verificar** que esta aplicación lo tolera: usa transacciones interactivas (`ClienteRepository`) y las migraciones
  necesitan una conexión directa (`directUrl` en `schema.prisma`, que hoy no está configurada). Ver `.env.example`.
- **Confirmación opcional**: `npm run build` y `npm run start`, y repetir el `curl` a `/api/home-interno`: el proxy debería quedar cerca de 0,2 s.
- **Actualización 2026-10-16 (pooler probado)**: se apuntó `DATABASE_URL` a la URL *pooled* (modo transaction, puerto 6543,
  `?pgbouncer=true&connection_limit=1`) tomada de la variable `DATABASE_URL_POOLER` del `.env`, se probó y se restauró el `.env`. **Prisma directo**:
  query simple OK, **transacción interactiva de 2 sentencias OK** y transacción con lectura de modelo OK → el landmine esperado de pgbouncer
  (`$transaction(async tx => …)`) **no se dispara**. **App de producción (`npm run start`) contra el pooler**: `POST /api/auth/login` → `200`;
  `GET /api/home-interno` → `200` en 6,01 s (1.ª) y 2,40 s (2.ª), sin errores. Con la **conexión directa**, la misma medición dio 3,21 s la 1.ª y
  1,33–1,71 s las siguientes: **el pooler es más lento en local** porque `connection_limit=1` serializa las consultas; su beneficio es la
  **concurrencia en serverless**, no la latencia desde un cliente único. **Sigue sin probarse en Vercel** y la latencia local no representa al
  despliegue. Las migraciones siguen necesitando una conexión directa (`directUrl` hoy no configurada).

### D-36 · Spec `authentication-login` reescrito según la implementación (P-22)
- **Origen**: Claude; Fernando pidió hacer los specs "como veníamos trabajando" (en inglés, como `rbac-middleware`).
- **Problema**: el spec describía el diseño original (cookie `Authorization`, página `/auth/login`, `ADMIN` / `ACTIVE`, refresh automático,
  "cerrar todas las sesiones") y su aviso de revisión quedó desactualizado cuando se hizo la revocación (D-34).
- **Decisión**: reescribirlo describiendo lo que existe, con cada escenario contrastado contra el código y los tests, y una tabla de trazabilidad
  (tests y qué se verificó contra la base). Requisitos: login, límite de intentos (D-33), auditoría (D-32), validación de la sesión en cada request,
  y logout con revocación (D-34). Entonces el refresh con rotación quedó como sección *Deferred* (P-20); **actualización 2026-10-16**: ya está implementado
  (D-57) y el spec pasó a documentarlo como requisito.
- **Qué cambió respecto del original** (el código hace otra cosa): `SESSION_EXPIRED` y `TOKEN_REVOKED` no se usan (un token vencido o revocado da
  `TOKEN_INVALID`); los errores del proxy no llevan `recoverable`; las cuentas `INACTIVO` y `BLOQUEADO` dan `AUTH_DISABLED`; `Secure` solo en
  producción; el JWT lleva `email` y `nombre`; el logout revoca solo el token de esa sesión (se descartó "cerrar todas las sesiones").
- **Límites que quedan anotados en el spec, sin corregir**: `getSessionUser` solo verifica la firma y confía en el proxy; `/api/auth/register`
  figura pública pero la ruta no existe (P-10). (El login ya no ignora `?from=`: P-09 se resolvió después.)
- **Sin cambios de código**: solo documentación.

### D-37 · T-023b: utilidades de UI, y qué quedó sin conectar
- **Origen**: Claude, a pedido de Fernando (siguiente tarea del plan).
- **Qué se hizo**: `src/utils/validation.ts` (`validateEmail`, `validateDNI`, `validatePhone`), `src/utils/formatting.ts` (`formatDNI`,
  `formatPhone`), `src/utils/api-error.ts` (`ApiError`, `throwIfNotOk`, `handleApiError`) y `src/contexts/notifications.tsx`
  (`NotificationProvider`, `useNotifications`), montado en `src/app/layout.tsx`.
- **Decisión 1 — una sola fuente de las reglas**: las tres validaciones eran privadas de `src/domains/cliente/cliente.ts`. Se movieron a
  `src/utils/validation.ts` con las mismas expresiones regulares y `cliente.ts` las importa. Comportamiento idéntico (tests de Cliente en verde).
- **Decisión 2 — formatear no inventa**: `formatDNI` y `formatPhone` devuelven el texto tal cual si no son 8 dígitos / 10 dígitos nacionales, así
  un dato incompleto nunca se "completa" solo. Siguen el formato que exige la validación existente (DNI de 8 dígitos; `+54 9 XXXX XXXXXX`).
- **Decisión 3 — `handleApiError`**: un 4xx de validación muestra el mensaje del servidor; 401, 403, 429 y red tienen texto propio; un 5xx
  nunca muestra el detalle (coincide con `mapErrorToResponse`, que lo deja en el log del servidor).
- **Sin conectar (a propósito, para no mezclar cambios)**: los `src/api/*.ts` del cliente siguen lanzando `new Error(...)` con sus mensajes
  actuales y ninguna pantalla usa todavía `useNotifications` ni `handleApiError`. Adoptarlos pantalla por pantalla es trabajo aparte, porque
  cambia mensajes que hoy afirman los tests.
  (Actualizado en D-39: la pantalla de Clientes ya los usa; faltan las otras tres.)
- **Verificado**: tests nuevos y los de Cliente en verde; `eslint` limpio en los archivos nuevos. **No verificado**: la app corriendo con el
  provider montado en el layout.

### D-38 · T-024: factories de datos de prueba
- **Origen**: Claude, a pedido de Fernando (siguiente tarea del plan).
- **Qué se hizo**: `tests/factories/` con `buildEjercicio`, `buildRutina`, `buildEjercicioEnRutina`, `buildUsuario` (filas con el tipo de
  `@prisma/client`, así un cambio de `schema.prisma` rompe `tsc`), `buildCliente` y `buildMembresia` (tipos del dominio), y `resetFactories()`.
- **Decisión 1 — deterministas**: ids, DNI y emails salen de una secuencia (`nextSeq`), no de `Math.random()` ni de `Date.now()`; las fechas son
  fijas (2026-01-01). Con `resetFactories()` en un `beforeEach` cada test arranca igual y los fallos se reproducen.
- **Decisión 2 — válidos por construcción**: `factories.test.ts` pasa los valores por defecto por `validateCliente`, `validateMembresia`,
  `validateRutina` y `validateEjercicio`; si una regla del dominio cambia, el test avisa.
- **Decisión 3 — sin hashes reales**: `buildUsuario().password` es un texto fijo que no es un hash (hashear con bcrypt cuesta tiempo en cada
  build). Si un test necesita iniciar sesión de verdad, que use `hashPassword`.
- **Sin migrar (a propósito)**: los mocks y fixtures que ya existen (`src/__mocks__/rutina.ts`, `tests/fixtures/home-interno-data.ts` y los
  datos armados a mano en cada test) siguen como están; cambiarlos toca decenas de tests sin ganar nada hoy. Las factories se usan en los tests
  nuevos y se adoptan en los viejos cuando se editen (D-16 sigue valiendo para `home-interno-data.ts`).

### D-39 · T-023b conectada a la pantalla de Clientes (piloto)
- **Origen**: Claude, a pedido de Fernando ("conectar T-023b a las pantallas"). Se hace **una pantalla por patch**; esta es la primera.
- **Qué cambió**: `src/api/clientes.ts` usa `throwIfNotOk` (con texto de respaldo en español) en vez de `new Error("Failed to…")`, así el error
  conserva `status` y `code`. `src/app/clientes/page.tsx` muestra los errores con `handleApiError` y avisa con `useNotifications` al crear,
  actualizar y eliminar ("Cliente creado / actualizado / eliminado").
- **Decisión 1 — los errores siguen en el banner**: el aviso de error de `CrudPageLayout` (`role="alert"`) se mantiene; las notificaciones se usan
  solo para el éxito, así un error no aparece dos veces.
- **Decisión 2 — cambia qué texto ve la persona**: un 4xx muestra el mensaje del servidor (igual que antes); un 5xx, un 401, 403, 429 o un fallo de
  red muestran el texto fijo de `handleApiError`; cualquier otro error muestra el texto de respaldo de la pantalla. Antes se mostraba `err.message`
  tal cual (incluido el detalle técnico). Se ajustaron dos tests de la página que afirmaban el texto viejo.
- **Los tests de la página mockean `@/contexts/notifications`** (igual que `@/contexts/auth`), así afirman la llamada a `notify` sin montar el provider.
- **Ejercicios (mismo patrón, segundo patch)**: `src/api/ejercicios.ts` y `src/app/ejercicios/page.tsx` igual que Clientes ("Ejercicio creado /
  actualizado / eliminado"). El borrado bloqueado por rutinas ya no se detecta buscando "en uso" o "DELETE_BLOCKED" dentro del mensaje: se usa
  el `code` `DELETE_BLOCKED_ASSIGNED` (409) que manda el servidor, y se conserva el texto fijo que ya veía la persona.
- **Rutinas (mismo patrón, tercer patch)**: `src/api/rutinas.ts` y `src/app/rutinas/page.tsx` ("Rutina creada / actualizada / eliminada"). Se ajustaron
  tres tests de la página que afirmaban el texto viejo (error de red, borrado bloqueado y validación).
- **Membresías (cuarto patch)**: es distinta porque sus `fetch` están en los componentes, no en la página. `membresia-form-panel` y
  `membresia-list-panel` usan `throwIfNotOk`, `handleApiError` y `useNotifications` ("Membresía creada / actualizada / eliminada"). Se conservan los
  dos flujos especiales: la advertencia de desactivación (ahora se reconoce por `ApiError.code === "DEACTIVATION_WARNING"`; confirmarla también avisa
  "Membresía actualizada") y el borrado bloqueado (`DELETE_BLOCKED_ASSIGNED` → "No se puede eliminar: …"). Un cuerpo que no es JSON en un 5xx ya no
  muestra "Unexpected token…". Se ajustaron dos tests de la lista que afirmaban `Network error`.
- **Con esto T-023b queda conectada a las cuatro pantallas CRUD.** Fuera de alcance: `src/api/membresias.ts` (`fetchMembresias` del desplegable de
  Clientes) sigue lanzando `Error` plano; Clientes solo usa si falló o no (P-03), no muestra su texto.
- **Verificado**: tests de Clientes (página, API del lado cliente, componentes) y `tsc` en verde. **No verificado**: la pantalla en el navegador.

### D-40 · Pagos y cuotas: reglas de cobro mensual (T-031)
- **Origen**: Fernando (las reglas de negocio) y Claude (el modelo). Primer paso de la etapa de ampliación: pagos → asistencia → registro de rutina.
- **Contexto**: `Cuota` y `Pago` existían en el schema pero sin código. Antes de construir la API hacía falta decidir cuándo vence una cuota y qué paga quien
  se anota a fin de mes. Spec: [`pagos-cuotas`](./specs/pagos-cuotas/spec.md).
- **Decisión 1 — cuota por mes calendario, se paga del 1 al 10.** El día límite (10) y el día de corte (20) viven en `ConfiguracionDelSistema`
  (`diaLimitePago`, `diaCorteAltaTardia`); `periodoGracia` se suma al día límite.
- **Decisión 2 — altas: la opción 2 de las tres que se evaluaron.** Hasta el día 20 inclusive paga el prorrateo (días restantes, contando el del alta);
  después del 20 paga **una cuota completa que cubre lo que queda del mes y el siguiente**. Ejemplo con $30.000: alta el 30/10 → paga $30.000, cubre hasta
  el 30/11 y vuelve a pagar del 1 al 10/12.
- **Descartado**: *prorrateo puro* (el del 30 pagaría ~$1.900 por dos días y al día siguiente la cuota entera) y *ciclo propio de 30 días por socio* (se
  pierde la ventana común del 1 al 10).
- **Decisión 3 — sin columnas `periodo` ni `monto` en `Cuota`.** El período se deduce de `fechaVencimiento` (hora argentina) y el monto ya está en `Pago`.
  Así `fechaVencimiento` conserva su significado y Home_Interno / Home_Socio no cambian. Lo único que se agrega es `Cuota.membresiaId` (nulo en las
  cuotas viejas) para saber qué plan se pagó aunque el socio cambie de plan.
- **Decisión 4 — el estado de pago se calcula, no se guarda.** No hay proceso programado; `estadoCuotaSocio` lo deduce al consultar. Consecuencia:
  `Socio.estadoCuota` deja de ser fuente de verdad para `PENDIENTE` y `VENCIDA`; sus valores quedan en el enum por compatibilidad (ver P-24). Qué hacer
  con esa columna al registrar pagos se decide en T-032.
- **Decisión 5 — pago tardío y reingreso.** Quien paga después del día 10 paga el mes completo, sin recargo. Quien no tiene cobertura ni en el mes anterior
  ni en el actual se trata como alta: no se cobra deuda retroactiva.
- **Verificado**: 28 tests en `src/domains/pago/cuota.test.ts` (cambio de mes y de año, hora argentina frente a UTC, febrero bisiesto, límites del día 10 y
  del día 20, gracia, redondeo). **No verificado**: la migración `20261011120000_add_cuota_membresia_y_dias_de_pago`. En el entorno de Claude el motor de
  Prisma no se pudo descargar, así que el SQL se escribió a mano y no se validó contra el schema ni contra la base (P-29). Nada está conectado todavía a
  una API ni a una pantalla.

### D-41 · Forma de trabajo de la etapa de ampliación
- **Origen**: Fernando (2026-10-11).
- **Acuerdos**:
  - Se trabaja **siempre en `dev`**; Fernando no usa ramas en GitHub. El merge a `main` se hace al cerrar la etapa. (Antes se dijo "cada actividad importante en otra
    rama"; Fernando lo resolvió así.)
  - Claude entrega los cambios como archivos **`.patch`** (`git format-patch`), numerados. Fernando los copia a una carpeta `~/files` fuera del repo y corre
    `git am ~/files/*.patch`. Claude no necesita permisos de escritura y el repo no se ensucia con archivos sueltos.
  - **Commit y push solo al terminar una actividad**, no a medias. Una actividad = uno o varios commits en `dev`.
  - Se mantienen Strict TDD, **≤400 LOC por patch** y mensajes Conventional Commits con tarea y decisión (`feat(pagos): … (T-031, D-40)`).
  - **Autor de los commits — actualizado el 2026-10-15**: la convención era `Fernando Britto <fernando@example.com>` "para que los commits queden
    consistentes". Fernando pidió que salgan con su identidad real, `Fernando Nicolas Britto <fernandobritto925@gmail.com>`; los cuatro commits de la
    oferta de reactivación (T-043a, T-045a) se reescribieron así. Si aparece un patch nuevo con el email de ejemplo, conviene reescribir el autor antes
    de pushear para no volver a mezclar identidades.
- **Reglas prácticas** (porque `git am` aplica en orden alfabético y exige un árbol limpio):
  - `dev` limpia y al día (`git status`, `git pull`) antes de aplicar.
  - Carpeta `files` **vacía entre tandas**: si quedan patches viejos, `git am` intenta reaplicarlos y falla. Los patches se numeran (`0001-…`) y, cuando una tanda
    continúa a otra, la numeración sigue (`0004-…`).
  - Si un patch falla: `git am --abort` deja todo como estaba.
- **Límites del entorno de Claude** (por qué algunas verificaciones quedan de lado de Fernando):
  - Claude **no puede correr `prisma migrate` ni `prisma generate`** (el motor de Prisma no se puede descargar desde su entorno). Toda migración se escribe a mano y queda
    **sin verificar** hasta que Fernando corra `npx prisma migrate dev` + `npx prisma generate` (ver P-29).
  - Sin cliente de Prisma generado fallan 24 suites de Jest **con y sin** los cambios (`@prisma/client did not initialize`), y `tsc` marca errores de tipos de Prisma.
    Se comprobó que es el mismo conjunto de suites antes y después. Los tests nuevos de dominio puro sí se corren y pasan.
  - Claude no puede hacer `git push`: lo hace Fernando después del `git am`.
  - Antes de entregar, Claude prueba que los patches aplican con `git am` sobre un clon limpio del mismo commit.
- **Pendiente de documentación**: el `README` (línea 71) todavía dice "una rama por tarea creada desde `main`"; no coincide con este acuerdo (P-35).

### D-42 · Etapa de ampliación: alcance, hallazgos y orden
- **Origen**: Fernando pidió el alcance; Claude hizo el análisis y propuso el orden. Fernando arrancó por Pagos (D-40). Con esto se cierra "la parte básica" del sistema.
- **Lo que pidió Fernando (decidido)**: control de pagos; control de asistencia por **huella dactilar o DNI** que habilite el molinete (D-43); las secciones del socio que
  faltan (D-45); y el registro de la ejecución de la rutina desde Home_Socio (D-44).
- **Hallazgos del análisis (2026-10-11, sobre `dev` en `e1eeba9`)**:
  - Ya existían en el schema `Pago`, `Cuota`, `CierreDeCaja`, `Asistencia`, `SesionDeEntrenamiento`, `RegistroDeProgreso`, `Maquina` y `ReglaDeProgresion`, pero **ningún
    código** (dominio, API ni pantalla) de pagos, cierres, asistencia ni sesiones: no existían `/api/pagos`, `/api/cierres`, `/api/sesiones` ni un check-in. La matriz de
    permisos ya reservaba esos nombres.
  - `member-access-check` estaba especificado pero sin implementar; `manual-override-authorization` sí estaba hecho.
  - En Home_Interno los botones "Registrar Pago", "Control Acceso" y "Cierre de Caja" existen pero no hacen nada.
  - **`/api/rutinas-asignadas` no existe** (solo hay `asignar-rutina-flowspec.md`): hoy un socio solo tiene rutina por el seed. Es requisito previo de todo lo del socio.
  - No hay API ni pantalla de `ConfiguracionDelSistema` ni de `Maquina` (RN-05), ni de alta de empleados (solo el seed los crea), ni un flujo de cambio de contraseña
    (los requisitos mencionan credenciales provisorias).
- **Orden propuesto (Claude, sin objeción de Fernando)**: 1) Pagos y cuotas · 2) Asignar rutina · 3) Check-in por DNI en recepción · 4) Pantalla de puerta con token de
  dispositivo · 5) Sesión de entrenamiento · 6) Secciones del socio · 7) Cierre de caja · 8) Molinete y huella. El orden es flexible; los bloques 7 y 8 se pueden mover.
  Razón de empezar por pagos: el check-in depende de saber si la cuota está al día.
- **Tareas previstas** (ids propuestos; solo T-031 está hecha): T-032 `POST /api/pagos` · T-033 Registrar Pago y Mis pagos (UI) · T-034 Asignar rutina · T-035 Check-in por
  DNI (API + recepción) · T-036 Pantalla de puerta y dispositivos · T-037 Sesión de entrenamiento (migración + API) · T-038 Ejecución de rutina con cronómetro (UI) · T-039 Secciones
  del socio · T-040 Cierre de caja · T-041 Molinete y huella · T-042 Usuarios internos · T-043 Configuración y máquinas · T-044 Cambio de contraseña.
- **Sugerencias de Claude no pedidas por Fernando** (entran solo si las confirma): T-042 a T-044; comprobante imprimible y anulación de pagos con auditoría (`ANULACION` ya existe en
  `TipoOperacion`); resolver el despliegue P-28 **antes de conectar un dispositivo real** (el refresh P-20 se resolvió en D-57). Para más adelante, no ahora: reportes de recaudación y asistencia,
  visor de auditoría y recuperación de inactivos (Fase 2).
- **Alcance de cada bloque**: cada uno se parte en varios patches de ≤400 LOC con tests primero; las migraciones las aplica Fernando (D-41). Las decisiones de cada bloque se
  agregan acá a medida que se toman.

### D-43 · Control de acceso por DNI o huella y molinete (diseño propuesto, sin implementar)
- **Origen**: la necesidad es de Fernando (**decidido**): dos opciones para el cliente, DNI o huella, **para simplificar costos**, y que el resultado **habilite el molinete**. El resto
  es propuesta de Claude, **sin confirmar**.
- **Propuesta 1 — método de identificación como adaptador.** El check-in recibe "quién es" desde un método (DNI, manual, y más adelante huella). Se construye primero DNI; la huella
  entra al final (T-041) sin tocar la lógica de decisión. `Asistencia` ganaría un campo `metodo` para auditar cómo se identificó cada ingreso.
- **Propuesta 2 — la decisión sale de las reglas ya escritas.** `member-access-check` + `estadoCuotaSocio` (D-40): `AL_DIA` permite; `PENDIENTE` permite con aviso; `VENCIDA` y `SIN_CUOTA`
  niegan salvo override manual (ya implementado, T-025). Se registra en `Asistencia` y en `AuditoriaAcceso` (`CHECK_IN`). Falta reconciliar `member-access-check` con el schema
  real (el spec habla de estados `Cancelada`/`Pagada` que no existen como tales).
- **Riesgo conocido — el DNI no es un secreto.** Quien sepa el DNI de otro socio puede entrar por él. Mitigaciones propuestas: mostrar nombre y foto en recepción, **anti-passback**
  (no permitir un segundo ingreso dentro de una ventana, a definir), límite de intentos por dispositivo (reutilizando `rateLimit`) y, más adelante, un PIN corto opcional. La pantalla
  de la puerta no debe mostrar más datos que el nombre.
- **Propuesta 3 — molinete.** Una web no maneja hardware. Lo habitual es un controlador con relé (tipo ESP32 o Raspberry) que consulta al servidor o recibe la orden de abrir.
  Debe haber un **modo sin conexión** resuelto desde recepción con el override existente. Se decide al final (T-041), cuando se elija el hardware.
- **Propuesta 4 — dispositivos con su propia autenticación.** El proxy hoy solo entiende sesiones de usuario. La pantalla de la puerta (tablet) y el controlador necesitan un modelo
  `Dispositivo` con token propio y rutas con autenticación de dispositivo; hay que sumarlo a `authorization.ts` y a su test de consistencia.
- **Propuesta 5 — huella.** Preferir un lector que compare la huella por su cuenta y mande al sistema solo el ID del socio, **sin guardar plantillas biométricas en Arnold**. Los datos
  biométricos son datos personales sensibles (en Argentina rige la Ley 25.326): **hay que confirmarlo antes de implementar**. El hardware no está elegido y Claude no conoce los
  modelos disponibles para Fernando.
- **Aforo**: `Asistencia` solo registra la entrada; la ocupación sigue usando `ventanaAforoMinutos`. Registrar la salida queda como mejora futura.
- **Cambios de schema previstos** (ninguno aplicado): `Asistencia.metodo`; modelo `Dispositivo` (nombre, tipo, token con hash, estado, último contacto).
- **Pendientes**: elegir hardware y confirmar lo legal (P-30); definir ventana de anti-passback, PIN y si se registra la salida (P-33).

### D-44 · Registro de la ejecución de la rutina (sesión de entrenamiento)
- **Origen**: la idea es de Fernando (**decidido**): en Home_Socio, el socio toca "Seguir rutina" y eso activa la ejecución; al marcar que hizo el ejercicio aparece un **cronómetro de
  descanso**; se **registran peso y repeticiones** para la sección Progreso. La forma exacta es propuesta de Claude.
- **Estado hallado**: el botón solo avanza un índice en memoria (`handleSeguirRutina`, con un `TODO` de la API de sesiones) y `indiceActual` viene siempre en 0
  (`home-socio-data.ts`; supuesto 10). El spec de Home_Socio habla de "Iniciar sesión / Siguiente / Finalizar" mientras la pantalla implementa un único botón (según la maqueta).
  Ni el cronómetro ni el registro de peso y repeticiones estaban en ningún spec: solo existen RN-07 y UC-10 (reordenamiento por disponibilidad), que son **Fase 2 y no se incluyen**.
- **Propuesta de flujo (sin confirmar)**: 1) "Seguir rutina" crea la sesión (`EN_CURSO`). 2) Por **cada serie**, el socio carga kg y repeticiones —ya rellenados con lo de la última
  vez— y toca "Serie hecha". 3) Aparece el cronómetro con el `descanso` del ejercicio, con "saltar" y aviso al terminar. 4) Al terminar las series pasa al ejercicio siguiente y
  al final se cierra la sesión.
- **El cronómetro se calcula con la hora de inicio guardada**, no con un contador en pantalla, para que sobreviva a una recarga o a un celular bloqueado.
- **Cada serie se guarda en `RegistroDeProgreso`**, que ya alimenta la sección Progreso.
- **Cambios de schema previstos** (ninguno aplicado): estado `EN_CURSO` en `EstadoSesion` (hoy `estadoDeFinalizacion` es obligatorio y no hay estado "en curso"); ejercicio y serie
  actual en `SesionDeEntrenamiento` para poder retomar; `RegistroDeProgreso.sesionId` y `numeroSerie`; `RegistroDeProgreso.pesoCorporal` opcional (hoy es obligatorio en cada fila).
- **Permisos**: el Socio hoy tiene `GET` y `POST` en `/api/sesiones`. Para finalizar hace falta `PUT`, y una ruta para registrar progreso; hay que actualizar `authorization.ts` y
  `matrix-consistency.test.ts`.
- **Pendiente**: confirmar si el registro es **por serie** (propuesto) o **por ejercicio** (P-34). Bloquea T-037.

### D-45 · Secciones del socio
- **Origen**: Fernando pidió "las secciones del cliente que faltan: mi rutina, mis ejercicios y tal" (**decidido**). El detalle es propuesta de Claude.
- **Secciones propuestas**: **Mi rutina** (rutina completa, historial de sesiones, retomar una sesión en curso) · **Mis ejercicios** (los de su rutina, con descripción y su mejor marca) ·
  **Progreso** (gráfico de cargas y mejores marcas con datos reales) · **Mis pagos y membresía** (historial, vencimiento, renovación) · **Mis asistencias** (calendario y racha).
- **Dependencias**: Mis pagos depende de D-40 (T-032/T-033); Mis asistencias de D-43; Progreso y Mi rutina de D-44; todas de que existan rutinas asignadas (T-034).
- **Nota**: P-18 (botón de salir del Socio) ya se resolvió en FX-19.

### D-46 · P-31: qué hace el registro de pagos con `Socio.estadoCuota` (T-032)
- **Origen**: Fernando delegó la decisión ("hacé lo óptimo pensando en el producto final", 2026-10-12).
- **Decisión**: se separan **cuenta** y **pago**, y no se mezclan más.
  - `Socio.estadoCuota` deja de describir el pago: queda como **estado de la cuenta** con solo `AL_DIA`, `INACTIVA` y `BLOQUEADA` (los tres que ya usa la pantalla de Clientes por D-27). El flujo de pagos **no lo escribe**.
  - El **estado de pago** (`AL_DIA`/`PENDIENTE`/`VENCIDA`/`SIN_CUOTA`) es **calculado** por `estadoCuotaSocio` (D-40) a partir de `Cuota`/`Pago`: nunca se persiste. `Pago` + `Cuota` son la única fuente de verdad del pago.
  - El acceso (T-035) decide en dos pasos: primero la cuenta (`INACTIVA`/`BLOQUEADA` → niega sin importar el pago) y después el pago calculado.
- **Por qué**: con pagos, cuotas, renovaciones y check-in en el mismo sistema, tener el estado de pago duplicado en una columna garantiza que se desincronice. Calcularlo siempre y dejar la columna para la decisión humana (cuenta dada de baja o bloqueada) es lo que menos deuda deja cuando esto crece.
- **Consecuencia**: `EstadoCuota.VENCIDA`/`PENDIENTE` quedaron en el enum por compatibilidad; **se eliminaron en D-50 (P-24)**. `Socio.estadoCuota` con valor `AL_DIA` significa "cuenta activa", no "pagó el mes".

### D-47 · P-33: control de acceso con DNI + PIN de 4 dígitos (huella al final)
- **Origen**: Fernando (**decidido**, 2026-10-12): "solo con el usuario ingresando su DNI y un PIN de 4 dígitos, después ampliamos a huella digital". Pidió además una pantalla que se muestre constantemente para el ingreso; la forma exacta es propuesta de Claude.
- **Decisión 1 — identidad en dos factores.** Cada socio tiene un **PIN de 4 dígitos** (guardado con `bcrypt`, nunca en claro) que define recepción la primera vez. El ingreso en la puerta pide **DNI + PIN**: el DNI identifica, el PIN autentica. Esto resuelve el riesgo de D-43 ("el DNI no es un secreto"): conocer el DNI de otro no alcanza.
- **Decisión 2 — la decisión de acceso es la que ya existe.** `estadoCuotaSocio` (D-40) + la cuenta (D-46): `AL_DIA` permite; `PENDIENTE` permite con aviso ("Cuota a pagar hasta el día N"); `VENCIDA`/`SIN_CUOTA` o cuenta `INACTIVA`/`BLOQUEADA` niegan, con el override manual ya implementado (T-025) disponible en recepción. Se registra en `Asistencia` y en `AuditoriaAcceso` (`CHECK_IN`).
- **Decisión 3 — dos superficies distintas.**
  - **Recepción (kiosco de mostrador):** pantalla que queda abierta, con teclado numérico grande para DNI y PIN, y un panel de resultado (nombre, foto/plan y estado) que se limpia solo tras unos segundos. Es la que opera un recepcionista hoy.
  - **Puerta (tablet del molinete):** la misma lógica, pero con autenticación de **dispositivo** (modelo `Dispositivo` con token, propuesta 4 de D-43) y sin sesión de usuario. Llega en T-036.
- **Decisión 4 — anti-abuso.** Ventana de **anti-passback** configurable (no permite un segundo ingreso del mismo socio dentro de ella) y límite de intentos por dispositivo reutilizando `rateLimit`. La pantalla de la puerta no muestra más datos que el nombre y el estado (propuesta de D-43, sin confirmar los valores: P-33 sigue abierto solo por los parámetros).
- **Decisión 5 — huella al final.** T-041 (huella + molinete) queda para la fase final (ver D-49). Preferencia firme: lector que compare por su cuenta y mande solo el id del socio, **sin guardar plantillas biométricas** en Arnold (Ley 25.326, P-30).
- **Cambios de schema previstos**: `Socio.pinHash` (String?); `Asistencia.metodo` (`EstadoAlMetodo`: `DNI_PIN` | `MANUAL` | `HUELLA`); modelo `Dispositivo` (T-036). Migración a mano, la aplica Fernando (D-41).
- **Pendiente**: valores de la ventana de anti-passback y política de PIN olvidado (se resuelven con T-035, no bloquean el diseño).

### D-48 · P-34: el registro de rutina es por serie (peso, reps, RIR y cronómetro)
- **Origen**: Fernando (**decidido**, 2026-10-12): registro **por serie**; al terminar cada serie arranca el cronómetro de descanso y queda registrado peso y repeticiones. Pantalla con datos precargados de la rutina y botones +/- para peso y reps, con **RIR**.
- **Decisión**: se registra **una fila de `RegistroDeProgreso` por serie** (no por ejercicio). Cada fila guarda `carga` (kg), `repeticiones`, `rir` (0–5, cuántas repeticiones quedaban en reserva) y queda ligada a la sesión y al número de serie.
- **UI (T-038)**: cada serie muestra el objetivo de la rutina (`Repeticiones × kg` de `EjercicioEnRutina`, precargado con lo de la última vez si existe) con botones para sumar/restar una repetición y sumar/restar el disco de peso, y un selector de RIR. Al marcar "Serie hecha" se guarda y arranca el **cronómetro de descanso** con el `descanso` del ejercicio ("saltar" + aviso al terminar).
- **Cronómetro**: se calcula con la **hora de inicio guardada** (no con un contador en memoria), para que sobreviva a recarga o celular bloqueado.
- **Cambios de schema previstos** (migración, la aplica Fernando): estado `EN_CURSO` en `EstadoSesion`; `SesionDeEntrenamiento.ejercicioActualId` + `serieActual` para retomar; `RegistroDeProgreso.sesionId` + `numeroSerie` + `rir`; `pesoCorporal` opcional (hoy obligatorio en cada fila).
- **Cierra P-34.**

### D-49 · P-30, P-20 y P-28: secuencia de cierre
- **Origen**: Fernando (2026-10-12).
- **P-30 (huella/molinete)**: pasa a la **fase final** (T-041), después de que el resto de la ampliación esté andando. No bloquea nada más.
- **P-20 (refresh token) y P-28 (despliegue)**: **primero se termina la ampliación y se manda a producción**; el refresh con rotación se hace "cuando sobre tiempo". El despliegue se evalúa con el pooler de Supabase (D-35) antes de conectar hardware real.
- **Consecuencia**: T-032 … T-040 son la prioridad; T-041 (hardware) queda para el final y P-20 no bloquea el cierre.
- **Actualización 2026-10-16**: el refresh (P-20) ya está implementado y verificado (D-57); P-28 quedó **casi cerrado**: `npm run build` y `npm run start` ✅ (exit 0) y el **pooler de Supabase probado y funcionando** en local (incluidas las transacciones interactivas; más lento por `connection_limit=1`), **pendiente de verificar en Vercel**.

### D-50 · P-24: semántica final de `EstadoCuota` (la cuenta, nunca el pago)
- **Origen**: Fernando (2026-10-13/14), criterio explícito: "`Socio.estadoCuota` = estado de la CUENTA solamente".
- **Decisión**: el enum `EstadoCuota` queda con **tres** valores, y cada uno significa una decisión humana sobre la cuenta — no sobre el pago:
  - `AL_DIA`: **cuenta habilitada** (el socio puede ingresar). **NO** significa "pagó el mes".
  - `INACTIVA`: **cuenta deshabilitada por el gimnasio** (baja/pausa). **NO** significa "debe plata".
  - `BLOQUEADA`: **sanción/problema grave**; deniega siempre.
- **Pago es calculado, nunca a mano**: "debe plata" es sólo el estado de pago (`EstadoCuotaSocio`: `AL_DIA`/`PENDIENTE`/`VENCIDA`/`SIN_CUOTA`), calculado por `estadoCuotaSocio` (D-40) a partir de `Cuota`/`Pago`. Nunca se escribe a `Socio.estadoCuota`.
- **Un pago NO reactiva una cuenta `INACTIVA`**: cobrar no cambia el estado de cuenta. Reactivarla es una acción del staff en la pantalla de Clientes (o dar de baja/bloquear).
- **Limpieza del enum**: se eliminan `VENCIDA` y `PENDIENTE` de `EstadoCuota` (mezclaban cuenta y pago, y hacían que socios que pagaban fueran rechazados como "Cuenta inactiva"). Las filas legacy se migran a **`AL_DIA`** — migrarlas a `INACTIVA` habría conservado el bug. Migración `20261014050622_estado_cuota_limpieza` (la aplica Fernando).
- **UI (Clientes)**: `AL_DIA` se muestra como **"Activa"** en `EstadoCuenta`; `INACTIVA`/`BLOQUEADA` se muestran como "Inactivo"/"Bloqueado". El mapeo ya no maneja valores de pago.
- **BLOQUEADA + override**: el override manual de recepción sigue siendo **sólo del ADMINISTRADOR** (`canApproveAccessOverride`); un recepcionista no puede levantar una cuenta `BLOQUEADA`. Queda cubierto por un test que lo blinda.
- **Cierra P-24.**

### D-51 · P-11: el proxy sigue consultando la base en cada request (diferido)
- **Origen**: Fernando (2026-10-13).
- **Decisión (P-11, diferido)**: el proxy consulta la base en cada request (revocación inmediata, D-34). Se mantiene así por ahora. Si la base se vuelve cuello de botella o el sistema crece, evaluar un **cache corto en memoria por `jti`** (TTL ~15-30s) con invalidación explícita en logout, de modo que la revocación siga siendo prácticamente inmediata.
- **Disparador para revisarlo**: latencia/carga de la base.
- **Estado**: **P-11 sigue abierto** (no resuelto); esta entrada sólo documenta el aplazamiento y el camino de salida.

### D-52 · P-25: plan de tests de integración de repositorios (Postgres efímero con Docker)
- **Origen**: Fernando (2026-10-13).
- **Problema (P-25)**: falta test de integración de los repositorios (Prisma está mockeado; la FK `Restrict`/P2003, el `mode: insensitive` y el P2025 reales no se verifican).
- **Plan**: Postgres efímero con **Docker** (gratis) + `prisma migrate deploy` + seed mínimo, empezando por el repositorio de Ejercicio.
- **Descartado**: **Supabase Database Branching NO es gratis** — requiere plan Pro ($25/mes) y se cobra $0.01344 por branch-hora (no está incluido en el plan Free).
- **Estado**: **P-25 sigue abierto** (no resuelto); esta entrada sólo documenta el plan.
- **Nota**: se descartó Supabase Branching; el plan se ejecutó con Docker (ver D-53).

### D-53 · P-25: tests de integración contra un Postgres efímero (cerrado)
- **Origen**: Fernando (2026-10-14), después de instalar Docker Desktop en su máquina; autorizó el ciclo de vida automático del contenedor (opción A de las dos que planteó el asistente), con `--keep` para reusarlo mientras se itera.
- **Qué se hizo**: `scripts/test-integration.mjs` levanta un `postgres:17-alpine` efímero (`docker run -d --rm` en `127.0.0.1:5433`), espera con `pg_isready` (hasta 60 s), aplica las **migraciones reales** (`prisma migrate deploy`, nunca `db push`), corre la suite y baja el contenedor salvo que se pase `--keep`. Se corre con `npm run test:integration`.
- **Aislamiento de la base**: `jest.integration.config.ts` es una config aparte (entorno Node, sin jsdom ni Testing Library) con `setupFiles: tests/integration/setup-env.ts`, que fija `DATABASE_URL = ARNOLD_TEST_DATABASE_URL ?? postgresql://arnold:arnold@127.0.0.1:5433/arnold_test` **antes** de que se importe `@/lib/db`. Además el test trae una guarda que aborta si `current_database()` no es `arnold_test`: la suite borra filas y no debe poder apuntar a la base de desarrollo ni a Supabase. `setup-env.ts` nunca lee el `.env` del proyecto.
- **`npm test` no cambia**: `jest.config.ts` ignora `tests/integration/`, así que la suite unitaria sigue corriendo **sin Docker** (162 suites / 2038 tests).
- **Qué se verifica ahora de verdad** — lo que el Prisma simulado de FX-16 no podía comprobar: la FK `ON DELETE RESTRICT` de `EjercicioEnRutina` lanza P2003 real y llega como `DELETE_BLOCKED_ASSIGNED`; el P2025 real devuelve `false`; `mode: "insensitive"` busca de verdad sin distinguir mayúsculas; el `$transaction` de `update` persiste de verdad; y `@@unique([rutinaId, ejercicioId])` lanza P2002 real. 9 tests.
- **Prueba de no vacuidad**: con la fila hija sin crear, el test de P2003 **falla** (`Received promise resolved instead of rejected`); con la fila hija, pasa. Queda registrada para que no haya duda de que el test ejercita la base y no un mock.
- **Control positivo**: se borra la fila hija y ese mismo ejercicio se puede borrar, lo que fija que el bloqueo venía de la clave foránea y no de otra causa.
- **Sin defectos nuevos**: los 9 tests pasan con `EjercicioRepository` **sin cambios**; no se tocó `src/`.
- **Config**: `openspec/config.yaml` pasa a `integration_available: true` con `integration_command: npm run test:integration`.

### D-54 · Oferta automática de reactivación y panel de parámetros (diseño aprobado, sin código)
- **Origen**: Fernando (2026-10-14) pidió que, cuando un socio deje de asistir un mes, se active una oferta automática sobre el precio de la membresía, con el
  descuento y el tiempo de activación configurables desde un panel de parámetros del Administrador. Un amigo suyo escribió una propuesta; Claude la contrastó con
  el código de `dev` y Fernando **aceptó las recomendaciones** de Claude (todas las que figuran abajo como decididas).
- **Verificado en el código** (2026-10-14): no hay API ni pantalla de configuración (solo el seed escribe `ConfiguracionDelSistema`); hay **6** lecturas
  (`home-socio-data`, `home-socio-secciones-data`, `home-interno-data`, `socios`, `acceso`, `registrar-pago`), tres con `orderBy: updatedAt desc` y tres sin orden;
  `descuentoReactivacion` y `diasInactividad` existen pero nada cobra con ellos (D-40); `registrarPago` calcula el monto en el servidor y crea `Cuota` + `Pago` en una
  transacción `Serializable`; `Pago.estado = ANULADO` existe pero **ningún código lo escribe** (P-39); `Asistencia` tiene `estado` (`PERMITIDO`/`DENEGADO`) y
  `autorizadoExcepcionalmente`.
- **Decisión 1 — regla determinística y derivada.** La elegibilidad se calcula al consultar (cuota `VENCIDA`, cuenta `AL_DIA`, sin asistir `diasSinAsistirParaOferta`
  días, fuera del enfriamiento); no hay proceso programado. Detalle en la spec `oferta-reactivacion`. No es un modelo predictivo.
- **Decisión 2 — alcance: solo cuota vencida.** Decidido por Fernando. Hoy una cuota vencida ya bloquea el ingreso en la puerta (D-47), así que es el socio que necesita
  pagar para volver. A un socio al día que no viene no se le ofrece nada. "Todos los inactivos" queda como posible parámetro futuro.
- **Decisión 3 — qué cuenta como asistencia.** Decidido por Fernando: un ingreso `PERMITIDO` cuenta, **incluido** el autorizado por excepción; los `DENEGADO` no cuentan.
  Si nunca asistió, se mide desde `Socio.fechaAlta`.
- **Decisión 4 — descuento sobre el cobro completo, con tope de 50 %.** Decidido por Fernando. Se aplica una sola vez sobre `plan.monto` (un reingreso con dos períodos se
  descuenta sobre el total). Con 100 % habría pagos de $0, de ahí el tope; el rango es 1–50.
- **Decisión 5 — sin antigüedad mínima.** Decidido por Fernando: el enfriamiento (`enfriamientoOfertaDias`, 180 por defecto) es la única defensa contra quien deja de ir a
  propósito. Oferta **apagada por defecto**, para que el despliegue no cambie precios.
- **Decisión 6 — `Pago.monto` sigue siendo lo cobrado.** El cierre de caja no cambia. Se agregan `montoLista` y `descuentoPct` (nulables) para el comprobante y la
  auditoría; el enfriamiento se deduce de los pagos `CONFIRMADO` con descuento. El recepcionista no puede fijar ni quitar el descuento. La vista previa va en
  `GET /api/socios?dni=` y el `POST /api/pagos` acepta `montoEsperado` (409 `AMOUNT_CHANGED` si el cálculo cambió).
- **Decisión 7 — el panel de parámetros es la T-043 (confirmada), sin la parte de máquinas.** Un lector único `getConfiguracion()` reemplaza las 6 lecturas (T-043a),
  `GET`/`PUT /api/configuracion` solo para Administrador con auditoría de valor anterior y nuevo en `RegistroDeAuditoria` (T-043b) y la pantalla `/configuracion` (T-043c).
  Spec `configuracion-sistema`. **Propuesta de Claude, sin confirmar**: los rangos de cada parámetro y los valores por defecto 30 días / 180 días.
- **Orden de trabajo**: T-043a → T-045a (función pura) → T-045b (migración a mano, la aplica Fernando) → T-043b → T-043c → T-045c (cobro y vista previa) → T-045d (avisos).
  Cada uno es un patch con tests primero y de hasta 400 líneas.
- **Fuera de alcance**: avisos por email o WhatsApp (canal, planificador y consentimiento), anulación de pagos (P-39), reportes de descuentos otorgados.
- **Sin código todavía**: este cambio es solo documentación y specs.
- **Avance — T-043a (2026-10-14)**: `src/lib/configuracion.ts` con `getConfiguracion(db?)` y `CONFIGURACION_POR_DEFECTO`. Reemplaza las 6 lecturas sueltas (`registrar-pago`, `socios`, `acceso`,
  `home-socio-data`, `home-socio-secciones-data`, `home-interno-data`); las 3 que no ordenaban ahora toman la fila más reciente, lo que solo importa si algún día hubiera dos filas.
  Decisiones: (1) el valor por defecto es **por campo**: a una fila con un campo ausente se le completa solo ese campo, igual que el `??` de antes, y un 0 de la fila no se confunde con "falta";
  (2) el lector **no importa la base de forma estática**: `registrar-pago.ts` y `socios.ts` la cargan diferida para que Prisma no llegue al navegador, y `getConfiguracion()` sin parámetro hace lo mismo;
  (3) un **test guardián** (`configuracion.guard.test.ts`) falla si un archivo de `src` distinto del lector menciona `configuracionDelSistema`; (4) el lector ya devuelve los tres campos de la oferta de reactivación (`ofertaReactivacionActiva` apagada, `diasSinAsistirParaOferta` 30, `enfriamientoOfertaDias` 180) aunque todavía no sean columnas: la fila no los trae y se completan con el valor por defecto, así `oferta-reactivacion.ts` (T-045a) puede tipar su configuración con `Pick<Configuracion, …>`; T-045b agrega las columnas; (5) **un cambio de contrato**: sin fila de configuración,
  el `config` de `GET /api/home-interno` pasó de nulls a los valores por defecto (0 / 0 / 15); el dominio ya aplicaba esos mismos valores, así que lo que se ve no cambia. `DIA_LIMITE_PAGO_DEFAULT`,
  `DIA_CORTE_ALTA_TARDIA_DEFAULT`, `PERIODO_GRACIA_DEFAULT` y `VENTANA_ANTI_PASSBACK_MINUTOS` se conservan, ahora derivados del lector. **Verificado** (cliente de Prisma generado sin motor de consultas):
  `tsc` sin errores y la suite unitaria con 2.046 tests pasando y ninguno fallando; unas 11 suites figuran como "failed to run" solo por la falta del motor (cambian de una corrida a otra y las que corrí
  de a una pasan). **No verificado**: nada contra una base real, el lector dentro de una transacción (se le pasa `prisma`, no `tx`) ni las pantallas en el navegador.
- **Avance — T-045a (2026-10-14)**: `src/domains/pago/oferta-reactivacion.ts` con `descuentoEsValido`, `evaluarOferta`, `calcularDescuento` y `aplicarOferta`. Son funciones puras que
  no se usan todavía en ningún cobro: el sistema cobra igual que antes hasta T-045c. Decisiones de implementación: (1) **ante una configuración inválida no se ofrece** (porcentaje fuera de
  1–50, o días que no son un número válido), también el enfriamiento, para que un valor corrupto no abra la oferta a todos; (2) el descuento se redondea **sobre el monto final**, en centavos
  enteros y con el porcentaje en centésimas (12,5 % → 1250) para evitar la coma flotante, igual que el prorrateo de `cuota.ts`; el medio centavo exacto sube; (3) la función no consulta
  la base: quien la llame filtra las asistencias a `PERMITIDO` (el ingreso autorizado por excepción cuenta, el `DENEGADO` no) y ese filtro se prueba en T-045c; (4) se precisó la spec:
  el enfriamiento bloquea solo un pago **posterior** a `hoy − enfriamiento`, así que se puede volver a recibir la oferta justo al cumplirse los 180 días (antes decía "181 o más").
  **Verificado**: 69 tests, y tres errores introducidos a propósito (un `>` por `>=` en el borde de actividad, otro en el de enfriamiento, y `round` por `floor`) hicieron fallar un test cada uno.
- **Avance — T-045b a T-045d y T-043b a T-043c (2026-10-15)**: la funcionalidad quedó completa.
  - **T-045b**: migración escrita a mano y **aplicada** contra Supabase con `prisma migrate deploy` (13 migraciones, base al día). Las filas existentes quedan con la oferta apagada, 30 días y 180 de enfriamiento; `Pago.montoLista` y `Pago.descuentoPct` quedan nulos.
  - **T-043b**: `GET`/`PUT /api/configuracion`, solo Administrador. Los rangos de la spec quedaron puros en `src/domains/configuracion/configuracion.ts`; la escritura y la auditoría viven en `src/lib/configuracion.ts`, en una sola transacción, porque el guardián de T-043a prohíbe que cualquier otro archivo de `src` toque la tabla. Decisiones: una clave desconocida se rechaza con `400` en vez de ignorarse (un typo no debe pasar silencioso) y un `PUT` sin cambios no escribe auditoría. La entrada `/api/configuracion` queda explícita en la matriz del Administrador, con el comodín ya cubriéndola.
  - **T-043c**: pantalla `/configuracion` con los 11 parámetros agrupados (Acceso, Cuotas, Aforo, Oferta), reusando `CAMPOS_CONFIGURACION` para validar en el cliente, mandando solo los campos que cambiaron y avisando con `notify` al guardar (D-39). Link nuevo en el nav de Administrador.
  - **T-045c**: la elegibilidad se evalúa **dentro** de la transacción `Serializable` de `registrarPago`, después del guard anti doble-cobro y antes de crear: dos cobros simultáneos no pueden usar la misma oferta dos veces. `Pago.monto` sigue siendo lo cobrado. La vista previa va en `GET /api/socios?dni=` y `POST /api/pagos` acepta `montoEsperado` (`409 AMOUNT_CHANGED` si no coincide, sin crear nada). La consulta a la base se separó en `oferta-reactivacion-consulta.ts` para no meter Prisma en el módulo puro.
  - **T-045d**: avisos en la pantalla de pagos (lista, porcentaje y monto final, con `montoEsperado` al confirmar), en Home_Socio (aviso propio) y en la card de socios inactivos de Home_Interno (una línea con cuántos de esos socios son elegibles). Esa última agregación quedó pura en el dominio y el payload suma **una** consulta `groupBy` en bulk: nunca una consulta por socio. `/puerta` no muestra la oferta (D-47).
  - **Ajuste posterior a la revisión**: el hallazgo `R3-1` de la revisión nativa mostró que, con la oferta apagada (el default), cada cobro igual hacía dos lecturas de más dentro de la transacción. `evaluarOfertaDeSocio` ahora corta antes de consultar cuando `ofertaReactivacionActiva` es `false`: mismo comportamiento, sin esas dos consultas.
  - **Revisión nativa**: los tres slices de esta etapa (T-045b+T-043b, T-043c, T-045c) se revisaron y se aprobaron con la autoridad quemada; los hallazgos quedaron advisory.
  - **P-40 cerrado (2026-10-15)**: Fernando confirmó los valores de la propuesta básica — **30 días** sin asistir, **180** de enfriamiento y **tope del 50 %**— y recordó que son configurables desde el panel, así que el negocio los ajusta sin tocar código. Los rangos de validación de cada parámetro (los de la spec `configuracion-sistema`) siguen siendo la propuesta de Claude y se pueden ajustar sin cambiar el diseño.
- **Cierra P-25.**

---

### D-55 · El precio de la membresía se guarda en pesos enteros: se mantiene el redondeo (N9)
- **Origen**: barrido del 2026-10-15 (hallazgo N9). `MembresiaRepository.create`/`update` redondean `precio` a pesos enteros
  (`normalizePrecio` con `Math.round` en `src/domains/membresia/membresia.ts`), pero la spec `membresias-crud` AC-002 pedía
  "exactly 2 decimal places". La contradicción quedaba sin resolver.
- **Decisión**: **mantener el redondeo**; el comportamiento correcto es el del código. El proyecto unificó la moneda a
  **pesos enteros de ARS** el 2026-10-13 (`formatMoney` redondea al entero para mostrar y la base ya guarda enteros). Guardar
  centavos que la UI nunca muestra era la inconsistencia, no el redondeo. Se corrige la spec para describir lo que el sistema
  hace: entero > 0, redondeado al guardar, con el clamp `0 < x < 1 → 1` para preservar el invariante `precio > 0`.
- **Alternativas descartadas**: volver a mostrar/almacenar 2 decimales (revertir la unificación de moneda) o rechazar los
  valores con centavos (rompería la carga de precios redondos tipeados como 15000.00). Ambas agregan trabajo sin cambiar lo
  que ve el negocio.
- **Dónde quedó**: `src/domains/membresia/membresia.ts` (`normalizePrecio`, comentado con esta decisión);
  spec `openspec/specs/membresias-crud/spec.md` (AC-002, escenario de normalización, edge case y data scenarios);
  `src/components/membresia-crud/membresia-form.tsx` ya redondeaba en el `onBlur`.
- **Verificado**: los tests de `src/domains/membresia/membresia.test.ts` fijan el redondeo en `createMembresia` y en el
  repositorio (`15000.5 → 15001`, `0.4 → 1`).

---

### D-56 · Acceso y enrolamiento por huella (T-041): backend implementado, migración aplicada
- **Origen**: T-041 (cierre de la ampliación, D-43 propuesta 5 y D-47 decisión 5). El lector compara la huella por su
  cuenta y manda sólo el ID de la plantilla; **Arnold no guarda plantillas biométricas** (Ley 25.326, P-30): guarda
  únicamente la relación `socio ↔ huellaId` y una fecha de consentimiento informado.
- **Modelo**: `Socio.huellaId Int? @unique` + `Socio.huellaConsentimientoEn DateTime?`; `SolicitudDeHuella` como cola
  de enrolamientos/bajas (`enum AccionHuella { ENROLAR, BORRAR }`, `enum EstadoSolicitudHuella { PENDIENTE, CONFIRMADA,
  FALLIDA }`, con `motivo`, `duplicadoDe` y `resueltaEn`). El `huellaId` libre lo elige la función pura
  `elegirHuellaIdLibre` (`src/domains/acceso/huella.ts`, rango 1–1000) reservando tanto las huellas ya asignadas como
  las solicitudes PENDIENTES.
- **Endpoints de dispositivo bajo `/api/dispositivo/...`**: `GET /api/dispositivo/huellas/pendiente`,
  `POST /api/dispositivo/huellas/confirmar` y `POST /api/dispositivo/acceso/verificar`. **Motivo del prefijo**: el
  carve-out de `src/lib/access-decision.ts` exime de sesión de usuario sólo `DEVICE_PATHS = ["/puerta",
  "/api/dispositivo"]`; las rutas `/api/huellas/*` y `/api/acceso/verificar` del `.ino` habrían dado 401. El `.ino` se
  actualizó a las rutas nuevas (A8).
- **Auth reutilizada**: los tres endpoints usan `autenticarDispositivo` (`src/lib/dispositivo-auth.ts`), que acepta
  `Authorization: Bearer <token>` con el token de la tabla `Dispositivo` (tipo `PUERTA`). No se agregó auth nueva ni
  variables de entorno.
- **Auditoría y acceso reutilizados**: el acceso por huella reutiliza `evaluarYRegistrarAcceso` (extraído de
  `handleCheckIn`) con `metodo: "HUELLA"` y registra con `AccionAcceso.CHECK_IN`; el método queda en `Asistencia.metodo`
  (`MetodoIdentificacion.HUELLA` ya existía, sin migración de enums). Un intento no reconocido o con confianza menor a
  `HUELLA_CONFIANZA_MINIMA` se audita como DENY sin evaluar la cuota.
- **Ruta de administración**: `GET`/`POST /api/socios/[id]/huella` (ADMINISTRADOR + RECEPCIONISTA, como `/pin`); la baja
  va por `POST` con `accion: "borrar"` porque la matriz de roles no da `DELETE` para el Recepcionista. La operación se
  audita con `registrarOperacion` (`MODIFICACION`, `detalles: { socioId, campo: "huella" }`), nunca el ID.
- **UI**: `src/components/cliente-crud/panel-huella.tsx` (panel del socio seleccionado en `/clientes`) encola el
  enrolamiento o la baja y sigue la solicitud por polling de `GET` cada 2 s (tope 60 s). Los fetches del navegador
  viven en `src/api/huellas-client.ts`, separados de `@/api/huellas` para no arrastrar `@/lib/auth` al bundle cliente.
- **Estado de la migración**: `20261016120000_add_huella_socio` quedó **aplicada** (verificado contra la base el 2026-10-16, ver *Actualización*
  más abajo). Las columnas `Socio.huellaId`/`huellaConsentimientoEn`, la tabla `SolicitudDeHuella` y los enums ya existen en la base.
- **Verificado**: `npm test` y `tsc` en verde (Prisma simulado en los tests de servicio); el panel con Testing Library.
  **No verificado**: nada contra el hardware real (sensor, relé).
- **Actualización 2026-10-16**: la migración `20261016120000_add_huella_socio` quedó **aplicada** (`npx prisma migrate status`, 15 migraciones, esquema al día).
  Verificado contra la base: `Socio.huellaId` (integer, nullable, único), `Socio.huellaConsentimientoEn` (timestamp, nullable), tabla `SolicitudDeHuella` (0 filas),
  enums `AccionHuella`/`EstadoSolicitudHuella` e índice único `Socio_huellaId_key`. Sigue **sin verificar** el hardware real.

---

### D-57 · Refresh token con rotación y detección de reuso (P-20)
- **Origen**: P-20; el código quedó en el commit `94089ca`, se documentó y verificó contra la base el 2026-10-16.
- **Qué hace**: el login ahora emite, además del access token (`authToken`, 24 h), un **refresh token opaco** (`authRefresh`, 30 días) que
  extiende la sesión sin volver a pedir credenciales. `POST /api/auth/refresh` rota el par y responde `204` sin cuerpo.
- **Por qué**: el JWT duraba 24 h y no se renovaba (D-23, D-34): el usuario volvía a loguearse cada día o la sesión se extendía a costa de la seguridad.
  El refresh separa un acceso corto de una sesión larga.
- **Contrato** (`src/app/api/auth/refresh/route.ts`, `handleRefreshRequest` en `src/api/auth.ts`):
  - Éxito: `204` sin cuerpo; setea un `authToken` nuevo (24 h) y un `authRefresh` nuevo (30 días).
  - `401` (`AUTH_INVALID`, "Sesión de refresco inválida. Iniciá sesión de nuevo.") cuando falta el token, venció, estaba revocado, el usuario
    no existe / no está `ACTIVO` / está borrado, o dos rotaciones concurrentes chocaron (P2034). Nunca `500`.
- **Rotación**: al refrescar, la fila usada queda con `revokedAt` y con `replacedByTokenId` apuntando a la nueva; el token nuevo se emite dentro
  de la **misma transacción `Serializable`**, para que dos requests concurrentes con el mismo token no puedan emitir dos pares válidos.
- **Detección de reuso**: si el token presentado **ya estaba revocado** (se rotó antes), se asume robo y `revokeRefreshChain` revoca **toda la cadena
  vigente del usuario** (`revokedAt = null` → todos revocados); el request responde `401`.
- **Almacenamiento**: la tabla `RefreshToken` guarda **solo el hash bcrypt** del token (nunca en claro), más `usuarioId`, `expiresAt`, `revokedAt` y
  `replacedByTokenId`. Como bcrypt usa salt por fila, no se puede consultar por hash: para validar se recorren los vigentes y se compara (aceptable a
  esta escala; a más volumen convendría un patrón selector/verificador con el id en el token).
- **Constantes**: `SESSION_TTL_SECONDS = 24 h` (`src/api/auth.ts:8`), `REFRESH_TTL_SECONDS = 30 días` (`src/lib/refresh-token.ts:19`); cookies
  `authToken` / `authRefresh`.
- **Implementación**: `src/lib/refresh-token.ts`, `src/api/auth.ts` (`handleRefreshRequest`), `src/app/api/auth/refresh/route.ts`; migración
  `20261014120000_refresh_token` (aplicada). La emisión en el login es **aditiva**: si falla, el login (access token) igual prospera.
- **Verificado contra la base (2026-10-16, usuario `admin@arnold.test`, `curl` a `npm run dev`)**: login → `200` (cookies `authToken` 24 h y
  `authRefresh` 30 días); refresh → `204` y la fila vieja queda con `revokedAt` y `replacedByTokenId`; reusar el refresh viejo → `401` y, tras el reuso,
  **toda la cadena quedó revocada** (4 filas, 4 revocadas, 0 vigentes; volver a usar la nueva también da `401`).
- **Cierra P-20.**

> **Nota de numeración.** Este bloque se generó como D-56…D-63. Al aplicarlo sobre `dev`, D-56 (huella) y D-57 (refresh token) ya existían;
> para no duplicar IDs se renumeró como **D-58…D-65**. Los comentarios del código y del schema usan esta numeración.

### D-58 · Tracking del socio: "última vez" por ejercicio (T-046a, inspirado en openGym)
- **Origen**: Fernando (2026-10-16). Pidió ampliar la sección de trackeo tomando ideas de openGym como **referencia**: se toman las
  ideas, no el código (openGym es AGPL-3.0; copiarlo obligaría a publicar Arnold con esa licencia). Secuencia elegida: (1) "última vez"
  por ejercicio, (2) resumen al terminar la sesión, (3) marca personal en vivo + 1RM estimado, (4) progresión automática derivada del
  historial. El rediseño de pantallas (Stats con heatmap y pestañas) queda para después.
- **Decisión (T-046a)**: al iniciar o retomar una sesión, la API devuelve también `ultimasVeces`: por cada ejercicio de la rutina, las
  series de la **sesión anterior** en la que el socio lo hizo (`carga`, `repeticiones`, `rir`, en orden). La pantalla de ejecución
  las muestra bajo el título del ejercicio, con la serie equivalente a la que se está por hacer resaltada, y **precarga la carga**
  de esa serie (si en la última vez hizo menos series, la última que hizo). Las repeticiones siguen siendo las de la prescripción.
- **Se deriva, no se guarda**: no hay columnas ni contadores nuevos (**sin migración**). Todo sale de `RegistroDeProgreso`, así corregir
  un dato corrige también lo que se muestra. La lógica vive en `src/domains/sesion/historial-ejercicio.ts` (funciones puras).
- **Detalles que conviene saber**: (1) la sesión en curso nunca cuenta como "última vez"; (2) los registros anteriores a D-48 no
  tienen `sesionId`: se agrupan por **día del gimnasio** (UTC-3), lo más cercano a "una sesión" que se puede inferir; (3) se consulta
  **por ejercicio** (50 registros cada uno, en paralelo) y no con un único límite global, para que un ejercicio que no se hace hace meses
  no quede fuera por los registros de los demás; (4) si el ejercicio ya tiene una carga reciente (`cargaActual`) al retomar, esa
  sigue mandando sobre la de la última vez.
- **Alternativas descartadas**: guardar un resumen por sesión en una tabla nueva (duplica datos y puede desincronizarse); mostrar
  solo la última serie (`ultimaCarga` ya existía y no alcanza para ver la progresión dentro de la sesión).
- **Verificado**: tests del dominio puro (agrupado, UTC-3, formato, "hace N días"), del dominio con Prisma mockeado, de la ruta y de
  la pantalla. **No** se probó contra una base real ni en el navegador: queda para Fernando.

### D-59 · Tracking del socio: motor de progresión por ejercicio (T-046d, inspirado en openGym) — **reemplazada parcialmente por [D-137](#d-137--criterio-primario-de-progresión-en-s1-regla-acsm-con-el-rir-como-modulador)**
- **Origen**: Fernando (2026-10-16), idea 4 de la lista de tracking: progresión automática derivada del historial, que completa la
  `ReglaDeProgresion` que Arnold tenía a medias. Se toma la idea de openGym como referencia; **no se copió código** (AGPL-3.0).
- **Orden**: se **adelanta T-046d a T-046b y T-046c** (los IDs no cambian). El resumen al terminar la sesión (T-046b) muestra un
  "próximo" y ese número tiene que salir de la misma función que después precarga la sesión siguiente; si el resumen se hacía antes,
  prometía una cifra (`marca + 2,5`) que el motor podía contradecir.
- **Decisión**: motor de funciones puras en `src/domains/sesion/progresion-ejercicio.ts`. No se guarda ningún contador: cada vez se lee
  el historial. Una serie **acierta** si tiene las repeticiones objetivo o más; si tiene menos, o no se hizo, **falla**. Si todas las
  series que pide la rutina aciertan → **sube** el incremento. Si hay algún fallo → **mantiene** la carga y dice cuántos intentos
  quedan. Tres sesiones seguidas con fallos a la misma carga → **descarga 10 %**, ajustada a la grilla del incremento y siempre
  menor que la actual. Cada sugerencia trae su **motivo** en texto, para poder mostrar por qué propone ese número.
- **Supuestos** (la spec no los fija): (1) solo cuentan las series que la rutina pide: una serie extra no sube ni arruina la sesión;
  (2) la carga de una sesión es la mayor de las series que cuentan y no se exige la misma carga en cada serie; (3) la racha de fallos se
  corta con un acierto o con un cambio de carga (los fallos de antes de una descarga eran de otra carga); (4) si no hay carga
  registrada (peso corporal) no se inventa un peso: la sugerencia queda sin carga.
- **Cambios de plan sin migración**: las sesiones se juzgan contra la rutina **actual**. Si el profesor sube las repeticiones de 8 a 10,
  los fallos "contra 10" de sesiones hechas con 8 no son fallos. Por eso se ignoran las sesiones anteriores a
  `EjercicioEnRutina.updatedAt` y se retoma la progresión desde la última carga (`planDesde`). Ver D-61: desde entonces solo reinicia el
  juicio un cambio de series o repeticiones del ejercicio afectado.
- **Incremento**: el de `ReglaDeProgresion` de tipo `LINEAL` o `DEFAULT_INCREMENTO_KG` (2,5). `ONDULANTE` sigue sin lógica.
- **Alternativas descartadas**: guardar el plan con cada sesión, como hace openGym (necesita migración); contadores guardados
  (pueden desincronizarse); rangos de repeticiones y doble progresión (`repeticiones` es un entero fijo); progresiones tipo Greyskull
  o triple (fuera del alcance del trabajo final).
  **Reemplazada parcialmente por D-137 (2026-11-18)**: el criterio primario pasa a las repeticiones de sobra
  sobre el objetivo; la descarga reactiva de esta decisión se mantiene.
- **Conexión (parte 2)**: `GET /api/sesiones?enCurso=1` y `POST /api/sesiones` devuelven `sugerencias` (por `Ejercicio.id`, solo de
  ejercicios con historial) junto a `ultimasVeces`. De **una sola lectura** del historial por ejercicio salen las dos cosas
  (`seguimientoDeEjercicios`), y la sesión en curso no cuenta: una serie floja de hoy no cambia la sugerencia de hoy. La pantalla de
  ejecución muestra bajo la última vez una línea con la carga y el motivo (verde al subir, gris al mantener, ámbar al descargar). La
  precarga usa la carga sugerida si hay que subir o descargar (todas las series) y la de cada serie de la última vez si hay que
  mantener; una carga reciente al retomar la sesión sigue mandando (D-58).
- **Pendiente → resuelto (P-42, D-60)**: la tarjeta Progreso de Home calculaba su propio "próxima sesión sugerida" como marca + incremento y podía
  mostrar un número distinto al del motor. Se alineó en D-60. (Se había anotado como P-41, un ID que ya existía: se renumeró a P-42.)
- **Pendiente → resuelto (P-43, D-61)**: editar una rutina reiniciaba el juicio de todos sus ejercicios; se corrigió en D-61.
- **Verificado**: tests de dominio puro (lectura de sesión, racha, subir, mantener, descargar, cambio de plan, precarga), del servidor con
  Prisma mockeado, de la ruta y de la pantalla. **No** se probó contra una base real ni en el navegador: queda para Fernando.

### D-60 · P-42: la tarjeta Progreso del Home usa la sugerencia del motor de progresión
- **Origen**: Fernando (2026-10-17), a partir del pendiente que dejó D-59. Confirmó el diseño de abajo.
- **Problema**: la tarjeta "Mi progreso" del Home mostraba "próxima sesión sugerida = marca + incremento", una regla más vieja que el motor de D-59.
  Cuando el motor dice "mantené" o "bajá", el socio veía un número en el Home y otro en la pantalla de entrenamiento.
- **Decisión**: una sola fuente. `buildHomeSocioPayload` le pide la sugerencia a `seguimientoDeEjercicios` (la misma función que alimenta la
  pantalla de entrenamiento) para el ejercicio que muestra la tarjeta, con la prescripción de la rutina activa y excluyendo la sesión en curso.
  `computeProgresoActual` ya no calcula nada de sugerencias (deja de recibir el incremento).
- **Cómo se ve**: **subir** → "Próxima sesión sugerida: 42,5 kg (+2,5 kg)" en naranja, como antes; **mantener** → "Mantené 40 kg", sin incremento y en
  neutro; **descargar** → "Bajá a 36 kg" en ámbar; en los tres, el motivo corto debajo. **Primera vez, sin carga registrada o ejercicio que ya no
  está en la rutina activa** → no se muestra la línea: no se inventa un número.
- **Contrato**: `GET /api/home-socio` reemplaza `progreso.proximaSesionSugerida: number` por `progreso.sugerencia: { tipo, carga, motivo } | null`.
  Es un cambio de contrato; el único consumidor es la página del Home.
- **Costo**: una lectura más por carga del Home (el historial de UN ejercicio y la regla LINEAL); antes la regla se leía en la consulta en paralelo.
- **Hallazgo al revisar (P-43, resuelto en D-61)**: `src/api/rutinas.ts` borraba y recreaba todas las filas de `EjercicioEnRutina` al guardar una rutina
  (el formulario manda siempre la lista completa, contrato NF-1). Como el motor usa `EjercicioEnRutina.updatedAt` para ignorar sesiones de planes
  viejos (D-59), **cualquier** edición de la rutina, incluso del nombre, reiniciaba el juicio de todos sus ejercicios: un socio que completó todo veía
  "mantené" en vez de "subí". Se corrigió guardando solo lo que cambió.
- **Verificado**: tests del dominio, de los datos del Home (subir, mantener, descargar, ejercicio fuera de la rutina, sesión en curso excluida), de
  la tarjeta (los tres tipos y los casos sin número) y de la página. Suite completa con tipos de Prisma generados sin motor: `tsc` y `eslint` limpios.
  **No** se probó contra una base real ni en el navegador: queda para Fernando.

### D-61 · P-43: guardar una rutina toca solo los ejercicios que cambiaron
- **Origen**: hallazgo de D-60 (P-43). Fernando pidió resolverlo antes del resumen de fin de sesión (T-046b).
- **Problema**: `handleRutinaUpdate` borraba y recreaba todas las filas de `EjercicioEnRutina` con cualquier edición, incluso del nombre. El motor de
  progresión (D-59) usa `EjercicioEnRutina.updatedAt` como "cuándo cambió el plan" y no juzga las sesiones anteriores, así que un socio que lo
  cumplía todo veía "mantené" en vez de "subí" apenas se tocaba la rutina.
- **Decisión**: `sincronizarEjercicios` (`src/api/rutinas.ts`) compara por `ejercicioId` (hay una unique `[rutinaId, ejercicioId]`): **borra** los que ya no
  están, **crea** los nuevos y **actualiza** solo los que cambiaron. Si la lista es igual a lo guardado no escribe nada. Todo sigue en UNA
  transacción con la rutina (NF-2).
- **Qué significa ahora `updatedAt`**: "último cambio de **series o repeticiones**". Si solo cambió el descanso o el orden (por ejemplo, al reordenar), el plan
  no cambió y se **fija el valor anterior**, porque Prisma renovaría `@updatedAt` con cualquier escritura. Quedó comentado en el schema, sin migración.
- **Efecto sobre D-59**: la advertencia de D-59 ("cualquier edición de esa fila, orden y descanso incluidos, reinicia el juicio") ya no vale: solo cambiar series
  o repeticiones reinicia el juicio, y solo del ejercicio afectado.
- **Se mantiene**: `ejercicios === undefined` deja la subsección intacta y una lista vacía borra todos los ejercicios (contrato NF-1); un ejercicio repetido
  en la lista se rechaza **antes de escribir** como `DUPLICATE_EXERCISE` (409), con el `P2002` de `createMany` como respaldo; crear y actualizar usan la
  misma normalización (`normalizarEjercicio`), así los valores numéricos que llegan como texto no cuentan como cambio.
- **Límites**: (1) las rutinas editadas **antes** de este cambio ya tienen el `updatedAt` de su última edición: los socios de esas rutinas ven una sesión de
  "mantené" que no se corrige hacia atrás; (2) cambiar un ejercicio por otro es quitar uno y agregar otro: el nuevo arranca con un plan nuevo, así que si el
  socio ya lo había hecho en otra rutina ve una sesión de "mantené" explicada por el motivo "Cambió el plan"; (3) depende de que Prisma respete un `updatedAt`
  fijado a mano (documentado por Prisma), probado solo con un mock.
- **Alternativas descartadas**: una columna nueva (`planActualizadoAt`), más explícita pero con migración, y la mejor opción si `updatedAt` llegara a tener otro
  uso; guardar el plan en cada sesión, como hace openGym (migración); que el motor ignore `updatedAt` y compare contra un historial de cambios (más tablas).
- **Verificado**: tests del handler con un mock que respeta la semántica de `@updatedAt` (misma lista, cambio de series y de repeticiones, solo descanso u orden,
  texto como número, agregar, quitar, lista vacía, duplicado, rollback). **No** se probó contra una base real: queda para Fernando, que puede comprobar que
  reordenar una rutina deja igual el `updatedAt` de sus filas.

### D-62 · Tracking del socio: resumen al terminar la sesión (T-046b, inspirado en openGym)
- **Origen**: Fernando (2026-10-16), idea 2 de la lista de tracking: al terminar la sesión, una línea por ejercicio con lo de hoy contra la última
  vez (↑ ↓ =) y qué carga se sugiere para la próxima. Se toma la idea de openGym como referencia; **no se copió código** (AGPL-3.0).
- **Decisión**: `GET /api/sesiones/[id]/resumen` devuelve, por ejercicio en el que se hizo al menos una serie: las series de hoy, la última vez,
  la **tendencia** y la **próxima carga**. Es un endpoint aparte y el cierre (`PUT /api/sesiones/[id]`) no cambia: si el resumen falla, la sesión
  igual quedó finalizada. Lo pueden leer el SOCIO dueño de la sesión y el staff (ADMINISTRADOR e INSTRUCTOR), como el resto de las lecturas de sesión (D-44).
- **El "próximo" es el mismo que se precarga**: sale de `sugerirProximaCarga` (D-59) contando la sesión de hoy como historial, que es exactamente
  lo que verá la sesión siguiente. Por eso si hoy fue el tercer fallo seguido, el resumen ya anticipa la descarga en vez de prometer una subida.
  También respeta el incremento de la `ReglaDeProgresion` y el cambio de plan de la rutina (`planDesde`, D-59/D-61).
- **Tendencia** (`compararConUltimaVez`): manda la **carga de trabajo** (la mayor de las series); si es igual, el **total de repeticiones**; sin
  carga (peso corporal) cuentan solo las repeticiones. Sin sesión anterior es "primera vez". No se compara serie por serie porque la cantidad de
  series puede variar.
- **Fuera de alcance, a propósito**: las **marcas nuevas** (récords de carga y 1RM estimado) quedan para T-046c. La lectura del historial está
  acotada a 50 registros por ejercicio (D-58) y con ese tope afirmar "récord" puede ser falso para un levantamiento viejo; T-046c lo resuelve con
  una consulta exacta y con 1RM estimado (Epley, tope de 12 repeticiones).
- **Detalles**: (1) los ejercicios se toman de la rutina actual: si el profesor quitó uno después de la sesión, no aparece; (2) el resumen de una
  sesión todavía en curso es parcial, no da error; (3) la duración es `horaFin - horaInicio` en minutos (mínimo 1) y es `null` sin hora de fin;
  (4) se lee el historial una vez por ejercicio, igual que en `seguimientoDeEjercicios`.
- **Alternativas descartadas**: agregar el resumen a la respuesta del `PUT` (acopla el cierre a un cálculo que puede fallar); guardar el resumen en
  una tabla (se desincroniza si se corrige un dato); incluir ya las marcas con el tope de 50 registros (puede afirmar algo falso).
- **Pantalla (parte 2)**: al registrar la última serie, la pantalla de ejecución cierra la sesión (`PUT`) y **después** pide el resumen. Si el pedido
  falla, igual muestra "¡Rutina completada!" con el conteo de siempre, sin error. Cada ejercicio es una tarjeta con su nombre, la tendencia (ícono y
  texto: "Mejor / Menos / Igual que la última vez" o "Primera vez", sin depender solo del color), "Hoy: 2 × 10 a 42,5 kg · Antes: 2 × 10 a 40 kg" y
  "Próxima vez: 45 kg" con su motivo. La línea de sugerencia se extrajo a un componente compartido con la pantalla de la serie (D-59).
  Si el resumen no trae ejercicios, se muestra el mensaje de siempre.
- **Verificado**: tests del dominio puro (tendencia, anticipo de descarga, cambio de plan), del servidor con Prisma mockeado, de la ruta (permisos,
  errores), del cliente y de la pantalla. **No** se probó contra una base real ni en el navegador, y el aspecto de las tarjetas no se vio en pantalla:
  queda para Fernando.

### D-63 · Tracking del socio: 1RM estimado y marcas personales (T-046c, inspirado en openGym)
- **Origen**: Fernando (2026-10-16), idea 3 de la lista de tracking, y su elección de seguir el ejemplo de openGym: una línea de récord mientras se hace la
  serie (parte 2) y las marcas nuevas al cerrar la sesión (esta parte). Se toma la idea como referencia; **no se copió código** (AGPL-3.0).
- **1RM estimado**: Epley, `peso × (1 + repeticiones / 30)`, solo hasta **12 repeticiones**: más allá la fórmula deja de ser fiable y la serie no entra al
  estimado (sí cuenta para la marca de carga). Se muestra redondeado al **0,5 kg** más cercano, porque una estimación no tiene más precisión que esa.
- **Desvío de la fórmula escrita en la lista**: con **una repetición el 1RM es la propia carga**. Epley aplicado tal cual la inflaría un 3 % (100 kg × 1 daría
  103,3). Si se prefiere la fórmula literal para ese caso, es un cambio de una línea en `estimar1RM`.
- **Marcas nuevas** (`detectarMarcasNuevas`): hay marca de **carga** si hoy se levantó más que nunca antes, y marca de **1RM** si el mejor estimado de hoy supera
  al mejor anterior. Se comparan los valores **ya redondeados**, así nunca se anuncia "116,5 kg (antes 116,5 kg)". Sin historial anterior con carga no hay
  marca: la primera vez es el punto de partida, no un récord. Las series sin carga (peso corporal) no cuentan.
- **Exactitud**: el resumen compara contra **todo** el historial del ejercicio, no contra la ventana de 50 registros de la última vez (D-58), porque con la
  ventana un "récord" puede ser falso para un levantamiento viejo. Es una consulta aparte que trae solo carga, repeticiones y sesión. La sesión actual se
  descarta en el código y no en la consulta: `sesionId <> x` en SQL también descarta los registros viejos con `sesionId` NULL, que también son historia.
- **Pantalla**: en la tarjeta de cada ejercicio del resumen, una línea con trofeo y texto ("Nueva marca de carga: 45 kg (antes 42,5 kg)" y "Nuevo 1RM
  estimado: 58 kg (antes 55 kg)"), no solo color. Si el servidor no manda `marcas` (despliegue a medias), se muestra el resto de la tarjeta.
- **Límites conocidos**: (1) Arnold no distingue los **ejercicios asistidos** (por ejemplo dominadas con máquina de asistencia): ahí la carga es la ayuda y
  una "marca" subiría al debilitarse; openGym los excluye y acá el modelo no tiene cómo saberlo (P-44); (2) cada resumen **y cada inicio o retomada de sesión** leen todas las series
  con carga de cada ejercicio de la rutina: son pocas columnas y alcanza para años de entrenamiento, pero crece con el historial y se paga en cada inicio (P-44).
- **Alternativas descartadas**: `MAX(carga * (1 + repeticiones / 30))` con SQL crudo (no se puede probar contra una base real desde acá y deja la fórmula fuera del
  dominio); guardar el mejor de cada ejercicio en una tabla (migración y se desincroniza si se corrige un dato); usar la ventana de 50 registros (puede afirmar un
  récord falso); las siete fórmulas de 1RM de openGym (fuera del alcance del trabajo final).
- **Línea de récord en vivo (parte 2)**: debajo de los selectores de repeticiones y peso, la pantalla muestra el mayor número de repeticiones hecho antes con la
  carga elegida **o más** ("Récord a 40 kg: 12 reps" o "Récord con 45 kg o más: 6 reps a 50 kg"), y se mueve cuando cambia el peso. Si la carga es más pesada que
  todo lo levantado, avisa "Con esta carga superás tu mejor marca (60 kg)". Sin historial o sin carga elegida no dibuja nada. Es lo que hace openGym con su línea
  "Record: 8 reps at 75 kg", salvo que allí aparece solo en las series "Max" de una pirámide y acá en todas, porque Arnold no tiene ese tipo de serie.
- **Cómo viaja el récord**: el servidor manda por ejercicio la **frontera de récords** (`fronteraDeRecords`): las series que ninguna otra supera a la vez en carga y en
  repeticiones, ordenadas por carga. Es lo mínimo que hace falta para el récord a cualquier carga (una serie fuera de la frontera nunca es el récord de nada) y pesa
  unas pocas filas en vez de todo el historial. Se calcula con lo de **antes** de la sesión en curso, igual que openGym ("from before this session"), y se devuelve en
  `GET /api/sesiones?enCurso=1` y `POST /api/sesiones` junto a `ultimasVeces` y `sugerencias`. Si el servidor no manda `records`, la pantalla no muestra la línea.
- **Un defecto que encontraron los tests**: `fronteraDeRecords` devolvía los mismos objetos que recibía y el `sesionId` de la consulta se filtraba a la respuesta
  hacia el navegador. Ahora copia solo `carga` y `repeticiones`.
- **Verificado**: tests del dominio puro (Epley, tope, redondeo, marcas, frontera, récord por carga, aviso), del resumen, del servidor con Prisma mockeado (incluido el
  registro sin sesión y la exclusión de la sesión en curso), de la tarjeta, de la línea en vivo y de la pantalla. **No** se probó contra una base real ni en el
  navegador, y el aspecto de las líneas con el trofeo no se vio en pantalla.

### D-64 · Tracking del socio: tipos de serie, y el calentamiento no cuenta (T-047, inspirado en openGym)
- **Origen**: Fernando (2026-10-16), idea 6 de la lista de tracking: tipos de serie (calentamiento, hasta el fallo, drop set), con el calentamiento fuera del
  volumen y de las marcas. Se toma la idea de openGym como referencia; **no se copió código** (AGPL-3.0). Es la primera de las ideas que piden migración.
- **Migración** `20261018120000_tipo_de_serie`: el enum `TipoSerie` (NORMAL, CALENTAMIENTO, HASTA_EL_FALLO, DROP_SET) y la columna
  `RegistroDeProgreso.tipo` `NOT NULL DEFAULT 'NORMAL'`. Las filas existentes quedan NORMAL, que es lo que eran. Sin índice: las consultas ya filtran por
  socio y ejercicio. **Está escrita a mano y se aplicó el 2026-10-19** (P-45 resuelto).
- **Calentamiento** (`CALENTAMIENTO`): no es una de las series que pide la rutina. Se guarda **sin `numeroSerie` y sin mover la sesión**, ni siquiera en la
  última serie del ejercicio: el socio sigue parado donde estaba. Pasa las mismas validaciones que cualquier serie (sesión en curso, ejercicio actual).
- **Dónde NO cuenta** (`SOLO_SERIES_DE_TRABAJO`, un único filtro `tipo <> CALENTAMIENTO` que cada consulta esparce en su `where`): la última vez y la progresión
  (`registrosDeEjercicio`), las marcas y récords (`seriesHistoricas`), la carga que se precarga (`ultimaCarga`), la ventana de progreso de Home y la mejor
  marca de la sección Progreso. Cuando exista el volumen semanal por músculo (idea 7) tiene que usar el mismo filtro.
- **Dónde SÍ cuenta, a propósito**: (1) la "última serie" de la sesión en curso (`ultimaSerie` en `detalleSesionEnCurso`), que solo sirve para retomar el cronómetro de
  descanso y un calentamiento también es descanso; hay un test que lo fija; (2) el conteo de registros de `cliente.ts`, que decide si se puede borrar un
  socio y debe contar todo.
- **Otros tipos**: `HASTA_EL_FALLO` ocupa una serie y avanza como una normal. **`DROP_SET` no**: cuelga de la serie anterior, se guarda sin `numeroSerie`, no avanza la sesión y no dispara el descanso largo.
- **Validación**: un `tipo` presente pero inválido es un 400 (`VALIDATION_ERROR`), igual que el RIR (SE-5), y no se ignora: guardar un calentamiento como serie
  normal ensuciaría la progresión. Sin `tipo` se usa NORMAL, así que un cliente anterior sigue funcionando.
- **Límite**: los calentamientos que el socio ya registró como series normales **antes** de este cambio siguen contando; no hay forma de distinguirlos.
- **Alternativas descartadas**: banderas booleanas (`esCalentamiento`, `esAlFallo`), que permiten combinaciones sin sentido; guardar los calentamientos en otra tabla
  (duplica el modelo y complica la sesión); darles un `numeroSerie` (rompe que "serie N" sea la N-ésima de la rutina); filtrar en el código y no en la consulta
  (la regla quedaría repartida y un lector nuevo podría olvidarla).
- **Parte 2 · selector de tipo**: en la pantalla de ejecución, cuatro botones ("Normal", "Calentamiento", "Al fallo", "Drop set") en un grupo con nombre, con el
  elegido marcado (`aria-pressed`). El tipo vale para **una** serie y después vuelve a Normal. Solo se manda `tipo` si no es Normal: la petición de una serie
  normal es idéntica a la de antes. Elegir "Al fallo" pone el RIR en 0 (son lo mismo) y después el RIR vuelve a su valor por defecto, porque ese 0 lo puso el tipo.
- **Parte 2 · calentamiento en pantalla**: tiene su propio botón ("Calentamiento hecho") y un aviso ("No cuenta como una de las series de la rutina ni para tu
  progreso"). No avanza el contador ("Serie 2 de 4" sigue igual), se cuenta aparte ("Calentamientos: N", que vuelve a cero al cambiar de ejercicio) y oculta la
  línea de récord en vivo, porque un calentamiento no cuenta para las marcas.
- **Parte 2 · el drop set en el motor** (`leerSesion`): se **ignora por completo**. No ocupa una serie de la rutina, no aporta carga de trabajo y no se juzga
  contra las repeticiones objetivo: cuelga de la serie anterior como una fila extra, igual que en openGym. Las series de trabajo que hacen falta son las `series`
  de la rutina, sin descuentos. Con 3 × 8: tres series de trabajo + un drop 30×4 = cumplida, sube; dos series de trabajo + un drop = no cumple (falta una de
  trabajo); una sesión de puros drop sets no cumple y no tiene carga. Las series **hasta el fallo** cuentan como cualquier otra y se juzgan igual: si llegó a
  menos repeticiones que el objetivo es un fallo, el peso era demasiado. **Regla confirmada** con openGym y por Fernando (P-46 resuelto). **Reemplazada por D-69**: el drop set ya no ocupa una serie de la rutina y el motor lo ignora.
- **Parte 2 · resumen y etiquetas**: la comparación contra la última vez **ignora los drop sets** (sus repeticiones de más no son una mejora; sin esto un drop de 15
  repeticiones marcaba "Mejor"). Los **récords** (D-63) sí los cuentan como cualquier serie de trabajo: D-64 solo deja afuera el calentamiento. La última vez y el
  resumen muestran "· al fallo" y "· drop set", y `describirSeries` ya no esconde un drop set bajo el "3 × 10 a 40 kg" de las demás.
- **Parte 2 · datos**: `registrosDeEjercicio` lee el `tipo`; al historial solo viaja el de las series que no son normales, así lo anterior queda igual. **Sin migración
  nueva**: la de la parte 1 quedó aplicada el 2026-10-19. No se puede cambiar el tipo de una serie ya registrada (como el resto de los datos de la serie).
- **Parte 2 · alternativas descartadas**: que el drop set ocupe una serie (obliga a planificar un hueco y no es lo que hace openGym); juzgarlo como una serie normal
  (daría un falso fallo y descargas injustas); que "Al fallo" no toque el RIR (dos controles que dicen lo mismo y pueden contradecirse).
- **Verificado**: tests del módulo de tipos, de `registrarSerie` (calentamiento sin avanzar, en la última serie, validaciones, tipo inválido), de la ruta (400 y
  paso del tipo) y de cada consulta que excluye el calentamiento. Parte 2: tests del motor (drop set que ocupa su serie, serie corta, serie faltante, puros drops, al fallo),
  del historial y las etiquetas, del resumen, de la lectura del `tipo` y de la pantalla (selector, tipo por serie, RIR 0, calentamiento sin avanzar ni mostrar el récord,
  contador por ejercicio). Pruebas de mutación: con el drop set juzgado como normal, contado en el resumen, sin mandar el `tipo` o resumido bajo el "3 × 10", algún test falla.
  **No** se aplicó la migración ni se probó en el navegador.

### D-65 · Tracking del socio: peso corporal con meta (T-048, inspirado en openGym)
- **Origen**: Fernando (2026-10-16), idea 5 de la lista de tracking: gráfico de peso con la meta como línea punteada y "te faltan 1,4 kg". Pidió un modelo nuevo. Se toma la
  idea de openGym como referencia; **no se copió código** (AGPL-3.0).
- **Modelo** (migración `20261018180000_peso_corporal_con_meta`): `MedicionDePeso` (un pesaje por fila: `socioId`, `peso` `DECIMAL(5,2)`, `fecha`; índice por `socioId` y
  `fecha`; `ON DELETE CASCADE` desde `Socio`, igual que `Cuota`) y, en `Socio`, `pesoObjetivo` y `pesoInicialDeMeta`, ambos opcionales. `RegistroDeProgreso.pesoCorporal`, que
  ya existía y no se usa en ningún lado, **sigue sin usarse**: es por serie y no sirve para armar una evolución. **Migración escrita a mano**, aplicada el 2026-10-19 (P-45 resuelto).
- **La meta recuerda desde dónde se fijó** (`pesoInicialDeMeta`): sin ese dato no se sabe si el objetivo era bajar o subir. Con él, `progresoHaciaMeta` decide la dirección
  (`bajar`, `subir`, `mantener`) y llegar a la meta **o pasarse por el lado correcto** es alcanzarla: quien quería bajar a 77 y llegó a 76,5 ve la meta cumplida, no "te faltan 0,5 kg
  para subir". Si la meta es igual al peso de partida (`mantener`) está cumplida a menos de 0,5 kg. Fijar o cambiar la meta toma el **último pesaje** como nuevo peso de partida, y
  no se puede fijar una meta sin haberse pesado nunca (400).
- **Validación** (`validarPeso`): un número entre **20 y 400 kg**, con dos decimales como máximo; el rango ataja el error de tipeo típico (784 en vez de 78,4). Un texto como "78,4"
  se rechaza: la pantalla tiene que convertirlo a número antes de mandarlo.
- **API**: `POST /api/peso` (201) registra un pesaje, `DELETE /api/peso/[id]` (204) borra uno propio y `PUT /api/peso/meta` (200) fija la meta. Para borrarla hay que mandar `pesoObjetivo: null` **a propósito**: si el campo falta es un 400,
  porque un cuerpo vacío no debería borrar la meta de nadie. **Solo el SOCIO**, y el socio sale **siempre del token** (un `socioId` en el cuerpo se ignora): el peso es un dato personal y el
  que se pesa es quien lo registra. ADMINISTRADOR, INSTRUCTOR y RECEPCIONISTA reciben 403 (P-48 pregunta si el negocio quiere otra cosa).
- **Para el gráfico** (`puntosDelGrafico`, `variacionDelPeso`): un solo pesaje por día —el último de ese día, contado en **hora del gimnasio** y no en UTC— de más antiguo a más reciente, con
  un tope de 120 puntos; la variación es la diferencia entre el último pesaje y el anterior.
- **Límites conocidos**: (1) un pesaje se puede borrar (P-47, implementado), no se corrige; si hay varios el mismo día cuenta el último para el gráfico y todos aparecen en la lista de recientes; (2) la fecha del pesaje es
  siempre "ahora": no se puede cargar uno de otro día; (3) al borrar un socio se borran sus pesajes.
- **Alternativas descartadas**: reutilizar `RegistroDeProgreso.pesoCorporal`; un enum "bajar/subir" que elige el socio (más pantalla para un dato que se infiere del peso de partida); calcular la
  dirección con el peso actual, que daría vuelta el mensaje apenas el socio se pasa de la meta; una librería de gráficos (no hay ninguna instalada: el gráfico es SVG propio, en la parte 2).
- **Estado**: esta parte cubrió la base, el dominio, el servidor, las dos rutas y el cliente de API. La **parte 2** (D-66) trae los datos al Home, dibuja la tarjeta y el gráfico, agrega los formularios
  y el borrado de un pesaje propio.
- **Verificado**: tests del dominio puro (rango, dirección, alcanzada, mantener, puntos por día en hora del gimnasio, variación), del servidor con Prisma mockeado, de las dos rutas (permisos, socio del
  token, cuerpo vacío) y del cliente. **No** se aplicó la migración ni se probó contra una base real.

### D-66 · Tracking del socio: peso corporal en el Home, tarjeta con gráfico, formularios y borrado (T-048 parte 2, inspirado en openGym)
- **Origen**: Fernando (2026-10-18), parte 2 de D-65. Idea tomada de openGym como referencia (su tarjeta "Body weight" con la meta como línea punteada); **no se copió código** (AGPL-3.0).
- **Contrato**: `GET /api/home-socio` suma `peso` = `{ puntos, recientes, pesoObjetivo, pesoInicial }`. Los pesajes de `puntos` llegan **ya reducidos a uno por día** (el último, en hora del gimnasio)
  con `puntosDelGrafico`; `recientes` trae los últimos **10** con su `id`, del más nuevo al más viejo, para la lista y el borrado. Se leen los últimos **400** del propio socio (de sobra para los
  120 puntos que se dibujan). La variación y el progreso hacia la meta los calcula la tarjeta con las mismas funciones puras del servidor (`variacionDelPeso`, `progresoHaciaMeta`), así no hay dos
  reglas. Es un campo nuevo: **sin migración**. La página tolera un servidor que todavía no mande `peso`. **Revisado en D-68**: `peso.puntos` pasó a `peso.mediciones` (los pesajes con su id).
- **Tarjeta "Peso corporal"** en una **cuarta fila** del Home (no estaba en el diseño original; P-49): el **peso actual**, el **último pesaje**, cuánto cambió desde el anterior **dicho con palabras**
  ("bajó 1,6 kg", "subió…", "igual que el pesaje anterior": el sentido no depende de un signo ni de un color), la meta ("Meta 77 kg · te faltan 1,4 kg", "¡alcanzada!" también si se pasó por el lado
  correcto, y "mantener" con su margen de 0,5 kg) y el gráfico. Sin pesajes invita a registrar el peso y no muestra gráfico.
- **Gráfico**: SVG propio (no hay librería de gráficos). La **geometría** (`geometriaDelGrafico`) es pura y está probada; el componente solo dibuja. Eje de tiempo **proporcional** a las fechas, escala
  con margen y **al menos 1 kg de alto** (pesajes casi iguales no quedan aplastados), la **meta siempre entra en la escala**, marcas del eje "redondas" (múltiplos de 0,5 kg) y rótulos del primer y
  último día. La meta es una línea **punteada con su rótulo escrito** y el gráfico tiene una **descripción en palabras** para lectores de pantalla. Un solo pesaje se dibuja como un punto, sin línea.
- **Dos formularios**, cada uno con su nombre: **Registrar peso** y **Meta de peso** (fijar, cambiar y **quitar**; quitar manda `null` a propósito, como exige D-65). Aceptan **coma o punto** decimal
  ("78,4" o "78.4") y Enter envía. Lo que no es un número se corrige en la pantalla; el **rango de 20 a 400 kg** también (`validarPeso`, la misma regla que el servidor), así el error de tipeo típico
  (784) no llega al servidor. Si el servidor igual rechaza, se muestra su mensaje (`handleApiError`). Mientras guarda no se puede enviar dos veces. Sin pesajes **no se puede fijar una meta**.
- **Pesajes recientes y borrado (P-47)**: **revisado por D-68**. La tarjeta lista los **3** pesajes más recientes (no 10) y borra **con un toque, sin confirmación**; el contrato pasó de `peso.puntos` a
  `peso.mediciones`. Se mantiene lo esencial: `DELETE /api/peso/[id]` borra **solo un pesaje propio** (el `socioId` sale del token; un id ajeno o inexistente da 404) y la tarjeta recalcula el peso actual,
  la variación y el punto del día. **No se puede corregir** un pesaje ni cargar uno de otra fecha: la fecha es siempre "ahora".
- **Después de guardar la tarjeta se actualiza sola**, sin volver a pedir el Home, con la misma regla del servidor: dos pesajes el mismo día cuentan uno para el gráfico, el último. Si el socio
  cambia la meta, la dirección (bajar o subir) sale del peso desde el que la fijó, que devuelve el servidor.
- **Alternativas descartadas**: que el servidor mande también la variación y el progreso ya calculados (obliga a repetir la cuenta al actualizar la tarjeta o a volver a pedir todo el Home); una
  librería de gráficos; un campo `type="number"` (no acepta la coma que escribe el socio en español); validar solo en el servidor; borrar recargando todo el Home (la tarjeta ya tiene los datos).
- **Verificado**: tests de la presentación pura (lectura de lo escrito, textos de la meta y la variación, fechas en hora del gimnasio, geometría), del payload con Prisma mockeado (un punto por día,
  hora del gimnasio, meta como número, lectura acotada del propio socio, `recientes` con id), del gráfico, de la tarjeta (estados, registro, validación, errores, doble envío, meta fijar y quitar,
  lista de recientes, confirmación, borrado y cancelación) y de la página. **No** se probó en el navegador: queda para Fernando, en especial el aspecto de la cuarta fila y del gráfico.


### D-67 · Pantalla de entrenamiento: encabezado con ejercicio, series, tiempo y barra de progreso (T-049, inspirado en openGym)
- **Origen**: Fernando (2026-10-19). Entre las ideas de openGym que faltaban estaba su encabezado de la pantalla de entrenamiento ("0:02 · 0/19 sets", "Exercise 1 / 6" y una barra). Idea tomada como
  referencia; **no se copió código** (AGPL-3.0). Hasta acá la pantalla no decía cuánto faltaba ni cuánto llevaba el socio.
- **Qué muestra**: arriba, "Ejercicio 2 de 6", "12:34 · 7/19 series" y una barra de progreso. Todo se **deriva** de la posición de la sesión (ejercicio y serie actuales) y de lo que pide la rutina:
  las series hechas son las de los ejercicios anteriores más las anteriores a la actual, sobre el total de la rutina. **No hay contadores guardados ni migración, y la API no cambia.**
- **Los calentamientos no cuentan**: no mueven la sesión (D-64) y por eso tampoco el contador; la barra es "series de la rutina hechas", no "registros cargados". El drop set tampoco (D-64/P-46).
- **Tiempo transcurrido**: desde `horaInicio` de la sesión. El reloj de la pantalla (`ahora`) **antes corría solo durante el descanso** y ahora corre mientras la sesión está abierta, con **un solo
  intervalo** para las dos cosas. Se detiene al finalizar. El reloj **no se anuncia cada segundo** a los lectores de pantalla (sin `aria-live` ni `role="timer"`).
- **Accesibilidad**: la barra es un `progressbar` con nombre ("Progreso de la sesión"), valores mínimo, máximo y actual, y el texto en palabras ("7 de 19 series"). El número de ejercicio y las series se
  leen como texto; nada depende del color.
- **Casos de borde** (todos con test): sesión recién creada (0 series, 0:00); serie fuera de rango (se limita al total del ejercicio); ejercicio actual que no está en la lista (no se inventa "Ejercicio
  null de N"); rutina sin series (la barra no divide por cero); reloj desfasado o valor inválido (se lee "0:00", nunca tiempo negativo); lista de ejercicios desordenada (se respeta el orden de la rutina);
  rutina completada (todas hechas).
- **Dónde vive**: la lógica es pura y está probada (`src/domains/sesion/progreso-sesion.ts`: conteo, porcentaje y formato "m:ss" o "h:mm:ss"); el componente `EncabezadoDeSesion` solo dibuja.
- **Alternativas descartadas**: guardar un contador de series en la sesión (se desincroniza si se corrige un dato); contar los registros cargados (un calentamiento o un drop set harían avanzar la barra sin
  ser una serie de la rutina); un `aria-live` en el reloj (anunciaría cada segundo).
- **Verificado**: tests del conteo, del porcentaje y del formato de tiempo, del componente (texto, barra accesible, casos de borde) y de la pantalla (al retomar, con varios ejercicios, reloj que avanza solo,
  contador y barra que suben al registrar, calentamiento que no avanza, cambio de ejercicio, sesión nueva, convivencia con el cronómetro de descanso). Pruebas de mutación: sin sumar los ejercicios
  anteriores, con el reloj solo durante el descanso, con la barra de ancho fijo y sin limitar la serie, algún test falla. **No** se probó en el navegador: queda para Fernando, en especial el espaciado
  del encabezado junto al título del ejercicio.


### D-68 · Peso corporal: borrar el propio pesaje (P-47, inspirado en openGym)
- **Origen**: Fernando (2026-10-20), pendiente P-47, con el criterio de seguir a openGym. Lo que hace openGym (`sheets.jsx`): un tacho por pesaje (un toque en los 3 más recientes, "deshacer un error de tipeo en un
  toque es el punto"; con confirmación en la lista completa), la fecha **siempre es hoy** (no hay selector) y volver a pesarse el mismo día **reemplaza** el valor. Idea tomada como referencia; **no se copió código** (AGPL-3.0).
- **Decisión**: **borrar sí; cargar un pesaje de otra fecha no; corregir el valor no** (se borra y se vuelve a pesar). Con el borrado un error de tipeo queda cubierto sin abrir la puerta a pesajes con fecha inventada.
- **Backend**: `DELETE /api/peso/[id]` (204 sin cuerpo), solo el SOCIO sobre sus propios pesajes; el staff recibe 403, como al registrar (P-48). La condición del borrado lleva el id del pesaje **y** el del socio
  (`deleteMany`): el pesaje de otro socio da el mismo 404 que uno inexistente, así no se revela que existe. Borrar **no toca la meta**: aunque se borre el último pesaje, la meta sigue y reaparece con el próximo.
- **Contrato del Home**: `peso.puntos` (uno por día) pasa a `peso.mediciones`, **los pesajes con su id**, del más antiguo al más reciente (los últimos 400). Hace falta el id para borrar, y entregar todos los pesajes
  (no solo uno por día) permite que, al borrar el último de un día, **vuelva el anterior de ese mismo día**: la tarjeta decide qué dibujar con la misma regla del servidor (`puntosDelGrafico`).
- **Tarjeta**: lista "Pesajes recientes" (los 3 últimos) con un botón de borrar de nombre completo ("Borrar pesaje de 78,4 kg del 12 oct"). **Un toque, sin confirmación**, como en los recientes de openGym: es
  irreversible, y el costo de un borrado por error es volver a pesarse. Mientras borra se bloquea todo (no hay doble borrado) y si el servidor rechaza se muestra su mensaje. Borrar el único pesaje vuelve al estado
  vacío (la meta guardada se conserva).
- **Lo que no hace**: no hay una lista completa del historial de peso (donde openGym pide confirmación) porque Arnold todavía no tiene esa pantalla; si se agrega, ahí conviene confirmar.
- **Alternativas descartadas**: editar el valor o la fecha de un pesaje (no es lo que hace openGym y habilita historiales falsos); un diálogo de confirmación en cada borrado (openGym lo evita justo en los recientes);
  seguir entregando solo los puntos reducidos (no permite borrar el pesaje correcto).
- **Verificado**: tests del dominio (condición con socio, no encontrado, pesaje ajeno, meta intacta), de la API y la ruta (401, 403 para el staff, 404, 204, 500) y de la tarjeta (lista, borrar y recalcular, mismo día,
  único pesaje, error, doble envío, reactivar la meta). Pruebas de mutación: sin la condición del socio, dejando borrar al staff, sin sacar el pesaje del estado, sin el tope de 3 y con el orden invertido del payload,
  algún test falla. **No** se probó en el navegador ni contra una base real.

### D-69 · Tracking: el drop set cuelga de la serie y no ocupa una serie de la rutina (P-46, inspirado en openGym)
- **Origen**: Fernando (2026-10-20), pendiente P-46, con el criterio de seguir a openGym. Al revisar su código el modelo es otro que el de D-64: el drop **no es una serie nueva** sino una fila que cuelga de la serie
  (`Workout.jsx`: "mutan la fila, misma tarjeta, no una serie nueva con su propio descanso largo"); al armar la próxima sesión descarta los drops porque "inventarían trabajo extra que la fila nunca hizo"; y el
  historial los muestra pegados a la serie (`75×8 ↘ 60×6`). **Esto reemplaza lo que D-64 decidió** (el drop ocupaba una serie y el motor exigía `series − drops`). Idea tomada como referencia; **no se copió código**.
- **Decisión**: el drop set **no ocupa una serie de la rutina, no mueve la sesión, no tiene descanso propio y la progresión lo ignora por completo**. Se guarda como una fila `DROP_SET` más del historial, para poder
  mostrarlo, pero sin número de serie ni RIR.
- **Cómo se registra**: **junto con la serie, en la misma petición y transacción** (campo `drops`: hasta 5, con carga ≥ 0 y repeticiones enteras ≥ 1), y no después. Registrarlo aparte tras la última serie de un ejercicio
  no funcionaría: la sesión ya habría avanzado y no habría serie a la que colgarlo. Así además es atómico: o se guarda la serie con sus drops o nada. Cada drop queda 1 ms después del anterior para que el historial los
  muestre en el orden en que se hicieron. `DROP_SET` **ya no se acepta como tipo de serie**, y un calentamiento no lleva drops. Todo se valida antes de tocar la base.
- **Motor** (`leerSesion`): los drops se ignoran: no se juzgan contra las repeticiones objetivo, no cuentan para la carga de trabajo y **tampoco reemplazan a una serie de trabajo que faltó**. Desaparece la cuenta
  `series − drops`. Con 3 × 8: 40×8, 40×8, 40×8 y un drop 30×4 = cumplida; 40×8, 40×8 y un drop = **no** cumple (falta una serie de trabajo). Las series hasta el fallo siguen contando como cualquier otra.
- **Alrededor**: el resumen no cuenta los drops como series hechas (los muestra y los etiqueta); la comparación contra la última vez ya los ignoraba (D-64); la precarga de carga usa la N-ésima **serie de trabajo**
  (antes habría tomado un drop como "la serie 2"); la última vez nunca resalta un drop como "la serie en curso"; el encabezado de la sesión (D-67) cuenta por posición, así que no cambia. Los **récords** (D-63) siguen
  contando las filas de drop como cualquier serie con carga: lo que ya decidía D-64 es que solo el calentamiento queda afuera.
- **Pantalla**: el selector vuelve a **tres tipos** (Normal, Calentamiento, Al fallo) y debajo aparece **"Agregar drop set"**. Cada fila parte de un **20 % menos de carga** que la anterior (redondeado al disco de
  2,5 kg, encadenado: 40 → 32,5 → 25) y de las repeticiones de la serie, y se ajusta, se quita y viaja con ella. **Un solo descanso** al registrar. Los drops se descartan al elegir calentamiento y al registrar; si el
  servidor rechaza la serie quedan para reintentar.
- **Lo ya guardado**: como la migración de D-64 quedó aplicada el 2026-10-19, no hay filas `DROP_SET` anteriores que ocupen una serie. Si las hubiera, se siguen mostrando con su etiqueta y el motor las ignora.
- **Alternativas descartadas**: registrar el drop como una petición aparte después de la serie (la sesión ya avanzó); guardar los drops en una columna de la serie (obligaría a una migración y a romper el historial:
  las filas aparte reutilizan el modelo); mantener la regla de D-64 (obliga a planificar un hueco en la rutina y no es lo que hace openGym).
- **Verificado**: tests de la validación (forma, máximo, valores, calentamiento, tipo no válido), de la creación (filas, orden, una sola avance de sesión, respuesta), del motor, del resumen, de la precarga, de la ruta y
  de la pantalla (filas, carga sugerida, una petición, un descanso, calentamiento, error, máximo, cambio de ejercicio). Pruebas de mutación: con el motor contando los drops, aceptando `DROP_SET` como tipo, contándolos
  en el resumen, sin el máximo, sin saltearlos en la precarga, sin limpiar las filas al registrar y resaltándolos en la última vez, algún test falla. **No** se probó en el navegador (el aspecto de las filas de drop
  debajo del RIR queda para Fernando).


### D-70 · Catálogo de ejercicios del dataset `exercises-dataset` (T-050, schema, traducción, importación, media y UI)
> **Nota de numeración.** Este bloque llegó como **D-67/T-049**, IDs que ya eran el encabezado de la pantalla de entrenamiento (D-67)
> y su tarea (T-049). Se renumeró a **D-70/T-050**; el resto de las referencias (D-60, D-61, D-64, D-65, D-66) no cambian.

- **Origen**: Fernando (2026-10-19). Cargar **todos** los ejercicios de `hasaneyldrm/exercises-dataset` (1.324, con GIF y datos), **solo en español**.
  Claude analizó el dataset y Fernando aprobó el mapeo de categorías. Idea y datos del dataset; el código de Arnold es propio.
- **Grupos musculares**: las 10 categorías del dataset se mapean con `grupoDesdeCategoria` (`src/domains/ejercicio/catalogo.ts`): `chest`→Pecho,
  `back`→Espalda, `shoulders`→Hombros, `upper arms`/`lower arms`→Brazos, `upper legs`/`lower legs`→Piernas, `waist`→Abdomen. **`neck` y `cardio` no se
  fuerzan**: se agregan **Cuello** y **Cardio** a `GRUPOS_MUSCULARES` (de 6 a 8). Una categoría desconocida **lanza**, no cae en un grupo inventado.
- **Schema** (migración `20261019120000_catalogo_ejercicios`, escrita a mano y **aplicada el 2026-10-21**): `Ejercicio` suma `datasetId` (único),
  `equipamiento`, `musculoObjetivo`, `musculosSecundarios[]`, `instrucciones[]` (un paso por elemento) y `mediaId`. Todo opcional o con default: los
  ejercicios del seed y los cargados a mano siguen válidos. Índice en `equipamiento`. `prisma migrate status` da **18/18** y `migrate diff`, 0 diferencias.
- **Traducción y catálogo**: los 1.324 nombres se tradujeron a mano (implementos al final: "Press banca con barra", "Curl de bíceps con mancuernas");
  equipamiento (28) y músculos (59) viven en `prisma/data/glosario-ejercicios.json` y los nombres en `nombres-ejercicios.json`. El generador
  `npm run catalogo:generar -- <dataset>` produce `prisma/data/ejercicios-es.json`; `tests/catalogo/catalogo-datos.test.ts` verifica 1.324 ids/nombres únicos,
  los 8 grupos y que no queden términos sin traducir. Resultado por grupo: Brazos 329, Piernas 286, Espalda 203, Abdomen 169, Pecho 163, Hombros 143,
  Cardio 29, Cuello 2. **P-51** (resuelto en T-050g): las instrucciones venían en español de España y se pasaron a rioplatense.
- **Importador** (`npm run catalogo:importar [-- --dry-run]`): la decisión de qué hacer con cada ejercicio es pura (`planificarImportacion`); la ejecución
  usa lotes (200 `createMany`, 100 `update` por transacción). **Idempotente** por `datasetId`, no pisa nombre/grupo editados por el admin (salvo
  `--sobrescribir-nombres`), no toca ejercicios sin `datasetId` y reporta conflictos de nombre en vez de duplicar. Se corrió el 2026-10-21:
  **1.324 creados**, 0 actualizados; la base quedó con **1.330** ejercicios (los 6 del seed intactos).
- **Media** (`npm run media:convertir -- <dataset>`): GIF → **mp4 H.264** (CRF 26, `yuv420p`, `+faststart`, sin audio) + **jpg** del primer cuadro, en
  `public/ejercicios/<mediaId>.{mp4,jpg}`. Medido: **122,8 MB de GIF → 16,5 MB**. Repetible y a prueba de cortes (escribe `.tmp` y renombra; omite lo ya
  convertido). Solo se versionan mp4/jpg; los GIF están en `.gitignore`. **1.324 pares** presentes. Los mp4 se agregaron al matcher de `src/proxy.ts`
  (antes cada video hacía 2 consultas a la base); como las imágenes, son públicos por URL (relacionado con P-50).
- **UI del admin**: `EjercicioMiniatura` (jpg con `loading="lazy"`), video solo en el detalle, panel `EjercicioDetalle` que pide el ejercicio completo al
  abrirlo (`GET /api/ejercicios/:id`), filtros por grupo y equipamiento, búsqueda por equipamiento/músculo sin tildes, paginación en el cliente de a 50 y
  atribución "© Gym visual — https://gymvisual.com/". El listado ya no trae instrucciones (`omit`), así que baja de ~1.050 KB a ~360 KB.
- **UI del socio**: `GET /api/home-socio/secciones` incluye `mediaId`, equipamiento, músculo e instrucciones; "Mis ejercicios" muestra la animación y
  "Cómo se hace"; "Mi rutina" muestra miniaturas; la atribución aparece una vez por pantalla. Toleran un ejercicio sin media o un archivo que no carga.
- **Licencia (P-50)**: el código/textos del dataset son MIT, pero los GIF/imágenes son **© Gym visual** y no los cubre la MIT: exigen la atribución y no
  pasar de 180×180. Es un pendiente de negocio/compliance, no de código.
- **Ejecución de la sesión (T-050f)**: `EjecucionRutina` muestra, entre el encabezado de la sesión y "Serie X de N", la animación del ejercicio **actual**,
  su músculo principal, un desplegable **"Cómo se hace"** cerrado (para no empujar hacia abajo el registro de series, que el socio usa con las manos ocupadas)
  y la atribución "© Gym visual"; al pasar de ejercicio cambia la animación. Un ejercicio cargado a mano queda igual que antes. Los datos salen de
  `iniciarSesion` y `detalleSesionEnCurso` (`EjercicioDeSesion` suma `mediaId`, `musculoObjetivo` e `instrucciones`, con `null` y `[]` si faltan); la tercera
  consulta con el mismo `include` (`resumenDeSesion`) no los pide porque no arma ejercicios para esa pantalla. Se actualizaron las dos aserciones existentes
  que comparaban el ejercicio completo con `toEqual`, porque el contrato del DTO creció. Verificado con tests de dominio y de la pantalla; no se revisó el
  aspecto en el navegador (el video convive con el encabezado de D-67: conviene mirarlo en el celular).
- **Español rioplatense (T-050g, resuelve P-51)**: las instrucciones del dataset vienen en castellano ("Túmbate", "Mantén", "suelo") y en Argentina
  se dice "Acostate", "Mantené", "piso". `aRioplatense` (`src/domains/ejercicio/rioplatense.ts`, función pura) las convierte y se aplica en
  `construirEjercicioDelCatalogo`, o sea que la conversión queda **en el generador** (`npm run catalogo:generar`) y el dataset original no se toca. Es un
  conversor por reglas pensado para el vocabulario acotado de estas instrucciones, **no un traductor general**. Qué hace: **(1) imperativo de vos**: "Repite"
  → "Repetí", "Haz" → "Hacé", "Mantén" → "Mantené", "Da" → "Dá"; con pronombre pegado, "Ponte" → "Ponete", "Siéntate" → "Sentate", "Levántala" →
  "Levantala". **(2) presente de vos** después de "mientras", "cuando", "si" o "que" (con pronombres o adverbios en medio) y encadenado con "y": "mientras
  bajas" → "mientras bajás". **(3) vocabulario**: suelo → piso, esterilla → colchoneta, tumbado → acostado, "Túmbate" → "Acostate", "jala" → "tirá" (jalar es
  mexicanismo) y balón → pelota (cambia el género: "el balón" → "la pelota"). Los 134 verbos están en un léxico con su infinitivo, de donde salen las formas.
  **Cuándo convierte**: un verbo sin pronombre solo se convierte donde empieza una orden (inicio de paso, tras coma, "y", "luego", "después", "de inmediato", "esta
  vez", "al mismo tiempo"), porque "baja", "planta" o "rueda" también son adjetivo o sustantivo ("la parte baja", "la planta del pie"); con pronombre pegado se
  convierte en cualquier posición. El subjuntivo ("hasta que sientas", "no arquees") y los gerundios quedan como están, igual que en el habla rioplatense.
  "Tomate" no se confunde con "toma" + "te". **Cómo se validó**: tests del conversor (56 casos, incluidos los que aparecieron al revisar el catálogo real) y
  tests de integridad sobre los 7.710 pasos (`tests/catalogo`): todo paso empieza con un imperativo de vos o con un arranque que no es verbo, no queda
  vocabulario de España ni presentes de tú de los verbos más usados. Se revisó a mano una muestra de 45 conversiones en medio de la frase y las 25 con sujeto
  subordinado: sin falsos positivos. Un test del conversor atrapó un error real de una regla propia (encadenar "y" convertía el sustantivo "plantas"), ya corregido.
  **Resultado**: 7.704 de 7.710 pasos cambiaron; los 6 restantes ya eran correctos ("Esta será tu posición inicial."). También cambian 11 nombres ("…con
  pelota medicinal") y el equipamiento "Balón medicinal" → "Pelota medicinal" (13 ejercicios). **Para llevarlo a la base**: `npm run catalogo:importar` actualiza
  las instrucciones y el equipamiento de los 1.324 ejercicios sin tocar los nombres; los 11 nombres nuevos solo se aplican con `--sobrescribir-nombres` (que
  también vuelve a tomar nombre y grupo del catálogo en los demás ejercicios importados). **Límites**: los nombres de los ejercicios no se tocaron salvo
  "balón" (ya eran neutros: "Zancada", "Gemelos", "Peso muerto" se usan en Argentina); la interfaz de la aplicación ya estaba en voseo; el conversor no entiende
  frases fuera de este vocabulario, así que si se agrega otro dataset hay que revisar el resultado (los tests de integridad avisan de un arranque de paso
  desconocido).
- **Verificado**: tests del mapeo, traducción y catálogo; del planificador/importador con base en memoria; del conversor (ffprobe: duración y archivos
  íntegros); de las rutas y de la UI. `tsc` y `eslint` limpios; **224 suites / 3.052 tests**; `npm run build` OK. Migración aplicada y catálogo importado
  contra Supabase (2026-10-21). **No** se revisó el aspecto en el navegador: queda para Fernando.


### D-71 · Músculos de un ejercicio: 18 músculos canónicos y su peso (T-051 parte 1, idea 7 de openGym)
- **Origen**: Fernando (2026-10-21), después de cargar el catálogo (D-70): faltaba el "músculo primario y secundario con volumen por músculo y mapa corporal" de la lista de ideas de openGym. **Con el catálogo
  cargado la mitad del dato ya está**: cada ejercicio trae `musculoObjetivo` y `musculosSecundarios` (D-70), así que esta parte **no necesita schema ni migración**. Idea tomada de openGym como referencia (sus 18
  músculos y el peso menor de los secundarios); la tabla de términos, los nombres y los pesos de respaldo son propios, y **no se copió código** (AGPL-3.0).
- **Problema**: los músculos del catálogo son texto libre y no son parejos: **47 términos distintos** (19 objetivos y 40 secundarios, con repetidos) donde "Hombros", "Deltoides" y "Deltoides posteriores" son lo
  mismo, igual que "Trapecio" y "Trapecios" o "Dorsales" y "Dorsal ancho". Sumar por texto contaría mal y no hay manera de dibujar 47 zonas en un mapa corporal.
- **Decisión**: `src/domains/ejercicio/musculos.ts` (dominio puro) reduce los 47 términos a **18 músculos que se pueden dibujar**, de la cabeza a los pies: trapecios, hombros (deltoides), pecho, espalda, serrato, bíceps,
  tríceps, antebrazos, abdominales, oblicuos, zona lumbar, glúteos, cuádriceps, isquiotibiales, aductores, flexores de cadera, gemelos y tibial. Lo que **no se puede dibujar** (manos, pies, tobillos, estabilizadores del
  tobillo, esternocleidomastoideo y el sistema cardiovascular) da `null` y se descarta. Un término **desconocido lanza** (`musculoDesdeTermino`): que falle el importador y no que el volumen salga mal.
- **Peso de cada músculo**: el objetivo cuenta **1** y cada secundario distinto **0,4**. Dos términos que son el mismo músculo cuentan **una vez** ("Hombros" y "Deltoides" → un solo hombro) y, si un secundario
  coincide con el objetivo, manda el objetivo. El volumen por músculo (`volumenPorMusculo`) es la suma, por ejercicio, de las series de trabajo por ese peso.
- **Sin músculos** (los 6 ejercicios del seed y los que cargue el admin a mano): se usa el **grupo muscular** con un reparto que suma 1, para que un grupo no cuente doble: Pecho → pecho; Hombros → hombros; Cuello →
  trapecios; Brazos → bíceps 0,5 y tríceps 0,5; Espalda → espalda 0,75 y zona lumbar 0,25; Abdomen → abdominales 0,7 y oblicuos 0,3; Piernas → cuádriceps 0,4, isquiotibiales 0,3 y glúteos 0,3.
- **El cardio nunca suma músculos**, aunque el catálogo le anote secundarios (la bicicleta trae cuádriceps, gemelos e isquiotibiales): una serie de cardio no es una serie de fuerza y sumaría volumen que no existió.
  Salió de los datos reales: la primera versión del test suponía que el cardio no traía secundarios y falló.
- **Resiliencia**: `pesosDeMusculos` **descarta** un término raro que aparezca en la base en lugar de lanzar, para que una fila mal cargada no deje sin pantalla al socio. La integridad la cuida un test contra el
  catálogo real (`tests/catalogo/musculos-catalogo.test.ts`), que falla si alguien regenera el catálogo con un término nuevo.
- **Lo que viene** (partes siguientes de T-051): el volumen semanal por músculo calculado desde el historial (series de trabajo, sin calentamientos ni drop sets), el mapa corporal en SVG propio y el rediseño de Stats
  con sus pestañas (Balance muscular, Fatiga y Fuerza) y el filtro de período. **El volumen, el mapa y el filtro de período salieron en D-107; quedan las pestañas Fatiga y Fuerza.**
- **Alternativas descartadas**: sumar por el texto del catálogo (cuenta doble hombros y deltoides); inventar un grupo para lo que no se dibuja (el volumen mentiría); un secundario que pese lo mismo que el objetivo (un
  press de banca contaría igual para el tríceps que para el pecho); migrar los términos a una tabla de músculos (más estructura de la que hace falta mientras el catálogo no cambie).
- **Verificado**: tests de los 18 músculos y sus nombres, de los 47 términos y de los que no se dibujan, del peso (objetivo, secundarios, repetidos, coincidencias, cardio, términos raros), del respaldo por grupo (cada
  grupo suma 1) y del volumen, y contra los **1.324 ejercicios reales**: todos los términos se resuelven, solo seis quedan sin dibujo, todo ejercicio que no es cardio entrena al menos un músculo con el objetivo
  pesando 1 y los 18 músculos están entrenados por algún ejercicio. Pruebas de mutación: con un secundario que pisa al objetivo, con el cardio sumando, con un término desconocido que no lanza, sin mapear un término del
  catálogo y con otro peso para los secundarios, algún test falla.

### D-72 · Modal para agregar ejercicios a una rutina, preparado para el catálogo de 1.330 (T-052, P-52)
- **Origen**: hallazgo al revisar la carga del catálogo (D-70), que Fernando aceptó resolver primero por ser lo más corto (2026-10-22). El modal de `ejercicio-en-rutina-list.tsx` es la pantalla donde más se usa el
  catálogo y había quedado sin preparar.
- **Problema**: dibujaba los 1.330 ejercicios juntos dentro de un cuadro de altura fija, buscaba solo por el texto exacto del nombre y **distinguía tildes** (escribir "biceps" no encontraba "Bíceps"), no filtraba por
  grupo ni equipamiento y no mostraba la miniatura. Además **cancelar no descartaba lo tildado**: al volver a abrir el modal las casillas seguían marcadas.
- **Búsqueda** (`src/domains/ejercicio/busqueda.ts`, dominio puro): no distingue mayúsculas ni tildes; exige **todas las palabras** aunque no estén seguidas ni en orden ("press banca" encuentra "Press de banca con barra");
  y busca en el nombre, el **grupo**, el **equipamiento** y el **músculo objetivo**. El texto normalizado de cada ejercicio se calcula una sola vez (`WeakMap`): se vuelve a buscar con cada tecla sobre más de mil filas.
- **Filtros** por grupo muscular y por equipamiento, con las opciones sacadas del catálogo y ordenadas sin tildes. El de equipamiento solo aparece si hay ejercicios con equipamiento (los cargados a mano no lo tienen).
- **Paginación**: se dibuja de a **50** ("Mostrando 50 de 312 ejercicios" y "Ver más ejercicios"), la misma convención del listado del admin; al cambiar la búsqueda o un filtro se vuelve a la primera página. Sin ese
  límite el modal pintaba 1.330 filas con checkbox.
- **Miniatura y atribución**: cada fila muestra la miniatura del ejercicio y el modal lleva la atribución de la media ("Animaciones © Gym visual") cuando el catálogo la trae, como en el resto de las pantallas (D-70).
- **Selección**: lo que se tilda se **conserva aunque cambie la búsqueda o el filtro** y se cuenta en "Agregar (N)". Cancelar, agregar y Escape dejan el modal **limpio** (selección, búsqueda y filtros).
- **Accesibilidad**: es un diálogo con nombre ("Agregar Ejercicios", `role="dialog"` y `aria-modal`), el buscador recibe el foco al abrir y Escape lo cierra.
- **Lo que no cambia**: el componente padre ya **quita de la lista los ejercicios que están en la rutina**, así que no se ofrecen de nuevo y no hace falta una marca de "ya está". Sin migración ni cambios en la API.
- **Lo que no hace**: no ordena por relevancia (mantiene el orden del catálogo) y no virtualiza la lista (con 50 por página alcanza). El listado del admin conserva su propio filtro, que busca el texto completo y no por
  palabras; unificarlo con `busqueda.ts` es opcional.
- **Alternativas descartadas**: virtualizar la lista (una dependencia más para un problema que la paginación ya resuelve); buscar en el servidor (el modal ya recibe el catálogo completo sin las instrucciones y
  filtrar en el navegador es inmediato); búsqueda aproximada (tolerar errores de tipeo es más de lo que hace falta con filtros y varias palabras).
- **Verificado**: tests del dominio (tildes, mayúsculas, varias palabras, campos, filtros, combinación, nulos, no modifica la lista, opciones) y del modal (búsqueda sin tildes, por palabras y por músculo, filtros,
  opciones, paginación y reinicio, selección conservada, cancelar, Escape, diálogo y foco, miniaturas y atribución, mensajes vacíos). Pruebas de mutación: distinguiendo tildes, exigiendo el texto contiguo, sin el filtro
  de equipamiento, sin volver a la primera página, sin descartar lo tildado al cerrar y sin la atribución, algún test falla. **No** se probó en el navegador con los 1.330 reales: queda para Fernando.

### D-73 · CRUD de máquinas: unicidad en dos capas, estados asignables y cierre de la Etapa 1 (T-053a–T-053n)
- **Origen**: Etapa 1 de "asignación dinámica de ejercicios". Fernando aprobó el alcance y el corte en dos PRs, que después se ejecutaron como slices encadenados. Cierra el CRUD del catálogo de máquinas: dominio puro, repositorio, migración, API, permisos, componentes y la pantalla `/maquinas`, todo ADMINISTRADOR-only.
- **Unicidad en dos capas** (enfoque b):
  - **Capa de la base**: índice único sobre `lower(btrim(nombre)), lower(btrim(ubicacion))` en la migración escrita a mano `20261023120000_maquina_nombre_ubicacion_unique`. Es **race-safe**, insensible a mayúsculas y **sensible a tildes**. Verificado contra la base con `pg_indexes` (`Maquina_nombre_ubicacion_key`).
  - **Capa del repositorio**: una pre-consulta con `unaccent(lower(btrim(...)))`, insensible a mayúsculas y tildes, que devuelve el mensaje amigable `DUPLICATE_NOMBRE_UBICACION`. `P2002` se mapea al mismo código.
  - **Residual aceptado**: dos altas concurrentes cuyos nombres difieren **solo en tildes** pueden pasar ambas pre-consultas, porque el índice no pliega tildes. No es un bug abierto; queda documentado.
- **Qué decidió Fernando y qué propuso el asistente**: en `sdd-explore` el asistente propuso un índice de expresión con `lower(unaccent(...))` (enfoque A). Fernando lo corrigió: `unaccent()` es `STABLE` y Postgres exige `IMMUTABLE` en las expresiones de índice, así que eligió el enfoque **(b)**. La alternativa del wrapper `IMMUTABLE` se rechazó por portabilidad (schema `extensions` y `search_path` de Supabase) y por el riesgo de que un cambio de diccionario invalide el índice.
- **Estados asignables**: solo `DISPONIBLE`, `FUERA_DE_SERVICIO` e `INACTIVA` se pueden escribir. `OCUPADA` se rechaza con 400 `ESTADO_NO_ASIGNABLE` **aunque venga sin cambios**, porque en etapas posteriores se deriva de las sesiones `EN_CURSO`; nunca se escribe a mano.
- **Borrado**: la baja normal es `INACTIVA`; el borrado físico se permite hoy y la función pura `puedeEliminar(maquina, { ejerciciosAsociados })` devuelve `{ permitido, motivo }`, de modo que la Etapa 2 puede bloquearlo con 409 `DELETE_BLOCKED_EJERCICIOS` pasando el conteo real. La Etapa 1 pasa `0`.
- **Pantalla**: `/maquinas` es solo para ADMINISTRADOR, con el formulario en modal (`useModalA11y`), `ConfirmDialog` y el mensaje del servidor visible en un 409.
- **Seed**: "Polea alta" pasa de `OCUPADA` a `DISPONIBLE`. El seed solo inserta máquinas cuando la tabla está vacía, así que las bases ya sembradas se corrigen desde `/maquinas`.
- **Verificado**: suite completa **240 suites / 3382 tests** en verde, integración **26/26**, `tsc`/`eslint`/`build` en verde, migración aplicada **19/19**, índice verificado con `pg_indexes`, smoke de 15 pasos en verde y pantalla probada en el navegador por Fernando (backend y pantalla aprobados).

### D-74 · Asignación dinámica de ejercicios: M2M explícito, reemplazo total y paginación opt-in (T-054a–T-054q)
- **Origen**: Etapa 2 de "asignación dinámica de ejercicios". Fernando aprobó el alcance y el plan de slices; CP1–CP3 quedaron aprobados por el revisor externo (CP3, con la pantalla ya probada en el navegador por Fernando).
- **M2M explícito** `EjercicioMaquina` (tabla de unión con `id` propio), siguiendo el precedente `Rutina → EjercicioEnRutina`:
  - Único compuesto `@@unique([maquinaId, ejercicioId])` más un índice por cada lado.
  - `onDelete: Cascade` en las **dos** relaciones (ejercicio y máquina). La migración `20261024120000_ejercicio_maquina` es aditiva y escrita a mano (sin `DROP` ni `ALTER`, FKs inline); nunca se corre `prisma migrate dev` contra la base compartida.
  - **Por qué el `Cascade` del lado del ejercicio no debilita el borrado**: borrar un ejercicio ya está bloqueado por las relaciones `Restrict` existentes (`EjercicioEnRutina`, `RegistroDeProgreso`), así que la asociación nueva **no** agrega un camino `DELETE_BLOCKED_ASSIGNED`. Borrar una máquina sí se bloquea en el handler con el **conteo real** de asociaciones, de modo que el `Cascade` del lado de la máquina solo actúa cuando no hay filas o cuando una baja ya pasó la guarda.
- **Qué decidió Fernando y qué propuso el asistente**: en `sdd-explore` el asistente propuso un máximo de **50** ejercicios por máquina; Fernando fijó **100**. Fernando también exigió el chequeo temprano de máximo/duplicados **antes** de `obtenerEjerciciosExistentes`, para no consultar la base cuando la entrada ya es inválida. El join explícito con `Cascade` en ambos lados lo propuso el asistente y Fernando lo aprobó. La asociación permisiva y el `PUT` de reemplazo total fueron decisiones de Fernando.
- **Asociación permisiva**: un ejercicio sin ninguna máquina es válido y nunca espera. La relación no es obligatoria.
- **Se administra desde la máquina**: `GET`/`PUT /api/maquinas/[id]/ejercicios`, con `PUT` de **reemplazo total** del conjunto, solo ADMINISTRADOR y auditoría `MODIFICACION` best-effort (un fallo de auditoría no cambia la respuesta). `getById` corre primero, así que una máquina inexistente es 404 antes de validar el cuerpo.
- **Máximo 100**: `MAX_EJERCICIOS_POR_MAQUINA = 100` y el mensaje de `VALIDATION_MAX_EJERCICIOS` se interpola desde la constante. Orden de validación **duplicados → máximo → inexistentes**; el pre-chequeo `validarAsignacionPrevia` rechaza duplicados/máximo antes de la consulta y no duplica la validación del dominio.
- **Baja de máquina**: el handler usa `contarEjerciciosAsociados(id)`; con asociaciones responde 409 `DELETE_BLOCKED_EJERCICIOS` y con 0 conserva el borrado físico. `puedeEliminar` no cambió.
- **Paginación opt-in** en `GET /api/ejercicios`: `limit` 1–50 y `offset` ≥ 0, con defaults 20/0 **solo cuando la paginación está activa**. Sin `limit` ni `offset` el endpoint devuelve todo, para no romper `/ejercicios` (que pagina en el cliente de a 50). El delta de `ejercicios-crud` se reconcilió a esta redacción.
- **UI**: fila expandida de la máquina con carga diferida (loading, vacío y error con reintento) y modal accesible de asignación con búsqueda debounced sin tildes, página de 50, "Ver más" solo cuando la última página vino completa, y un `Set` de selección que persiste entre páginas y búsquedas, incluidos los ya asignados fuera de página ("N seleccionados"). Guardar hace el reemplazo total, avisa el éxito y refresca la fila.
- **Verificado**: suite completa **243 suites / 3491 tests** en verde (`npm test`); migración **20/20** aplicada en Supabase el 2026-10-25; suite de integración corrida por Fernando; pantalla probada en el navegador por Fernando y aprobación del revisor externo.

### D-75 · Predicado propio del motor
- **Origen**: Fernando.
- **Contexto**: `OCUPADA` tiene dos lecturas en el proyecto (`home-interno` la trata como no disponible; el motor, como usable si es un estado heredado).
- **Decisión**: el motor define `esMaquinaUsable` (`DISPONIBLE` y `OCUPADA` usables; `FUERA_DE_SERVICIO` e `INACTIVA` no) y **no** reutiliza el filtro de `home-interno.ts`. Se exporta para el test dedicado (13a–13d).
- **Por qué**: la ocupación real proviene del `ocupante` de la entrada, no del estado persistido.

### D-76 · Unidades = filas de `Maquina`
- **Origen**: Fernando.
- **Contexto**: el esquema no tiene campo `unidades`/`cantidad`.
- **Decisión**: cada unidad física es una fila distinta; el motor trabaja con candidatos por `Maquina.id` y trata dos unidades del mismo tipo como candidatos independientes.
- **Por qué**: refleja el modelo de datos real (verificado en explore) y el escenario 4 lo asercciona.

### D-77 · Motivos de bloqueo como códigos
- **Origen**: Fernando; la eliminación del código muerto fue una propuesta de la IA aceptada en el diseño.
- **Contexto**: dos estilos de "motivo" conviven (código en `oferta-reactivacion.ts`, texto en `progresion-ejercicio.ts`).
- **Decisión**: literal union tipada (`MotivoBloqueo`), sin texto legible; el mapeo a mensajes queda en Etapa 4. Los tests aserccionan contra el código. **Desvío de spec registrado**: `SIN_MAQUINAS_ASOCIADAS` se elimina del union emitido porque jamás se emite (candidatos vacíos → espera 0, no bloqueo); mantener un código inalcanzable contradice la regla de no conservar código muerto. El vocabulario del spec quedó en los mismos tres códigos.
- **Por qué**: los códigos estables mantienen el dominio libre de texto de usuario y el mapeo queda en la capa que lo necesita.

### D-78 · Desempate determinista en tres niveles
- **Origen**: Fernando.
- **Contexto**: `orden` tiene `@default(0)`, lo que genera empates frecuentes.
- **Decisión**: (a) menor `orden`, (b) posición en la lista de entrada, (c) `id` ascendente. Se implementa como **un único comparador** `compararPorOrdenPosicionId` reutilizado por "recomendado" (como desempate tras espera) y por "siguiente en orden" (como clave primaria), cumpliendo el requisito de "mismo criterio para ambos".
- **Por qué**: garantiza determinismo total.

### D-79 · Validación de entrada en dominio
- **Origen**: Fernando.
- **Contexto**: defensa en profundidad; el motor no confía en la base ni en capas superiores.
- **Decisión**: `series ≥ 1`, `descanso ≥ 0`, `segundosEjecucionSerie > 0`, sin excepción, sin cálculo parcial y **antes** del control de lista vacía. La variante `invalido` del union lo materializa (D-81).
- **Por qué**: mismo patrón que `maquina.ts`.

### D-80 · Ubicación y forma del módulo
- **Origen**: IA, aprobada.
- **Contexto**: el módulo es pequeño y cohesivo, y el guardián de dominios puros escanea `src/domains/**`.
- **Decisión**: `src/domains/asignacion/motor-espera.ts` como archivo único (tipos + función + predicado), cero imports de infraestructura.
- **Por qué**: el guardián queda verde sin excepciones nuevas.

### D-81 · Resultado como unión discriminada única con `invalido`
- **Origen**: IA, aprobada.
- **Contexto**: se necesitaba una función total que no lanzara y no devolviera dos formas de resultado distintas.
- **Decisión**: `ResultadoMotor = invalido{errores} | exito | sin_opciones | vacio`.
- **Por qué**: función total, sin flags sueltos, sin excepción, sin cálculo parcial.

### D-82 · `descanso` per-actor
- **Origen**: IA, aprobada.
- **Contexto**: la spec refina `Ocupante` y `ColaMiembro` para llevar su propio `descanso` (a diferencia de explore/proposal, que solo llevaban `series`/`seriesRestantes`).
- **Decisión**: el ocupante y cada miembro de cola llevan `descanso` propio; la fórmula usa el del actor, no el del ejercicio pendiente.
- **Por qué**: cada actor está haciendo un ejercicio distinto con su propia prescripción; el `descanso` del ejercicio pendiente se valida pero **no** participa del cálculo de espera.

### D-83 · Candidato ausente en `maquinas`
- **Origen**: IA, aprobada.
- **Contexto**: los `candidatos` de un ejercicio pueden apuntar a un `Maquina.id` que no vino en la entrada.
- **Decisión**: un id de candidato que no está en `maquinas` se trata como no usable (no throw) y **no aporta estado** a la clasificación del motivo. Si todos los candidatos están ausentes, el motivo es `SIN_MAQUINA_USABLE` (fallback).
- **Por qué**: regla total y determinista ante ids colgantes. La regla y sus dos consecuencias (`[idAusente, INACTIVA]` → `TODAS_INACTIVAS`; todos ausentes → `SIN_MAQUINA_USABLE`) quedaron reflejadas en el spec, sección "Bloqueo y códigos de motivo".

### D-84 · `Sugerencia.maquinaId`
- **Origen**: IA, aprobada.
- **Contexto**: la recomendación decía qué ejercicio hacer y cuánto esperar, pero no en qué máquina reservar.
- **Decisión**: `Sugerencia` lleva `maquinaId: string | null` con la unidad elegida del ejercicio.
- **Por qué**: la Etapa 4 reserva un lugar en la cola de esa máquina y la Etapa 5 le indica al socio a qué máquina caminar. `maquinaId` es `null` solo cuando el ejercicio no tiene candidatas (`candidatos = []`); si hay candidatas, siempre es el `id` de una unidad usable.

### D-85 · Desempate de máquina
- **Origen**: IA, aprobada.
- **Contexto**: un ejercicio puede tener varias unidades usables con la misma espera.
- **Decisión**: entre las candidatas usables del mismo ejercicio se elige (1) menor espera, (2) en empate la que aparece primero en `candidatos`, (3) en empate `id` ascendente (defensivo).
- **Por qué**: determinista y estable frente a cambios de orden de entrada que controla el llamador; no depende del orden de iteración de un `Map` ni del orden de la lista de máquinas del gimnasio.

### D-86 · Se valida también el `descanso` de ocupante y de cada miembro de cola
- **Origen**: IA, aprobada.
- **Contexto**: la corrección de implementación de T-055a detectó que `normalizarDescanso` en `src/api/rutinas.ts` **no recorta negativos** (`Number.isFinite(-5)` es `true`), así que un `descanso` negativo puede llegar a la base y, desde ahí, al motor.
- **Decisión**: además de `series`/`descanso` del ejercicio pendiente y `segundosEjecucionSerie`, se valida `descanso >= 0` del ocupante y de cada miembro de la cola; `series` y `seriesRestantes` de los actores **no** se validan (la spec no lo pide).
- **Por qué**: un `descanso` negativo produciría una espera menor que la real y rompería la garantía conservadora. Es la única validación agregada respecto de la spec.

### D-87 · Validación numérica estricta y `duracionDeEjercicio` única
- **Origen**: IA, aprobada por Fernando (ajuste pedido por la revisión externa del código ya pusheado).
- **Contexto**: un ocupante con `seriesRestantes = 0` producía espera negativa (`0×60 + (0−1)×descanso`); `NaN`/`Infinity` pasaban todos los controles porque las comparaciones de rango dan `false`; `orden` no se validaba; la fórmula de duración estaba duplicada entre ocupante y cola.
- **Decisión**: `Number.isFinite` sobre todos los números de la entrada **antes** de los rangos (`orden`, `series`, `descanso`, `seriesRestantes`, `segundosEjecucionSerie`); `seriesRestantes ≥ 1` y `series ≥ 1` en la cola; extraer `duracionDeEjercicio(series, descanso, segundosPorSerie)` y usarla en ambos casos. Quien arma la entrada **no** debe incluir como ocupante a un socio con 0 series restantes: eso significa que la máquina está libre.
- **Por qué**: la espera negativa y el `NaN` rompen la garantía conservadora y la recomendación; la duplicación de la fórmula es un riesgo de divergencia.
- **Dónde**: `src/domains/asignacion/motor-espera.ts`, `motor-espera.nucleo.test.ts`, escenarios 24–26 del spec.

### D-107 · Balance muscular: volumen por músculo, mapa corporal y filtro de período (T-051 parte 2, inspirado en openGym)
- **Origen**: Fernando (2026-10-23): "seguí con lo que falta de músculos". Sobre la taxonomía de D-71 se hace la parte que se ve: cuántas series de trabajo hizo el socio por músculo, con un mapa corporal. Idea
  tomada de openGym como referencia (su "balance muscular" por series trabajadas y el filtro Semana, 30 días, 90 días y Todo); **no se copió código ni los dibujos** (AGPL-3.0).
- **Dónde vive**: una tarjeta **"Balance muscular" dentro de "Mi progreso"**, debajo del título y antes de los ejercicios, y no una pantalla "Stats" nueva: no se duplica la navegación del portal y la tarjeta queda
  donde el socio ya mira su evolución. Las 4 tarjetas de números, el heatmap de 12 meses y las pestañas Fatiga y Fuerza del rediseño de Stats quedan para una parte 3. Si la tarjeta falla, el resto de la página sigue.
- **Períodos**: Semana, 30 días, 90 días y Todo. Son **los últimos N días contando hoy** (en hora del gimnasio), no la semana de calendario: así "semana" siempre cubre 7 días y se puede comparar con la anterior sin que
  el lunes parezca vacío.
- **Qué cuenta** (`balanceMuscularDelSocio`): una consulta agrupada cuenta las **series de trabajo por ejercicio** en el período, **sin calentamientos ni drop sets** (no son series de la rutina: D-62 y D-67), y otra trae
  los músculos de esos ejercicios. El volumen sale de `volumenPorMusculo` (D-71: el objetivo cuenta 1 y cada secundario 0,4). El **cardio no suma** ni al volumen ni al total de series. "Series de trabajo" del
  resumen son las **reales**; la lista por músculo usa las **ponderadas** (con un decimal), por eso la tarjeta aclara que un músculo que acompaña cuenta 0,4.
- **Intensidad**: es **relativa al músculo más trabajado del período** (que vale 1) y se traduce a 5 niveles de color; no se compara con un objetivo de series semanales por músculo, porque Arnold no tiene una
  recomendación de volumen y no corresponde inventarla. El "balance" es comparar músculos entre sí. Con el mismo volumen manda el orden del cuerpo, de la cabeza a los pies, para que el resultado sea estable.
  Los músculos sin trabajar se listan aparte ("Sin trabajar en este período: …").
- **API**: `GET /api/home-socio/musculos?periodo=semana|30d|90d|todo`, **solo el SOCIO y sobre sus propios datos**: la identidad sale del token y un `socioId` en la URL se ignora. Sin `periodo` usa la semana; uno que
  no existe da 400 (`INVALID_PERIODO`). `Cache-Control: no-store`. **Endpoint propio** y no un campo más de `/api/home-socio/secciones`: ese payload lo piden todas las secciones y no deberían pagar el cálculo.
  Cuelga de `/api/home-socio`, así que la matriz de roles ya cubre la ruta; la ruta repite la regla (solo SOCIO, como `secciones`).
- **Mapa corporal**: SVG propio (no hay librería de gráficos). Un cuerpo esquemático de frente y de espalda con **18 zonas**, los pares espejados; los músculos que se ven de los dos lados (hombros, trapecios,
  antebrazos) se colorean igual en las dos vistas. La **geometría es un dato puro y probado** (`mapa-corporal.ts`: todo cabe en el dibujo, cada músculo se dibuja, frente a la izquierda y espalda a la derecha) y el
  componente solo dibuja. No pretende ser anatómico: deja ver de un vistazo qué zonas se trabajaron.
- **Accesibilidad**: el color solo no alcanza. El mapa es una imagen con una descripción en palabras ("Más trabajados: Pecho 8 series, …"), cada zona trabajada dice sus series al pasar el mouse y la **lista por músculo
  tiene todos los números**. Los botones de período usan `aria-pressed`.
- **Carga y errores**: cada cambio de período pide los datos al servidor. Mientras llegan **no queda a la vista el balance de otro período**, y una respuesta que llega tarde de un período anterior **se ignora** (se
  muestra solo el resultado de la clave actual). Un error 5xx muestra un texto propio, nunca el detalle del servidor (`handleApiError`), y se puede reintentar; un error no impide cambiar de período.
- **Lo que no hace**: no sugiere cuántas series hacer, no compara un período contra el anterior y no muestra la evolución día a día; tampoco fatiga ni fuerza relativa (parte 3).
- **Alternativas descartadas**: sumar el balance al payload de `secciones` (lo pagarían todas las páginas del portal); la semana de calendario (el lunes quedaría vacío); medirlo contra un volumen "recomendado" por
  músculo (sin base en el proyecto); dibujar el mapa con una librería o copiar los trazos de openGym (dependencia de más, y AGPL-3.0).
- **Verificado**: tests de los períodos (hora del gimnasio), del volumen ordenado y de los niveles, de la consulta (sin calentamientos ni drops, límite de fecha, cardio, ejercicio sin músculos, ejercicio borrado), de la
  ruta (401, 403 para el staff, 404, 400, período por defecto, `socioId` ignorado, `no-store`, 500), del mapa (geometría, descripción, colores) y de la tarjeta (carga, resumen, lista, barras, períodos, respuesta tardía,
  errores) y de su integración en la página. Pruebas de mutación: con la semana de 8 días, con los drops en la consulta, con el cardio en el total, sin ordenar, con el nivel redondeando hacia abajo, sin validar el
  período, sin ignorar respuestas viejas, mostrando el período anterior y sin colorear el mapa, algún test falla. **No** se probó en el navegador: queda para Fernando, en especial cómo se ve el cuerpo esquemático.

---

### D-88 · El cálculo se dispara en el check-in y en dos momentos más
- **Origen**: Fernando (propuesta, decisión 1).
- **Contexto**: el motor de Etapa 3 no tenía llamante; el check-in es el único evento compartido entre recepción y puerta.
- **Decisión**: la reserva provisional se crea en el check-in permitido, con rutina activa, y se recalcula al iniciar rutina y al completar cada ejercicio.
- **Por qué**: anclar en `evaluarYRegistrarAcceso` evita duplicar lógica entre rutas; los tres momentos cubren la operación completa.
- **Dónde**: `src/api/acceso.ts`, `src/domains/asignacion/orquestacion.ts`, `src/domains/sesion/sesion-de-entrenamiento.ts`.

### D-89 · La reserva vence a los 15 minutos, configurable
- **Origen**: Fernando (propuesta, decisión 2).
- **Contexto**: sin vencimiento, un socio que hace check-in y se va bloquea la cola.
- **Decisión**: `venceEn = creadaEn + minutosVencimientoReserva × 60 000 ms`, con 15 por defecto y `0` como vencimiento inmediato. `venceEn` es inmutable.
- **Por qué**: el vencimiento perezoso libera la cola sin job; el snapshot evita que un cambio de configuración reescriba reservas históricas.
- **Dónde**: `AsignacionDeEjercicio.venceEn`, `src/domains/asignacion/orquestacion.ts`, spec `asignacion-orquestacion`.

### D-90 · Tres parámetros nuevos en `/configuracion`
- **Origen**: Fernando (propuesta, decisión 3; ampliada con la ventana de inactividad por la revisión externa).
- **Contexto**: el motor necesita la duración de serie, la vigencia de reserva y la ventana de actividad de una sesión sin hardcodearlas.
- **Decisión**: `segundosEjecucionSerie` (entero, default 60, rango 1–3600), `minutosVencimientoReserva` (entero, default 15, rango 0–1440) y `minutosInactividadSesion` (entero, default 30, rango 1–1440), por el patrón D-54.
- **Por qué**: reutiliza lector único, validación, auditoría y panel ya probados; no crea un segundo lector.
- **Dónde**: `src/domains/configuracion/configuracion.ts`, `src/lib/configuracion.ts`, `src/app/configuracion/page.tsx`.

### D-91 · Solo se calcula para socios con rutina activa
- **Origen**: Fernando (propuesta, decisión 4).
- **Contexto**: el motor necesita ejercicios pendientes; sin rutina activa no hay nada que calcular.
- **Decisión**: sin `RutinaAsignada.activa = true`, el check-in y la sesión se comportan exactamente como hoy y no se invoca el motor.
- **Por qué**: evita ruido, consultas y reservas inútiles; conserva la retrocompatibilidad.
- **Dónde**: `calcularYReservar` (gate `tieneRutinaActiva`), `member-access-check`.

### D-92 · Flujo obligatorio `ACEPTAR` / `ESPERAR`
- **Origen**: Fernando (propuesta, decisión 5 y 6).
- **Contexto**: el flujo obligatorio es el objeto de la tesis; permitir elegir máquina lo invalidaría.
- **Decisión**: el socio solo acepta la recomendación vigente o espera el orden de rutina. No hay tercera opción ni elección libre de máquina. La reasignación por instructor queda en Etapa 5 (P-61).
- **Por qué**: acota el alcance y mantiene medible la comparación motor vs. orden de rutina.
- **Dónde**: `POST /api/asignaciones/decidir`, `src/domains/asignacion/orquestacion.ts`; `EN_CURSO → CANCELADA` no se implementa.

### Propuestas de la IA adoptadas por el diseño

### D-93 · Tabla `AsignacionDeEjercicio` con cuatro estados persistidos
- **Origen**: IA, adoptada.
- **Contexto**: la reserva existe antes de la sesión y debe vencer sin contaminar `SesionDeEntrenamiento`.
- **Decisión**: modelo `AsignacionDeEjercicio` y enum `EstadoAsignacion` con `RESERVADA | EN_CURSO | COMPLETADA | CANCELADA`. `VENCIDA` no se persiste: se deriva con `estado = RESERVADA AND venceEn <= ahora`.
- **Por qué**: evita un valor de enum inalcanzable y una escritura en caliente que el sistema no necesita; separa reserva y sesión.
- **Dónde**: `prisma/schema.prisma`, migración `20261026120000_asignacion_ejercicio`.

### D-94 · `esperaSegundos` y `ahorroSegundos` como instantánea inmutable
- **Origen**: IA, adoptada.
- **Contexto**: la tesis necesita saber qué espera y ahorro calculó el sistema en el momento de decidir.
- **Decisión**: enteros no nulos, escritos al crear la reserva y nunca recalculados al leer ni al cambiar la configuración. Las filas `EN_CURSO` por orden de rutina usan `0/0`.
- **Por qué**: mezclar la medición histórica con el estado actual rompería la comparación; `0/0` es la única representación no nula para una ejecución sin decisión del motor.
- **Dónde**: `AsignacionDeEjercicio`, `src/domains/asignacion/orquestacion.ts`, spec de persistencia.

### D-95 · Advisory lock global de la instalación
- **Origen**: IA, adoptada (el spec de persistencia la fija).
- **Contexto**: dos check-in concurrentes pueden elegir la misma máquina; el unique parcial rompería la cola.
- **Decisión**: `pg_advisory_xact_lock(880000001)` al inicio de la transacción de cálculo+reserva, antes de leer, con una clave constante global.
- **Por qué**: la máquina ganadora solo se conoce después de calcular; un lock por máquina no puede adquirirse antes de la lectura. La instalación es un único gimnasio, así que no fragmenta nada.
- **Dónde**: `AsignacionRepository.enTransaccionBloqueada`, prueba `asignacion-concurrencia.integration.test.ts`.

### D-96 · Una reserva activa por socio sin índice único parcial
- **Origen**: IA, adoptada.
- **Contexto**: el spec permite defensa en profundidad con un unique parcial.
- **Decisión**: se enforcea con el lock + cancelar las `RESERVADA` no vencidas + insertar, en una transacción. No se crea índice único parcial.
- **Por qué**: el predicado de un índice parcial debe ser inmutable; `venceEn > now()` no se puede expresar y un `WHERE estado = 'RESERVADA'` bloquearía al socio con una reserva vencida no reemplazada.
- **Dónde**: `cancelarReservasActivas` + `crearReserva`, `asignacion-repositorio.ts`.

### D-97 · Ocupación derivada de sesiones y filas `EN_CURSO`
- **Origen**: IA, adoptada.
- **Contexto**: `Maquina.estado = OCUPADA` nunca se escribe (D-73); la ocupación real debe salir de la sesión.
- **Decisión**: ocupante = sesión `EN_CURSO` con fila `EN_CURSO` sobre la máquina cuyo `ejercicioId` coincide con `ejercicioActualId`, o —sin fila— con exactamente una máquina candidata. `seriesRestantes` descuenta solo `NORMAL`/`HASTA_EL_FALLO` dentro de `1..series`; `< 1` excluye al ocupante.
- **Por qué**: mantiene la coherencia con D-73/D-87 y evita una segunda fuente de verdad para el estado de la máquina.
- **Dónde**: `leerEntradaMotor`, spec de persistencia (limitación declarada para 0 o varias candidatas sin fila).

### D-98 · Timeout de cálculo de 2 segundos
- **Origen**: IA, adoptada.
- **Contexto**: el check-in no puede esperar indefinidamente; `after` no está verificado en Vercel.
- **Decisión**: `TIMEOUT_CALCULO_MS = 2000` como `timeout` de la transacción interactiva, `maxWait = 1000`, y carrera externa a 2250 ms como red de seguridad.
- **Por qué**: el cálculo normal es rápido; 2 s acota la peor latencia sin dejar la transacción abierta ni el lock retenido (Prisma aborta al vencer).
- **Dónde**: `src/domains/asignacion/orquestacion.ts`, `asignacion-repositorio.ts`, `member-access-check`.
- **Ver D-110**: el tope es configurable por entorno.

### D-99 · Matriz de permisos de `/api/asignaciones`
- **Origen**: IA, adoptada.
- **Contexto**: el flujo obligatorio lo decide el socio; el personal solo necesita lectura para la Etapa 5.
- **Decisión**: SOCIO `GET`+`POST` sobre lo propio; ADMINISTRADOR e INSTRUCTOR solo `GET` (con `socioId` obligatorio); RECEPCIONISTA `403`. La entrada explícita de ADMINISTRADOR recorta el comodín para impedir `POST`.
- **Por qué**: mínima superficie, coherente con el flujo obligatorio y con el test de consistencia matriz/handler.
- **Dónde**: `src/lib/authorization.ts`, rutas `src/app/api/asignaciones/**`, `asignacion-api`.

### D-100 · Se rechaza `after()`; espera acotada
- **Origen**: IA, adoptada.
- **Contexto**: `after` de Next 16 requiere `waitUntil` en serverless y Vercel no está verificado (P-28).
- **Decisión**: `await` acotado con timeout en el servicio; no se usa `after` en esta etapa.
- **Por qué**: es seguro y testeable hoy; la decisión es local al servicio y se puede revisitar cuando P-28 cierre, sin tocar el motor ni la tabla.
- **Dónde**: `src/api/acceso.ts` (gancho), `src/domains/asignacion/orquestacion.ts`.

### D-101 · El ocupante usa la rutina de su sesión, no la rutina activa actual
- **Origen**: IA, adoptada.
- **Contexto**: una sesión `EN_CURSO` puede sobrevivir a la desactivación de la rutina asignada; su prescripción (`series`, `descanso`) debe ser la que está ejecutando.
- **Decisión**: para ocupantes se usa `sesion.rutinaAsignada.rutina`; para la cola se usa la rutina activa del miembro que reservó, como fija el spec.
- **Por qué**: usar la rutina activa actual para un ocupante con otra rutina subestimaría o sobreestimaría `seriesRestantes` y el descanso.
- **Dónde**: `leerEntradaMotor` (paso 7 y 8).

### D-102 · Regla determinista 404 vs 409 en `decidir`
- **Origen**: IA, adoptada.
- **Contexto**: el spec distingue "nunca existió" de "venció o se canceló entre la lectura y la decisión", pero el `POST` no recibe el id de la reserva.
- **Decisión**: sin sugerencia vigente, se mira la última fila del socio por `creadaEn desc`. `RESERVADA` (vencida o sin máquina) → `409 SIN_SUGERENCIA_VIGENTE`; `CANCELADA` creada dentro de `minutosVencimientoReserva` (ventana inclusiva: `creadaEn >= ahora − ventana`, igual que D-105) → `409`; cualquier otro caso → `404 SIN_SUGERENCIA`.
- **Por qué**: es determinista con el `ahora` inyectado, acota el 409 a una ventana y evita un 409 eterno tras un `ESPERAR` antiguo.
- **Dónde**: `decidirSugerencia`, `src/api/asignaciones.ts`, `asignacion-api`.

### D-103 · Guarda de capacidad en la integración de sesión
- **Origen**: IA, adoptada.
- **Contexto**: los tests existentes de sesión mockean Prisma sin los modelos nuevos; el camino sin asignaciones debe ser idéntico y los tests deben quedar verdes sin ediciones.
- **Decisión**: `esClienteConAsignaciones(db)` detecta `asignacionDeEjercicio` y `ejercicioMaquina`; sin ellos, el adaptador es no-op. Con ellos, la integración corre y los errores reales se propagan donde la sesión debe ser atómica.
- **Por qué**: preserva la retrocompatibilidad, permite desplegar el código antes de la migración y evita un mock frágil; en producción el modelo existe siempre.
- **Dónde**: `src/domains/sesion/integracion-asignaciones.ts`, `sesion-de-entrenamiento.ts`.

### D-104 · Dos migraciones aditivas separadas
- **Origen**: IA, adoptada.
- **Contexto**: la migración de la tabla debe tener 0 `DROP`/`ALTER` (AC-413); la de configuración necesita `ALTER TABLE ADD COLUMN` (AC-504).
- **Decisión**: `20261026120000_asignacion_ejercicio` (tipo + tabla + índices + FKs inline) y `20261026120500_asignacion_configuracion` (tres columnas con default).
- **Por qué**: cada archivo cumple su criterio de revisión sin mezclar una tabla nueva con un `ALTER` a una tabla existente.
- **Dónde**: `prisma/migrations/`.

### D-105 · Corte de inactividad para ocupantes
- **Origen**: IA, adoptada.
- **Contexto**: una sesión abandonada en `EN_CURSO` bloquea una máquina para siempre; la base de desarrollo tiene sesiones `EN_CURSO` antiguas. La consulta de ocupantes tomaba toda sesión `EN_CURSO` con `ejercicioActualId`, sin corte de edad.
- **Decisión**: una sesión o fila `AsignacionDeEjercicio` en `EN_CURSO` cuenta como ocupante solo si tuvo actividad en los últimos `minutosInactividadSesion` minutos (default 30). La actividad es el `RegistroDeProgreso` más reciente, con `horaInicio`/`creadaEn` como respaldo; la comparación es inclusiva (`>=`). `ahora` y el parámetro se inyectan al plan de lectura.
- **Por qué**: libera máquinas de sesiones fantasma sin job de limpieza, conserva el determinismo con reloj inyectado y aplica la misma regla a las dos fuentes de ocupación.
- **Dónde**: `leerEntradaMotor` (paso 7), `LecturaEntrada`, `src/domains/asignacion/orquestacion.ts`, spec `asignacion-ejercicio-persistencia`.

### D-106 · `ejercicioId` con `ON DELETE CASCADE`
- **Origen**: IA, adoptada.
- **Contexto**: con `Restrict`, un ejercicio con cualquier asignación se volvía indeletable y el mapeo P2003 existente producía el mensaje equivocado (`DELETE_BLOCKED_ASSIGNED`). El borrado de un ejercicio con uso real ya está bloqueado por `RegistroDeProgreso` y `EjercicioEnRutina`.
- **Decisión**: la FK `AsignacionDeEjercicio.ejercicioId` usa `ON DELETE CASCADE` en Prisma y en la migración. Eliminar un ejercicio sin progreso ni filas de rutina elimina sus asignaciones y el ejercicio.
- **Por qué**: la cascada solo alcanza asignaciones de ejercicios nunca ejecutados; evita el bloqueo artificial y el mensaje incorrecto sin perder historial de ejercicios usados.
- **Dónde**: `prisma/schema.prisma`, migración `20261026120000_asignacion_ejercicio`, integración de persistencia (T-056c).

### D-108 · Ocupante sin fila `EN_CURSO`: solo se asigna a una máquina si es la única candidata
- **Origen**: revisión de CP2, adoptada.
- **Contexto**: D-97 declara la regla, pero la consecuencia quedó solo en su línea "Dónde". Una sesión `EN_CURSO` sin fila `EN_CURSO` no dice qué máquina está usando (por ejemplo, el socio avanzó por orden de rutina sin pasar por una reserva aceptada).
- **Decisión**: si el ejercicio actual tiene exactamente una candidata en `EjercicioMaquina`, esa máquina se marca ocupada. Con 0 o con 2+ candidatas, el ocupante no se asigna a ninguna máquina y esa sesión no aporta ocupación.
- **Consecuencia**: el motor puede ver libre una máquina que en realidad está ocupada y subestimar la espera. Es un límite conocido, no un defecto; el error va hacia "menos espera".
- **Por qué**: asignar a la máquina equivocada inventaría esperas falsas sobre una máquina libre; sin dato real no se adivina.
- **Mitigación pendiente**: evaluar en T-056g que el adaptador de sesión registre una fila `EN_CURSO` con `maquinaId` siempre que la máquina sea conocida.
- **Dónde**: `aplicarOcupantes` (`asignacion-ocupacion.ts`), spec de persistencia, D-97.

### D-109 · `decidirSugerencia` devuelve `contenido` ante ERROR o TIMEOUT
- **Origen**: CP3, adoptada.
- **Contexto**: el spec de API exige que un fallo de persistencia en `POST` devuelva 500 `SERVER_ERROR` (AC-484); sin una variante de error, la única salida era `sin_sugerencia` (404/409), que miente sobre la causa.
- **Decisión**: `ResultadoDecision` incluye `{ tipo: "contenido"; motivo: "ERROR" | "TIMEOUT" }`; la función no lanza y el handler lo mapea a 500.
- **Por qué**: es el mismo patrón que `ResultadoOrquestacion`; la excepción no atraviesa capas.
- **Alternativa descartada**: que `decidirSugerencia` lance y el handler mapee.
- **Dónde**: `orquestacion.ts`, §7 de este diseño, spec `asignacion-api`.

### D-110 · Tope del cálculo configurable por entorno
- **Origen**: IA, adoptada tras el smoke manual.
- **Contexto**: contra una base remota (Supabase) desde una máquina local, el cálculo del check-in supera los 2000 ms, el motor devuelve `TIMEOUT` y no se crea reserva; subiendo el tope a 20 s a mano todo el flujo funciona.
- **Decisión**: `ASIGNACION_TIMEOUT_CALCULO_MS` (entero, 500–30000, por defecto 2000) y `ASIGNACION_MAX_WAIT_TRANSACCION_MS` (mismo criterio, por defecto 1000). Los lee `src/lib/asignacion-timeouts.ts` y llegan a la orquestación por parámetro; el dominio nunca lee `process.env`.
- **Por qué**: en producción, con la base cerca, el valor por defecto alcanza; en desarrollo o demos con base remota, no. Un valor inválido cae al default sin lanzar: la configuración nunca rompe el check-in.
- **Alternativa descartada**: fijar un tope mayor para todos (alarga la espera del check-in en el caso normal) y mover el cálculo a `after` (D-98: no verificado en Vercel).
- **Dónde**: `src/lib/asignacion-timeouts.ts`, `orquestacion.ts` (`DepsOrquestacion.timeouts`), `src/api/{acceso,sesiones,asignaciones}.ts`, `.env.example`.

### D-111 · La consulta del advisory lock devuelve un entero, no `void`
- **Origen**: IA, adoptada tras el fallo de la suite de integración de CP2.
- **Contexto**: `SELECT pg_advisory_xact_lock($1::bigint)` con `$queryRaw` falla en Prisma 6.19 con
  `Failed to deserialize column of type 'void'`. Los tests unitarios no podían verlo porque mockean el cliente;
  lo destapó la integración contra Postgres real.
- **Decisión**: la sentencia es
  `SELECT 1 AS ok FROM (SELECT pg_advisory_xact_lock(${clave}::bigint)) AS t`. Sigue siendo
  `pg_advisory_xact_lock` dentro de la misma transacción interactiva, tomado antes de leer, y sigue usando
  `$queryRaw` (nunca `$executeRaw`, que rechaza consultas con filas).
- **Por qué**: el lock es un efecto de la función; su valor de retorno es irrelevante. Envolverlo en una
  subconsulta permite proyectar un entero que Prisma sí deserializa, sin cambiar el alcance ni el momento del lock.
- **Dónde**: `src/domains/asignacion/asignacion-repositorio.ts` (`enTransaccionBloqueada`); el contrato queda
  fijado por el test unitario "la consulta del lock pide una columna soportada" y por los dos tests de integración
  (concurrencia y liberación del lock al fallar).

### D-112 · La sugerencia se muestra en la home; el eco en la sesión queda diferido
- **Origen**: Fernando (2026-11-05).
- **Contexto**: la reserva nace en el check-in y el socio abre `/home-socio` al llegar
  (`src/app/home-socio/page.tsx:88-131`); dentro de la sesión el único recálculo ocurre al completar un
  ejercicio (`src/domains/sesion/sesion-de-entrenamiento.ts:547-560`).
- **Decisión**: esta change muestra la tarjeta en la home, entre la cabecera y `SesionHero`. La franja de
  solo lectura dentro de `EjecucionRutina` (S4) queda **diferida** y se decide al terminar S2.
- **Por qué**: el lugar donde el socio decide es antes de empezar; S4 no cambia el flujo y se puede evaluar
  con S2 en la mano.

### D-113 · Los botones dicen "Ir ahora" y "Esperar"
- **Origen**: Fernando (2026-11-05).
- **Decisión**: "Ir ahora" envía `ACEPTAR`; "Esperar" envía `ESPERAR`. El contrato no cambia
  (`src/api/asignaciones.ts:169-176` acepta solo `accion`).
- **Por qué**: "aceptar" es el verbo del contrato, pero en pantalla el socio entiende "ir ahora".

### D-114 · "Sin sugerencia" es un único mensaje neutro
- **Origen**: Fernando (2026-11-05).
- **Contexto**: el contrato devuelve ambos `null` tanto si el socio no tiene rutina activa como si el motor
  no encuentra opciones (`src/api/asignaciones.ts:143-147`).
- **Decisión**: un solo mensaje neutro. **No** se agrega un campo al contrato ni se modifica el backend.
- **Por qué**: distinguir las causas no cambia lo que el socio puede hacer y agranda el alcance.

### D-115 · La vista de instructor/administrador queda fuera de alcance
- **Origen**: Fernando (2026-11-05).
- **Contexto**: el `GET` ya acepta `socioId` para ambos roles (`src/api/asignaciones.ts:127-141`).
- **Decisión**: no se implementa en esta change; queda como semilla de **P-61**.
- **Por qué**: el flujo obligatorio lo decide el socio y la reasignación por instructor es otra etapa.

### D-116 · Refresco sin polling y sin cache
- **Origen**: Fernando (2026-11-05).
- **Decisión**: la sugerencia se consulta al montar, al volver a la pestaña
  (`visibilitychange`), y tras `ACEPTAR`, `ESPERAR` o completar un ejercicio. **Sin polling.** **No** se
  cachea en `src/lib/cache-cliente.ts`.
- **Por qué**: cada consulta ejecuta el motor (D-110) y la reserva tiene `venceEn`
  (`src/api/asignaciones.ts:25`), así que un cache de 60 s ofrecería acciones sobre algo vencido.

### D-117 · El seed asocia ejercicios de "Torso B" a máquinas disponibles
- **Origen**: Fernando (2026-11-05).
- **Contexto**: el seed siembra máquinas (`prisma/seed-data.ts:158-165`) pero nunca `EjercicioMaquina`;
  sin asociaciones el motor devuelve `sin_opciones` y la demo no muestra nada.
- **Decisión**: S0 agrega asociaciones idempotentes entre los ejercicios de "Torso B"
  (`prisma/seed-data.ts:106-116`) y máquinas `DISPONIBLE`. No toca el resto del seed ni
  `tests/prisma-seed.test.ts` más allá de lo necesario para seguir verde.
- **Por qué**: la pantalla tiene que poder probarse de punta a punta sin pasos manuales por `/maquinas`.

### D-118 · La tarjeta se oculta mientras hay una sesión en curso
- **Origen**: Fernando (2026-11-05).
- **Contexto**: con sesión `EN_CURSO` la API devuelve la reserva del **siguiente** ejercicio y no existe
  consumo a mitad de sesión (`src/domains/sesion/sesion-de-entrenamiento.ts:547-560`).
- **Decisión**: la tarjeta se monta solo con `data.rutinaActiva !== null` y `data.sesionEnProgreso === false`
  (`src/api/home-socio.ts:130`). Con sesión en curso no se muestra ni se consulta.
- **Por qué**: "Ir ahora" sobre una reserva que no se puede consumir es una promesa falsa; el caso se resuelve
  en S4, que es de solo lectura.

### D-119 · Se consulta al montar, al volver a la pestaña y tras cada acción
- **Origen**: Fernando (2026-11-05, D-116 del change).
- **Decisión**: `useEffect` de montaje + `visibilitychange` a visible + después de `ACEPTAR`/`ESPERAR`/409/
  error y al cerrar la ejecución. Sin polling. Sin cache.
- **Por qué**: cada `GET` corre el motor (`src/api/asignaciones.ts:149`) y la reserva vence; un cache de 60 s
  (`src/lib/cache-cliente.ts:25`) ofrecería acciones sobre algo muerto.

### D-120 · Solo la última consulta escribe el estado
- **Origen**: IA, adoptada.
- **Decisión**: cada consulta lleva `AbortController` y un identificador monotónico; al resolver, si no es la
  última, se descarta.
- **Por qué**: volver a la pestaña puede disparar una consulta mientras otra está en vuelo; sin esto, una
  respuesta vieja puede reintroducir una reserva ya vencida.

### D-121 · Al cerrar la ejecución se recargan los datos del home
- **Origen**: IA, adoptada (hueco detectado en el diseño).
- **Contexto**: `sesionEnProgreso` viene del payload del home y ese payload está cacheado 60 s
  (`src/api/home-socio.ts:144-146`); las mutaciones de sesión invalidan el cache
  (`src/api/sesiones.ts:257-260`) pero la home no se vuelve a pedir al cerrar `EjecucionRutina`.
- **Decisión**: cuando `modoEjecucion` pasa a `false`, la home vuelve a cargar sus datos; con eso
  `sesionEnProgreso` se recalcula y la tarjeta se reevalúa.
- **Por qué**: sin esto, después de entrenar la tarjeta podría quedar oculta hasta un refresh manual.

### D-122 · El hook vive en un contenedor, no en la tarjeta
- **Origen**: Fernando (2026-11-05).
- **Decisión**: `SugerenciaAsignacion` (`src/components/home-socio/sugerencia-asignacion.tsx`) es el único
  que usa el hook y le pasa el estado a `TarjetaSugerencia`, que sigue siendo presentación pura. La página
  monta el contenedor solo con rutina activa y sin sesión en curso (D-118): si no se monta, no hay consulta.
- **Por qué**: mantiene la tarjeta testeable sin red y hace imposible consultar cuando la regla de
  visibilidad no se cumple.

### D-123 · Sin callback, sin botón
- **Origen**: Fernando (2026-11-05).
- **Decisión**: "Ir ahora", "Esperar", "Volver a consultar" y "Reintentar" se renderizan **solo** si llega
  su callback. Entre S2b y S3 no existen botones muertos.
- **Por qué**: un botón que no hace nada es peor que su ausencia, y evita que S2b invente no-ops.

### D-124 · ESPERAR usa la respuesta del POST y además reconsulta
- **Origen**: IA, adoptada en S3.
- **Decisión**: con `ESPERAR` 200 el estado se arma con la respuesta del `POST` (`sugerencia: null` +
  `siguienteEnOrden`) y **después** se dispara `consultar()`, para cumplir AC-551 sin mostrar por un
  instante la reserva cancelada.
- **Por qué**: la respuesta ya trae lo necesario; la reconsulta refresca el cálculo real y no hay parpadeo.

### D-125 · La v1 cambia la máquina; saltar el ejercicio queda para P-72
- **Origen**: Fernando (2026-11-12).
- **Contexto**: saltar un ejercicio obliga a mover `ejercicioActualId` y `serieActual`
  (`src/domains/sesion/sesion-de-entrenamiento.ts:171`), que es justo lo que la Etapa 4 evitó tocar.
- **Decisión**: la reasignación cancela la fila `EN_CURSO` y crea otra del **mismo** ejercicio en la máquina
  elegida. También cubre asignar máquina a una fila `EN_CURSO` con `maquinaId` nulo (mitiga D-108). Saltar el
  ejercicio se registra como **P-72**.
- **Por qué**: cambiar de máquina no toca la sesión; el socio sigue en su ejercicio con sus series.

### D-126 · El panel vive en Home_Interno y es para INSTRUCTOR y ADMINISTRADOR
- **Origen**: Fernando (2026-11-12).
- **Decisión**: sección "Sesiones en curso" en `Home_Interno` (`src/app/home-interno/page.tsx:259`), sin abrir
  `/clientes` ni tocar RN-06. RECEPCIONISTA no accede.
- **Por qué**: el caso es operativo y en vivo; el instructor necesita ver quién está entrenando ahora, no
  buscar una ficha.

### D-127 · La sesión sigue EN_CURSO
- **Origen**: Fernando (2026-11-12).
- **Decisión**: solo cambia la fila de ejecución. La sesión conserva `ejercicioActualId`, `serieActual` y sus
  registros; cerrarla sigue siendo del socio.
- **Por qué**: el instructor resuelve la emergencia, no termina el entrenamiento de la persona.

### D-128 · La auditoría va dentro de la transacción
- **Origen**: Fernando (2026-11-12), con la evidencia de `src/api/socios/access-override.ts:94-100`, que
  audita el override dentro de `prisma.$transaction`.
- **Contexto**: `registrarOperacion` (`src/lib/audit.ts:59-72`) usa el cliente **global**
  (`prisma.registroDeAuditoria.create`, `src/lib/audit.ts:65`), así que llamarlo dentro de un
  `$transaction` escribiría por otra conexión y podría quedar auditado sin reasignar (o al revés).
- **Decisión**: se escribe con `tx.registroDeAuditoria.create` dentro de `enTransaccionBloqueada`, con
  responsable, socio, ejercicio, máquina origen (`null` si no tenía) y máquina destino. **No** se usa
  `registrarOperacion` en esta operación.
- **Por qué**: es una acción con privilegios; no puede existir una reasignación sin rastro ni un rastro sin
  reasignación.

### D-129 · Destino válido: candidata, DISPONIBLE y libre
- **Origen**: Fernando (2026-11-12).
- **Decisión**: la máquina destino tiene que estar en `EjercicioMaquina` para ese ejercicio, con
  `Maquina.estado = DISPONIBLE` y **sin ocupante vigente**. La ocupación se calcula con la misma lógica de
  `aplicarOcupantes` (`src/domains/asignacion/asignacion-ocupacion.ts:84`), excluyendo al socio que se
  reasigna. Si no cumple: `409` con mensaje en español.
- **Por qué**: el motor ya prohíbe dos ocupantes por máquina; la reasignación no puede introducir el estado
  que el modelo no contempla.

### D-130 · Concurrencia con el lock global y transición guardada
- **Origen**: Fernando (2026-11-12).
- **Decisión**: toda la operación corre en `enTransaccionBloqueada`
  (`src/domains/asignacion/asignacion-repositorio.ts:107-118`, el mismo `pg_advisory_xact_lock` que
  `calcularYReservar`), y la cancelación usa `updateMany` filtrado por `id + sesionId + estado = EN_CURSO`
  con `count === 1`. Si el socio completó la última serie en el medio, el guard devuelve `0` y la respuesta es
  `409` ("el socio ya terminó ese ejercicio").
- **Por qué**: el socio y el instructor compiten por la misma fila; el lock y el guard son la única forma
  barata de que gane uno solo.

### D-131 · Fuera de alcance: avisar al socio y recalcular reservas ajenas
- **Origen**: Fernando (2026-11-12).
- **Decisión**: no hay notificación en la pantalla del socio ni recálculo de otras reservas. Las sugerencias
  son instantáneas (D-102) y se refrescan en el próximo recálculo del propio socio.
- **Por qué**: el aviso es verbal y recalcular a terceros agranda el alcance sin necesidad.

### D-132 · Un recurso propio para la reasignación: `GET`/`POST /api/reasignaciones`
- **Origen**: IA, adoptada (revisada durante S1).
- **Decisión**: `GET /api/reasignaciones` devuelve las sesiones abiertas con sus candidatas y
  `POST /api/reasignaciones` recibe `{ asignacionId, maquinaId }`.
- **Por qué**: la matriz es por prefijo. Colgarlo de `/api/asignaciones` obligaba a dar `POST` en ese prefijo
  al INSTRUCTOR y al ADMIN, lo que habilitaba también `POST /api/asignaciones/decidir` para ellos (over-grant
  que el guardián marca). Con un prefijo propio, los roles son exactos y no hace falta ninguna excepción.

### D-133 · La ocupación del destino se evalúa reusando `aplicarOcupantes`
- **Origen**: IA, adoptada.
- **Decisión**: `maquinaOcupada` llama `aplicarOcupantes` sobre una entrada mínima de una máquina con el
  `socioId` del reasignado (D-129).
- **Por qué**: hereda el corte de inactividad (D-105) y la regla D-108 sin duplicar SQL ni divergir del motor.

### D-134 · El sistema propone y el instructor aprueba — **aplazada al change posterior (no descartada)**
- **Origen**: Fernando (2026-11-18), change `adaptacion-rutina` (§7 del `explore.md`).
- **Contexto**: el motor de progresión (D-59) solo sugiere una carga por ejercicio; no existe ningún mecanismo
  para cambiar la rutina de un socio. La propuesta de adaptación tenía tres salidas: automática, aprobada por
  el instructor o aceptada por el socio.
- **Decisión**: el sistema **propone** y el instructor **aprueba**. La propuesta se modela como un registro con
  estado, de modo que una auto-aprobación futura sea un cambio de configuración y no un rediseño del flujo.
- **Consecuencia**: el socio no ve cambios en su rutina hasta que el instructor aprueba; cada propuesta guarda
  qué cambió y quién la aprobó, y cuándo. S3 incluye la vista de aprobación.
- **Por qué**: la adaptación toca cargas y ejercicios de una persona y el gimnasio responde por lo que propone.
  Un instructor puede frenar una propuesta con datos flacos o una lesión que el motor no conoce.
- **Alternativas descartadas**: **automático** (sin revisión humana, traslada la responsabilidad al sistema y no
  hay forma de frenar un caso raro); **la acepta el socio** (el socio no decide sobre técnica ni seguridad).
  Pasar a automático después pedía rehacer el flujo; con el registro de estado es configuración.
- **Dónde**: `openspec/changes/adaptacion-rutina/explore.md` §7; slice S3; la tabla de propuestas se define en
  el diseño de S2.

### D-135 · Copia por socio perezosa y `planActualizadoAt` explícito — **aplazada al change posterior (no descartada)**
- **Origen**: Fernando (2026-11-18), change `adaptacion-rutina` (§4 y §7 del `explore.md`).
- **Contexto**: `Rutina` es una plantilla compartida (`prisma/schema.prisma:360-377`: `RutinaAsignada` apunta a
  `Rutina`), así que adaptar la rutina de un socio no puede editar la plantilla. Además, el juicio del motor
  arranca en `planDesde` = `EjercicioEnRutina.updatedAt` (D-59, ajustado en D-61): `updatedAt` cambia con
  cualquier edición de la fila, no solo con un cambio de prescripción juzgable, y no distingue qué cambió.
- **Decisión**: **copia por socio, creada de forma perezosa en la primera adaptación**: el socio sin meta sigue
  en la plantilla compartida y solo obtiene rutina propia cuando el motor le propone un cambio. Se agrega una
  columna explícita `planActualizadoAt` en `EjercicioEnRutina` como fuente de `planDesde`, en lugar de
  `updatedAt`. Migración aditiva.
- **Consecuencia**: no se duplican plantillas de socios que nunca se adaptan; el listado de Rutinas sigue
  mostrando plantillas y la copia aparece como rutina del socio. El motor pasa a leer `planActualizadoAt` y
  `updatedAt` deja de decidir el corte. La migración es aditiva (columna nueva con backfill desde `updatedAt`).
  `asignarRutina` y la asignación dinámica siguen leyendo `RutinaAsignada.rutina`, sin cambios de contrato.
- **Por qué**: aísla el plan de cada socio sin reescribir motor ni asignación (las otras dos opciones obligaban
  a interceptar cada lectura o a versionar todo). `planActualizadoAt` separa "cuándo cambió la prescripción que
  el motor juzga" de `updatedAt`, que se mueve con cualquier edición: D-59 ya había anotado ese riesgo como
  alternativa.
- **Alternativas descartadas**: **ajustes por socio sobre la plantilla** (dos fuentes de verdad por ejercicio y
  cada lector de prescripción tiene que resolver el override); **versionado de la rutina** (explosión de
  versiones, migración y CRUD más caros); **copia al asignar** (duplica plantillas de socios sin meta).
- **Dónde**: `openspec/changes/adaptacion-rutina/explore.md` §4 y §7; `prisma/schema.prisma`
  (`EjercicioEnRutina`, `RutinaAsignada`) y la migración de S2; `src/domains/sesion/progresion-ejercicio.ts`
  (`planDesde`).

### D-136 · El entregable se corta en S1 motor puro y S2 integración en la sesión — **redefinida por D-143**
- **Origen**: Fernando (2026-11-18), change `adaptacion-rutina` (§7 del `explore.md`); alcance redefinido el
  2026-11-26 (D-143).
- **Contexto**: la exploración ofrecía tres alcances para el primer slice: solo micro, micro + meso o las tres
  capas. La meso (volumen por músculo, estancamiento, fatiga semanal) hoy existe como tarjeta, no como insumo
  del motor, y la macro no existe.
- **Decisión**: el alcance de este change es **micro**, en **dos slices**: **S1** motor puro de micro con el RIR
  como señal blanda y tests con historiales sintéticos; **S2** integración del motor en la sugerencia de la
  sesión, sin persistencia. **Meso y macro** y todo lo que requiere estado (propuestas, aprobación, copia por
  socio, `planActualizadoAt`, meta y nivel persistidos, estancamiento, `cambiar-repeticiones`) pasan al change
  posterior `adaptacion-plan` (D-143).
- **Consecuencia**: dos PRs encadenados y revisables; S1 no toca la base ni la UI; S2 toca la lectura de sesión y
  el cableado de la sugerencia, con el contrato visible intacto. Desaparece la migración.
- **Por qué**: el motor puro primero se valida barato y sin migraciones; la integración entrega valor visible
  (mejor sugerencia) sin abrir el modelo de propuestas, que necesita cambios de plan y no de carga.
- **Alternativas descartadas**: **micro + meso en el mismo change** (la meso todavía no tiene motor propio y
  agranda el alcance antes de validar el micro); **las tres capas** (sobredimensiona el primer entregable y pone
  la macro antes de validar el micro).
- **Dónde**: `openspec/changes/adaptacion-rutina/explore.md` §7; `proposal.md`; slices S1 y S2.

### D-137 · Criterio primario de progresión en S1: regla ACSM con el RIR como modulador — **enmendada por [D-144](#d-144--el-cumplimiento-de-d-59-es-la-base-y-la-sobra-acsm-escala)**
- **Origen**: Fernando (2026-11-18), change `adaptacion-rutina` (`proposal.md`, decisión (a)).
- **Contexto**: ACSM 2009 (abstract verificado) fija una regla condicional, no una tasa por nivel: subir la carga
  **2–10 %** cuando la persona logra **1–2 repeticiones por encima** de las deseadas. El motor actual expone
  solo `cumplida: boolean` (`src/domains/sesion/progresion-ejercicio.ts:64-78`) y D-59 había descartado la doble
  progresión porque `repeticiones` era un entero fijo. Las repeticiones realizadas por serie ya se guardan
  (`prisma/schema.prisma:520`), así que el dato existe.
- **Decisión**: **opción C**. La regla ACSM es el criterio primario (repeticiones realizadas contra objetivo:
  1–2 de sobra → subir 2–10 %); el RIR es **señal blanda** sobre una ventana de sesiones, leída en la última
  serie. La modulación es **desplazar el porcentaje dentro de** `[INCREMENTO_PCT_MIN, INCREMENTO_PCT_MAX]`: RIR
  **bajo sostenido → extremo bajo**; RIR **alto sostenido → extremo alto**. El RIR **nunca anula ni dispara** una
  subida. Los porcentajes y las repeticiones de sobra son **parámetros configurables**. La descarga reactiva de
  D-59 (3 fallos → −10 %) se mantiene. **Reemplaza parcialmente a D-59** en lo que descartó la doble progresión.
- **Consecuencia**: S1 extiende la lectura de sesión más allá de `cumplida` para exponer las repeticiones
  realizadas contra el objetivo; no agrega columnas ni migración. El incremento fijo de 2,5 kg queda como caso
  particular cuando el salto entra en el rango porcentual. Los tests deben distinguir "subir por repeticiones
  de sobra" de "subir por repeticiones cumplidas".
- **Por qué**: el dato objetivo manda y el RIR modula; el RIR es ruidoso (Halperin 2022: subestimación media
  0,95 reps, I² 97,9 %, el nivel no influye) y no discrimina en fuerza (Robinson 2024). El ACSM es un position
  stand de adultos sanos, no un ensayo de esa regla: por eso los números quedan como parámetros.
- **Alternativas descartadas**: **RIR como criterio primario** (defiende más de lo que la evidencia banca y es
  inestable con una sola serie); **mantener D-59 puro** (ignora las repeticiones de sobra, que es justo lo que
  el ACSM usa como disparador).
- **Dónde**: `openspec/changes/adaptacion-rutina/proposal.md` §S1; `research.md` §3.2, §3.6 y §3.7.

### D-138 · La meta entra como parámetro del motor y el RIR condicional es apagable
- **Origen**: Fernando (2026-11-18), change `adaptacion-rutina` (`proposal.md`, decisión (b)).
- **Contexto**: Robinson 2024 (meta-regresión exploratoria, ajuste modesto) muestra que el RIR pesa en
  hipertrofia y no en fuerza. S1 se valida con historiales sintéticos, así que recibir la meta como entrada no
  cuesta persistencia. D-135 acotó S2 a una única migración.
- **Decisión**: el motor recibe la **meta como parámetro**. El RIR condicional por meta es **apagable**. En este
  change la meta **no se persiste**: la integración de S2 pasa `meta = null`, así que producción aplica solo ACSM
  y el RIR queda probado pero inactivo hasta que `adaptacion-plan` guarde la meta del socio. Dónde se persiste,
  con qué enum y junto a qué migración, se resuelve en ese change posterior.
- **Consecuencia**: S1 no depende del schema ni suma migraciones; apagado el flag, el motor vuelve al criterio
  ACSM puro. La persistencia de la meta y su enum quedan en `adaptacion-plan` (D-143).
- **Por qué**: no agranda S1 ni la migración y deja el condicional listo sin comprometer un enum antes de tiempo.
- **Alternativas descartadas**: **persistir la meta en S1** (suma una migración que D-135 ya había acotado a una);
  **RIR universal** (mismo problema que en D-137: la evidencia no lo banca para fuerza).
- **Dónde**: `proposal.md` §S1 y §S2; `research.md` §3.15.

### D-139 · Producto del MVP: metas, nivel, descarga y qué ve el socio — **aplazada parcialmente al change posterior (no descartada)**
- **Origen**: Fernando (2026-11-18), change `adaptacion-rutina` (`proposal.md`, decisión (c)).
- **Contexto**: las recomendaciones provisionales 4–7 del `explore.md`. "Definición" no tiene respaldo propio en
  la literatura (research §3.12). El ACSM define el nivel por meses de entrenamiento consistente. La descarga
  por calendario no tiene soporte empírico en el único ECA leído (Coleman 2024).
- **Decisión**: **metas del MVP**: Fuerza, Hipertrofia y Definición; "Definición" se documenta como
  **convención** de producto, no como hallazgo. **Nivel**: lo carga el instructor. **Descarga**: reactiva; el
  calendario queda para el change de macro. **Vista del socio**: la rutina y el motivo de la última aprobación.
  **Reencuadre (D-143)**: quedan **aplazados** la persistencia de metas y nivel y la vista de aprobación; **sigue
  vigente** que el socio ve el motivo de la sugerencia.
- **Consecuencia**: quedan **aplazados** el enum de metas, el nivel persistido y la vista de aprobación
  (`adaptacion-plan`, D-143); no hay descarga por calendario en este change. Sigue vigente que el socio ve el
  motivo de la sugerencia.
- **Por qué**: las tres metas mapean a una fase de micro sin abrir el catálogo completo; el nivel explícito evita
  inferencias sin datos; el motivo visible explica siempre el porqué del cambio.
- **Alternativas descartadas**: **todas las de `OBJETIVOS_PRINCIPALES`** (Resistencia, Pérdida de Peso y
  Acondicionamiento General no tienen fase en micro); **texto libre** (no se puede mapear a lógica); **inferir el
  nivel en S1** (no hay historial suficiente); **descarga por calendario** (sin apoyo en la evidencia leída).
- **Dónde**: `proposal.md` §S2 y §S3; `explore.md` §7.2.

### D-140 · Ciclo de vida de la propuesta: reemplazo y enfriamiento tras rechazo — **aplazada al change posterior (no descartada)**
- **Origen**: Fernando (2026-11-18), change `adaptacion-rutina` (`proposal.md`, decisiones (d) y (g)).
- **Contexto**: la regla idempotente de S2 solo evitaba duplicados. Si ya había una `PENDIENTE` y una sesión
  nueva cambiaba el diagnóstico, la propuesta vieja seguía viva. Y tras un rechazo, la próxima sesión cerrada
  volvía a proponer lo mismo: un bucle.
- **Decisión**: estados `PENDIENTE | APROBADA | RECHAZADA | REEMPLAZADA`. Tras cada sesión cerrada el motor
  recalcula; si el contenido cambia, la pendiente pasa a `REEMPLAZADA` (**la fila se conserva**). Aprobar una
  propuesta que no está `PENDIENTE` devuelve **409** con el motivo. Tras un `RECHAZO`, el motor no vuelve a
  proponer lo mismo durante un enfriamiento configurable en sesiones (`ENFRIAMIENTO_RECHAZO_SESIONES`).
- **Consecuencia**: el historial queda auditable; el 409 cubre `REEMPLAZADA`, `APROBADA` y `RECHAZADA`; el
  servicio compara contenido y cuenta sesiones desde el rechazo.
- **Por qué**: nunca se aprueba un diagnóstico viejo y no se repite en bucle una propuesta rechazada.
- **Alternativas descartadas**: **mantener la pendiente** (se aprueba algo obsoleto); **borrar la vieja** (pierde
  traza); **caducar por SLA** (necesita job y no cubre el cambio inmediato); **sin enfriamiento** (bucle).
- **Dónde**: `proposal.md` §S2 y §S3; criterios de éxito de S2 y S3.

### D-141 · Incremento: la regla es el porcentaje, el paso es la grilla del socio
- **Origen**: Fernando (2026-11-18), change `adaptacion-rutina` (`proposal.md`, decisión (e)).
- **Contexto**: hoy la subida es `ultima.carga + incrementoKg` (`src/domains/sesion/progresion-ejercicio.ts:150`),
  con `incrementoKg` de la primera regla `LINEAL` o `DEFAULT_INCREMENTO_KG` = 2,5 (`:798-807`). **La regla es
  global**: `incrementoLineal()` hace `findFirst({ where: { tipo: "LINEAL" } })` y `ReglaDeProgresion` no tiene
  `ejercicioId` (`prisma/schema.prisma:564-570`; `incrementoSugerido` en `:568`). Con la regla ACSM, el 2 % de una
  carga chica puede ser menor que un paso.
- **Decisión**: `nueva carga = última + k × paso`, con
  `k = max(1, redondeo(% elegido × última / paso))` y `%` dentro de `[INCREMENTO_PCT_MIN, INCREMENTO_PCT_MAX]`. El
  **paso** es el `incrementoSugerido` de la regla `LINEAL` vigente (hoy global). El **paso mínimo prevalece sobre el
  tope** cuando un paso supera el máximo (cargas livianas) y el motivo lo dice. La promesa "el motor nunca propone
  una carga fuera de la grilla del socio" aplica a las **subidas**, que avanzan desde la última carga; **no** aplica
  a la descarga de D-59, que redondea a múltiplos absolutos del paso y puede devolver un peso armable que el socio
  nunca usó.
- **Consecuencia**: al subir, el peso propuesto siempre está en la grilla que el socio ya usó. En cargas livianas el
  salto puede superar el 10 % (ej. 20 kg + 2,5 = 12,5 %) y el motivo lo declara. El paso por ejercicio o por máquina
  queda **fuera de este change**: no hay pantalla que lo cargue y toca el camino de D-59 (P-73).
- **Por qué**: respeta la grilla real y la regla ACSM; el piso de un paso evita incrementos invisibles.
- **Alternativas descartadas**: **paso global nuevo** (`PASO_GRILLA_KG`, ignora la regla existente); **% puro sin
  grilla** (pesos no cargables); **2,5 kg fijo como regla** (contradice ACSM); **paso por ejercicio en este change**
  (dato sin pantalla que lo cargue y cambio en un archivo que toca el trabajo paralelo).
- **Dónde**: `proposal.md` §S1 y §S2; `research.md` §3.7; pendiente P-73.

### D-142 · Aprobación todo-o-nada, con el contenido guardado como ítems — **aplazada al change posterior (no descartada)**
- **Origen**: Fernando (2026-11-18), change `adaptacion-rutina` (`proposal.md`, decisión (f)).
- **Contexto**: la aprobación por ejercicio obliga a estado por ítem, duplica el modelo de S2, la lógica de
  aprobación parcial y los tests. El change ya carga una migración.
- **Decisión**: la aprobación es **todo-o-nada por propuesta**. El contenido se guarda como **lista de ítems por
  ejercicio con id estable**, para permitir aprobación por ítem en un change posterior sin migrar datos.
- **Consecuencia**: el estado vive en la propuesta, no en el ítem; el 409 de D-140 aplica a la propuesta entera;
  los ítems quedan identificados para una futura aprobación parcial.
- **Por qué**: mantiene S2/S3 acotados sin cerrar la puerta a la aprobación por ejercicio.
- **Alternativas descartadas**: **aprobación por ejercicio ahora** (duplica modelo, lógica y tests); **JSON sin
  ids** (obligaría a migrar datos para agregar la aprobación parcial).
- **Dónde**: `proposal.md` §S2 y §S3.

### D-143 · Reencuadre: el change se corta en el motor; propuestas y aprobación van a `adaptacion-plan`
- **Origen**: Fernando (2026-11-26), change `adaptacion-rutina`.
- **Contexto**: verificado en `prisma/schema.prisma:337-356`: `EjercicioEnRutina` tiene `series`, `repeticiones`,
  `descanso` y `orden`, **no tiene carga**. La sugerencia de carga ya es automática en cada sesión (D-59), así que
  una propuesta de "subir carga" no tiene dónde aterrizar, y exigir aprobación por cada subida sería inoperable.
  La aprobación tiene sentido para cambios de **plan** (series, repeticiones, ejercicios, fases).
- **Decisión**: el change queda en **S1 motor puro** + **S2 integración en la sugerencia de la sesión**, sin
  persistencia ni propuestas. Se **aplaza, no se descarta**, al change posterior `adaptacion-plan`: propuestas con
  estado (D-134), copia por socio y `planActualizadoAt` (D-135), ciclo de vida (D-140), aprobación todo-o-nada
  (D-142), meta y nivel persistidos y vista de aprobación (D-139), estancamiento y `cambiar-repeticiones`. Quedan
  vigentes D-137 (ACSM primario), D-138 (meta como parámetro) y D-141 (incremento por grilla).
- **Consecuencia**: desaparece la migración, así que el riesgo de base compartida (R2 del proposal anterior) deja
  de aplicar a este change. El motor se integra sobre el contrato actual de la sesión, que hay que ampliar para
  exponer repeticiones y RIR por serie. En producción la integración pasa `meta = null`: aplica solo ACSM y el RIR
  queda probado pero inactivo.
- **Por qué**: sin un campo de carga en el plan no hay destino para una propuesta de carga; aprobar cada subida
  convierte una función automática en una bandeja de trabajo. El cambio de plan sí necesita aprobación y merece su
  propio change.
- **Alternativas descartadas**: **B. mantener propuestas solo para cambios de plan, con migración y adelantando
  meso** (mete una migración y la capa meso en un change que ya venía grande); **C. carga prescrita por socio
  aprobada en cada sesión** (inoperable: la sugerencia ya es automática).
- **Dónde**: `proposal.md`; `diferido/README.md`; pendiente P-74.

### D-144 · El cumplimiento de D-59 es la base y la sobra ACSM escala
- **Origen**: Fernando (2026-11-29), con el hallazgo de la revisión de specs de `adaptacion-rutina`.
- **Contexto**: hoy `sugerirProximaCarga` sube `+incrementoKg` cuando `ultima.cumplida`
  (`src/domains/sesion/progresion-ejercicio.ts:147-151`), y la pantalla precarga las repeticiones prescritas
  (`src/components/home-socio/ejecucion-rutina.tsx:147,189`), así que registrar exactamente lo prescrito es el
  caso habitual. El spec de D-137 daba `mantener` cuando el socio lograba exactamente el objetivo y, con
  `meta = null`, el RIR no se lee: quien registra lo prescrito dejaría de progresar. Con pasos de 2,5 kg, el 2 %
  recién supera un paso a partir de 125 kg, así que la ganancia del criterio por sobra es mínima frente a la
  regresión.
- **Decisión**: **enmienda parcial de D-137**. La base es el **cumplimiento de D-59**: cumplir exactamente el
  objetivo sube **un paso** (criterio **heredado**, sin respaldo directo en `research.md`; parámetro
  `SUBIR_PASO_POR_CUMPLIMIENTO`, default activo). Las **repeticiones de sobra** (ACSM) escalan la subida dentro
  de `[INCREMENTO_PCT_MIN, INCREMENTO_PCT_MAX]` con el **piso de un paso**; 3 o más quedan topadas en el máximo.
  Fallos y descarga reactiva de D-59 **sin cambios**.
- **Consecuencia**: el caso común sigue progresando; el RIR sigue sin usarse en producción (`meta = null`); los
  textos de motivo cambian y los tests que los asertan se actualizan a propósito; `SUBIR_PASO_POR_CUMPLIMIENTO`
  permite volver a ACSM puro apagando la base.
- **Por qué**: conserva el comportamiento actual en el caso habitual, usa la evidencia donde aporta y no cambia
  la pantalla de ejecución.
- **Alternativas descartadas**: **A. ACSM puro** (exigiría pedir una última serie al máximo en la pantalla; fuera
  de alcance y nadie progresa mientras tanto); **C. leer el RIR en producción como sustituto de la sobra**
  (contradice D-138 y apoya la regla en un dato ruidoso).
- **Dónde**: `proposal.md`; `specs/adaptacion-motor/spec.md`; `specs/progresion-sesion/spec.md`.

### D-145 · Escala de la sobra: interpolación lineal entre el mínimo y el máximo
- **Origen**: Fernando (2026-11-29), a partir de la revisión de las tasks de `adaptacion-rutina`.
- **Contexto**: D-144 dejó la sobra ACSM como “dentro de `[INCREMENTO_PCT_MIN, INCREMENTO_PCT_MAX]`” sin fijar
  cuánto sube con 2 repeticiones de sobra. El spec solo pedía “un porcentaje mayor” que con 1, así que cualquier
  valor pasaba el test y la implementación quedaba a criterio de quien escribiera el código. ACSM (2009) fija el
  rango (2–10 %) y la condición (1–2 repeticiones de sobra), pero **no** la escala dentro del rango.
- **Decisión**: interpolar linealmente `pct = INCREMENTO_PCT_MIN + (INCREMENTO_PCT_MAX −
  INCREMENTO_PCT_MIN) × (min(sobra, 3) − 1) / 2`. Resultado: 1 de sobra = 2 %, 2 = 6 %, 3 o más = 10 % (tope).
  Es **criterio de ingeniería**, no evidencia; se etiqueta `ingenieria` en `FUENTES_PARAMETROS`. Con 100 kg y
  paso 2,5 kg: 1 de sobra → `k = max(1, round(2/2,5)) = 1` → 102,5 kg; 2 → `k = round(6/2,5) = 2` → 105 kg;
  3+ → `k = round(10/2,5) = 4` → 110 kg.
- **Consecuencia**: el test de 2 sobras pasa a exigir 6 % (105 kg con 100 kg/2,5), no solo “mayor que 1 sobra”;
  el spec y el design fijan los valores. En la misma revisión, `FALLOS_PARA_DESCARGAR` se parametriza como
  `DESCARGA_FALLOS_CONSECUTIVOS` (default 3, heredado de D-59) para que AC-599 no tenga excepciones.
- **Por qué**: elimina un valor inventado por implementación, deja una progresión monótona y verificable, y el
  6 % intermedio es coherente con el rango ACSM sin presentarlo como evidencia.
- **Alternativas descartadas**: **A. dejar solo el rango** (cada implementación inventa el valor y el test no lo
  detecta); **B. saltar directo al máximo con 2 sobras** (pierde la escala gradual y hace indistinguibles 2 y 3+);
  **C. un 6 % fijo documentado como evidencia** (no hay respaldo en `research.md`; se declara ingeniería).
- **Dónde**: `design.md` §3/§4/§7; `specs/adaptacion-motor/spec.md`; `tasks.md` T-059b/T-059c.

---

## 2. Registro de defectos corregidos

| ID | Síntoma | Causa raíz | Corrección | Commit | Cómo se detectó |
|---|---|---|---|---|---|
| FX-01 | Total de Caja incorrecto con pagos con tarjeta | `computeCajaHoy` solo sumaba EFECTIVO y TRANSFERENCIA; el schema tiene TARJETA | Bucket `tarjeta` + línea en `CajaCard` | `9cd26c3` | Revisión del schema al armar T-021a |
| FX-02 | Pago de las 21:30 contado en el día siguiente | `esMismoDia` comparaba en UTC | Día calculado en `GYM_TIME_ZONE` | `9cd26c3` | Revisión del dominio de T-020 |
| FX-03 | Instructor veía controles que llevan a `/clientes` y caía en redirección | Los destinos exigen permisos que el rol no tiene | Controles deshabilitados con tooltip (D-06) | `a710f70` | Revisión de la matriz de roles |
| FX-04 | Error de lint `set-state-in-effect` en `home-socio/page.tsx` | `setLoading(true)` redundante dentro del efecto | Se quitó (el estado ya arranca en `true`) | `97fce62` | `eslint` |
| FX-05 | Riesgo: protección de la API caída en ejecución real | `middleware.ts` corre en Edge y usaba Prisma/`jsonwebtoken` | `proxy.ts` en runtime Node (D-07) | `200c13b`, `7bffe52` | Lectura de la documentación de Next 16 |
| FX-06 | Rutas dinámicas rotas en Next 16 | `params` ahora es asíncrono y se leía sincrónicamente | `await params` | `42f9ca2` | Revisión de la rama de T-026c |
| FX-07 | Con login real, las APIs respondían 401 | Los handlers solo leían `Authorization: Bearer` (el cliente lo buscaba en `localStorage`, donde nada escribe) | Cookie con prioridad sobre Bearer | `c604428`, `d986d10`, `b566741` | Lectura de las rutas |
| FX-08 | Recepcionista: Clientes vacío y "Failed to fetch membresias: Forbidden" | `Promise.all` de clientes + membresías; membresías es solo Admin (RN-06) y un 403 tiraba toda la pantalla | `GET /api/membresias/activas` (D-09) | `ebeec5d` | Logs de Fernando (`/api/clientes` 200, membresías 403) |
| FX-09 | Editar un cliente devolvía 500 con cualquier rol, y dejaba datos a medias | `update()` mandaba `nombre` y `email` (columnas de `Usuario`) a `socio.update`; además `usuario.update` corría aparte y antes | Escritura anidada atómica (D-11) + guarda por schema | ver commit `fix(clientes): editar un cliente devolvía 500…` | Logs de Fernando (`PUT /api/clientes/[id]` 500) |
| FX-10 | `JWT_SECRET` caía a una clave pública por defecto | Valor por defecto en el código | Error en producción si falta | `f8118e0` | Revisión de T-026a |
| FX-11 | Solo el Administrador podía usar la app | Dos matrices de permisos que se contradecían; faltaban páginas y `/api/clientes` | Matriz única derivada de RN-06 + tests de consistencia y de specs (D-22) | `e9db89a` | Revisión de T-026 (Dev 2) |
| FX-12 | Pantalla negra con el modo oscuro del sistema | CSS del template de Next | Se quitó el bloque `prefers-color-scheme: dark` (D-20) | `200c13b` | Prueba manual (Dev 2) |
| FX-13 | Editar un cliente cambiando nombre y membresía a la vez seguía en riesgo tras FX-09 | D-11 mezclaba `usuario` anidado con `membresiaAsignadaId`; el `any` ocultaba el error de tipos | `$transaction` con dos escrituras tipadas (D-26) | commit `fix(clientes): …transacción…` (rama `fix/clientes-update-transaccion`) | Revisión del diff por Dev 2 |
| FX-14 | Pasar un cliente a Inactivo/Bloqueado habría fallado: valores fuera del enum | `mapEstadoCuentaToEstadoCuota` devolvía `"VENCIDO"`/`"DENEGADO"`; el enum es `AL_DIA`/`VENCIDA`/`PENDIENTE` | Tipo de retorno literal y mapeo inverso alineado (D-27) | mismo commit que FX-13 | Error `ts(2322)` al quitar el `any` |
| FX-15 | Aviso de React `Received NaN for the value attribute` en el formulario de Rutinas; el campo quedaba en `NaN` al borrarlo | `parseInt("")` en el `onChange` | `""` mientras esté vacío + `Number()` al validar (D-28) | commit `fix(rutinas): evitar NaN…` | Salida de `npm test` (P-17) |
| FX-16 | `ejercicio.test.ts` fallaba por timeout de 5 s en la corrida completa, y **escribía en la base real** en cada `npm test` (dejaba ejercicios "Bench Press", "Deadlift", "Squat", "Push-up" y "Pull-up"; solo borraba "Curl") | No mockeaba Prisma: la latencia de la conexión real hacía que el primer test pasara o no de los 5 s según la carga. El `jest.setTimeout(30000)` que esta fila decía haber aplicado **nunca llegó al repo** | Prisma simulado en memoria con `jest.mock("@/lib/db")`: el test ya no toca la base y corre sin timeout (cierra la parte de P-19 sobre `ejercicio.test.ts`) | commit `fix(tests): ejercicio.test.ts sin base real…` | 24 tests pasan sin base de datos; falta repetir `npm test` completo |
| FX-18 | `page-part2.test.tsx` falló una vez ("Cargando el panel…" seguía visible) | **Causa probable, no reproducida**: `waitFor` espera 1 s por defecto y con ~85 suites en paralelo un render lento lo supera. No se pudo reproducir con carga de CPU artificial (3 corridas pasaron con el timeout de 1 s), y la prueba pasó en la corrida anterior y en aislamiento | Mitigación: `configure({ asyncUtilTimeout: 5000 })` en `tests/setup.ts` para toda la suite. **Si vuelve a fallar con 5 s, no es la carga y hay que investigar el componente** | commit `fix(tests): ejercicio.test.ts sin base real…` | Pasan las 22 pruebas de `home-interno`; falta repetir `npm test` completo |
| FX-17 | `Bloqueado → PENDIENTE` e `Inactivo → VENCIDA` mezclaban estado de cuenta con estado de pago | El enum `EstadoCuota` solo tenía valores de pago | Valores `INACTIVA` y `BLOQUEADA` en el enum, mapeo de ida y vuelta (D-27) | commit `fix(clientes): estados de cuenta propios…` | Tests de `cliente.test.ts`; migración aplicada (`prisma migrate status` al día) y edición probada contra la base el 2026-10-10 (P-21) |
| FX-19 | Un Socio no podía cerrar sesión: probando la revocación (D-34), la cookie del Socio seguía valiendo tras el "logout" | `TopNav` (el de Home_Socio) no tenía botón de cerrar sesión; solo `AdminTopNav` (personal) lo tenía. No era un fallo de la revocación: nunca se llamó a `POST /api/auth/logout` | Botón "Cerrar sesión" en `TopNav` (`onLogoutClick`) conectado a `logout()` del contexto desde `home-socio/page.tsx` | commit `fix(home-socio): botón de cerrar sesión…` | Prueba manual de Fernando con `curl` (devolvió 403 en vez de 401) |
| FX-20 | `npx tsc --noEmit` daba 1 error en `ejercicio.test.ts` línea 13: `Type '{ createdAt; updatedAt; id }' is not assignable to type 'Fila'` | El mock de FX-16 tipaba `data` como `Omit<Fila, "id">`; `Omit` sobre un tipo con firma de índice (`Record<string, unknown> & …`) pierde las propiedades conocidas (`nombre`, `grupoMuscular`) y el spread ya no las aporta. Jest no lo detectaba porque transpila sin chequear tipos | Tipo `Datos` explícito (`Record<string, unknown> & { nombre; grupoMuscular }`) y `Fila = Datos & { id }`; `create` recibe `{ data: Datos }` | commit `fix(tests): tipos del mock de ejercicio.test.ts…` | `tsc` de Fernando (1 error); reproducido con el mismo mensaje y resuelto; 25 tests del archivo pasan |
| FX-21 | `npm run bench:home-interno` decía "Falta DATABASE_URL" aunque el `.env` de la raíz la tenía | El script chequeaba la variable **antes** de importar Prisma, y era la importación de Prisma (por efecto secundario) la que cargaba el `.env`; `db:latency` funcionaba solo porque importa Prisma arriba de todo | `prisma/load-env.ts` (`cargarEnv`, con `@next/env`: mismas reglas que `npm run dev`) llamada al inicio de `bench:home-interno` y de `db:latency` | commit `fix(diagnostico): cargar el .env de forma explícita…` | Reproducido con un `.env` de una línea y la variable sin definir; `tests/load-env.test.ts` (4 casos) |
| FX-22 | `npm test` fallaba **de forma intermitente** con los workers por defecto: 3 suites del kiosco (`kiosco-acceso`, `kiosco-acceso-override`, `kiosco-puerta`) y entre 15 y 30 tests, con `Exceeded timeout of 5000 ms for a test` | El timeout **por test** de Jest seguía en el default de 5 s: FX-18 sólo había subido `asyncUtilTimeout`, que cubre `waitFor`/`findBy*`. Con `cores-1` workers, esos tests (muchos `userEvent` secuenciales) lo superan. La cascada la agravaba que **cinco suites activan los fake timers dentro del cuerpo del test**: si un test fallaba antes de su `jest.useRealTimers()`, los timers falsos quedaban puestos y colgaban los siguientes | `testTimeout: 20000` en `jest.config.ts` + un `afterEach` en `tests/setup.ts` que siempre restaura los timers reales | commit `fix(tests): timeout por test y restauración de fake timers (FX-22)` | Reproducido (7 suites/30 tests y 3 suites/15 tests en dos corridas con workers por defecto); `--detectOpenHandles` no reportaba fugas. Tras el fix: **5 corridas seguidas con workers por defecto, 191 suites / 2410 tests en verde** |

> **FX-09 / FX-13 y datos**: mientras el bug existía, cada intento fallido **sí guardaba** el nuevo nombre y email del
> usuario. Conviene revisar a mano los clientes que se intentaron editar y confirmar que nombre y email sean
> los esperados.

---

## 3. Pendientes abiertos

| # | Pendiente | Severidad | Notas |
|---|---|---|---|
| P-01 | ~~Correr `npx tsc --noEmit` en la máquina del autor~~ | — | **Resuelto** el 2026-10-08: sin errores; los `implicit any` del asistente eran un artefacto (D-12) |
| P-02 | ~~Contrastar a mano los números de `/api/home-interno` y los turnos/franjas (D-10)~~ | — | **Resuelto** el 2026-10-10: Fernando lo comparó con datos reales y confirmó que está bien. Los supuestos de turnos y franjas siguen sin confirmar con el negocio (§4) |
| P-03 | ~~La pantalla de Clientes se cae entera si falla el desplegable de membresías~~ | — | **Resuelto** en D-31 |
| P-04 | ~~`ClienteRepository.create()` no es atómico~~ | — | **Resuelto** en D-31 |
| P-05 | ~~`/api/home-socio` no existe~~ | — | **Resuelto** en T-028 / D-29. Falta probarlo con un socio real: con el seed cargado (P-08) alcanza con iniciar sesión como `socio1@arnold.test` y abrir `/home-socio` |
| P-06 | ~~Sin revocación de tokens~~ (D-08, D-23) | — | **Resuelto y verificado** en D-34 (T-027): el logout revoca el `jti`. El refresh se agregó después (P-20, D-57) |
| P-07 | ~~Home_Interno tarda 2–4 s en desarrollo~~ | — | **Cerrado** (D-35): el código ya hace una sola ronda de consultas (~0,4 s fuera de Next, sesión ~0,2 s). Lo que queda en `npm run dev` (1,2–4,2 s) es del servidor de desarrollo. Pendiente aparte: el pooler de Supabase para el despliegue (ya probado en local: funciona; falta Vercel) |
| P-08 | ~~No hay script de seed de usuarios~~ | — | **Resuelto y verificado** en D-30 (`npm run seed`): Fernando lo corrió contra la base y Home_Interno coincide con el seed (D-35) |
| P-09 | ~~El login ignora `?from=`~~ | — | **Resuelto**: `src/lib/login-redirect.ts` (`postLoginRoute`, `safeRedirectTarget`) resuelve el destino y **rechaza** `//host`, backslashes y caracteres de control (anti open redirect); lo usa `src/app/login/page.tsx` |
| P-10 | `/api/auth/register` figura como pública pero la ruta no existe | Baja | Si se crea, nacería sin autenticación |
| P-11 | El proxy consulta la base en cada navegación de página (incluido el prefetch) | Baja | **Sigue abierto** (no resuelto). D-51: se mantiene así por ahora (revocación inmediata, D-34); si la base se vuelve cuello de botella o el sistema crece, evaluar un cache corto en memoria por `jti` (TTL ~15-30s). Disparador: latencia/carga de la base |
| P-12 | ~~Deuda de lint: 115 errores / 41 warnings en 52 archivos~~ | — | **Resuelto (2026-10-16)**: `npx eslint .` da 0 errores y 0 avisos en 398 archivos (commit `7f15382`, que además hace que CI lo exija). Ver D-14 |
| P-13 | ~~T-023b (utilidades)~~ hecho (D-37); ~~T-024 (factories)~~ hecho (D-38) | — | Según el plan |
| P-14 | ~~Código muerto: `getAuthHeaders()` en `src/api/clientes.ts`~~ | — | **Resuelto** (2026-10-13, commit `a9adb51`): la función siempre devolvía `{}` (nada escribe `localStorage`); se eliminó |
| P-15 | ~~Registrar accesos denegados y fallos de autenticación en `AuditoriaAcceso`~~ | — | **Resuelto y verificado** en D-32 (T-029): migración aplicada, filas confirmadas en la base (2026-10-08) |
| P-16 | ~~El rate limit usa `ipAddress` de `@vercel/functions`~~ | — | **Resuelto** en D-33 (opt-in `TRUST_PROXY_HEADERS`) |
| P-17 | ~~Campos numéricos de Rutinas quedan en `NaN` al borrarlos~~ | — | **Resuelto** en FX-15 / D-28 |
| P-18 | ~~Botón de salir en el nav del Socio~~ | — | **Resuelto**: `src/components/home-socio/socio-shell.tsx` cablea `logout` de `useAuth()` a `onLogoutClick` del `TopNav` |
| P-19 | Tests lentos o ruidosos: avisos `act(...)` (`ejercicios/page.test.tsx`, `cliente-form.test.tsx`) y `rutina-form.test.tsx` de 15–20 s (`ejercicio.test.ts` ya no usa la base, FX-16) | Baja | Envolver en `act(...)` y revisar los tests lentos |
| P-20 | ~~Refresh token con rotación~~ | — | **Resuelto y verificado contra la base (2026-10-16)**: rotación + detección de reuso (D-57); commit `94089ca`, migración `20261014120000_refresh_token` aplicada. El login emite `authRefresh` (30 días) y `POST /api/auth/refresh` da `204` / `401` |
| P-21 | ~~Probar la edición de clientes contra la base real~~ | — | **Resuelto** el 2026-10-10: confirmado por Fernando con las migraciones al día (`prisma migrate status`: 5 migraciones). Los clientes editados mientras FX-09 estaba abierto: la consulta de `Usuario` y `Socio` desfasados dio 0 filas (2026-10-11) |
| P-22 | ~~Reescribir el spec `authentication-login`~~ | — | **Resuelto** el 2026-10-10 (D-36): spec reescrito según el código. El refresh, que quedó como *Deferred*, pasó a requisito implementado el 2026-10-16 (P-20, D-57) |
| P-23 | Aclarar si el fallo de Edge en `POST /api/auth/login` se reprodujo (D-07) | Baja | Dev 2 lo reporta como reproducido, Fernando como riesgo; falta un log |
| P-25 | ~~Tests de integración del repositorio de Ejercicio contra una base de pruebas (no la de desarrollo)~~ | — | **Resuelto** en D-53: Postgres efímero en Docker (`postgres:17-alpine`) + `prisma migrate deploy` + `npm run test:integration`. Verifica de verdad la FK `Restrict` (P2003), el P2025, el `mode: "insensitive"`, el `$transaction` de `update` y el `@@unique` (P2002). `npm test` sigue sin Docker (162 suites / 2038 tests). Con guarda que impide apuntar a la base de desarrollo |
| P-37 | ~~`scripts/test-integration.mjs` puede declarar "Postgres listo" durante el `initdb`~~ | — | **Resuelto.** Hallazgo `R3-docker-readiness-race` de la revisión nativa de P-25. **Carrera reproducida**: muestreando dentro del contenedor, 1 de 88 lecturas dio `pg_isready` por socket OK con TCP todavía caído (ventana ~100 ms). El server temporal del `initdb` usa `listen_addresses=''` y no cambia el socket dir, así que su socket queda en `/var/run/postgresql` — justo donde mira `pg_isready` sin `-h`. Fix: el gate ahora fuerza TCP (`pg_isready -h 127.0.0.1 -p 5432 -U arnold -d arnold_test`) |
| P-38 | ~~`npm run test:integration --keep` reusa cualquier container que tenga el nombre esperado~~ | — | **Resuelto.** Hallazgo `R3-keep-reuse-unvalidated` de la revisión nativa de P-25. Con `--keep` ahora se inspecciona el container y se reutiliza sólo si coinciden imagen, usuario, base y el mapeo `127.0.0.1:<puerto>→5432`; si no coincide, avisa y lo recrea. Verificado con un señuelo del mismo nombre y base distinta: salió el aviso y las 12 migraciones se aplicaron desde cero |
| P-39 | ~~No existe un flujo para anular un pago~~ | — | **Resuelto (2026-10-15)**: `POST /api/pagos/{id}/anular`, solo Administrador y Recepcionista, con motivo obligatorio y auditoría `ANULACION`. Las tres preguntas abiertas se resolvieron: anular **borra la `Cuota`** (el socio vuelve a deber el período, y la puerta deja de dejarlo entrar por ese mes), el `Pago` queda `ANULADO` como evidencia, y **la oferta usada no vuelve**: un pago con descuento cuenta como usado aunque se anule |
| P-40 | ~~Confirmar con el negocio los valores de la oferta de reactivación (30 días sin asistir, enfriamiento de 180, tope de 50 %) y que el descuento se acumule sobre el cobro de un reingreso (D-40)~~ | — | **Resuelto (2026-10-15)**: Fernando confirmó la propuesta básica (ver D-54, línea del cierre); son configurables desde el panel de parámetros |
| P-41 | ~~`hasRouteAccess` elegía el prefijo por orden de inserción, así que un prefijo corto podía tapar uno más específico~~ | — | **Resuelto** (barrido del 2026-10-13, hallazgo `I`): `matchBasePath` elige el prefijo **más largo**, sin depender del orden de las claves; con test de regresión en `src/lib/authorization.test.ts` |
| P-42 | ~~La tarjeta Progreso de Home calculaba su propia "próxima sesión sugerida" y podía contradecir al motor de progresión (D-59)~~ | — | **Resuelto (D-60)**: la tarjeta muestra la sugerencia de `seguimientoDeEjercicios`, la misma de la pantalla de entrenamiento. Se había registrado como P-41, un ID ya usado: se renumeró |
| P-43 | ~~Editar una rutina borraba y recreaba todas sus filas de `EjercicioEnRutina` y reiniciaba el motor de progresión (D-59)~~ | — | **Resuelto (D-61)**: `sincronizarEjercicios` guarda solo lo que cambió (diff por `ejercicioId`); `updatedAt` pasa a significar "último cambio de series o repeticiones" |
| P-44 | Marcas personales (D-63): Arnold no distingue los ejercicios asistidos y cada resumen y cada inicio de sesión leen todo el historial con carga de cada ejercicio | Baja | Si el historial crece mucho, guardar los mejores por ejercicio |
| P-45 | ~~Aplicar a la base real las migraciones escritas a mano `20261018120000_tipo_de_serie` (D-64) y `20261018180000_peso_corporal_con_meta` (D-65)~~ | — | **Resuelto (2026-10-19)**: `npx prisma migrate deploy` aplicó las dos; `migrate status` da **17/17 al día** y `migrate diff` contra el schema, **0 diferencias**. Antes se verificaron desde cero en un Postgres 17 efímero |
| P-46 | ~~Confirmar la regla del drop set en el motor (D-64)~~ | — | **Resuelto (D-69, 2026-10-20)**: siguiendo a openGym, el drop set cuelga de la serie, no ocupa una serie de la rutina, no mueve la sesión ni tiene descanso propio y el motor lo ignora |
| P-47 | ~~Peso corporal (D-65): un pesaje no se puede corregir ni borrar~~ | — | **Resuelto (D-68, 2026-10-20)**: `DELETE /api/peso/[id]` borra un pesaje propio; la tarjeta lista los 3 más recientes con un toque. La fecha sigue siendo "ahora" y el valor no se corrige: se borra y se vuelve a pesar |
| P-48 | ~~Peso corporal (D-65): confirmar si el instructor debe poder verlo o cargarlo~~ | — | **Resuelto (2026-10-20)**: se mantiene **privado**, como openGym (el peso nunca se comparte con nombre). Si el negocio quiere que lo vea el instructor, que lo decida el socio con un permiso explícito |
| P-49 | La cuarta fila del Home (peso corporal, D-66) no estaba en el diseño original: confirmar con el diseño de Home_Socio dónde va y cómo se ve (hoy, una tarjeta de ancho completo debajo de Racha y Membresía) | Baja | — |
| P-50 | Catálogo de ejercicios (T-050, D-70): la media es © Gym visual (fuera de la MIT); mostrar la atribución donde aparezca, mantener 180×180 y mencionarlo en el informe | Media | La migración y la importación ya están hechas; queda el cumplimiento de la licencia. 2026-11-05: Fernando decide mantener el repositorio público; la media se conserva con atribución visible y 180×180 (D-70); riesgo aceptado; revisar si el titular lo objeta |
| P-51 | ~~Catálogo (T-050, D-70): las instrucciones en español del dataset están en español de España (“Túmbate”, “suelo”); se usan tal cual~~ | Baja | **Resuelto (T-050g, 2026-10-21)**: conversor `aRioplatense` aplicado al generar el catálogo (1.324 ejercicios, 7.710 pasos) |
| P-53 | Máquinas (D-73): `INACTIVA` cuenta en el total de "Estado de equipos" de Home_Interno (AC-005), así que borrar máquinas baja el porcentaje. Revisar cuando cierre la feature; Home_Interno no se tocó | Baja | La pantalla de Home_Interno se mantiene como estaba |
| P-54 | Máquinas (D-73): `EstadoMaquina` está duplicado como uniones literales en `src/domains/home-interno/home-interno.ts` y `src/components/home-socio/tarjeta-detalle.tsx`; el código nuevo importa el tipo de Prisma. Consolidación diferida | Baja | Unificar los dos tipos en una sola fuente cuando se toque esa zona |
| P-55 | Máquinas (D-73): `POST`, `GET` (por id) y `PUT` devuelven un campo `status` dentro del JSON del recurso (`{ ...maquina, status }`), igual que Membresías; el estado HTTP debería ser la única fuente. No se corrigió en esta feature | Baja | Mismo patrón que Membresías; sacarlo del body cuando se decida unificar el contrato |
| P-56 | Máquinas (D-73): una actualización y un borrado simultáneos pueden chocar en un P2025 de Prisma que hoy sale como 500; mapearlo a 404/409 | Baja | Carrera de baja concurrencia; el caso feliz está cubierto por el smoke |
| P-57 | ~~ESLint falla en `dev` por `Date.now()` durante el render en `src/app/home-socio/page.tsx` (`react-hooks/purity`); es preexistente de `f4d1ac2` y no se corrigió en esta feature~~ | Baja | **Resuelto (2026-11-05)**: los días de membresía se calculan con `diasHastaVencimiento` (dominio puro que recibe `ahora`) y la página congela `ahora` en un estado perezoso; `npx eslint .` queda en **0 errores** (quedan los warnings preexistentes) |
| P-58 | El conteo `enMaquinas` en el listado de ejercicios quedó diferido (pregunta Q3 de la propuesta / open question del diseño) | Baja | El listado no muestra en cuántas máquinas está cada ejercicio; retomar cuando se pida esa columna |
| P-59 | `MAX_EJERCICIOS_POR_MAQUINA` como parámetro en tiempo de ejecución de `/configuracion` quedó diferido; sigue siendo una constante dura | Baja | Pasarla a `/configuracion` si el negocio necesita ajustar el tope sin tocar código |
| P-60 | Asignación automática o sugerida de ejercicios a máquinas a partir del equipamiento y el grupo muscular del ejercicio y del tipo/nombre de la máquina; el administrador revisa y confirma (la sugerencia preselecciona en el modal, nunca asigna en silencio) | Baja | Idea futura; requiere una heurística de matching y preselección en el modal. Registrar en "Ideas futuras" de `odd/tasks/maquina-ejercicios.md` |
| P-61 | ~~Salida de emergencia del flujo obligatorio: máquina rota durante la sesión o socio lesionado → reasignación por instructor~~ | — | **Resuelto (2026-11-14, `reasignacion-instructor`)**: el instructor y el administrador ven las sesiones en curso en `Home_Interno` y cambian la máquina de una ejecución `EN_CURSO` (`POST /api/reasignaciones`) bajo el lock global, con auditoría en la transacción; saltar el ejercicio queda en P-72 |
| P-62 | Simulación comparativa para la tesis: espera promedio del motor frente a seguir el orden de rutina, con N socios y M máquinas | Baja | Posterior a la Etapa 5 |
| P-63 | Documentación de la limitación del criterio "solo-espera" (sin orden fisiológico) para el informe de tesis. Limitación declarada; no se resuelve en esta iniciativa | Baja | Informe de tesis; referencia de AC-313 |
| P-64 | ~~El cálculo en check-in debe ser **best-effort**~~ | — | **Resuelto (Etapa 4, T-056g1)**: el gancho vive en `evaluarYRegistrarAcceso`, con `try/catch` y log; diez tests cubren motor que lanza, `invalido`, fallo de persistencia y timeout |
| P-65 | ~~Reserva provisional con vencimiento configurable~~ | — | **Resuelto (Etapa 4)**: `venceEn` por fila y `minutosVencimientoReserva` en `/configuracion` (D-89, D-110); el vencimiento es perezoso (D-106/AC-406) |
| P-66 | ~~Evaluar la API de Next 16 para trabajo posterior a la respuesta~~ | — | **Resuelto (Etapa 4)**: `after` requiere `waitUntil` en serverless y no está verificado (P-28); se usa `await` acotado (D-100) |
| P-67 | ~~Quien arma la entrada debe excluir de las colas la reserva del propio socio~~ | — | **Resuelto (Etapa 4)**: `socioId: { not: socioActual }` en las consultas de ocupantes y cola, con test dedicado (AC-410) |
| P-68 | ~~Prueba de concurrencia de reservas contra Postgres~~ | — | **Resuelto (Etapa 4, T-056d3)**: `asignacion-concurrencia.integration.test.ts` y `asignacion-orquestacion.integration.test.ts` contra Docker; verificado por mutación (sin el advisory lock fallan los tres escenarios) |
| P-69 | Limpieza batch de filas `RESERVADA` vencidas: el vencimiento es perezoso y la tabla crece sin límite | Baja | Abierto. El vencimiento perezoso cubre la operación (D-106/AC-406); la limpieza queda para cuando haya volumen real |
| P-70 | ~~`ejercicioActualId` de la sesión debe reflejar la asignación aceptada~~ | — | **Resuelto (Etapa 4, T-056g2/g3a)**: `iniciarSesion` consume la reserva y fija el ejercicio; al completar, el siguiente sale de la reserva o del orden de rutina |
| P-71 | Sensibilidad de la latencia del check-in: peor caso ≈2,25 s por la carrera externa | Media | Parcialmente mitigado: `ASIGNACION_TIMEOUT_CALCULO_MS` configurable por entorno (D-110). Falta medir con carga real y reevaluar `after` si se verifica P-28 |
| P-72 | Saltar el ejercicio durante la sesión (máquina rota o socio lesionado): mover `ejercicioActualId`/`serieActual` y reasignar al siguiente ejercicio. Fuera de P-61, que solo cambia de máquina | Baja | Requiere tocar `sesion-de-entrenamiento`; se evalúa con la pantalla en uso |
| P-73 | Paso de grilla por ejercicio o por máquina: hoy `ReglaDeProgresion` es global (`prisma/schema.prisma:564-570`; `incrementoLineal()` hace `findFirst` por tipo). S1 ya recibe el paso como parámetro, así que pasarlo a por-ejercicio no obliga a reescribir el motor; las máquinas ya están modeladas y ahí podría vivir el paso | Baja | Fuera de `adaptacion-rutina` (D-141): no hay pantalla que lo cargue y toca `incrementoLineal()` en `sesion-de-entrenamiento.ts`, modificado por trabajo paralelo |
| P-74 | Change posterior `adaptacion-plan`: propuestas con estado, copia por socio, `planActualizadoAt`, meta y nivel persistidos, aprobación del instructor, estancamiento y `cambiar-repeticiones`. Los borradores de spec quedan en `openspec/changes/adaptacion-rutina/diferido/` | Baja | Aplazado por D-143 (no descartado); necesita migración y alineación de `dev` antes de empezar |
| P-26 | ~~`src/app/clientes/page.tsx` llama a `useMemo` después de `return` tempranos~~ | — | **Resuelto** (2026-10-13, commit `a9adb51`): el `useMemo` se movió arriba de los `return` y se quitó el `as any`; con test de regresión |
| P-27 | ~~Errores de `eslint` en los paneles de Membresías y `any` en varias pantallas~~ | — | **Resuelto** (2026-10-13, commit `a9adb51`): tipado el form panel y reordenado el `fetchMembresias` del list panel; lint limpio en esos archivos |
| P-28 | Despliegue: evaluar el pooler de Supabase con esta aplicación y confirmar `npm run build` / `npm run start` | Media | **Casi cerrado (2026-10-16)**: `npm run build` ✅ y `npm run start` ✅ (exit 0, 45 páginas). El **pooler se probó y funciona**: Prisma directo tolera las transacciones interactivas (el landmine de pgbouncer no se dispara) y `npm run start` con `DATABASE_URL` *pooled* responde login `200` y `/api/home-interno` `200` (6,01 s / 2,40 s, contra 3,21 s / 1,33–1,71 s de la conexión directa: **más lento en local por `connection_limit=1`**, que serializa las consultas; su beneficio es la concurrencia en serverless). **Falta probarlo en Vercel**; las migraciones siguen necesitando conexión directa (sin `directUrl`) |
| P-24 | ~~Completar los estados de `EstadoCuota` y confirmar el significado de Inactivo~~ | — | **Resuelto** en D-50: `EstadoCuota` = la **cuenta** (`AL_DIA`/`INACTIVA`/`BLOQUEADA`); se quitaron `VENCIDA`/`PENDIENTE`; el pago se calcula (D-40) y nunca se persiste. Un pago no reactiva una cuenta `INACTIVA` |
| P-29 | ~~Aplicar y verificar la migración `20261011120000_add_cuota_membresia_y_dias_de_pago`~~ | — | **Resuelto** (Fernando la aplicó, 2026-10-12). El SQL se comparó con `schema.prisma` y coincide (`diaLimitePago`/`diaCorteAltaTardia` default 10/20, `Cuota.membresiaId` + FK `SetNull`); `npx prisma validate` pasa. No se pudo correr `migrate status` porque la base de Supabase no es alcanzable por la conexión directa desde el entorno del asistente |
| P-30 | Elegir el hardware del molinete y del lector de huella, y confirmar los requisitos legales de datos biométricos (Ley 25.326) | Baja | **Diferido a la fase final** por D-49 (T-041), después de la ampliación y el despliegue. Propuesta vigente en D-43 (lector que compara por su cuenta, sin guardar plantillas en Arnold) |
| P-31 | ~~Decidir qué hace el registro de pagos con `Socio.estadoCuota`~~ | — | **Resuelto** en D-46: `Socio.estadoCuota` = estado de la cuenta (`AL_DIA`/`INACTIVA`/`BLOQUEADA`); el estado de pago se calcula (D-40) y no se persiste. Se implementa en T-032 |
| P-32 | Confirmar con el negocio la política de cobro: pago tardío = mes completo sin recargo, reingreso = alta sin deuda retroactiva, día de corte 20, gracia 0 | Baja | Supuestos 13–15. Cambiarlos es editar la configuración o una función |
| P-33 | Definir los parámetros del control de acceso | Baja | **Decidido** en D-47: DNI + PIN de 4 dígitos (huella al final); solo quedan abiertos los valores de la ventana de anti-passback y el PIN olvidado, que no bloquean T-035/T-036 |
| P-34 | ~~Confirmar si el registro es por serie o por ejercicio~~ | — | **Resuelto** en D-48: por serie, con peso, reps, RIR y cronómetro. Habilita T-037/T-038 |
| P-35 | ~~El `README` dice "una rama por tarea creada desde `main`"~~ | — | **Resuelto** (2026-10-13, commit `a9adb51`): alineado a D-41 (se trabaja en `dev`) |
| P-36 | ~~Archivos sueltos en la raíz del repo: `tests-clientes-update.patch` y `tests-enum-estadoCuota.patch`~~ | — | **Resuelto**: no queda ningún `.patch` en la raíz (`ls *.patch` no encuentra ninguno) y `.gitignore:50-51` ya los ignora con un comentario que cita P-36 |

---

## 4. Supuestos sin confirmar

Estos puntos los decidió el asistente porque ninguna spec los define. Corregirlos es un cambio de una línea.

1. Límites de turno: Mañana 06–14, Tarde 14–22, Noche 22–06 (`src/lib/gym-time.ts`).
2. Franjas de aforo de 2 h entre 06 y 22.
3. `diasInactividad = 15` por defecto.
4. "Baja de socio" = `deletedAt` de un `Usuario` SOCIO en las últimas 24 h.
5. "Activo" en el aforo = entrada dentro de `ventanaAforoMinutos` (no hay hora de salida).
6. Si el fallo de `middleware.ts` en Edge se reprodujo o solo se identificó por lectura (D-07, P-23).
7. ~~`Bloqueado → PENDIENTE` e `Inactivo → VENCIDA`~~ → resuelto en D-27 (2026-10-08): valores propios `INACTIVA` y `BLOQUEADA`;
   `VENCIDA` y `PENDIENTE` se leen como Inactivo. Falta confirmar con el negocio el significado exacto de Inactivo (P-24).
8. Progreso (Home_Socio): ejercicio = el del registro más reciente de las últimas 4 semanas; un punto por día con la mayor
   carga; `deltaEsteMes` = último − primero de la ventana (`src/domains/home-socio/home-socio.ts`).
9. Próxima sesión sugerida = marca actual + `incrementoSugerido` de la primera `ReglaDeProgresion` LINEAL, o 2,5 kg si no hay.
10. Sesión en progreso = `SesionDeEntrenamiento` sin `horaFin` iniciada hoy; `indiceActual` siempre 0 (no se guarda en qué
    ejercicio va la sesión).
11. La racha mira hasta 53 semanas de asistencias PERMITIDO del socio (tope).
12. El DNI de un cliente **se puede editar** después del alta, por Administrador y por Recepcionista (decisión de Fernando,
    2026-10-08): coincide con la spec `clientes-crud` (solo `id` y `fechaAlta` son de solo lectura). No queda registro de quién
    lo cambió; el historial cuelga del `id` del socio, no del DNI. Alternativa si se quiere más control: solo Administrador.
13. Cobro (D-40): todas las cuotas son **mensuales** (el mes calendario); `Membresia.periodicidad` en días no interviene en el cálculo. Si se vende
    un plan trimestral o semestral, hay que pasar la periodicidad a meses.
14. Cobro (D-40): día límite de pago 10, día de corte de altas 20, gracia 0 (editables en `ConfiguracionDelSistema`). Pago tardío = mes completo sin
    recargo ni descuento. Reingreso tras un mes entero sin cobertura = alta, sin deuda retroactiva y sin `descuentoReactivacion` (todavía no se aplica).
15. Cobro (D-40): un pago cubre una cuota entera (no hay pagos parciales) y el monto se redondea al centavo.

---

## 5. Lecciones

- **L-01 · Estimar contando lo que falta, no solo lo planificado.** T-021 se subestimó ~4,5× porque el plan no
  asignó cuatro componentes ni la derivación de datos. Antes de dar por buena una estimación, recorrer la
  maqueta (SVG) tarjeta por tarjeta y verificar que cada una tenga dueño.
- **L-02 · Una spec suele chocar con otra.** RN-06 y AC-004 eran incompatibles tal como estaban escritas. Al
  tocar permisos, cruzar siempre la spec del recurso con la de cada pantalla que lo consume.
- **L-03 · Los mocks permisivos esconden desvíos del modelo.** El bug de edición pasó porque los mocks de
  `Socio` tenían `nombre` y `email` (la forma vieja) y `objectContaining` toleraba claves de más. Solución
  general: guardas **dirigidas por `schema.prisma`** que comparan lo que se envía con el modelo real.
- **L-04 · Un ID de PR es un recurso compartido.** `PR-009-C` se asignó dos veces. Reservar el ID en el plan
  antes de usarlo en un commit.
- **L-05 · Los tests unitarios no ejecutan el proxy.** El riesgo de Edge/Node pasó todas las pruebas. Una
  verificación manual de humo (login → pantalla → API) después de tocar autenticación evita sorpresas.
- **L-06 · Los logs del autor son la mejor evidencia.** Los dos defectos de esta etapa (FX-08, FX-09) se
  encontraron leyendo los logs de `next dev`, no los tests.
- **L-07 · Una capa de utilidades no es una funcionalidad.** JWT (T-023a) y la matriz de roles (T-022) no dan un login:
  hizo falta T-026 para emitir la sesión (D-24). Al planificar, cada funcionalidad de punta a punta necesita su tarea.
- **L-08 · Los specs también se desactualizan.** El spec RBAC describía rutas que no existen. Actualizar el spec en
  el mismo PR que se desvía de él, y dejar en `decisions.md` el porqué.
- **L-09 · Un `any` que apaga al compilador esconde el error.** El `any` de D-11 silenciaba justo el aviso de Prisma,
  y al quitarlo apareció además el enum inválido (FX-14). Si un tipo molesta, investigar antes de castear.
- **L-10 · La corrida completa descubre lo que la parcial no.** Los tests de Clientes pasaban en aislado; el timeout
  de `ejercicio.test.ts` solo apareció con las 77 suites en paralelo (FX-16). Correr `npm test` completo antes del PR.
- **L-11 · Cruzar dos registros revela contradicciones.** Al unificar las dos documentaciones apareció la discrepancia
  sobre D-07 y un spec de login sin actualizar (P-22, P-23). Revisar los registros de otros desarrolladores antes de
  dar un tema por cerrado.
- **L-12 · Una corrida en verde no prueba que el arreglo exista.** FX-16 figuraba como resuelto y "confirmado", pero el commit nunca estuvo en el repo; el test había pasado por una corrida rápida. Antes de dar un fix por cerrado, comprobar con `git log -- <archivo>` o `grep` que el cambio está, y no confiar solo en que el test pase.
- **L-13 · Un test unitario que toca la base real contamina los datos.** `ejercicio.test.ts` creaba ejercicios en la base de desarrollo en cada corrida. Revisar que los tests unitarios mockeen la base.
- **L-14 · Toda cifra de calidad lleva el comando que la produce.** `PROJECT-STATUS.md` decía "115 errores y 41 warnings en 52 archivos" de lint, pero `npx eslint` en ese mismo commit da 145 errores, 56 avisos y 58 archivos. Sin el comando al lado, el número no se puede comprobar ni actualizar.

---

## 6. Desvíos respecto de los specs (y qué se hizo con ellos)

Origen: Dev 2.

| Tema | Spec original | Implementación | Dónde quedó documentado |
|---|---|---|---|
| Nombre de la cookie | `Authorization` | `authToken` | D-23; `authentication-login` (reescrito, D-36) |
| Ruta de login | `/auth/login` | `/login` | `authentication-login`, `rbac-middleware` |
| Roles y estados | `ADMIN`, `ACTIVE/DISABLED`, `password_hash`, `role` | `ADMINISTRADOR`, `ACTIVO/INACTIVO/BLOQUEADO`, `password`, `rol` (manda el esquema Prisma) | ambos specs |
| Quién inicia sesión | Solo personal | También el Socio | D-23 |
| Respuesta del login | `{ redirectTo }` | `{ success, role }`; el cliente decide el destino | D-23, `rbac-middleware` |
| Mensajes de error | Inglés; el 403 nombraba el rol requerido | Español; mensaje genérico | D-17, `rbac-middleware` |
| Rutas de ejemplo | `/recepcion/check-in`, `/admin/*`, `/instructor/*`, `/socio/*`, `/api/audit-logs` | Las reales: `/home-interno`, `/home-socio`, `/ejercicios`, `/rutinas`, `/clientes`, `/membresias` y sus APIs | `rbac-middleware` (reescrito) |
| Redirect sin sesión | 302 | 307 (el que emite Next) | `rbac-middleware` |
| Refresh token y revocación | Requeridos | Revocación **implementada** (T-027, D-34) y refresh con rotación y detección de reuso **implementado** (P-20, D-57) | D-34, D-57 |
| Log de accesos denegados | Requerido | **Implementado** (T-029) con tres diferencias: acción nueva `ACCESS_DENIED`; solo se registra con sesión válida; en el login fallido el `motivo` es un código (`AUTH_INVALID`/`AUTH_DISABLED`) y se atribuye al usuario apuntado si existe | P-15, D-32 |
| Estado de cuota en edición | — | Mapeo alineado con el enum de Prisma | D-27 |
| Código de motivo `SIN_MAQUINAS_ASOCIADAS` | Listado como código de bloqueo | Eliminado del union emitido: los candidatos vacíos no se bloquean (regla que el spec ya conserva en prosa) | D-77; spec de `motor-espera-asignacion` |

---

## 7. Concordancia con el registro ADR

El segundo desarrollador numeraba sus decisiones como ADR-xx. Dónde quedó cada una:

| ADR | Tema | Ahora en |
|---|---|---|
| ADR-01 | Partir T-021 en más capas | D-01, D-15 |
| ADR-02 | T-026 fuera del plan | D-24 |
| ADR-03 | Cookie `authToken` y JWT de 24 h; refresh diferido (hoy implementado, D-57) | D-23, D-08, D-57 |
| ADR-04 | `middleware.ts` → `proxy.ts` | D-07, FX-05 (con la discrepancia anotada) |
| ADR-05 | Política de acceso del proxy | D-17 |
| ADR-06 | Una sola matriz de permisos | D-22, D-09, FX-11 |
| ADR-07 | Cookie primero, Bearer de respaldo | D-18, FX-07 |
| ADR-08 | Reglas del login | D-23 |
| ADR-09 | `SessionUser` y `AuthProvider` | D-19 |
| ADR-10 | Tema claro forzado | D-20, FX-12 |
| ADR-11 | Convenciones de testing | D-21, L-05 |
| ADR-12 | `params` es una `Promise` | FX-06 |
| ADR-13 | Alcance de las pantallas de inicio | D-25 |
