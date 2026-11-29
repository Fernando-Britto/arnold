# Archive Report — adaptacion-rutina

- **Change**: `adaptacion-rutina` (motor micro de adaptación por ejercicio)
- **Close date**: 2026-11-29
- **Artifact store**: openspec
- **Archived to**: `openspec/changes/archive/2026-11-29-adaptacion-rutina/`
- **Branch**: `feat/adaptacion-motor`, mergeada a `dev` por fast-forward (`0106f5f`)
- **Tasks**: 8/8 completas (`T-059a`…`T-059h`)

## Qué se entregó

### S1 · Motor puro

- `src/domains/sesion/parametros-adaptacion.ts`: tipos `Meta`, `Nivel`, `ParametrosAdaptacion`, defaults congelados,
  `FUENTES_PARAMETROS` y `CONSUMIDORES_PARAMETROS` con claves idénticas (AC-599).
- `src/domains/sesion/progresion-adaptacion.ts`: `sugerirAdaptacion` puro y determinista. Cumplir exacto sube un
  paso; 1/2/3+ repeticiones de sobra aplican 2/6/10 % (escala D-145); la grilla usa
  `última + k × paso`; la descarga reactiva de D-59 se conserva con factor y umbral configurables. El RIR modula
  solo subidas ya habilitadas por ACSM, sobre una ventana y con meta que lo justifique.
- `progresion-adaptacion.test.ts`: caracterización de D-59 (`tipo` + `carga`, sin `motivo`), ACSM, grilla, piso,
  descarga, RIR, determinismo y contrato de parámetros.

### S2 · Integración

- `progresion-ejercicio.ts`: `SesionLeida` expone `repeticionesRealizadas` y `rirUltimaSerie`; `sugerirProximaCarga`
  delega en `sugerirAdaptacion` conservando `{ tipo, carga, motivo }`, `planDesde`, cambio de plan y sin historial.
- `progresion-ejercicio.test.ts`: lectura ampliada, contrato y regresión de D-59/D-144.
- `sesion-de-entrenamiento.ts`: **sin cambios**. El cableado existente ya entregaba sesiones, prescripción, paso y
  `updatedAt`; producción usa `meta = null` y `nivel = null`.

## Decisiones

- D-145: escala de la sobra por interpolación lineal entre 2 % y 10 % (1 → 2 %, 2 → 6 %, 3+ → 10 %).
- D-144: el cumplimiento de D-59 es la base y la sobra ACSM escala.
- D-141: incremento por grilla a partir de `incrementoSugerido`.
- D-137/D-138: ACSM primario y RIR condicionado por la meta, apagable.
- El umbral de fallos de D-59 se parametrizó como `DESCARGA_FALLOS_CONSECUTIVOS` (default 3).

## Specs sincronizadas

| Dominio | Acción | Detalles |
|---|---|---|
| `adaptacion-motor` | **Creada** | Promovida a `openspec/specs/adaptacion-motor/spec.md`; AC-586…AC-599 y AC-609 |
| `progresion-sesion` | **Creada** | Promovida a `openspec/specs/progresion-sesion/spec.md`; AC-600…AC-608 |

## Verificación

- `npm test`: **284 suites / 4014 tests** en verde.
- `npx tsc --noEmit`: limpio.
- `npm run lint`: **0 errores** (96 warnings preexistentes).
- `npm run build`: OK.
- Mutaciones S1: invertir la sobra (3 tests fallan), quitar el piso de un paso (1) y desconectar la racha (4);
  todas se revirtieron y volvieron a verde.
- Mutaciones S2: desconectar el motor (15 tests fallan) y recortar la lectura a la primera serie/RIR (9); todas se
  revirtieron y volvieron a verde.
- Sin migraciones: no se tocó `prisma/schema.prisma` ni se crearon migraciones.
- Sin cambios de UI: el contrato visible `{ tipo, carga, motivo }` se conservó y las 6 suites con el motivo viejo
  quedaron verdes sin reescribirlas.

Observación: durante el cierre de S1, una corrida completa tuvo un timeout ajeno en
`src/app/puerta/page.test.tsx`; el test pasa aislado y la corrida final completa quedó en verde.

## Contenido del archivo

- `proposal.md`, `explore.md`, `research.md`, `design.md`, `tasks.md`
- `specs/adaptacion-motor/spec.md`, `specs/progresion-sesion/spec.md`
- `diferido/` (borradores de `adaptacion-plan`)
- `archive-report.md` (este archivo)

## Cierre

El change queda cerrado. La implementación está en `dev`; el trabajo posterior (`adaptacion-plan`) queda fuera de
este ciclo.
