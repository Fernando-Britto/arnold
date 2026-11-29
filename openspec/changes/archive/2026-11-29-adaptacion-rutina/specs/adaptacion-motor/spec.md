# Delta for adaptacion-motor

## Purpose

Motor puro de adaptación **micro** por ejercicio (slice S1). Funciones puras que consumen el historial del
ejercicio y la prescripción actual, y producen una `SugerenciaAdaptacion` por ejercicio con motivo legible.
Sin base, sin reloj propio, sin UI. La regla ACSM es el criterio primario; el RIR modula como señal blanda
solo cuando la meta lo justifica; la descarga reactiva de D-59 se conserva.

## Metadatos

| Campo | Valor |
|---|---|
| Capability | `adaptacion-motor` (nueva) |
| Change | `adaptacion-rutina` |
| Dependencias | `progresion-ejercicio` (D-59/D-61, `sugerirProximaCarga`), `historial-ejercicio` (`agruparSesiones`), `ReglaDeProgresion` (`LINEAL`, `incrementoSugerido` global) |
| Numeración AC | `AC-586…AC-599`, sin `AC-597` (retirado junto con el estancamiento). No colisiona: el rango usado llega a AC-585 |

## Requirements

### Requirement: Cumplimiento como base y repeticiones de sobra como escala

El motor **MUST** subir la carga cuando el socio **cumple exactamente** el objetivo de repeticiones: eso sube
**un paso** de la grilla (base heredada de D-59, parámetro `SUBIR_PASO_POR_CUMPLIMIENTO`, default activo). No es
una regla derivada de la evidencia: es el comportamiento que el sistema ya tenía y se conserva para que el caso
habitual siga progresando (D-144).

Cuando la última sesión juzgable logra **1 o 2 repeticiones por encima** del objetivo, el motor **MUST** escalar
la subida dentro de `[INCREMENTO_PCT_MIN, INCREMENTO_PCT_MAX]` con el **piso de un paso**. La escala **MUST** ser
interpolación lineal: `pct = MIN + (MAX − MIN) × (min(sobra, 3) − 1) / 2`; 1 repetición de sobra = 2 %, 2 = 6 % y
3 o más = 10 % (topado). La escala es **criterio de ingeniería** (ACSM fija el rango y la condición, no cómo
escalar dentro del rango; D-145).

Por debajo del objetivo, el motor **MUST NOT** subir: mantiene o descarga según la racha de fallos de D-59.

#### Scenario: Cumplir exactamente sube un paso

- GIVEN un ejercicio cuya última sesión registra exactamente 8 repeticiones contra objetivo 8
- WHEN el motor evalúa
- THEN propone `subir` con una carga de `última + 1 × paso`
- AND el motivo declara que cumplió lo prescrito (criterio heredado de D-59)

#### Scenario: Una repetición de sobra sube al mínimo del rango

- GIVEN un ejercicio con objetivo de 8 repeticiones y la última sesión registra 9 en todas las series pedidas
- WHEN el motor evalúa la sugerencia
- THEN propone `subir` con `INCREMENTO_PCT_MIN` (2 %) de la carga actual, con piso de un paso
- AND con 100 kg y paso 2,5 kg la carga es 102,5 kg (el piso resuelve el 2 % en un paso)
- AND el motivo menciona las repeticiones de sobra

#### Scenario: Dos repeticiones de sobra suben al 6 %

- GIVEN un ejercicio con objetivo de 8 repeticiones y la última sesión registra 10 en todas las series
- WHEN el motor evalúa
- THEN propone `subir` con un incremento del **6 %** (interpolación lineal)
- AND con 100 kg y paso 2,5 kg la carga es 105 kg

#### Scenario: Tres o más repeticiones de sobra quedan topadas

- GIVEN un ejercicio con objetivo de 8 repeticiones y la última sesión registra 11 en todas las series
- WHEN el motor evalúa
- THEN propone `subir` topado en `INCREMENTO_PCT_MAX` (10 %)
- AND con 100 kg y paso 2,5 kg la carga es 110 kg

#### Scenario: No cumplir mantiene o descarga

- GIVEN un ejercicio cuya última sesión registra 7 repeticiones contra objetivo 8
- WHEN el motor evalúa
- THEN no sube: mantiene o descarga según la racha de fallos de D-59

#### Scenario: La base se puede apagar

- GIVEN `SUBIR_PASO_POR_CUMPLIMIENTO` desactivado y una sesión que cumple exactamente el objetivo
- WHEN el motor evalúa
- THEN no sube por cumplimiento; solo una repetición de sobra habilita la subida

### Requirement: Primera vez sin historial

Cuando la lista de sesiones juzgables está vacía, el motor **MUST** devolver `tipo: "primera"` con `carga: null`
y un motivo legible, sin inventar un peso.

Nota de integración: `seguimientoDeEjercicios` (`sesion-de-entrenamiento.ts:904`) hace `continue` cuando el
ejercicio no tiene sesión previa y **no llama al motor**, así que hoy `primera` es un camino defensivo del motor
puro. No hay tensión con `progresion-sesion` ("sin historial no hay sugerencia"): esa regla describe el cableado y
esta, el contrato del motor.

#### Scenario: Sin historial devuelve primera

- GIVEN un ejercicio sin sesiones juzgables
- WHEN el motor evalúa
- THEN devuelve `tipo: "primera"`, `carga: null` y un motivo legible

### Requirement: RIR como señal blanda sobre ventana

El RIR **MUST NOT** ser gatillo de una sola sesión. Se evalúa como **tendencia** sobre `RIR_VENTANA_TENDENCIA`
sesiones, leído únicamente en la última serie del ejercicio (`RIR_SERIE_DE_LECTURA`). El desfase global
`RIR_DESFASE_GLOBAL` **MUST** poder aplicarse a esa lectura y ser **desactivable**.

El RIR **MUST** limitarse a **desplazar el porcentaje** de la subida dentro de
`[INCREMENTO_PCT_MIN, INCREMENTO_PCT_MAX]`: RIR **bajo sostenido** → extremo bajo; RIR **alto sostenido** →
extremo alto. La tendencia **MUST** exigir al menos `RIR_MIN_LECTURAS` sesiones con RIR y clasificarse con
`RIR_TENDENCIA_BAJA`/`RIR_TENDENCIA_ALTA` (cortes de ingeniería, no de la evidencia). El RIR **MUST NOT**
anular una subida (convertirla en `mantener`) ni dispararla por sí solo.

#### Scenario: Tendencia de RIR alto desplaza al extremo alto

- GIVEN una meta de hipertrofia y una tendencia de RIR alto (socio lejos del fallo) sostenida sobre la ventana
- WHEN el motor evalúa una subida que ACSM habilitó
- THEN la subida se mantiene y su porcentaje se desplaza al extremo alto del rango
- AND el motivo menciona la tendencia de RIR

#### Scenario: Tendencia de RIR bajo desplaza al extremo bajo

- GIVEN una meta de hipertrofia y una tendencia de RIR bajo sostenida sobre la ventana
- WHEN el motor evalúa una subida que ACSM habilitó
- THEN la subida se mantiene y su porcentaje se desplaza al extremo bajo del rango

#### Scenario: El RIR no anula ni dispara una subida

- GIVEN una tendencia de RIR que empujaría al extremo bajo y una sesión sin repeticiones de sobra
- WHEN el motor evalúa
- THEN la decisión sigue siendo `mantener`: el RIR no la convierte en subida

#### Scenario: RIR de una sola sesión no gatilla nada

- GIVEN una única sesión con RIR atípico y las anteriores sin ese patrón
- WHEN el motor evalúa
- THEN la decisión es la del criterio ACSM, sin modulación por esa sesión aislada

#### Scenario: El RIR se lee en la última serie

- GIVEN un ejercicio con varias series, cada una con su RIR
- WHEN el motor evalúa el RIR
- THEN usa únicamente el RIR de la última serie del ejercicio

#### Scenario: Desfase global aplicable y desactivable

- GIVEN `RIR_DESFASE_GLOBAL` configurado (candidato +1)
- WHEN el motor evalúa la tendencia
- THEN la lectura se corrige con el desfase
- AND con el desfase apagado la lectura usa el valor crudo

### Requirement: La meta condiciona el RIR; sin meta solo ACSM

El motor **MUST** recibir la meta como parámetro. Con `meta = null` (o `META_POR_DEFECTO`), el motor **MUST**
aplicar **solo ACSM** y **MUST NOT** leer el RIR. Con meta `FUERZA`, el RIR **MUST NOT** cambiar la decisión.
Con meta `HIPERTROFIA` o `DEFINICION`, el RIR **MAY** modular. El condicional de RIR **MUST** ser apagable por
flag (`USAR_RIR_COMO_SENAL`). En este change la integración de S2 pasa `meta = null`: el RIR queda probado en S1
pero **inactivo en producción** hasta que `adaptacion-plan` persista la meta (D-138, D-143).

#### Scenario: Sin meta no se lee RIR

- GIVEN `meta = null`
- WHEN el motor evalúa
- THEN decide solo por repeticiones de sobra (ACSM) y no usa el RIR

#### Scenario: Meta fuerza ignora el RIR

- GIVEN meta `FUERZA` y una tendencia de RIR que en otra meta desplazaría el porcentaje
- WHEN el motor evalúa
- THEN la decisión no cambia por el RIR

#### Scenario: Meta hipertrofia habilita el RIR

- GIVEN meta `HIPERTROFIA`
- WHEN el motor evalúa
- THEN el RIR puede modular la decisión del criterio ACSM

#### Scenario: Flag apagado vuelve a ACSM puro

- GIVEN meta `HIPERTROFIA` y `USAR_RIR_COMO_SENAL = false`
- WHEN el motor evalúa
- THEN decide solo por ACSM, sin modular por RIR

### Requirement: Descarga reactiva intacta

La descarga reactiva de D-59 **MUST** conservarse: `DESCARGA_FALLOS_CONSECUTIVOS` sesiones consecutivas con
fallo a la misma carga **MUST** disparar una descarga de `1 − DESCARGA_FACTOR_CARGA` (default 0.9 → −10 %,
heredado de D-59) sobre la carga, ajustada a la grilla del paso. El umbral **MUST** ser configurable
(`DESCARGA_FALLOS_CONSECUTIVOS`, default 3, heredado de D-59); con el default, dos fallos seguidos **MUST NOT**
descargar. Un acierto **MUST** cortar la racha.

#### Scenario: Tres fallos seguidos descargan

- GIVEN tres sesiones consecutivas sin cumplir el objetivo a la misma carga
- WHEN el motor evalúa
- THEN propone `descargar` con una carga `DESCARGA_FACTOR_CARGA` menor que la actual

#### Scenario: Dos fallos no descargan

- GIVEN dos sesiones consecutivas con fallo a la misma carga y `DESCARGA_FALLOS_CONSECUTIVOS = 3`
- WHEN el motor evalúa
- THEN propone `mantener`, sin descarga

#### Scenario: El umbral de fallos es configurable

- GIVEN `DESCARGA_FALLOS_CONSECUTIVOS = 2` y dos sesiones consecutivas con fallo a la misma carga
- WHEN el motor evalúa
- THEN propone `descargar`

#### Scenario: Un acierto corta la racha

- GIVEN dos fallos seguidos y una sesión con acierto a la misma carga
- WHEN el motor evalúa
- THEN la racha de fallos se reinicia y no hay descarga

### Requirement: Incremento por grilla del socio

La subida **MUST** respetar la grilla real del socio: `nueva carga = última + k × paso`, con
`k = max(1, redondeo(% elegido × última / paso))`, `%` dentro de `[INCREMENTO_PCT_MIN, INCREMENTO_PCT_MAX]` y
`paso` = `incrementoSugerido` de la regla `LINEAL` vigente (hoy global). El **piso de un paso** **MUST**
prevalecer sobre el tope del 10 % en cargas livianas, y el motivo **MUST** declararlo.

#### Scenario: Subida siempre en la grilla

- GIVEN última carga 50 kg, paso 2,5 y un % elegido que da `k = 2`
- WHEN el motor calcula la subida
- THEN propone `50 + 2 × 2,5 = 55 kg`, siempre múltiplo del paso desde la última carga

#### Scenario: Carga liviana, el piso prevalece sobre el tope

- GIVEN última carga 20 kg, paso 2,5 y un % elegido de 2 % (0,4 kg, menos de un paso)
- WHEN el motor calcula la subida
- THEN `k = max(1, redondeo(0,4 / 2,5)) = 1` y propone `20 + 2,5 = 22,5 kg` (12,5 %, por encima del tope)
- AND el motivo declara que el piso de un paso superó el tope porcentual

### Requirement: La descarga redondea a múltiplos absolutos

La promesa "nunca fuera de la grilla del socio" **MUST** aplicar a las **subidas**. La descarga de D-59
**MUST** redondear a múltiplos absolutos del paso y **MAY** devolver un peso armable que el socio nunca usó.

#### Scenario: La descarga puede salir de la grilla usada

- GIVEN una descarga que redondea a un múltiplo absoluto del paso que no coincide con cargas históricas
- WHEN el motor calcula la descarga
- THEN devuelve el múltiplo absoluto del paso, sin exigir que haya sido una carga previa del socio

### Requirement: Motivo textual en cada sugerencia

Toda `SugerenciaAdaptacion` **MUST** incluir un `motivo` legible que explique por qué propone ese tipo y ese
número. El motivo **MUST** ser distinto por tipo y **MUST** declarar las excepciones (piso que supera el tope,
tendencia de RIR, racha de fallos).

#### Scenario: Motivo de subida

- GIVEN una subida por repeticiones de sobra
- WHEN el motor emite la sugerencia
- THEN el motivo menciona las repeticiones de sobra y el porcentaje aplicado

#### Scenario: Motivo de mantener

- GIVEN una decisión de mantener
- WHEN el motor emite la sugerencia
- THEN el motivo dice cuántos intentos restan o por qué no hay subida

#### Scenario: Motivo de descarga

- GIVEN una descarga por racha de fallos
- WHEN el motor emite la sugerencia
- THEN el motivo menciona los fallos consecutivos y el porcentaje de descarga

### Requirement: Función pura y determinista

El motor **MUST** ser una función pura: **MUST NOT** leer base de datos, reloj, ni estado global o de módulo.
Dada la misma entrada (historial + prescripción + parámetros) **MUST** producir la misma salida.

#### Scenario: Determinismo con entradas idénticas

- GIVEN dos invocaciones con historial, prescripción y parámetros idénticos
- WHEN el motor se ejecuta dos veces
- THEN produce exactamente la misma `SugerenciaAdaptacion`

### Requirement: Población como límite declarado

El motor **MUST** documentar en su contrato/JSDoc las exclusiones de `research.md` §3.13 (menores de 18,
mayores de 60–65 sin evaluación, embarazo, lesión no rehabilitada, condición cardiovascular no controlada) como
**límite de aplicabilidad**, y **MUST NOT** validar edad ni lesiones en ejecución. Las exclusiones se documentan
en el contrato y en `research.md` §3.13; **no** son parámetros de configuración (el motor no las lee).

#### Scenario: El motor no valida población

- GIVEN un historial de un socio sin datos de edad ni lesiones
- WHEN el motor evalúa
- THEN no rechaza ni filtra por población, y el contrato declara las exclusiones

### Requirement: Umbrales como parámetros configurables candidatos

Todo umbral numérico del motor **MUST** ser un **parámetro configurable candidato** con su valor por defecto y
su fuente en `research.md`, **MUST NOT** ser una constante derivada de la evidencia. El valor por defecto
**MUST** poder sobrescribirse por configuración sin tocar el código del motor.

#### Scenario: Umbral parametrizado y sobrescribible

- GIVEN `INCREMENTO_PCT_MAX` con default 10 y fuente ACSM 2009 (§3.7)
- WHEN la configuración lo sobrescribe a 8
- THEN el motor aplica 8 como tope sin cambio de código

## Parámetros configurables candidatos

| Parámetro | Default | Fuente (`research.md`) | Tipo |
|---|---|---|---|
| `SUBIR_PASO_POR_CUMPLIMIENTO` | true | **heredado de D-59**, sin respaldo directo en `research.md` | bool |
| `REPS_SOBRANTES_PARA_SUBIR` | 1–2 | §3.7 (ACSM 2009) | rango de sobra |
| `INCREMENTO_PCT_MIN` | 2 | §3.7 (ACSM 2009) | % |
| `INCREMENTO_PCT_MAX` | 10 | §3.7 (ACSM 2009) | % |
| `RIR_DESFASE_GLOBAL` | +1 (desactivable) | §3.6 (Halperin 2022) | reps |
| `RIR_SERIE_DE_LECTURA` | "última serie" | §3.6 (Halperin 2022) | selector |
| `RIR_VENTANA_TENDENCIA` | 3 | sin respaldo (Robinson 2024 da la dirección, no el número) | sesiones |
| `USAR_RIR_COMO_SENAL` | true | ingeniería (Hickmott respalda viabilidad, no la elección) | bool |
| `DESCARGA_FACTOR_CARGA` | 0.9 | heredado de D-59, sin respaldo en `research.md` | factor |
| `DESCARGA_FALLOS_CONSECUTIVOS` | 3 | heredado de D-59 (hoy `FALLOS_PARA_DESCARGAR`) | entero |
| `RIR_TENDENCIA_ALTA` | 3 | ingeniería (Halperin 2022/Robinson 2024 dan dirección, no el corte) | RIR |
| `RIR_TENDENCIA_BAJA` | 1 | ingeniería (Halperin 2022/Robinson 2024 dan dirección, no el corte) | RIR |
| `RIR_MIN_LECTURAS` | 2 | ingeniería (nunca una sola sesión) | sesiones |
| `META_POR_DEFECTO` | solo ACSM (null) | proposal §S2 | enum/null |
| `NIVEL_POR_DEFECTO` | `BASICO` | proposal §S2 | enum |

**Solo documentados (no son parámetros del módulo)**: `POBLACION_EDAD_MIN`, `POBLACION_EDAD_MAX`,
`POBLACION_REQUIERE_NIVEL_EXPLICITO`, `RANGO_REPS_FUERZA`, `RANGO_REPS_HIPERTROFIA`, `RIR_OBJETIVO_FUERZA` y
`RIR_OBJETIVO_HIPERTROFIA` quedan como referencia en `research.md` §3.7 y §3.13. El motor no los lee en este
change, así que no entran al módulo (design).

## Acceptance Criteria

- **AC-586**: Cumplir exactamente el objetivo sube un paso (`SUBIR_PASO_POR_CUMPLIMIENTO`, base D-59); 1 repetición de sobra da el mínimo del rango (2 %) con piso de un paso; 2 dan 6 % (interpolación lineal, D-145); no cumplir no sube.
- **AC-587**: Tres o más repeticiones de sobra quedan topadas en el 10 %.
- **AC-588**: El RIR se lee solo en la última serie y nunca es gatillo de una sola sesión; se evalúa como tendencia sobre `RIR_VENTANA_TENDENCIA` y solo desplaza el porcentaje dentro del rango: no anula ni dispara una subida.
- **AC-589**: `RIR_DESFASE_GLOBAL` se aplica a la última serie y es desactivable.
- **AC-590**: Con `meta = null` o meta `FUERZA`, el RIR no cambia la decisión; con hipertrofia/definición puede modular; el flag `USAR_RIR_COMO_SENAL` apaga el condicional.
- **AC-591**: `DESCARGA_FALLOS_CONSECUTIVOS` (default 3, heredado de D-59) sesiones seguidas a la misma carga descargan con `DESCARGA_FACTOR_CARGA` (0,9 → −10 %); con el default, dos fallos no; un acierto corta la racha; cambiar el factor cambia la carga sugerida; con `DESCARGA_FALLOS_CONSECUTIVOS = 2`, dos fallos descargan.
- **AC-592**: La subida respeta `nueva carga = última + k × paso` con `k = max(1, redondeo(% × última / paso))` y `paso` = `incrementoSugerido` de la regla `LINEAL` global.
- **AC-593**: Con 20 kg y paso 2,5, el piso de un paso prevalece sobre el tope del 10 % (resultado 22,5 kg = 12,5 %) y el motivo lo declara.
- **AC-594**: La promesa de grilla aplica a las subidas; la descarga redondea a múltiplos absolutos del paso y puede dar un peso no usado.
- **AC-595**: Toda sugerencia incluye un `motivo` legible, distinto por tipo.
- **AC-596**: El motor es puro y determinista: sin base, sin reloj, misma entrada → misma salida.
- **AC-598**: El motor documenta las exclusiones de población (§3.13) como límite y no valida edad ni lesiones; no hay parámetros de configuración de población.
- **AC-599**: Todo umbral numérico es un parámetro configurable con default y fuente, sobrescribible sin tocar código; cada parámetro declarado tiene un consumidor en el esquema de decisión y las claves de `PARAMETROS_POR_DEFECTO`, `FUENTES_PARAMETROS` y `CONSUMIDORES_PARAMETROS` coinciden exactamente.
- **AC-609**: Sin historial juzgable, el motor devuelve `tipo: "primera"` con `carga: null` y no inventa un peso; la integración no lo invoca (AC-600, `continue` en `seguimientoDeEjercicios`).

## Trazabilidad

| Requirement | Escenarios | AC |
|---|---|---|
| Cumplimiento como base y sobra como escala | exacto sube un paso, 1 sobra (2 %), 2 sobras (6 %), 3+ topadas (10 %), no cumplir, base apagada | AC-586, AC-587 |
| Primera vez sin historial | sin historial | AC-609 |
| RIR como señal blanda sobre ventana | desplaza al extremo alto, desplaza al extremo bajo, no anula ni dispara, sesión única, última serie, desfase | AC-588, AC-589 |
| La meta condiciona el RIR | null, fuerza, hipertrofia, flag off | AC-590 |
| Descarga reactiva intacta | 3 fallos, 2 fallos, umbral configurable, acierto corta racha | AC-591 |
| Incremento por grilla del socio | en grilla, carga liviana | AC-592, AC-593 |
| La descarga redondea a múltiplos absolutos | descarga fuera de grilla usada | AC-594 |
| Motivo textual en cada sugerencia | subir, mantener, descargar | AC-595 |
| Función pura y determinista | determinismo | AC-596 |
| Población como límite declarado | no valida población | AC-598 |
| Umbrales como parámetros configurables | sobrescribible | AC-599 |

## Contrato de datos

| Dato | Origen | Uso |
|---|---|---|
| `HistorialEjercicioAdaptacion` (series con `carga`, `repeticiones`, `rir`, `tipo`) | `agruparSesiones` (historial-ejercicio) | entrada del motor |
| `prescripcion { series, repeticiones }` | `EjercicioEnRutina` de la rutina activa | objetivo juzgable |
| `paso` | `ReglaDeProgresion.incrementoSugerido` (`LINEAL` global) | grilla de la subida/descarga |
| `meta`, `nivel`, parámetros | entrada explícita del llamante | condicionales del motor |
| `SugerenciaAdaptacion { tipo, carga, repeticiones, motivo, parametrosUsados }` | salida del motor | consumida por la sugerencia de la sesión (S2) |

## Fuera de alcance

- Meso (volumen por músculo, estancamiento muscular, fatiga semanal) — change posterior (D-136).
- Macro (transición entre fases) y descarga por calendario.
- Días disponibles y lesiones como datos de entrada reales (el motor los acepta como parámetro opcional, no hay dato que los alimente).
- Estancamiento y `cambiar-repeticiones` (D-143): pasan a `adaptacion-plan`.
- Paso por ejercicio o por máquina (P-73).
- Validación de población en ejecución (solo límite declarado).

## Preguntas abiertas: ninguna

Las dos preguntas de esta capacidad quedaron resueltas en `design.md` §4:

1. **`RIR_VENTANA_TENDENCIA`**: default **3**, criterio de ingeniería sin respaldo (la tabla de parámetros ya lo refleja).
2. **Tipo `primera`**: se mantiene como tipo explícito con `carga = null`; ver el requisito "Primera vez sin
   historial" (AC-609).
