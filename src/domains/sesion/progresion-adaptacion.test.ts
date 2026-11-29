/**
 * Motor de adaptación micro (S1). Esta primera parte caracteriza el comportamiento de D-59 que NO debe cambiar:
 * aserta `tipo` + `carga`, nunca `motivo`, porque D-144 cambia los textos a propósito.
 */
import { sugerirProximaCarga } from "./progresion-ejercicio";
import type { SesionHistorica } from "./historial-ejercicio";
import { sugerirAdaptacion, type SesionParaAdaptacion } from "./progresion-adaptacion";
import {
  CONSUMIDORES_PARAMETROS,
  FUENTES_PARAMETROS,
  PARAMETROS_POR_DEFECTO,
} from "./parametros-adaptacion";

const PRESCRIPCION = { series: 3, repeticiones: 8 };
let dia = 0;

/** Sesión pasada con series `[carga, repeticiones]`; cada llamada es un día posterior. */
function sesion(...series: Array<[number, number]>): SesionHistorica {
  dia += 1;
  return {
    fecha: new Date(Date.UTC(2026, 8, dia, 15)),
    series: series.map(([carga, repeticiones]) => ({ carga, repeticiones, rir: 2 })),
  };
}

const acierta = (carga: number) => sesion([carga, 8], [carga, 8], [carga, 8]);
const falla = (carga: number) => sesion([carga, 8], [carga, 8], [carga, 6]);
const sinCarga = () => sesion([0, 8], [0, 8], [0, 8]);

describe("caracterización de D-59 que no cambia", () => {
  it("sin historial devuelve primera sin inventar carga", () => {
    expect(sugerirProximaCarga([], PRESCRIPCION, 2.5)).toMatchObject({ tipo: "primera", carga: null });
  });

  it("cumplir exactamente sube un paso", () => {
    expect(sugerirProximaCarga([acierta(40)], PRESCRIPCION, 2.5)).toMatchObject({
      tipo: "subir",
      carga: 42.5,
    });
  });

  it("un fallo mantiene la misma carga", () => {
    expect(sugerirProximaCarga([falla(40)], PRESCRIPCION, 2.5)).toMatchObject({
      tipo: "mantener",
      carga: 40,
    });
  });

  it("dos fallos seguidos todavía no descargan", () => {
    expect(sugerirProximaCarga([falla(40), falla(40)], PRESCRIPCION, 2.5)).toMatchObject({
      tipo: "mantener",
      carga: 40,
    });
  });

  it("tres fallos seguidos a la misma carga descargan", () => {
    expect(sugerirProximaCarga([falla(40), falla(40), falla(40)], PRESCRIPCION, 2.5)).toMatchObject({
      tipo: "descargar",
      carga: 35,
    });
  });

  it("un acierto corta la racha y vuelve a subir", () => {
    expect(
      sugerirProximaCarga([falla(40), falla(40), acierta(40)], PRESCRIPCION, 2.5)
    ).toMatchObject({ tipo: "subir", carga: 42.5 });
  });

  it("un cambio de plan mantiene la carga previa y retoma desde ahí", () => {
    const despues = new Date(Date.UTC(2027, 0, 1, 0));
    expect(sugerirProximaCarga([acierta(40)], PRESCRIPCION, 2.5, despues)).toMatchObject({
      tipo: "mantener",
      carga: 40,
    });
  });

  it("sin carga registrada no inventa kilos", () => {
    expect(sugerirProximaCarga([sinCarga()], PRESCRIPCION, 2.5)).toMatchObject({
      tipo: "mantener",
      carga: null,
    });
  });
});

describe("contrato de parámetros del motor", () => {
  const clavesDefaults = Object.keys(PARAMETROS_POR_DEFECTO).sort();
  const clavesFuentes = FUENTES_PARAMETROS.map((f) => f.parametro).sort();
  const clavesConsumidores = Object.keys(CONSUMIDORES_PARAMETROS).sort();

  it("declara exactamente las mismas claves en defaults, fuentes y consumidores", () => {
    expect(clavesFuentes).toEqual(clavesDefaults);
    expect(clavesConsumidores).toEqual(clavesDefaults);
    expect(new Set(clavesFuentes).size).toBe(clavesFuentes.length);
  });

  it("congela los defaults y declara fuente y etiqueta por parámetro", () => {
    expect(Object.isFrozen(PARAMETROS_POR_DEFECTO)).toBe(true);
    for (const fuente of FUENTES_PARAMETROS) {
      expect(fuente.fuente.length).toBeGreaterThan(0);
      expect(["evidencia", "heredado", "ingenieria"]).toContain(fuente.etiqueta);
    }
  });

  it("usa los defaults acordados", () => {
    expect(PARAMETROS_POR_DEFECTO).toMatchObject({
      SUBIR_PASO_POR_CUMPLIMIENTO: true,
      REPS_SOBRANTES_PARA_SUBIR: { min: 1, max: 2 },
      INCREMENTO_PCT_MIN: 2,
      INCREMENTO_PCT_MAX: 10,
      RIR_DESFASE_GLOBAL: 1,
      RIR_SERIE_DE_LECTURA: "ultima",
      RIR_VENTANA_TENDENCIA: 3,
      USAR_RIR_COMO_SENAL: true,
      DESCARGA_FACTOR_CARGA: 0.9,
      DESCARGA_FALLOS_CONSECUTIVOS: 3,
      RIR_TENDENCIA_ALTA: 3,
      RIR_TENDENCIA_BAJA: 1,
      RIR_MIN_LECTURAS: 2,
      META_POR_DEFECTO: null,
      NIVEL_POR_DEFECTO: "BASICO",
    });
  });

  it("etiqueta el umbral de fallos como heredado y le da consumidor", () => {
    const fuente = FUENTES_PARAMETROS.find((f) => f.parametro === "DESCARGA_FALLOS_CONSECUTIVOS");
    expect(fuente?.etiqueta).toBe("heredado");
    expect(CONSUMIDORES_PARAMETROS.DESCARGA_FALLOS_CONSECUTIVOS.length).toBeGreaterThan(0);
  });
});

function sesionMotor(carga: number, reps: number[], rir: number | null = 2): SesionParaAdaptacion {
  return {
    carga,
    cumplida:
      reps.length >= PRESCRIPCION.series && reps.every((r) => r >= PRESCRIPCION.repeticiones),
    repeticionesRealizadas: reps,
    rirUltimaSerie: rir,
  };
}

const motorExacto = (carga: number) => sesionMotor(carga, [8, 8, 8]);
const motorSobra = (carga: number, sobra: number) =>
  sesionMotor(carga, [8 + sobra, 8 + sobra, 8 + sobra]);
const motorFalla = (carga: number) => sesionMotor(carga, [8, 8, 6]);

describe("motor de adaptación: ACSM, grilla y descarga", () => {
  it("sin historial devuelve primera sin inventar carga", () => {
    expect(sugerirAdaptacion([], PRESCRIPCION, 2.5)).toMatchObject({
      tipo: "primera",
      carga: null,
      repeticiones: 8,
    });
  });

  it("cumplir exactamente sube un paso y conserva el motivo de D-59", () => {
    const sugerencia = sugerirAdaptacion([motorExacto(40)], PRESCRIPCION, 2.5);
    expect(sugerencia).toMatchObject({ tipo: "subir", carga: 42.5, repeticiones: 8 });
    expect(sugerencia.motivo).toContain("Hiciste todas las repeticiones la última vez: +2,5 kg.");
  });

  it("1 repetición de sobra aplica 2 % con piso de un paso: 100 kg → 102,5 kg", () => {
    const sugerencia = sugerirAdaptacion([motorSobra(100, 1)], PRESCRIPCION, 2.5);
    expect(sugerencia).toMatchObject({ tipo: "subir", carga: 102.5 });
    expect(sugerencia.motivo).toContain("Te sobraron 1 repeticiones");
    expect(sugerencia.motivo).toContain("+2,5 kg");
  });

  it("2 repeticiones de sobra aplican 6 %: 100 kg → 105 kg", () => {
    const sugerencia = sugerirAdaptacion([motorSobra(100, 2)], PRESCRIPCION, 2.5);
    expect(sugerencia).toMatchObject({ tipo: "subir", carga: 105 });
    expect(sugerencia.motivo).toContain("Te sobraron 2 repeticiones");
    expect(sugerencia.motivo).toContain("+5 kg");
  });

  it("3 o más repeticiones de sobra se topan en 10 %: 100 kg → 110 kg", () => {
    const sugerencia = sugerirAdaptacion([motorSobra(100, 3)], PRESCRIPCION, 2.5);
    expect(sugerencia).toMatchObject({ tipo: "subir", carga: 110 });
    expect(sugerencia.motivo).toContain("Te sobraron 3 repeticiones");
    expect(sugerencia.motivo).toContain("+10 kg");
  });

  it("20 kg con paso 2,5 y 1 sobra declara el piso de un paso", () => {
    const sugerencia = sugerirAdaptacion([motorSobra(20, 1)], PRESCRIPCION, 2.5);
    expect(sugerencia).toMatchObject({ tipo: "subir", carga: 22.5 });
    expect(sugerencia.motivo).toContain("Te sobró una repetición");
    expect(sugerencia.motivo).toContain("aunque pase del 10 %");
  });

  it("50 kg con 3+ sobras usa la grilla: k = 2 → 55 kg", () => {
    expect(sugerirAdaptacion([motorSobra(50, 3)], PRESCRIPCION, 2.5).carga).toBe(55);
  });

  it("no cumplir mantiene la misma carga", () => {
    const sugerencia = sugerirAdaptacion([motorFalla(40)], PRESCRIPCION, 2.5);
    expect(sugerencia).toMatchObject({ tipo: "mantener", carga: 40 });
    expect(sugerencia.motivo).toContain("2 intentos más");
  });

  it("la base por cumplimiento se puede apagar", () => {
    expect(
      sugerirAdaptacion([motorExacto(40)], PRESCRIPCION, 2.5, {
        parametros: { SUBIR_PASO_POR_CUMPLIMIENTO: false },
      })
    ).toMatchObject({ tipo: "mantener", carga: 40 });
  });

  it("dos fallos no descargan; tres sí", () => {
    expect(
      sugerirAdaptacion([motorFalla(40), motorFalla(40)], PRESCRIPCION, 2.5)
    ).toMatchObject({ tipo: "mantener", carga: 40 });
    expect(
      sugerirAdaptacion([motorFalla(40), motorFalla(40), motorFalla(40)], PRESCRIPCION, 2.5)
    ).toMatchObject({ tipo: "descargar", carga: 35 });
  });

  it("un acierto corta la racha y vuelve a subir", () => {
    expect(
      sugerirAdaptacion([motorFalla(40), motorFalla(40), motorExacto(40)], PRESCRIPCION, 2.5)
    ).toMatchObject({ tipo: "subir", carga: 42.5 });
  });

  it("cambiar el factor de descarga cambia la carga sugerida", () => {
    const sugerencia = sugerirAdaptacion(
      [motorFalla(40), motorFalla(40), motorFalla(40)],
      PRESCRIPCION,
      2.5,
      { parametros: { DESCARGA_FACTOR_CARGA: 0.8 } }
    );
    expect(sugerencia.carga).toBe(32.5);
  });

  it("bajar el umbral de fallos a 2 descarga con dos fallos", () => {
    const sugerencia = sugerirAdaptacion(
      [motorFalla(40), motorFalla(40)],
      PRESCRIPCION,
      2.5,
      { parametros: { DESCARGA_FALLOS_CONSECUTIVOS: 2 } }
    );
    expect(sugerencia.tipo).toBe("descargar");
  });

  it("la descarga redondea a múltiplos absolutos del paso", () => {
    const sugerencia = sugerirAdaptacion(
      [motorFalla(42), motorFalla(42), motorFalla(42)],
      PRESCRIPCION,
      2.5
    );
    expect(sugerencia.carga).toBe(37.5);
  });

  it("es determinista con entradas idénticas", () => {
    const sesiones = [motorFalla(40), motorFalla(40), motorExacto(40)];
    expect(sugerirAdaptacion(sesiones, PRESCRIPCION, 2.5)).toEqual(
      sugerirAdaptacion(sesiones, PRESCRIPCION, 2.5)
    );
  });
});

describe("motor de adaptación: RIR como modulador", () => {
  const conRir = (rir: number | null, sobra = 1) =>
    sesionMotor(100, [8 + sobra, 8 + sobra, 8 + sobra], rir);
  const tendencia = (rir: number | null, sobra = 1) => [
    conRir(rir, sobra),
    conRir(rir, sobra),
    conRir(rir, sobra),
  ];

  it("una tendencia alta lleva el porcentaje al extremo alto", () => {
    const sugerencia = sugerirAdaptacion(tendencia(4), PRESCRIPCION, 2.5, {
      meta: "HIPERTROFIA",
    });
    expect(sugerencia).toMatchObject({ tipo: "subir", carga: 110 });
    expect(sugerencia.motivo).toContain("tendencia de RIR alto");
  });

  it("una tendencia baja lleva el porcentaje al extremo bajo", () => {
    const sugerencia = sugerirAdaptacion(tendencia(0, 2), PRESCRIPCION, 2.5, {
      meta: "HIPERTROFIA",
    });
    expect(sugerencia).toMatchObject({ tipo: "subir", carga: 102.5 });
    expect(sugerencia.motivo).toContain("tendencia de RIR bajo");
  });

  it("el RIR no dispara una subida si no hay sobra que la habilite", () => {
    expect(
      sugerirAdaptacion([sesionMotor(40, [8, 8, 6], 1)], PRESCRIPCION, 2.5, {
        meta: "HIPERTROFIA",
      })
    ).toMatchObject({ tipo: "mantener", carga: 40 });
  });

  it("una sola sesión con RIR atípico no gatilla la tendencia", () => {
    const sugerencia = sugerirAdaptacion([conRir(5)], PRESCRIPCION, 2.5, {
      meta: "HIPERTROFIA",
    });
    expect(sugerencia.carga).toBe(102.5);
    expect(sugerencia.motivo).not.toContain("tendencia de RIR");
  });

  it("sin meta no se lee el RIR", () => {
    const sugerencia = sugerirAdaptacion(tendencia(4), PRESCRIPCION, 2.5);
    expect(sugerencia.carga).toBe(102.5);
    expect(sugerencia.motivo).not.toContain("tendencia de RIR");
  });

  it("la meta fuerza ignora el RIR", () => {
    const sugerencia = sugerirAdaptacion(tendencia(4), PRESCRIPCION, 2.5, {
      meta: "FUERZA",
    });
    expect(sugerencia.carga).toBe(102.5);
    expect(sugerencia.motivo).not.toContain("tendencia de RIR");
  });

  it("el flag USAR_RIR_COMO_SENAL apaga el condicional", () => {
    const sugerencia = sugerirAdaptacion(tendencia(4), PRESCRIPCION, 2.5, {
      meta: "HIPERTROFIA",
      parametros: { USAR_RIR_COMO_SENAL: false },
    });
    expect(sugerencia.carga).toBe(102.5);
    expect(sugerencia.motivo).not.toContain("tendencia de RIR");
  });

  it("el desfase global se aplica y se puede desactivar", () => {
    const conDesfase = sugerirAdaptacion(
      [conRir(2), conRir(2), conRir(2)],
      PRESCRIPCION,
      2.5,
      { meta: "HIPERTROFIA" }
    );
    expect(conDesfase.carga).toBe(110);

    const sinDesfase = sugerirAdaptacion(
      [conRir(2), conRir(2), conRir(2)],
      PRESCRIPCION,
      2.5,
      { meta: "HIPERTROFIA", parametros: { RIR_DESFASE_GLOBAL: null } }
    );
    expect(sinDesfase.carga).toBe(102.5);
  });

  it("el nivel no cambia el cálculo de carga", () => {
    const conNivel = sugerirAdaptacion(tendencia(4), PRESCRIPCION, 2.5, {
      meta: "HIPERTROFIA",
      nivel: "AVANZADO",
    });
    const sinNivel = sugerirAdaptacion(tendencia(4), PRESCRIPCION, 2.5, {
      meta: "HIPERTROFIA",
      nivel: null,
    });
    expect(conNivel.carga).toBe(sinNivel.carga);
  });
});
