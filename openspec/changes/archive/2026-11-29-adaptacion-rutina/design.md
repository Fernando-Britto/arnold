# Diseño — adaptacion-rutina

## 1. Contexto y restricciones

Change de **motor micro** en dos slices (D-136, redefinida por D-143): **S1** un motor puro de adaptación por
ejercicio con la regla ACSM como criterio primario y el RIR como modulador; **S2** la integración de ese motor en
la sugerencia de carga que ya muestra la sesión. Restricciones que mandan:

- **Sin migración, sin propuestas, sin aprobación.** No se toca `prisma/schema.prisma` ni se crean tablas. La
  meta y el nivel entran como parámetros y en producción la integración pasa `meta = null` y `nivel = null`
  (D-138, D-143).
- **El motor MUST ser puro y determinista** (AC-596): sin `Date`, sin aleatoriedad, sin `import("@/lib/db")`, sin
  `@prisma/client`. La evidencia se traduce a parámetros configurables, nunca a constantes derivadas (AC-599).
- **Trabajo paralelo en `sesion-de-entrenamiento.ts`** (asignación, auth, migraciones de Fernando): el diseño
  minimiza el diff ahí hasta **cero líneas** (ver §5 y §8). No se toca nada fuera de `openspec/` salvo lo que el
  propio slice exige.
- **Contrato visible congelado**: `GET /api/sesiones?enCurso=1` y `POST /api/sesiones` siguen devolviendo
  `sugerencias`/`ultimasVeces`, cada `Sugerencia` con `{ tipo, carga, motivo }`. Solo puede cambiar el **texto**
  del `motivo` (AC-603, AC-604).
- **El RIR ya llega al historial pero el motor no lo lee** (explore Bloque 1): `RegistroDeProgreso.rir` se
  persiste (`schema.prisma:521`), se selecciona (`sesion-de-entrenamiento.ts:824`), se mapea (`:844`) y viaja por
  `agruparSesiones` (`historial-ejercicio.ts:88`), pero `progresion-ejercicio.ts` no lo menciona. La ampliación es
  **código puro**: el dato ya está en memoria.

## 2. Decisiones de diseño

### D-a · Pruebas de caracterización de D-59 ANTES de reemplazar el criterio

- **Elección**: antes de escribir el motor nuevo, se fijan con tests los casos de D-59 que **no deben cambiar**,
  asertando **`tipo` y `carga`** (no `motivo`, cuyo texto cambia a propósito por D-144): primera vez, subir por
  cumplimiento exacto (+1 paso), mantener por un fallo, mantener por dos fallos, descarga por tres fallos, acierto
  que corta la racha, cambio de plan (`planDesde`) y ausencia de carga (peso corporal).
- **Alternativas consideradas**: (a) reescribir el motor y confiar en los tests existentes de D-59; (b) no
  caracterizar y dejar que la regresión se detecte en integración.
- **Por qué**: el reemplazo del criterio es exactamente el tipo de cambio donde "pasa verde" no distingue
  "sube por ACSM" de "sube por reps cumplidas" (R2 del proposal). Fijar el comportamiento observable de D-59 como
  **red de regresión** antes de tocar nada es la única forma de demostrar que la descarga reactiva, el cambio de
  plan y el caso "sin carga" quedan intactos. Los tests de caracterización se asertan contra `tipo` + `carga`
  para no acoplar la suite a textos que D-144 manda cambiar. Cubre AC-591, AC-605, AC-608.

### D-b · La lectura de N sesiones no multiplica consultas: la ventana ya está en memoria

- **Elección**: el motor lee las últimas `RIR_VENTANA_TENDENCIA` sesiones de la **misma** lista que ya produce
  `agruparSesiones` sobre la ventana de 50 registros (`REGISTROS_PARA_ULTIMA_VEZ`), sin ninguna consulta nueva.
  El "N+1 por ejercicio" que ya existe (2 consultas por ejercicio en paralelo, D-59) queda **igual**.
- **Alternativas consideradas**: (a) una consulta por sesión (`SELECT DISTINCT sesionId … LIMIT N`) por ejercicio
  — multiplica las consultas en `GET /api/sesiones?enCurso=1` y `POST /api/sesiones` y re-fetchea filas que ya
  están; (b) subir `take` para "asegurar" N sesiones — innecesario y empeora la consulta.
- **Por qué**: `registrosDeEjercicio` (`sesion-de-entrenamiento.ts:816-831`) ya trae hasta 50 filas ordenadas por
  fecha desc, que `agruparSesiones` convierte en **todas** las sesiones de esa ventana. Con 3–5 series por
  ejercicio, 50 filas son ~10–16 sesiones, holgadas para `RIR_VENTANA_TENDENCIA` = 3 o 5. El cambio es puro:
  `sugerirProximaCarga` pasa el array ya agrupado y el motor hace `slice(-N)`. Detalle de límite en §5.

### D-c · Los parámetros viven en un módulo de configuración tipado, no en la base

- **Elección**: un módulo puro `parametros-adaptacion.ts` exporta `ParametrosAdaptacion` (tipado), los
  `PARAMETROS_POR_DEFECTO` (congelados) y una tabla `FUENTES_PARAMETROS` que declara, por parámetro, su valor,
  su fuente (`research.md` §, D-59 heredado, o "criterio de ingeniería") y su etiqueta (`evidencia` /
  `heredado` / `ingenieria`). El motor **recibe** los parámetros como argumento (con default = los del módulo),
  así son sobrescribibles sin tocar el código del motor (AC-599).
- **Alternativas consideradas**: (a) columna/tabla de configuración en base — requiere migración, prohibida en
  este change; (b) constantes sueltas en el motor — contradice AC-599 y vuelve a ser "constante derivada".
- **Por qué**: sin migración, la única fuente estable y testeable es código. Recibir los parámetros por argumento
  (en vez de leer un módulo global dentro del motor) preserva la pureza (AC-596) y habilita la sobrescritura por
  configuración sin acoplar el motor a un singleton.

### D-d · `sugerirProximaCarga` queda como adaptador del motor; `seguimientoDeEjercicios` no cambia

- **Elección**: `sugerirProximaCarga` conserva su firma y suma un parámetro opcional `opciones` con
  `meta`/`nivel`/`parametros` (defaults `null`/`null`/default). Sigue haciendo el filtro `planDesde` y los casos
  "sin historial" y "cambio de plan" (que son semántica de D-59/D-61, no del motor), y delega **la decisión de
  subir/mantener/descargar** en `sugerirAdaptacion`. Mapea `SugerenciaAdaptacion` → `Sugerencia` descartando
  `repeticiones` y `parametrosUsados`. `seguimientoDeEjercicios` (`:907`) y `resumen-sesion.ts` (`:107`) **no
  cambian**: ya pasan `sesiones`, prescripción, `incremento` (= paso) y `updatedAt` (= `planDesde`).
- **Alternativas consideradas**: (a) cablear el motor nuevo directamente en `seguimientoDeEjercicios` — toca el
  archivo con trabajo paralelo (R4) y duplica el filtro `planDesde`; (b) mantener dos criterios en paralelo —
  viola AC-600 ("MUST NOT mantener un criterio propio en paralelo").
- **Por qué**: concentra todo S2 en `progresion-ejercicio.ts` (archivo sin trabajo paralelo), deja intactos a
  todos los llamantes y cumple AC-600 sin romper el contrato. Es la forma de hacer S2 con **cero cambios** en
  `sesion-de-entrenamiento.ts`.

## 3. Plan de archivos por slice

### Slice S1 — motor puro (sin base, sin UI)

| Archivo | Acción | Cambio | AC |
|---|---|---|---|
| `src/domains/sesion/parametros-adaptacion.ts` | **nuevo** | tipos `Meta`/`Nivel`/`ParametrosAdaptacion`, `PARAMETROS_POR_DEFECTO` congelados, `FUENTES_PARAMETROS` | AC-599, AC-590 |
| `src/domains/sesion/progresion-adaptacion.ts` | **nuevo** | `SugerenciaAdaptacion` y `sugerirAdaptacion` (función pura) | AC-586…AC-596 |
| `src/domains/sesion/progresion-adaptacion.test.ts` | **nuevo** | caracterización D-59 + escenarios ACSM/RIR/grilla/descarga + determinismo + mutaciones | AC-586…AC-599 |

### Slice S2 — integración en la sugerencia de la sesión

| Archivo | Acción | Cambio | AC |
|---|---|---|---|
| `src/domains/sesion/progresion-ejercicio.ts` | modificado | `SesionLeida` ampliado (`repeticionesRealizadas`, `rirUltimaSerie`); `leerSesion` los expone; `sugerirProximaCarga` delega en `sugerirAdaptacion` vía `opciones` | AC-600, AC-601, AC-602, AC-604, AC-605, AC-606, AC-608 |
| `src/domains/sesion/progresion-ejercicio.test.ts` | modificado | tests de lectura ampliada y de regresión de D-59 sobre el adaptador | AC-601, AC-602, AC-605, AC-608 |

`sesion-de-entrenamiento.ts`, `historial-ejercicio.ts`, `resumen-sesion.ts`, `home-socio-data.ts`,
`ejecucion-rutina.tsx`, `progreso-section.tsx` y el schema: **intactos** en cuanto a lógica. Solo cambian los
**tests** que asertan el texto del `motivo` viejo (§7).

### Bosquejo de tipos y firmas

```ts
// parametros-adaptacion.ts — puro, sin importar @prisma/client (AC-596)
export type Meta = "FUERZA" | "HIPERTROFIA" | "DEFINICION";      // enum final en adaptacion-plan (D-138/D-139)
export type Nivel = "BASICO" | "INTERMEDIO" | "AVANZADO";         // espejo del enum DB, sin importar Prisma

export interface ParametrosAdaptacion {
  SUBIR_PASO_POR_CUMPLIMIENTO: boolean;      // true — heredado de D-59 (D-144)
  REPS_SOBRANTES_PARA_SUBIR: { min: number; max: number }; // 1..2 — ACSM §3.7
  INCREMENTO_PCT_MIN: number;                // 2   — ACSM §3.7
  INCREMENTO_PCT_MAX: number;                // 10  — ACSM §3.7
  RIR_DESFASE_GLOBAL: number | null;         // 1 (null = desactivado) — Halperin §3.6
  RIR_SERIE_DE_LECTURA: "ultima";            // "ultima" — Halperin §3.6
  RIR_VENTANA_TENDENCIA: number;             // 3 (criterio de ingeniería) — ver §4
  USAR_RIR_COMO_SENAL: boolean;              // true — ingeniería (Hickmott respalda viabilidad, no la elección)
  DESCARGA_FACTOR_CARGA: number;             // 0.9 — heredado de D-59, sin respaldo en research
  DESCARGA_FALLOS_CONSECUTIVOS: number;      // 3 — heredado de D-59 (hoy FALLOS_PARA_DESCARGAR)
  RIR_TENDENCIA_ALTA: number;                // 3 — ingeniería (dirección, no corte)
  RIR_TENDENCIA_BAJA: number;                // 1 — ingeniería (dirección, no corte)
  RIR_MIN_LECTURAS: number;                  // 2 — ingeniería (nunca una sola sesión)
  META_POR_DEFECTO: Meta | null;             // null — proposal §S2
  NIVEL_POR_DEFECTO: Nivel;                  // "BASICO" — proposal §S2
}

export const PARAMETROS_POR_DEFECTO: Readonly<ParametrosAdaptacion> = Object.freeze({ /* … */ });

export interface FuenteParametro {
  parametro: keyof ParametrosAdaptacion;
  valor: unknown;
  fuente: string;                                  // "research.md §3.7" | "D-59 (heredado)" | "criterio de ingeniería"
  etiqueta: "evidencia" | "heredado" | "ingenieria";
}
export const FUENTES_PARAMETROS: readonly FuenteParametro[] = [ /* … */ ];
/** Clave → rama del esquema de decisión (§3) que la lee. Un test verifica que no sobre ni falte ninguna. */
export const CONSUMIDORES_PARAMETROS: Record<keyof ParametrosAdaptacion, string> = { /* … */ };
```

Los parámetros de población (`POBLACION_*`) y de rango de repeticiones (`RANGO_REPS_*`, `RIR_OBJETIVO_*`) **no entran al módulo**: el motor no los lee en este change y quedan solo documentados en `research.md` §3.7 y §3.13.

```ts
// progresion-adaptacion.ts — puro
// De ./progresion-ejercicio SOLO se importan tipos (import type): en S2 ese archivo importa
// valores de este módulo y un import de valor acá crearía un ciclo en tiempo de ejecución.
import type { PrescripcionEjercicio, SesionLeida, TipoSugerencia } from "./progresion-ejercicio";
import type { Meta, Nivel, ParametrosAdaptacion } from "./parametros-adaptacion";

export interface SugerenciaAdaptacion {
  tipo: TipoSugerencia;          // "primera" | "subir" | "mantener" | "descargar"
  carga: number | null;          // kg; null si no hay número honesto que dar
  repeticiones: number;          // objetivo de la prescripción (sin cambios en este change)
  motivo: string;
  parametrosUsados: string[];    // nombres de parámetros que influyeron en la decisión
}

export function sugerirAdaptacion(
  sesiones: SesionLeida[],       // ya filtradas por planDesde, más antigua → más reciente
  prescripcion: PrescripcionEjercicio,
  paso: number,                  // incrementoSugerido de la regla LINEAL (D-141)
  opciones?: {
    meta?: Meta | null;
    nivel?: Nivel | null;
    parametros?: Partial<ParametrosAdaptacion>;
  }
): SugerenciaAdaptacion;
```

En S1 el motor declara su propio `SesionParaAdaptacion` con las mismas cuatro claves que el `SesionLeida`
ampliado; S2 hace que `SesionLeida` lo satisfaga estructuralmente. El motor **no** importa valores de
`progresion-ejercicio` ni de `historial-ejercicio`: define su formateador local de kilos (mismo formato de coma
decimal) para no arrastrar `@/lib/gym-time` de forma transitiva.

```ts
// progresion-ejercicio.ts — SesionLeida ampliado (AC-601, AC-602)
export interface SesionLeida {
  carga: number;
  cumplida: boolean;
  /** Repeticiones de cada serie de trabajo que cuenta, en el orden en que se hicieron. */
  repeticionesRealizadas: number[];
  /** RIR de la última serie de trabajo (la que cuenta para la carga); null si ninguna lo tiene. */
  rirUltimaSerie: number | null;
}

export function sugerirProximaCarga(
  todas: SesionHistorica[],
  prescripcion: PrescripcionEjercicio,
  incrementoKg: number,
  planDesde?: Date | null,
  opciones?: { meta?: Meta | null; nivel?: Nivel | null; parametros?: Partial<ParametrosAdaptacion> }
): Sugerencia;   // sigue devolviendo { tipo, carga, motivo } — contrato sin cambios
```

La regla interna del motor (esquema de decisión):

1. `sesiones.length === 0` → `primera`, carga `null` (D-59). *El caso "cambio de plan" (hay historial pero nada
   posterior a `planDesde`) sigue viviendo en el adaptador, no en el motor.*
2. `ultima.carga <= 0` → `mantener`, carga `null` (peso corporal / sin carga: no se inventa).
3. `rachaDeFallos(sesiones) >= parametros.DESCARGA_FALLOS_CONSECUTIVOS` → `descargar` con
   `cargaDescargada(ultima.carga, paso, parametros.DESCARGA_FACTOR_CARGA)` (D-59 intacto con el default, AC-591).
4. `ultima.cumplida`:
   - `sobra = min(repeticionesRealizadas) - prescripcion.repeticiones`.
   - `sobra === 0` y `SUBIR_PASO_POR_CUMPLIMIENTO` → `subir` de **un paso** (`k = 1`) (D-144, AC-586).
   - `sobra === 1` → `subir` con `INCREMENTO_PCT_MIN` (2 %) y piso de un paso.
   - `sobra === 2` → `subir` con **6 %** (interpolación lineal, D-145).
   - `sobra >= 3` → `subir` topado en `INCREMENTO_PCT_MAX` (10 %).
   - Escala: `pct = MIN + (MAX − MIN) × (min(sobra, 3) − 1) / 2`; es **criterio de ingeniería** (ACSM fija el
     rango y la condición, no la escala) y así se etiqueta en `FUENTES_PARAMETROS` (D-145).
   - En todos los `subir`: `nueva = última + k × paso`, `k = max(1, redondeo(% × última / paso))` (D-141, AC-592).
     Con 100 kg y paso 2,5: 1 de sobra → 102,5 kg; 2 de sobra → 105 kg; 3+ → 110 kg.
   - Si `meta` habilita RIR y `USAR_RIR_COMO_SENAL`, la tendencia de RIR de la ventana desplaza el `%` dentro
     del rango (nunca anula ni dispara, AC-588/AC-590).
5. Si no cumple y no hay descarga → `mantener` (AC-586, "no cumplir no sube").

## 4. Parámetros

Fuente y etiqueta por parámetro (se materializa como `FUENTES_PARAMETROS` en `parametros-adaptacion.ts`):

| Parámetro | Default | Fuente | Etiqueta |
|---|---|---|---|
| `SUBIR_PASO_POR_CUMPLIMIENTO` | `true` | heredado de D-59 (D-144) | heredado |
| `REPS_SOBRANTES_PARA_SUBIR` | `1..2` | `research.md` §3.7 (ACSM 2009) | evidencia |
| `INCREMENTO_PCT_MIN` | `2` | §3.7 (ACSM 2009) | evidencia |
| `INCREMENTO_PCT_MAX` | `10` | §3.7 (ACSM 2009) | evidencia |
| `RIR_DESFASE_GLOBAL` | `1` (desactivable = `null`) | §3.6 (Halperin 2022) | evidencia |
| `RIR_SERIE_DE_LECTURA` | `"ultima"` | §3.6 (Halperin 2022) | evidencia |
| `RIR_VENTANA_TENDENCIA` | `3` | **sin respaldo** (Robinson 2024 da la dirección, no el número) | ingenieria |
| `USAR_RIR_COMO_SENAL` | `true` | Hickmott 2022 respalda que autorregular es **viable**, no que haya que usar el RIR así | ingenieria |
| `DESCARGA_FACTOR_CARGA` | `0.9` | **heredado de D-59**, sin respaldo en `research.md` (Bell habla de reducir volumen; D-59 reduce carga) | heredado |
| `DESCARGA_FALLOS_CONSECUTIVOS` | `3` | **heredado de D-59** (hoy `FALLOS_PARA_DESCARGAR`) | heredado |
| `RIR_TENDENCIA_ALTA` | `3` | **criterio de ingeniería** (Halperin 2022/Robinson 2024 dan dirección, no el corte) | ingenieria |
| `RIR_TENDENCIA_BAJA` | `1` | **criterio de ingeniería** (Halperin 2022/Robinson 2024 dan dirección, no el corte) | ingenieria |
| `RIR_MIN_LECTURAS` | `2` | **criterio de ingeniería** (nunca una sola sesión) | ingenieria |
| `META_POR_DEFECTO` | `null` | proposal §S2 (D-138) | heredado |
| `NIVEL_POR_DEFECTO` | `"BASICO"` | proposal §S2 | heredado |

**Cada parámetro declarado tiene consumidor.** El motor solo declara lo que su esquema de decisión lee (§3):
`SUBIR_PASO_POR_CUMPLIMIENTO` y `REPS_SOBRANTES_PARA_SUBIR` e `INCREMENTO_PCT_MIN/MAX` (regla 4),
`RIR_DESFASE_GLOBAL`, `RIR_SERIE_DE_LECTURA` y `RIR_VENTANA_TENDENCIA` (lectura de la tendencia),
`RIR_TENDENCIA_ALTA` y `RIR_TENDENCIA_BAJA` (clasificación), `RIR_MIN_LECTURAS` (mínimo de datos),
`USAR_RIR_COMO_SENAL` (condicional), `DESCARGA_FACTOR_CARGA` y `DESCARGA_FALLOS_CONSECUTIVOS` (regla 3),
`META_POR_DEFECTO` y `NIVEL_POR_DEFECTO` (defaults cuando `opciones` es `undefined`).

**Escala de la sobra (D-145).** `pct = INCREMENTO_PCT_MIN + (INCREMENTO_PCT_MAX −
INCREMENTO_PCT_MIN) × (min(sobra, 3) − 1) / 2`. Resultado: 1 de sobra = 2 %, 2 = 6 %, 3+ = 10 %. Es
**criterio de ingeniería sin respaldo** en `research.md`: ACSM fija el rango y la condición, no la escala. Se
etiqueta `ingenieria` en `FUENTES_PARAMETROS` y se fija en D-145.

**Clasificación de la tendencia de RIR (ingeniería).** Se promedian los RIR ajustados por el desfase de las
sesiones de la ventana que tienen RIR; con menos de `RIR_MIN_LECTURAS` no hay tendencia. Promedio
`>= RIR_TENDENCIA_ALTA` → extremo alto; `<= RIR_TENDENCIA_BAJA` → extremo bajo. Es criterio de ingeniería: la
evidencia da la dirección (tendencia, nunca un dato puntual), no los cortes. El RIR solo cambia el `%` de una
subida ya habilitada por ACSM; nunca la anula ni la dispara.

**Conexión real de la descarga.** `cargaDescargada` pasa a recibir el factor como tercer argumento con default
`FACTOR_DESCARGA` (0.9): la constante queda como default del parámetro, sin segunda fuente de verdad. El adaptador
le pasa `DESCARGA_FACTOR_CARGA`. El umbral de fallos usa `DESCARGA_FALLOS_CONSECUTIVOS` (default 3, heredado de
D-59); `FALLOS_PARA_DESCARGAR` queda como alias del default para no romper imports. Un test verifica que cambiar
el factor cambia la carga sugerida y que bajar el umbral a 2 descarga con dos fallos (AC-591).

**Resolución de la pregunta abierta 1 — `RIR_VENTANA_TENDENCIA`**: se propone default `3`, etiquetado
**"criterio de ingeniería sin respaldo"** en `FUENTES_PARAMETROS` (research §3.2 da la dirección "tendencia,
nunca un dato puntual" pero **no** fija cuántas sesiones; §3.9 confirma que la detección de estancamiento tampoco
tiene consenso). `3` coincide con `DESCARGA_FALLOS_CONSECUTIVOS` y mantiene una ventana corta (menos ruido, más
sensibilidad). **Impacto nulo en producción de este change**: con `meta = null` el RIR no se lee, así que el valor
solo queda probado en S1 y se activa cuando `adaptacion-plan` persista la meta. **Resuelta por Fernando el
2026-11-29: default 3, sin configuración explícita obligatoria** (§9).

**Resolución de la pregunta abierta 2 — tipo `primera`**: se mantiene `primera` como **tipo explícito con
`carga = null`** (opción b), no `null` como valor de retorno. Motivos: (1) el contrato actual ya lo tiene y la UI
ya lo consume (`sugerencia-progresion.tsx` no dibuja línea para `primera`; `ultima-vez.tsx` muestra "Primera vez
con este ejercicio."); (2) devolver `null` obligaría a los consumidores a distinguir "sin sugerencia" de "primera
vez" en un punto nuevo del contrato, rompiendo AC-603; (3) el motor lo emite igual que D-59, así la
caracterización de "primera vez" permanece verde sin ambigüedad.

## 5. Flujo de datos de S2 y análisis del N+1

```
GET /api/sesiones?enCurso=1  ──► detalleSesionEnCurso ──► seguimientoDeEjercicios
POST /api/sesiones (iniciar) ──► iniciarSesion       ──► seguimientoDeEjercicios
                                                            │  (1 + 2×E consultas, en paralelo — D-59)
                                                            │  registrosDeEjercicio: take 50, rir:true, repeticiones:true
                                                            │  seriesHistoricas: sin tope (solo récords)
                                                            ▼
                                              agruparSesiones(registros, sesionActualId)  ← TODAS las sesiones de la ventana
                                                            ▼
                              sugerirProximaCarga(sesiones, prescripción, incremento, updatedAt)
                                                            ▼
                                        sugerirAdaptacion(leidas, prescripción, paso, {meta:null, nivel:null})
                                                            ▼
                                          SugerenciaAdaptacion → Sugerencia { tipo, carga, motivo }
```

**El N+1 no se multiplica.** Hoy `seguimientoDeEjercicios` corre `1 + 2×E` consultas (la regla LINEAL una vez, y
por ejercicio `registrosDeEjercicio` + `seriesHistoricas`), ya en paralelo y ya aceptado por D-59 como "una
lectura por ejercicio". El motor nuevo **no agrega ninguna consulta**: la ventana de N sesiones sale del array que
`agruparSesiones` ya produce sobre las 50 filas (`take: REGISTROS_PARA_ULTIMA_VEZ`), que ya traen `rir` y
`repeticiones` por serie. El único costo nuevo es cálculo puro (`slice(-N)` y el criterio ACSM/RIR).

**Límite a documentar** (no bloqueante): `REGISTROS_PARA_ULTIMA_VEZ = 50` debe cubrir
`RIR_VENTANA_TENDENCIA` sesiones. Con 3–5 series por ejercicio son ~10–16 sesiones, holgadas para N = 3 o 5. Un
ejercicio con muchos drop sets (cada drop es una fila) puede encoger la ventana efectiva; como el RIR está
inactivo en producción (`meta = null`), se registra como deuda a revisar en `adaptacion-plan` si la ventana
necesita crecer: en ese caso la solución es subir el `take` o consultar `sesionId` distintos, **no** una consulta
por sesión.

## 6. Compatibilidad

**Contrato que no cambia**: `Sugerencia { tipo, carga, motivo }`; claves `sugerencias` y `ultimasVeces` en
`GET /api/sesiones?enCurso=1` y `POST /api/sesiones`; el `motivo` sigue siendo texto (no estructura).

**Consumidores y su situación**:

| Consumidor | Archivo | Cambio |
|---|---|---|
| Pantalla de ejecución | `ejecucion-rutina.tsx` (lee `.tipo/.carga/.motivo`, precarga 147/189/285) | **ninguno** — el `tipo` y la `carga` siguen igual; solo cambia el texto que ya muestra |
| Resumen de fin de sesión | `resumen-sesion.ts:107` (`sugerirProximaCarga`) | **ninguno** — sigue llamando al adaptador |
| Tarjeta Progreso del Home | `home-socio-data.ts:327` (`seguimientoDeEjercicios`) | **ninguno** |
| Línea de sugerencia / última vez | `sugerencia-progresion.tsx`, `ultima-vez.tsx`, `progreso-section.tsx` | **ninguno** |

**Casos límite** (deben quedar idénticos a D-59):

- **Sin carga (peso corporal)**: `ultima.carga <= 0` → `mantener`, `carga: null`, sin inventar kilos (D-59
  supuesto 4).
- **Carga cero**: mismo camino que sin carga.
- **Cargas fuera de la grilla**: la promesa de grilla (D-141) aplica a las **subidas**, definidas desde la última
  carga (`última + k × paso`), no a múltiplos absolutos; si la última carga ya estaba fuera de los múltiplos del
  paso, la subida sigue ese desfase. La **descarga** redondea a múltiplos absolutos del paso (D-59) y puede dar un
  peso armable nunca usado (AC-594).
- **Historial incompleto** (menos de N sesiones, o series sin RIR): la tendencia usa las sesiones disponibles
  (`min(disponibles, N)`); las sesiones sin RIR se excluyen de la tendencia (no se rellenan con 0). Con
  `meta = null` el caso ni se evalúa.
- **Cambio de plan (`planDesde`)**: se conserva en el adaptador: sesiones anteriores a `updatedAt` se descartan y
  se retoma desde la última carga previa (D-59/D-61). No entra al motor.

## 7. Estrategia de pruebas

| Capa | Qué se prueba | Enfoque |
|---|---|---|
| Caracterización | comportamiento D-59 que no cambia | `progresion-adaptacion.test.ts`: primera vez, subir exacto (+1 paso), mantener 1 y 2 fallos, descarga 3 fallos, acierto corta racha, cambio de plan, sin carga. **Asertan `tipo` + `carga`, no `motivo`.** Se escriben y se corren **antes** del reemplazo; el motor nuevo debe dejarlos verdes |
| S1 · ACSM | sobra 1 / 2 / 3+ y cumplir exacto | escenarios de `specs/adaptacion-motor/spec.md` (AC-586, AC-587): 2 % / 6 % / 10 %; con 100 kg y paso 2,5 → 102,5 / 105 / 110 kg |
| S1 · Grilla | `última + k × paso`, piso sobre tope (20 kg → 22,5 kg = 12,5 %) | AC-592, AC-593 |
| S1 · RIR | desplaza al extremo alto/bajo, no anula ni dispara, última serie, desfase desactivable, meta fuerza ignora, flag off | AC-588, AC-589, AC-590 |
| S1 · Determinismo | dos invocaciones idénticas → misma salida | AC-596 |
| S2 · Lectura ampliada | `SesionLeida` expone `repeticionesRealizadas` y `rirUltimaSerie`; calentamiento y drop no aportan | AC-601, AC-602 |
| S2 · Contrato | `GET/POST /api/sesiones` conservan `sugerencias`/`ultimasVeces` y `{ tipo, carga, motivo }` | AC-603 |
| S2 · Regresión | descarga reactiva igual que antes; quien registra lo prescrito recibe `subir` | AC-605, AC-608 |
| S1 · Descarga | factor y umbral configurables y conectados | cambiar `DESCARGA_FACTOR_CARGA` cambia la carga; con `DESCARGA_FALLOS_CONSECUTIVOS = 2`, dos fallos descargan (AC-591) |
| S1 · Contrato de parámetros | cada clave declarada tiene consumidor | test: `PARAMETROS_POR_DEFECTO`, `FUENTES_PARAMETROS` y `CONSUMIDORES_PARAMETROS` tienen exactamente las mismas claves (AC-599) |
| Mutación | invertir el criterio de sobra (R2) | debe hacer fallar los casos de 1 y 3 reps de sobra; quitar el piso de un paso debe hacer fallar el caso de 20 kg; desconectar `rachaDeFallos` debe hacer fallar la descarga |

**Constructor de historiales sintéticos**: un helper de test (`historialSintetico(...)`) que arma
`SesionParaAdaptacion[]` en S1 (estructuralmente igual a `SesionLeida[]` en S2) con series de trabajo (`carga`,
`repeticiones`, `rir`) y, opcionalmente, drop/calentamiento, para que los
escenarios no repitan armar arrays a mano. Puro, determinista, sin timers ni base.

**Motivos y tests.** El caso **cumplió exacto conserva el texto actual**
(`"Hiciste todas las repeticiones la última vez: +X kg."`): sigue siendo cierto y es el caso común. Solo hay texto
nuevo para **sobra** (`"Te sobraron N repeticiones la última vez: +P % (+X kg)."`) y **piso de un paso**
(`"Te sobró una repetición: +X kg. Es un paso entero, aunque pase del 10 %, porque la carga es liviana."`).

Verificado el 2026-11-29: las 6 suites con el texto viejo pasan hoy (**148 tests**) y en las seis el texto es un
**fixture/mock**, no la salida del motor. Conservando el texto del caso exacto, **ninguno se reescribe a
propósito**: se actualiza solo lo que falle después de S2 (se espera que ninguno falle; los casos de sobra y piso
se cubren con tests nuevos). Si alguno falla al correr S2, se actualiza ese archivo puntual. Los 8 asserts viven
en:

1. `src/app/api/sesiones/route.test.ts` (`:223`).
2. `src/app/home-socio/page.test.tsx` (`:58`).
3. `src/components/home-socio/ejecucion-rutina.test.tsx` (`:76`, `:308`, `:453`).
4. `src/components/home-socio/progreso-section.test.tsx` (`:10`).
5. `src/components/home-socio/resumen-de-sesion.test.tsx` (`:19`).
6. `src/components/home-socio/ultima-vez.test.tsx` (`:57`, `:66`).

Los motivos de **mantener** y **descargar** se recomienda **dejarlos igual** (la descarga es D-59 intacta), salvo
que el de descarga declare además el porcentaje (ya lo hace). Esto minimiza el churn de los otros tests.

## 8. Orden de commits y rollback

El pronóstico de carga de `tasks.md` fija los grupos, porque S1 no entra en 400 líneas con un solo commit. La
unidad de revisión es el **grupo de tareas**, no el slice:

- **C1 · S1** (`parametros-adaptacion.ts` + `progresion-adaptacion.test.ts` con la caracterización): T-059a +
  T-059b. No toca producción; no tiene llamantes todavía.
- **C2 · S1** (`progresion-adaptacion.ts` + el resto de su test): T-059c. Si la medición supera 400 líneas, se
  parte en C2a (motor ACSM/grilla/descarga) y C2b (motivos/determinismo/factor de descarga).
- **C3 · S1** (el mismo motor y test): T-059d + T-059e. Cierra S1 con `npx tsc --noEmit` y `npm run lint`
  verdes.
- **C4 · S2** (`progresion-ejercicio.ts` + su test): T-059f.
- **C5 · S2** (`progresion-ejercicio.ts` + su test + los 6 archivos de motivos solo si fallan): T-059g + T-059h.
  El único archivo de producción tocado es `progresion-ejercicio.ts`, que **no tiene** trabajo paralelo de
  Fernando.

Cada grupo se mide con `git add -N` + `git diff --shortstat` y debe quedar ≤400 líneas. El agente no commitea:
Fernando revisa y commitea cada grupo.

**Minimizar el diff en `sesion-de-entrenamiento.ts`**: con la decisión D-d, el cableado (`seguimientoDeEjercicios`)
ya pasa todo lo que el motor necesita (`sesiones` agrupadas, prescripción, `incremento` = paso, `updatedAt` =
`planDesde`), y producción usa los defaults (`meta = null`, `nivel = null`). Por lo tanto **`sesion-de-entrenamiento.ts`
no cambia en absoluto**, y R4 (conflicto con el trabajo paralelo) queda neutralizado por diseño. Si el trabajo de
Fernando llegara a alterar la firma de `sugerirProximaCarga` o el shape de `registrosDeEjercicio`, hay que alinear
antes de S2 (R4 del proposal).

**Rollback**:
- Revertir S2 devuelve la sugerencia al criterio D-59 (`sugerirProximaCarga` anterior); no hay migración ni datos
  creados, revert limpio.
- Revertir S1 borra los tres archivos nuevos (parámetros, motor y test); sin rastro en base ni schema.

## 9. Riesgos y decisiones

### Riesgos

- **R1 · RIR ruidoso (Halperin: subestimación 0,95 reps, I² 97,9 %)**: mitigado con ventana + última serie +
  desfase desactivable + solo desplaza el `%` (nunca gatillo). **En este change el RIR no se lee en producción**
  (`meta = null`), así que el riesgo queda contenido a S1.
- **R2 · Suite que no distingue "ACSM" de "reps cumplidas"**: mitigado con caracterización previa + casos
  sintéticos obligatorios + mutación del criterio de sobra.
- **R3 · Población fuera de la evidencia**: límite declarado en el contrato del motor (JSDoc), no validación
  (AC-598).
- **R4 · Trabajo paralelo en `sesion-de-entrenamiento.ts`**: neutralizado por diseño (cero cambios ahí). Riesgo
  residual solo si el trabajo de Fernando cambia la firma del adaptador.
- **R5 · Contrato del front**: congelado; solo cambia el texto del `motivo` (AC-603/AC-604).
- **R6 · Regresión de descarga**: `rachaDeFallos`/`cargaDescargada` se **reutilizan**, no se reescriben; test de
  regresión dedicado.
- **R7 · Regresión de quien registra lo prescrito**: cubierto por D-144 (`SUBIR_PASO_POR_CUMPLIMIENTO` default
  `true`) y por el test de caracterización de "subir exacto".
- **R8 · Ciclo de imports entre motor y adaptador**: en S2 `progresion-ejercicio.ts` importa valores de
  `progresion-adaptacion.ts`; el motor importa de `./progresion-ejercicio` **solo tipos** (`import type`) y no
  importa valores de `historial-ejercicio`. Se verifica con el grep de pureza, `npx tsc --noEmit` y la suite
  completa; un ciclo de valor sería un fallo en tiempo de ejecución.

### Decisiones de Fernando (2026-11-29)

1. **`RIR_VENTANA_TENDENCIA = 3`**, etiquetado "criterio de ingeniería sin respaldo". Sin impacto en producción
   de este change (`meta = null`), así que no se exige configuración explícita hoy. Si la ventana crece, revisar el
   `take: 50` de `registrosDeEjercicio` (deuda de §5).
2. **`Nivel` como union propio** en el motor (`"BASICO" | "INTERMEDIO" | "AVANZADO"`), sin importar
   `@prisma/client`. Se acopla cuando `adaptacion-plan` persista el nivel.
3. **Textos de los motivos**: el caso exacto conserva el texto actual; sobra y piso de un paso usan los textos de
   §7. El design fija la redacción; queda como referencia para S1.
4. **Escala de la sobra (D-145)**: interpolación lineal `pct = MIN + (MAX − MIN) × (min(sobra, 3) − 1) / 2`;
   1 → 2 %, 2 → 6 %, 3+ → 10 %. Es criterio de ingeniería, no evidencia.

No quedan preguntas abiertas de producto en esta fase.
