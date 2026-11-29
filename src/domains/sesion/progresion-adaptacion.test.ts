/**
 * Motor de adaptación micro (S1). Esta primera parte caracteriza el comportamiento de D-59 que NO debe cambiar:
 * aserta `tipo` + `carga`, nunca `motivo`, porque D-144 cambia los textos a propósito.
 */
import { sugerirProximaCarga } from "./progresion-ejercicio";
import type { SesionHistorica } from "./historial-ejercicio";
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
