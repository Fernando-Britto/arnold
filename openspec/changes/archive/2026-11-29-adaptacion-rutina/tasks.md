# Tasks: adaptacion-rutina

> **Change**: `adaptacion-rutina` · **Rama**: `feat/adaptacion-rutina` · **Base**: `dev` ·
> **Almacén**: openspec · **Fecha**: 2026-11-29.
>
> **Entradas**: `proposal.md`, `design.md` (§3–§8), specs `adaptacion-motor` (AC-586…AC-599, AC-609) y
> `progresion-sesion` (AC-600…AC-608), `research.md` §3.6–§3.13.
>
> **Numeración**: tareas **T-059a–T-059h**. `T-059` es el próximo libre (verificado con `grep`; el máximo
> previo es `T-058e`). No se crean decisiones nuevas: se referencian las existentes (D-59, D-64, D-69,
> D-136…D-144).

## Reglas de ejecución

1. **Strict TDD**: primero la prueba, con el rojo **por la razón correcta**. No se avanza en rojo. Cada
   `GREEN` cierra con su `REFACTOR` sin cambiar el contrato.
2. **Caracterización de D-59 primero**: en T-059a se escriben y corren en **verde** los casos de D-59 que no
   deben cambiar, asertando **`tipo` + `carga`** (nunca `motivo`), **antes** de reemplazar el criterio. Esa
   suite queda como red de regresión de S2 y no se reescribe después.
3. **Sin commits ni push del agente**: un commit por **grupo del pronóstico**, no por slice; lo hace Fernando.
   Al cerrar cada grupo el agente se detiene y entrega; el siguiente arranca cuando el anterior está commiteado.
4. **Presupuesto ≤400 líneas por commit (grupo)**, medidas con `git diff --shortstat`. Los archivos nuevos no
   aparecen en el diff hasta el intent-to-add: medir con `git add -N <archivos nuevos>` y después
   `git diff --shortstat` (no se stagea nada más). Si un grupo se pasa, se parte como indica el pronóstico; no
   se recorta funcionalidad para entrar.
5. **Sin migraciones**: no se toca `prisma/schema.prisma`, `prisma/migrations/**` ni se crea ninguna
   migración. El schema se lee, no se modifica.
6. **Sin `any`**: tipos explícitos y casteos acotados. Si se tocara UI (no se espera), solo tokens del tema;
   no se agregan colores ni estilos sueltos.
7. **Motor puro**: `progresion-adaptacion.ts` y `parametros-adaptacion.ts` no importan `Date`, reloj,
   aleatoriedad, `@/lib/db` ni `@prisma/client`. La única entrada es el historial + prescripción + parámetros.
   Test de determinismo obligatorio (T-059c).
8. **Parámetros**: `parametros-adaptacion.ts` exporta `PARAMETROS_POR_DEFECTO`, `FUENTES_PARAMETROS` y
   `CONSUMIDORES_PARAMETROS`; el test de contrato exige **claves idénticas** en los tres (AC-599).
   `DESCARGA_FACTOR_CARGA` queda **conectado de verdad** a `cargaDescargada(carga, paso, factor = FACTOR_DESCARGA)`
   y un test prueba que cambiarlo cambia la carga sugerida (AC-591).
9. **Motivos**: el caso **“cumplió exacto” conserva el texto actual** (`"Hiciste todas las repeticiones la
   última vez: +X kg."`). Solo hay texto nuevo para **sobra** y **piso de un paso**. De los 6 archivos de
   tests con el motivo viejo, se actualizan **solo los que fallen después de S2**; no se reescriben preventivamente.
10. **Mutación al final de cada slice**: se aplica la mutación, se verifica que el test correcto falla, se
    revierte y se vuelve a verde. Se documenta el resultado en la tabla de estado.
11. **Puerta de cierre de cada slice** (al cerrar su último grupo): `npm test`, `npx tsc --noEmit`,
    `npm run lint`, `npm run build`, y `git diff --name-only` limitado a los archivos que el grupo declara. Nada
    fuera de esa lista. Los grupos intermedios corren su verificación focalizada y su medición de líneas.
12. **Corte por árbol sucio**: si `git status --porcelain` muestra cambios ajenos al slice (el trabajo
    paralelo de Fernando), la tarea **para** y reporta; no se commitea ni se “arregla” trabajo ajeno.

## Prerrequisitos y checkpoints

### Antes de S1

La separación de carpetas (`git switch dev` + worktree) la hace **Fernando**. El agente solo verifica:

```bash
git branch --show-current          # debe ser feat/adaptacion-rutina
git status --porcelain             # solo openspec/ (o vacío); si hay cambios ajenos, PARAR
```

Si hay archivos modificados fuera de `openspec/`, la tarea se detiene y se reporta. No se toca ningún archivo
de producción antes de ese chequeo.

### Checkpoints por grupo

El agente se detiene al cerrar cada grupo del pronóstico: Fernando revisa y commitea. El grupo siguiente
arranca **desde ese commit**, no desde el árbol mezclado. Esto mantiene el tope de 400 líneas medible por commit
y evita commitear trabajo ajeno. S2 arranca recién después de C3 (cierre de S1).

### Antes de S2

Además del árbol limpio, se verifica que el trabajo paralelo de `dev` no haya cambiado el adaptador ni la
consulta:

```bash
# commits y diff que dev tiene y esta rama no (lado dev)
git log --oneline HEAD..dev -- src/domains/sesion/progresion-ejercicio.ts \
  src/domains/sesion/sesion-de-entrenamiento.ts
git diff HEAD...dev -- src/domains/sesion/progresion-ejercicio.ts \
  src/domains/sesion/sesion-de-entrenamiento.ts
# firma vigente en dev y shape de la consulta en dev
git show dev:src/domains/sesion/progresion-ejercicio.ts | grep -n "sugerirProximaCarga"
git show dev:src/domains/sesion/sesion-de-entrenamiento.ts | grep -n "rir: true\|repeticiones: true"
```

Si `dev` cambió la firma de `sugerirProximaCarga` o el shape de `registrosDeEjercicio` (`rir`,
`repeticiones`, `tipo`), se para y se alinea con Fernando antes de tocar S2.

## Pronóstico de carga de revisión

Estimación gruesa de **adiciones + borrados** a partir de las firmas del design. No es una medición: el cierre
real manda con `git diff --shortstat` por grupo. La estimación del revisor para S1 fue **800–900 líneas**; el
reparto de abajo deja cada commit por debajo de 400 y absorbe esa estimación con el ajuste de C2.

| Grupo | Tareas | Archivos principales | Estimación | Checkpoint |
|---|---|---|---|---|
| **C1 · S1** | T-059a + T-059b | `progresion-adaptacion.test.ts` (caracterización + contrato de parámetros), `parametros-adaptacion.ts` | 200–260 | Después de T-059b |
| **C2 · S1** | T-059c | `progresion-adaptacion.ts` + tests del motor | 340–400 | Después de T-059c |
| **C3 · S1** | T-059d + T-059e | `progresion-adaptacion.ts` + tests de RIR, mutaciones y puerta | 160–220 | Después de T-059e |
| **C4 · S2** | T-059f | `progresion-ejercicio.ts` + test de lectura ampliada | 140–180 | Después de T-059f |
| **C5 · S2** | T-059g + T-059h | `progresion-ejercicio.ts` + test del adaptador, mutaciones y puerta; motivos solo si fallan | 220–300 | Después de T-059h |

- **S1**: C1 + C2 + C3 ≈ 700–880 líneas. Si C2 supera 400 al medir, se parte en **C2a** (motor ACSM, grilla y
  descarga) y **C2b** (motivos, determinismo y factor de descarga), sin cambiar el alcance.
- **S2**: C4 + C5 ≈ 360–480 líneas; por eso son dos commits. Si C5 supera 400, se separa T-059h (mutaciones y
  puerta, casi sin líneas netas) de T-059g.
- La tabla de estado registra la medición real de cada grupo.

## Slices

### T-059a · S1 — Prerrequisito + caracterización de D-59 (red de regresión)

- **AC**: 586 (base exacta), 591, 605, 608.
- **Archivos**: `src/domains/sesion/progresion-adaptacion.test.ts` (nuevo). Sin archivos de producción.
- **Pasos**:
  1. Correr el corte por árbol sucio de “Antes de S1”. Si falla, PARAR.
  2. Escribir fixtures de `SesionHistorica[]` y un helper local mínimo (`sesion(carga, repeticiones…)`) solo
     para esta suite.
  3. Importar `sugerirProximaCarga` desde `./progresion-ejercicio` (implementación **actual**, sin tocar) y
     asertar **`tipo` + `carga`**, sin mirar `motivo`, para:
     - primera vez → `primera` / `null`;
     - cumplió exacto → `subir` / `última + paso`;
     - un fallo → `mantener` / misma carga;
     - dos fallos → `mantener` / misma carga;
     - tres fallos seguidos a la misma carga → `descargar` / carga menor;
     - dos fallos y un acierto → no descarga (el acierto corta la racha);
     - cambio de plan (`planDesde` posterior al historial) → `mantener` con la carga previa;
     - sin carga (0 kg, peso corporal) → `mantener` / `null`.
  4. Correr la suite. Debe quedar **verde contra el código actual**. Si un caso falla, el fixture está mal,
     no el código: corregir el fixture.
- **Verificación**: `npm test -- progresion-adaptacion --runInBand` verde;
  `git add -N src/domains/sesion/progresion-adaptacion.test.ts && git diff --name-only` solo ese archivo nuevo.
- **Nota**: esta suite no se modifica después. Si S2 la rompe, S2 está mal.

### T-059b · S1 — Parámetros configurables y contrato de claves

- **AC**: 599, 591 (incluye los defaults de 590: `META_POR_DEFECTO` y `NIVEL_POR_DEFECTO`).
- **Archivos**: `src/domains/sesion/parametros-adaptacion.ts` (nuevo),
  `src/domains/sesion/progresion-adaptacion.test.ts` (ampliar).
- **Pasos**:
  1. **RED**: agregar el test de contrato: `Object.keys(PARAMETROS_POR_DEFECTO)`,
     `FUENTES_PARAMETROS.map(p => p.parametro)` y `Object.keys(CONSUMIDORES_PARAMETROS)` son exactamente el
     mismo conjunto; cada fuente declara `valor`, `fuente` y `etiqueta` (`evidencia` / `heredado` /
     `ingenieria`); `PARAMETROS_POR_DEFECTO` está congelado.
  2. Correr y confirmar rojo por módulo inexistente (no por un typo del test).
  3. **GREEN**: implementar los tipos `Meta`, `Nivel`, `ParametrosAdaptacion`, los defaults de `design.md` §4
     (`SUBIR_PASO_POR_CUMPLIMIENTO: true`, `REPS_SOBRANTES_PARA_SUBIR: { min: 1, max: 2 }`,
     `INCREMENTO_PCT_MIN: 2`, `INCREMENTO_PCT_MAX: 10`, `RIR_DESFASE_GLOBAL: 1`,
     `RIR_SERIE_DE_LECTURA: "ultima"`, `RIR_VENTANA_TENDENCIA: 3`, `USAR_RIR_COMO_SENAL: true`,
     `DESCARGA_FACTOR_CARGA: 0.9`, `DESCARGA_FALLOS_CONSECUTIVOS: 3`, `RIR_TENDENCIA_ALTA: 3`,
     `RIR_TENDENCIA_BAJA: 1`, `RIR_MIN_LECTURAS: 2`, `META_POR_DEFECTO: null`,
     `NIVEL_POR_DEFECTO: "BASICO"`), congelados, `FUENTES_PARAMETROS` y `CONSUMIDORES_PARAMETROS` completos.
     `DESCARGA_FALLOS_CONSECUTIVOS` se etiqueta `heredado` (hoy `FALLOS_PARA_DESCARGAR`) y su consumidor es la
     regla de racha de fallos.
  4. **REFACTOR**: sin cambiar claves ni valores.
- **Verificación**: `npm test -- progresion-adaptacion --runInBand`; `npx tsc --noEmit`;
  `grep -n "prisma\|@/lib/db\|Date" src/domains/sesion/parametros-adaptacion.ts` sin resultados.
- **Checkpoint C1**: `git add -N` sobre los dos archivos de C1; `git diff --name-only` solo
  `parametros-adaptacion.ts` y `progresion-adaptacion.test.ts`; `git diff --shortstat` ≤400. Entregar a Fernando
  para el commit de C1.

### T-059c · S1 — Motor `sugerirAdaptacion`: ACSM, grilla, descarga, primera, motivos y determinismo

- **AC**: 586, 587, 591, 592, 593, 594, 595, 596, 598, 609.
- **Archivos**: `src/domains/sesion/progresion-adaptacion.ts` (nuevo),
  `src/domains/sesion/progresion-adaptacion.test.ts` (ampliar).
- **Pasos**:
  1. **RED**: ampliar la suite con `historialSintetico(...)` (helper puro que arma `SesionParaAdaptacion[]`
     con series de trabajo y, opcionalmente, drop/calentamiento) y los casos:
     - sin historial → `primera` / `null` (AC-609);
     - exacto → `subir` un paso (AC-586);
     - 1 repetición de sobra → `INCREMENTO_PCT_MIN` (2 %) con piso de un paso; con 100 kg y paso 2,5 → 102,5 kg;
     - 2 de sobra → **6 %** por interpolación lineal (D-145); con 100 kg y paso 2,5 → `k = round(6/2,5) = 2`
       → 105 kg;
     - 3+ de sobra → topado en `INCREMENTO_PCT_MAX` (10 %); con 100 kg y paso 2,5 →
       `k = round(10/2,5) = 4` → 110 kg (AC-587);
     - no cumplir → `mantener`;
     - `SUBIR_PASO_POR_CUMPLIMIENTO` apagado y sin sobra → `mantener`;
     - grilla: `50 kg`, paso `2,5`, `%` que da `k = 2` → `55 kg` (AC-592);
     - carga liviana: `20 kg`, paso `2,5`, `2 %` → `22,5 kg` y el motivo declara el piso (AC-593);
     - descarga: 3 fallos → `1 − factor`, 2 fallos → mantener, acierto corta la racha (AC-591);
     - descarga redondeada a múltiplo absoluto del paso (AC-594);
     - cambiar `DESCARGA_FACTOR_CARGA` cambia la carga sugerida (AC-591);
     - con `DESCARGA_FALLOS_CONSECUTIVOS = 2`, dos fallos seguidos descargan (AC-591); con el default 3, no;
     - motivo distinto por tipo, con los textos aprobados de exacto/sobra/piso (AC-595);
     - determinismo: dos invocaciones con entradas idénticas dan `toEqual` (AC-596);
     - JSDoc del contrato declara las exclusiones de población y no valida edad/lesiones (AC-598).
  2. Correr y confirmar rojo por módulo inexistente o por expectativa aún no implementada.
  3. **GREEN**: implementar `SugerenciaAdaptacion { tipo, carga, repeticiones, motivo, parametrosUsados }` y
     `sugerirAdaptacion(sesiones, prescripcion, paso, opciones)`. En S1 el motor define su propio
     `SesionParaAdaptacion` con `carga`, `cumplida`, `repeticionesRealizadas` y `rirUltimaSerie` (S2 hará que
     `SesionLeida` lo satisfaga estructuralmente). Aplicar el esquema de decisión de `design.md` §3:
     primera, carga ≤ 0, descarga por racha (`parametros.DESCARGA_FALLOS_CONSECUTIVOS`), cumplimiento/sobra con
     la escala de D-145, mantener. Exportar también `rachaDeFallos` (aceptando `{ carga, cumplida }`) y
     `cargaDescargada(carga, paso, factor = FACTOR_DESCARGA)`, con
     `FACTOR_DESCARGA = PARAMETROS_POR_DEFECTO.DESCARGA_FACTOR_CARGA`, para que S2 no duplique la lógica.
     `FALLOS_PARA_DESCARGAR` queda como alias del default (3) para no romper imports.
     De `./progresion-ejercicio` se importa **solo con `import type`** (evita el ciclo de S2) y el formateador de
     kilos se define **dentro del motor** (mismo formato de coma decimal), sin importar `numeroLegible` de
     `historial-ejercicio` ni arrastrar `@/lib/gym-time`.
  4. **REFACTOR**: extraer helpers puros; sin `Date`, sin aleatoriedad, sin Prisma.
- **Verificación**: `npm test -- progresion-adaptacion --runInBand`; `npx tsc --noEmit`;
  `npm run lint`; `grep -n "Date\|Math.random\|prisma\|@/lib/db\|historial-ejercicio"` en
  `src/domains/sesion/progresion-adaptacion.ts` sin resultados; y
  `grep -n "progresion-ejercicio" src/domains/sesion/progresion-adaptacion.ts` muestra **solo `import type`**.
- **Checkpoint C2**: `git add -N src/domains/sesion/progresion-adaptacion.ts`; `git diff --name-only` solo
  `progresion-adaptacion.ts` y su test; `git diff --shortstat` ≤400. Si se pasa, partir en C2a/C2b según el
  pronóstico y entregar el primero.

### T-059d · S1 — RIR como modulador (tendencia, última serie y meta)

- **AC**: 588, 589, 590.
- **Archivos**: `src/domains/sesion/progresion-adaptacion.ts` (ampliar),
  `src/domains/sesion/progresion-adaptacion.test.ts` (ampliar).
- **Pasos**:
  1. **RED**: agregar casos con `rir` por serie:
     - tendencia alta sostenida sobre la ventana → el `%` se desplaza al extremo alto;
     - tendencia baja sostenida → extremo bajo;
     - el RIR **no anula** una subida ni la **dispara** solo (sin sobra sigue `mantener`);
     - una sola sesión con RIR atípico no gatilla nada;
     - se lee **solo** el RIR de la última serie de trabajo;
     - `RIR_DESFASE_GLOBAL` se aplica y, con `null`, se usa el valor crudo (AC-589);
     - `meta = null` no lee RIR; `FUERZA` lo ignora; `HIPERTROFIA`/`DEFINICION` puede modular;
       `USAR_RIR_COMO_SENAL = false` vuelve a ACSM puro; `nivel = null` usa `BASICO` sin cambiar la carga
       (AC-590).
  2. **GREEN**: implementar la tendencia sobre `sesiones.slice(-RIR_VENTANA_TENDENCIA)` (sesiones sin RIR se
     excluyen, no se rellenan con 0), lectura de `rirUltimaSerie`, desfase opcional y desplazamiento del `%`
     dentro de `[INCREMENTO_PCT_MIN, INCREMENTO_PCT_MAX]`. Clasificar con `RIR_TENDENCIA_ALTA`/`BAJA` y exigir
     `RIR_MIN_LECTURAS`; son parámetros de ingeniería. El RIR solo modula una subida ya habilitada por ACSM.
  3. **REFACTOR**: aislar el cálculo de tendencia en un helper puro y testeable.
- **Verificación**: `npm test -- progresion-adaptacion --runInBand`; `npx tsc --noEmit`; `npm run lint`.

### T-059e · S1 — Mutaciones de `design.md` §7 y puerta de cierre

- **AC**: 586…596, 598, 599 (verificación del slice).
- **Archivos**: solo `progresion-adaptacion.ts` y su test, de forma temporal. Todo se revierte.
- **Pasos**:
  1. **Mutación 1 — criterio de sobra**: invertir el signo del cálculo (p. ej. `objetivo - min(...)` en vez de
     `min(...) - objetivo`) o ignorar la sobra. Debe fallar el test de 1 repetición de sobra y el de 3+.
     Revertir.
  2. **Mutación 2 — piso de un paso**: quitar `max(1, …)` del cálculo de `k`. Debe fallar el caso de 20 kg /
     2,5 / 2 % (22,5 kg). Revertir.
  3. **Mutación 3 — descarga**: desconectar `rachaDeFallos` (devolver 0 o quitar la rama de descarga). Debe
     fallar el test de 3 fallos. Revertir.
  4. Después de cada reversión, correr la suite focalizada y confirmar verde.
  5. **Puerta S1**: `npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build`.
  6. `git diff --name-only` debe listar **solo** `progresion-adaptacion.ts` y
     `progresion-adaptacion.test.ts` (C1/C2 ya están commiteados con los demás).
  7. `git diff --shortstat` ≤400 líneas. Si se pasa, PARAR y reportar antes del commit.
- **Verificación**: la puerta completa en verde y la tabla de estado con las tres mutaciones y su reversión.
- **Checkpoint C3**: entregar a Fernando para el commit de C3 (cierre de S1). No arrancar S2 todavía.

### T-059f · S2 — Prerrequisito + lectura ampliada `SesionLeida` / `leerSesion`

- **AC**: 601, 602.
- **Archivos**: `src/domains/sesion/progresion-ejercicio.ts` (modificado),
  `src/domains/sesion/progresion-ejercicio.test.ts` (modificado).
- **Pasos**:
  1. Correr los chequeos de “Antes de S2”. Si el adaptador o `registrosDeEjercicio` cambiaron por el trabajo
     paralelo, PARAR y alinear con Fernando.
  2. **RED**: ampliar la suite de `leerSesion` para exigir:
     - `repeticionesRealizadas`: repeticiones de cada serie de trabajo que cuenta, en orden;
     - `rirUltimaSerie`: RIR de la última serie de trabajo de **esa** sesión, `null` si ninguna lo tiene;
     - calentamiento y drop set no aportan ni repeticiones ni RIR (AC-602);
     - tres sesiones distintas conservan cada una sus repeticiones y su RIR (la ventana no se recorta a la
       más reciente);
     - series de trabajo 10/8/8 contra objetivo 8 → `[10, 8, 8]`;
     - RIR 3/2/1 → `1`.
  3. Correr y confirmar rojo por campos faltantes. Actualizar los `toEqual` existentes de `leerSesion` y el
     helper `leida()` de `rachaDeFallos` al shape ampliado (es esperado, no es uno de los 6 archivos de
     motivos).
  4. **GREEN**: ampliar `SesionLeida` y `leerSesion` para devolver los cuatro campos. No cambiar todavía el
     criterio de `sugerirProximaCarga`.
  5. **REFACTOR**: mantener la exclusión de `CALENTAMIENTO`/`DROP_SET` en un solo lugar.
- **Verificación**: `npx jest src/domains/sesion/progresion-ejercicio.test.ts --runInBand`;
  `npx tsc --noEmit`; `npm run lint`.
- **Checkpoint C4**: `git diff --name-only` solo `progresion-ejercicio.ts` y su test; `git diff --shortstat`
  ≤400. Entregar a Fernando para el commit de C4.

### T-059g · S2 — Adaptador `sugerirProximaCarga` delegando en el motor

- **AC**: 600, 603, 604, 605, 606, 607, 608.
- **Archivos**: `src/domains/sesion/progresion-ejercicio.ts` (modificado),
  `src/domains/sesion/progresion-ejercicio.test.ts` (modificado). Solo si fallan después de S2, alguno de los
  6 archivos de motivos.
- **Pasos**:
  1. **RED**: agregar en `progresion-ejercicio.test.ts`:
     - 2 repeticiones de sobra con 100 kg y paso 2,5 → la carga es **porcentual** (mayor que 102,5 kg), no
       `+paso` fijo (AC-600);
     - quien registra exactamente lo prescrito → `subir` con un paso, nunca `mantener` (AC-608);
     - 3 fallos seguidos → misma descarga de D-59 (AC-605);
     - `sugerirProximaCarga` devuelve solo `{ tipo, carga, motivo }`, sin campos nuevos (AC-603);
     - con `opciones` omitidas, `meta = null` y `nivel = null`; con `meta = null` el RIR no cambia la
       decisión (AC-606);
     - el motivo de exacto conserva el texto actual; sobra y piso usan los textos aprobados (AC-604).
  2. Correr y confirmar rojo: el criterio actual devuelve `+paso` fijo y no conoce `opciones`.
  3. **GREEN**: conservar la firma de `sugerirProximaCarga` y sumar el quinto parámetro opcional
     `opciones?: { meta?: Meta | null; nivel?: Nivel | null; parametros?: Partial<ParametrosAdaptacion> }`.
     Mantener en el adaptador el filtro `planDesde`, “sin historial” y “cambio de plan”. Delegar la decisión
     en `sugerirAdaptacion(leidas, prescripcion, incrementoKg, opciones)` y mapear
     `SugerenciaAdaptacion → Sugerencia { tipo, carga, motivo }`. Pasar `meta = null` y `nivel = null` por
     default.
  4. Quitar del adaptador la lógica de decisión y los helpers que ahora viven en el motor
     (`rachaDeFallos`, `cargaDescargada`, `FACTOR_DESCARGA`, `FALLOS_PARA_DESCARGAR`); reexportarlos desde el
     motor para no romper imports existentes.
  5. Correr **toda** la suite. AC-607 no lleva test nuevo: se verifica con los tests existentes de Home y
     resumen en verde. Actualizar **solo** los archivos que fallen de esta lista, y solo si el fallo es por el
     texto del motivo:
     - `src/app/api/sesiones/route.test.ts`
     - `src/app/home-socio/page.test.tsx`
     - `src/components/home-socio/ejecucion-rutina.test.tsx`
     - `src/components/home-socio/progreso-section.test.tsx`
     - `src/components/home-socio/resumen-de-sesion.test.tsx`
     - `src/components/home-socio/ultima-vez.test.tsx`
     Como el texto de exacto se conserva, se espera que **ninguno** falle; si falla uno, se corrige ese
     archivo puntual y se anota en la tabla de estado.
  6. **REFACTOR**: sin cambiar el contrato visible.
- **Verificación**: `npm test`; `npx tsc --noEmit`; `npm run lint`;
  `npx jest src/app/api/sesiones/route.test.ts --runInBand` (contrato `sugerencias`/`ultimasVeces`);
  `grep -n "progresion-ejercicio" src/domains/sesion/progresion-adaptacion.ts` muestra **solo `import type`**
  (sin ciclo de valores); `git diff --name-only` solo los archivos declarados de S2 (+ los 6 de motivos
  únicamente si fallaron). La suite completa y `tsc` cubren un ciclo en tiempo de ejecución.

### T-059h · S2 — Mutaciones de integración y puerta de cierre

- **AC**: 600, 601, 602, 603, 604, 605, 608 (verificación del slice).
- **Archivos**: solo `progresion-ejercicio.ts` y su test, de forma temporal. Todo se revierte.
- **Pasos**:
  1. **Mutación S2 — desconectar el motor**: reemplazar temporalmente la delegación por el criterio viejo
     (`+paso` fijo). Debe fallar el test de 2 sobras con 100 kg (AC-600) y el de exacto (AC-608). Revertir.
  2. **Mutación S2 — lectura recortada**: devolver `repeticionesRealizadas` solo de la primera serie o
     `rirUltimaSerie` del primer RIR. Debe fallar el test de la ventana y el de “última serie de trabajo”
     (AC-601/AC-602). Revertir.
  3. Después de cada reversión, correr la suite focalizada y confirmar verde.
  4. **Puerta S2**: `npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build`.
  5. `git diff --name-only` debe listar solo `src/domains/sesion/progresion-ejercicio.ts`,
     `src/domains/sesion/progresion-ejercicio.test.ts` y, si falló alguno, los archivos de motivos.
  6. `git diff --shortstat` ≤400 líneas. Si se pasa, PARAR y reportar antes del commit.
- **Verificación**: la puerta completa en verde y la tabla de estado con las dos mutaciones y su reversión.
- **Checkpoint C5**: entregar a Fernando para el commit de C5 (cierre de S2). El agente no commitea ni pushea.

## Matriz AC → tarea → test

| AC | Tarea | Test |
|---|---|---|
| 586 | T-059a / T-059c | caracterización exacto + `subir` un paso; sobra 1 = 2 % y 2 = 6 % (D-145); no cumplir |
| 587 | T-059c | 3+ repeticiones de sobra topadas en 10 % |
| 588 | T-059d | tendencia alta/baja, última serie, no anula ni dispara |
| 589 | T-059d | `RIR_DESFASE_GLOBAL` aplicado y desactivado |
| 590 | T-059d | `meta` null/fuerza/hipertrofia y flag `USAR_RIR_COMO_SENAL` |
| 591 | T-059a / T-059c | 3 fallos descargan, 2 no, acierto corta; factor y `DESCARGA_FALLOS_CONSECUTIVOS` configurables |
| 592 | T-059c | `50 + k × 2,5 = 55 kg` en grilla |
| 593 | T-059c | 20 kg / paso 2,5 / 2 % → 22,5 kg y motivo del piso |
| 594 | T-059c | descarga a múltiplo absoluto del paso |
| 595 | T-059c | motivo distinto por tipo |
| 596 | T-059c | dos invocaciones idénticas → misma salida |
| 598 | T-059c | JSDoc de población; no valida edad/lesiones |
| 599 | T-059b | claves idénticas en defaults, fuentes y consumidores |
| 609 | T-059c | sin historial → `primera` / `null` |
| 600 | T-059g | 2 sobras con 100 kg → subida porcentual, no `+paso` |
| 601 | T-059f | ventana de sesiones con repeticiones y RIR por sesión |
| 602 | T-059f | calentamiento y drop set no aportan |
| 603 | T-059g | `route.test.ts`: `sugerencias`/`ultimasVeces` y `{ tipo, carga, motivo }` |
| 604 | T-059g | exacto conserva texto; sobra y piso usan los textos nuevos |
| 605 | T-059a / T-059g | descarga reactiva igual que D-59 |
| 606 | T-059g | `meta = null` / `nivel = null`; el RIR no cambia la decisión |
| 607 | T-059g | tests existentes de Home y resumen en verde; **no hay test nuevo** |
| 608 | T-059a / T-059g | exacto → `subir` con un paso, nunca `mantener` |

## Puerta de cierre del change

```bash
npm test
npx tsc --noEmit
npm run lint
npm run build
git add -N src/domains/sesion/parametros-adaptacion.ts \
  src/domains/sesion/progresion-adaptacion.ts src/domains/sesion/progresion-adaptacion.test.ts
git diff --name-only
git diff --shortstat
```

Archivos esperados en total (S1 + S2):

- `src/domains/sesion/parametros-adaptacion.ts` (nuevo)
- `src/domains/sesion/progresion-adaptacion.ts` (nuevo)
- `src/domains/sesion/progresion-adaptacion.test.ts` (nuevo)
- `src/domains/sesion/progresion-ejercicio.ts` (modificado)
- `src/domains/sesion/progresion-ejercicio.test.ts` (modificado)
- los 6 archivos de motivos, **solo** si fallaron después de S2.

No debe aparecer nada de `prisma/` ni de UI. El tope de 400 líneas se mide **por grupo del pronóstico** (cada
grupo es un commit separado); la suma final de S1 + S2 no es un commit y no se compara contra ese tope.

## Estado de la implementación

| Tarea | Slice | Grupo | Estado | Evidencia |
|---|---|---|---|---|
| T-059a · caracterización | S1 | C1 | Hecha | `npm test -- progresion-adaptacion --runInBand`: 8 tests verdes contra el D-59 actual |
| T-059b · parámetros | S1 | C1 | Hecha | 12 tests verdes; `tsc` limpio; `lint` 0 errores (96 warnings preexistentes) |
| T-059c · motor ACSM/grilla/descarga | S1 | C2 | Hecha | `npm test -- progresion-adaptacion --runInBand`: 27 tests verdes; `tsc` limpio; `lint` 0 errores |
| T-059d · RIR | S1 | C3 | Hecha | 36 tests verdes; tendencia alta/baja, desfase, meta/flag y umbral de lecturas |
| T-059e · mutaciones + puerta S1 | S1 | C3 | Hecha | Mutaciones: 3/1/4 tests fallan y revierten; `tsc`/`lint`/`build` verdes; suite 4000/4001 con timeout ajeno en `puerta/page.test.tsx` (pasa aislado) |
| T-059f · lectura ampliada | S2 | C4 | Hecha | `progresion-ejercicio.test.ts`: 48 tests verdes; `SesionLeida` expone repeticiones y RIR; `tsc` limpio |
| T-059g · adaptador | S2 | C5 | Hecha | 56 tests del adaptador verdes; route + 5 suites de Home/resumen: 148 tests verdes; motivos viejos sin cambios |
| T-059h · mutaciones + puerta S2 | S2 | C5 | Hecha | Mutaciones: 15 y 9 tests fallan y revierten; suite 284/4014, `tsc`/`lint`/`build` verdes |
