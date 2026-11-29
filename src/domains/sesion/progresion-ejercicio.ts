/**
 * Motor de progresión por ejercicio (T-046d, D-59). Funciones PURAS: no usan Prisma ni React.
 *
 * No se guarda ningún contador: cada vez se lee qué pasó en el historial y de ahí sale la carga
 * sugerida. Así corregir un dato corrige también la sugerencia, y la pantalla puede decir SIEMPRE
 * por qué propone ese número.
 *
 * Cómo se lee una sesión:
 * - serie hecha con las repeticiones objetivo (o más) = acierto;
 * - serie con menos repeticiones, o que no se hizo = fallo;
 * - solo cuentan las series que la rutina pide: una serie extra no sube ni arruina nada;
 * - tipos de serie (T-047, D-64): el **drop set** se ignora por completo (no ocupa una serie, no
 *   cuenta para la carga ni para el juicio): es una serie extra que cuelga de la anterior. Las
 *   series **hasta el fallo** cuentan como cualquier otra. El calentamiento ni llega acá: la
 *   consulta lo deja afuera.
 *
 * Si la rutina cambió (series o repeticiones), las sesiones anteriores al cambio se hicieron contra
 * otro plan: no se juzgan, para no descargar por un fallo que ya no es un fallo (`planDesde`).
 *
 * La decisión de subir, mantener o descargar vive en `sugerirAdaptacion` (S1). Este archivo conserva la
 * lectura de sesión, el filtro `planDesde` y el contrato `Sugerencia { tipo, carga, motivo }` que consumen la
 * pantalla, el resumen y el Home.
 */
import { cargaPrecargada } from "./historial-ejercicio";
import type { SesionHistorica, UltimaVez } from "./historial-ejercicio";
import { sugerirAdaptacion } from "./progresion-adaptacion";
import type { OpcionesAdaptacion } from "./progresion-adaptacion";

export {
  FALLOS_PARA_DESCARGAR,
  FACTOR_DESCARGA,
  cargaDescargada,
  rachaDeFallos,
} from "./progresion-adaptacion";

/** Lo que la rutina le pide al socio en un ejercicio (`EjercicioEnRutina`). */
export interface PrescripcionEjercicio {
  series: number;
  repeticiones: number;
}

/** Una sesión reducida a lo que el motor necesita para juzgarla. */
export interface SesionLeida {
  /** Mayor carga de las series que cuentan. 0 si no se registró carga. */
  carga: number;
  /** true si todas las series pedidas se hicieron con las repeticiones objetivo o más. */
  cumplida: boolean;
  /** Repeticiones de cada serie de trabajo que cuenta, en el orden en que se hicieron. */
  repeticionesRealizadas: number[];
  /** RIR de la última serie de trabajo de esta sesión; null si ninguna lo tiene. */
  rirUltimaSerie: number | null;
}

export type TipoSugerencia = "primera" | "subir" | "mantener" | "descargar";

export interface Sugerencia {
  tipo: TipoSugerencia;
  /** Carga sugerida en kg; null si no hay un número honesto que dar. */
  carga: number | null;
  /** Por qué se sugiere eso, listo para mostrar. */
  motivo: string;
}

/**
 * Lee una sesión pasada contra lo que la rutina pide.
 *
 * El drop set cuelga de la serie anterior: no es una serie nueva. Por eso se descarta antes de
 * juzgar, no ocupa un lugar en la rutina y no aporta carga de trabajo. Así una serie floja de
 * drop no frena la progresión ni tapa una serie de trabajo que faltó.
 */
export function leerSesion(
  sesion: Pick<SesionHistorica, "series">,
  prescripcion: PrescripcionEjercicio
): SesionLeida {
  const pedidas = Math.max(1, prescripcion.series);
  const deTrabajo = sesion.series.filter((s) => s.tipo !== "DROP_SET" && s.tipo !== "CALENTAMIENTO");

  const cuentan = deTrabajo.slice(0, pedidas);
  const carga = cuentan.reduce((max, s) => Math.max(max, s.carga), 0);
  const cumplida =
    prescripcion.repeticiones > 0 &&
    deTrabajo.length >= pedidas &&
    cuentan.every((s) => s.repeticiones >= prescripcion.repeticiones);
  return {
    carga,
    cumplida,
    repeticionesRealizadas: cuentan.map((s) => s.repeticiones),
    rirUltimaSerie: cuentan.length > 0 ? (cuentan[cuentan.length - 1].rir ?? null) : null,
  };
}

/**
 * La carga que corresponde probar en la próxima sesión, con el motivo.
 * `sesiones` va de la más antigua a la más reciente. `planDesde` es cuándo se tocó por última vez
 * el ejercicio en la rutina (`EjercicioEnRutina.updatedAt`): lo anterior es de otro plan.
 */
export function sugerirProximaCarga(
  todas: SesionHistorica[],
  prescripcion: PrescripcionEjercicio,
  incrementoKg: number,
  planDesde?: Date | null,
  opciones?: OpcionesAdaptacion
): Sugerencia {
  const sesiones = planDesde
    ? todas.filter((s) => s.fecha.getTime() >= planDesde.getTime())
    : todas;

  if (todas.length > 0 && sesiones.length === 0) {
    const previa = leerSesion(todas[todas.length - 1], prescripcion).carga;
    return {
      tipo: "mantener",
      carga: previa > 0 ? previa : null,
      motivo:
        "Cambió el plan de este ejercicio: mismo peso otra vez y desde ahí se retoma la progresión.",
    };
  }

  if (sesiones.length === 0) {
    return {
      tipo: "primera",
      carga: null,
      motivo: "Primera vez con este ejercicio: esta sesión marca tu punto de partida.",
    };
  }

  const leidas = sesiones.map((s) => leerSesion(s, prescripcion));
  const adaptacion = sugerirAdaptacion(leidas, prescripcion, incrementoKg, opciones);
  return {
    tipo: adaptacion.tipo,
    carga: adaptacion.carga,
    motivo: adaptacion.motivo,
  };
}

/**
 * Carga con la que arranca la serie `numeroSerie`. Si hay que subir o bajar, todas las series
 * arrancan en la carga sugerida; si hay que mantener, cada serie repite la de la última vez.
 * Así la app precarga exactamente el número que dice sugerir.
 */
export function cargaInicial(
  ultimaVez: Pick<UltimaVez, "series"> | null,
  sugerencia: Sugerencia | null,
  numeroSerie: number
): number | null {
  if (sugerencia && (sugerencia.tipo === "subir" || sugerencia.tipo === "descargar")) {
    return sugerencia.carga;
  }
  return cargaPrecargada(ultimaVez, numeroSerie);
}
