/**
 * Motor puro de adaptación micro por ejercicio (S1).
 *
 * Sin base, sin reloj, sin aleatoriedad y sin UI: recibe el historial ya agrupado y la prescripción, y devuelve
 * una sugerencia determinista. La regla ACSM es el criterio primario; el RIR modula como señal blanda solo
 * cuando la meta lo justifica y la descarga reactiva de D-59 se conserva.
 *
 * Población: la evidencia de `research.md` §3.13 es de adultos sanos entrenados. El motor NO valida edad,
 * embarazo, lesiones ni condición cardiovascular: esas exclusiones son un límite declarado del contrato, no una
 * validación en ejecución (AC-598).
 *
 * Los umbrales viven en `parametros-adaptacion.ts`; acá no hay constantes derivadas de la evidencia.
 */
import type { PrescripcionEjercicio, TipoSugerencia } from "./progresion-ejercicio";
import type { Meta, Nivel, ParametrosAdaptacion } from "./parametros-adaptacion";
import { PARAMETROS_POR_DEFECTO } from "./parametros-adaptacion";

/** Lo que el motor necesita de una sesión ya juzgada por `leerSesion`. */
export interface SesionParaAdaptacion {
  carga: number;
  cumplida: boolean;
  /** Repeticiones de cada serie de trabajo que cuenta, en orden. */
  repeticionesRealizadas: number[];
  /** RIR de la última serie de trabajo de esa sesión; null si ninguna lo tiene. */
  rirUltimaSerie: number | null;
}

export interface SugerenciaAdaptacion {
  tipo: TipoSugerencia;
  /** kg; null si no hay un número honesto que dar. */
  carga: number | null;
  /** Objetivo de repeticiones de la prescripción (sin cambios en este change). */
  repeticiones: number;
  motivo: string;
  /** Nombres de parámetros que influyeron en la decisión. */
  parametrosUsados: string[];
}

export interface OpcionesAdaptacion {
  meta?: Meta | null;
  nivel?: Nivel | null;
  parametros?: Partial<ParametrosAdaptacion>;
}

/** Alias del default, para no romper imports de D-59. El valor efectivo sale del parámetro. */
export const FALLOS_PARA_DESCARGAR = PARAMETROS_POR_DEFECTO.DESCARGA_FALLOS_CONSECUTIVOS;
export const FACTOR_DESCARGA = PARAMETROS_POR_DEFECTO.DESCARGA_FACTOR_CARGA;

const redondear2 = (n: number) => Math.round(n * 100) / 100;

/** Mismo formato que el historial (coma decimal), pero local para no arrastrar `@/lib/gym-time`. */
function numeroLegible(n: number): string {
  return Number(n.toFixed(2)).toString().replace(".", ",");
}

/**
 * Sesiones seguidas con fallos, desde la más reciente. Se corta con un acierto o con un cambio de carga.
 */
export function rachaDeFallos(
  sesiones: ReadonlyArray<Pick<SesionParaAdaptacion, "carga" | "cumplida">>
): number {
  let racha = 0;
  for (let i = sesiones.length - 1; i >= 0; i--) {
    if (sesiones[i].cumplida) break;
    if (i < sesiones.length - 1 && sesiones[i].carga !== sesiones[i + 1].carga) break;
    racha++;
  }
  return racha;
}

/** Factor de descarga sobre una carga, ajustado a múltiplos absolutos del paso (D-59). */
export function cargaDescargada(
  carga: number,
  incremento: number,
  factor: number = FACTOR_DESCARGA
): number | null {
  const paso = incremento > 0 ? incremento : 2.5;
  const objetivo = redondear2(Math.round((carga * factor) / paso) * paso);
  const menor = objetivo >= carga ? redondear2(carga - paso) : objetivo;
  return menor >= paso ? menor : null;
}

/** Escala lineal de D-145: 1 sobra = MIN, 2 = punto medio, 3+ = MAX. */
function pctPorSobra(sobra: number, parametros: ParametrosAdaptacion): number {
  const nivel = Math.min(sobra, 3);
  return (
    parametros.INCREMENTO_PCT_MIN +
    ((parametros.INCREMENTO_PCT_MAX - parametros.INCREMENTO_PCT_MIN) * (nivel - 1)) / 2
  );
}

function subirPorPorcentaje(
  ultima: SesionParaAdaptacion,
  prescripcion: PrescripcionEjercicio,
  paso: number,
  pct: number,
  parametros: ParametrosAdaptacion
): SugerenciaAdaptacion {
  const bruto = Math.round(((pct / 100) * ultima.carga) / paso);
  const k = Math.max(1, bruto);
  const delta = redondear2(k * paso);
  const carga = redondear2(ultima.carga + delta);
  const sobra =
    ultima.repeticionesRealizadas.length > 0
      ? Math.min(...ultima.repeticionesRealizadas) - prescripcion.repeticiones
      : 0;

  const pisoSuperaTope =
    bruto < 1 && (paso / ultima.carga) * 100 > parametros.INCREMENTO_PCT_MAX;
  const motivo =
    pisoSuperaTope && sobra === 1
      ? `Te sobró una repetición: +${numeroLegible(delta)} kg. Es un paso entero, aunque pase del 10 %, porque la carga es liviana.`
      : `Te sobraron ${sobra} repeticiones la última vez: +${numeroLegible(pct)} % (+${numeroLegible(delta)} kg).`;

  return {
    tipo: "subir",
    carga,
    repeticiones: prescripcion.repeticiones,
    motivo,
    parametrosUsados: [
      "REPS_SOBRANTES_PARA_SUBIR",
      "INCREMENTO_PCT_MIN",
      "INCREMENTO_PCT_MAX",
    ],
  };
}

/**
 * Sugerencia de carga para la próxima sesión.
 *
 * `sesiones` va de la más antigua a la más reciente y ya viene filtrada por `planDesde` en el adaptador. El
 * motor no conoce fechas ni planes: solo juzga las sesiones que recibe.
 */
export function sugerirAdaptacion(
  sesiones: SesionParaAdaptacion[],
  prescripcion: PrescripcionEjercicio,
  pasoArg: number,
  opciones?: OpcionesAdaptacion
): SugerenciaAdaptacion {
  const parametros: ParametrosAdaptacion = {
    ...PARAMETROS_POR_DEFECTO,
    ...opciones?.parametros,
  };
  const paso = pasoArg > 0 ? pasoArg : 2.5;

  if (sesiones.length === 0) {
    return {
      tipo: "primera",
      carga: null,
      repeticiones: prescripcion.repeticiones,
      motivo: "Primera vez con este ejercicio: esta sesión marca tu punto de partida.",
      parametrosUsados: [],
    };
  }

  const ultima = sesiones[sesiones.length - 1];

  if (ultima.carga <= 0) {
    return {
      tipo: "mantener",
      carga: null,
      repeticiones: prescripcion.repeticiones,
      motivo: "No hay una carga registrada la última vez, así que no hay un peso para sugerir.",
      parametrosUsados: [],
    };
  }

  const racha = rachaDeFallos(sesiones);

  if (racha >= parametros.DESCARGA_FALLOS_CONSECUTIVOS) {
    const baja = cargaDescargada(ultima.carga, paso, parametros.DESCARGA_FACTOR_CARGA);
    if (baja === null) {
      return {
        tipo: "mantener",
        carga: ultima.carga,
        repeticiones: prescripcion.repeticiones,
        motivo: "Ya estás en la carga más baja posible: mismo peso otra vez.",
        parametrosUsados: ["DESCARGA_FALLOS_CONSECUTIVOS", "DESCARGA_FACTOR_CARGA"],
      };
    }
    return {
      tipo: "descargar",
      carga: baja,
      repeticiones: prescripcion.repeticiones,
      motivo: `${racha} sesiones seguidas sin llegar a las repeticiones: bajá a ${numeroLegible(baja)} kg y volvé a subir.`,
      parametrosUsados: ["DESCARGA_FALLOS_CONSECUTIVOS", "DESCARGA_FACTOR_CARGA"],
    };
  }

  if (ultima.cumplida) {
    const sobra =
      ultima.repeticionesRealizadas.length > 0
        ? Math.min(...ultima.repeticionesRealizadas) - prescripcion.repeticiones
        : 0;

    if (sobra === 0) {
      if (parametros.SUBIR_PASO_POR_CUMPLIMIENTO) {
        return {
          tipo: "subir",
          carga: redondear2(ultima.carga + paso),
          repeticiones: prescripcion.repeticiones,
          motivo: `Hiciste todas las repeticiones la última vez: +${numeroLegible(paso)} kg.`,
          parametrosUsados: ["SUBIR_PASO_POR_CUMPLIMIENTO"],
        };
      }
      return {
        tipo: "mantener",
        carga: ultima.carga,
        repeticiones: prescripcion.repeticiones,
        motivo:
          "Cumpliste lo prescrito, pero la subida por cumplimiento está apagada: mismo peso otra vez.",
        parametrosUsados: ["SUBIR_PASO_POR_CUMPLIMIENTO"],
      };
    }

    return subirPorPorcentaje(
      ultima,
      prescripcion,
      paso,
      pctPorSobra(sobra, parametros),
      parametros
    );
  }

  const faltan = Math.max(0, parametros.DESCARGA_FALLOS_CONSECUTIVOS - racha);
  return {
    tipo: "mantener",
    carga: ultima.carga,
    repeticiones: prescripcion.repeticiones,
    motivo: `No llegaste a todas las repeticiones la última vez: mismo peso otra vez. Con ${faltan} ${faltan === 1 ? "intento" : "intentos"} más sin lograrlo, se baja el peso.`,
    parametrosUsados: ["DESCARGA_FALLOS_CONSECUTIVOS"],
  };
}
