/**
 * Parámetros configurables candidatos del motor de adaptación micro (S1).
 *
 * Módulo PURO: no importa Prisma, base de datos, reloj ni aleatoriedad. El motor recibe los parámetros como
 * argumento (con estos defaults), así se pueden sobrescribir sin tocar el código del motor (AC-599).
 *
 * Cada umbral declara su valor, su fuente y su etiqueta. La evidencia fija direcciones y rangos; cuando el
 * número es una decisión de ingeniería, se dice explícitamente.
 */

export type Meta = "FUERZA" | "HIPERTROFIA" | "DEFINICION";
export type Nivel = "BASICO" | "INTERMEDIO" | "AVANZADO";

export interface ParametrosAdaptacion {
  /** Cumplir exactamente el objetivo sube un paso (heredado de D-59, D-144). */
  SUBIR_PASO_POR_CUMPLIMIENTO: boolean;
  /** Repeticiones de sobra que habilitan la escala ACSM. */
  REPS_SOBRANTES_PARA_SUBIR: { min: number; max: number };
  /** Porcentaje mínimo de subida por sobra (ACSM 2009). */
  INCREMENTO_PCT_MIN: number;
  /** Porcentaje máximo de subida por sobra (ACSM 2009). */
  INCREMENTO_PCT_MAX: number;
  /** Desfase global del RIR; null lo desactiva (Halperin 2022). */
  RIR_DESFASE_GLOBAL: number | null;
  /** Serie que se lee para la tendencia de RIR. */
  RIR_SERIE_DE_LECTURA: "ultima";
  /** Sesiones de la ventana de tendencia de RIR (criterio de ingeniería). */
  RIR_VENTANA_TENDENCIA: number;
  /** Permite apagar la modulación por RIR sin cambiar la meta. */
  USAR_RIR_COMO_SENAL: boolean;
  /** Factor de descarga reactiva de D-59. */
  DESCARGA_FACTOR_CARGA: number;
  /** Fallos consecutivos que disparan la descarga (heredado de D-59). */
  DESCARGA_FALLOS_CONSECUTIVOS: number;
  /** RIR promedio que se considera tendencia alta (lejos del fallo). */
  RIR_TENDENCIA_ALTA: number;
  /** RIR promedio que se considera tendencia baja (cerca del fallo). */
  RIR_TENDENCIA_BAJA: number;
  /** Mínimo de sesiones con RIR para considerar que hay tendencia. */
  RIR_MIN_LECTURAS: number;
  /** Meta por defecto cuando el llamante no pasa una. */
  META_POR_DEFECTO: Meta | null;
  /** Nivel por defecto cuando el llamante no pasa uno. */
  NIVEL_POR_DEFECTO: Nivel;
}

export interface FuenteParametro {
  parametro: keyof ParametrosAdaptacion;
  valor: unknown;
  fuente: string;
  etiqueta: "evidencia" | "heredado" | "ingenieria";
}

const REPS_SOBRANTES_PARA_SUBIR = Object.freeze({ min: 1, max: 2 });

export const PARAMETROS_POR_DEFECTO: Readonly<ParametrosAdaptacion> = Object.freeze({
  SUBIR_PASO_POR_CUMPLIMIENTO: true,
  REPS_SOBRANTES_PARA_SUBIR,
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

export const FUENTES_PARAMETROS: readonly FuenteParametro[] = [
  {
    parametro: "SUBIR_PASO_POR_CUMPLIMIENTO",
    valor: true,
    fuente: "D-59 (heredado, D-144)",
    etiqueta: "heredado",
  },
  {
    parametro: "REPS_SOBRANTES_PARA_SUBIR",
    valor: REPS_SOBRANTES_PARA_SUBIR,
    fuente: "research.md §3.7 (ACSM 2009)",
    etiqueta: "evidencia",
  },
  {
    parametro: "INCREMENTO_PCT_MIN",
    valor: 2,
    fuente: "research.md §3.7 (ACSM 2009)",
    etiqueta: "evidencia",
  },
  {
    parametro: "INCREMENTO_PCT_MAX",
    valor: 10,
    fuente: "research.md §3.7 (ACSM 2009)",
    etiqueta: "evidencia",
  },
  {
    parametro: "RIR_DESFASE_GLOBAL",
    valor: 1,
    fuente: "research.md §3.6 (Halperin 2022)",
    etiqueta: "evidencia",
  },
  {
    parametro: "RIR_SERIE_DE_LECTURA",
    valor: "ultima",
    fuente: "research.md §3.6 (Halperin 2022)",
    etiqueta: "evidencia",
  },
  {
    parametro: "RIR_VENTANA_TENDENCIA",
    valor: 3,
    fuente: "sin respaldo (criterio de ingeniería)",
    etiqueta: "ingenieria",
  },
  {
    parametro: "USAR_RIR_COMO_SENAL",
    valor: true,
    fuente: "ingeniería (Hickmott 2022 respalda viabilidad)",
    etiqueta: "ingenieria",
  },
  {
    parametro: "DESCARGA_FACTOR_CARGA",
    valor: 0.9,
    fuente: "D-59 (heredado)",
    etiqueta: "heredado",
  },
  {
    parametro: "DESCARGA_FALLOS_CONSECUTIVOS",
    valor: 3,
    fuente: "D-59 (heredado; hoy FALLOS_PARA_DESCARGAR)",
    etiqueta: "heredado",
  },
  {
    parametro: "RIR_TENDENCIA_ALTA",
    valor: 3,
    fuente: "criterio de ingeniería (Halperin 2022/Robinson 2024 dan dirección, no el corte)",
    etiqueta: "ingenieria",
  },
  {
    parametro: "RIR_TENDENCIA_BAJA",
    valor: 1,
    fuente: "criterio de ingeniería (Halperin 2022/Robinson 2024 dan dirección, no el corte)",
    etiqueta: "ingenieria",
  },
  {
    parametro: "RIR_MIN_LECTURAS",
    valor: 2,
    fuente: "criterio de ingeniería (nunca una sola sesión)",
    etiqueta: "ingenieria",
  },
  {
    parametro: "META_POR_DEFECTO",
    valor: null,
    fuente: "proposal §S2 (D-138)",
    etiqueta: "heredado",
  },
  {
    parametro: "NIVEL_POR_DEFECTO",
    valor: "BASICO",
    fuente: "proposal §S2",
    etiqueta: "heredado",
  },
];

/** Clave → rama del esquema de decisión que la lee. El test exige que no sobre ni falte ninguna. */
export const CONSUMIDORES_PARAMETROS: Record<keyof ParametrosAdaptacion, string> = {
  SUBIR_PASO_POR_CUMPLIMIENTO: "regla 4: cumplimiento exacto",
  REPS_SOBRANTES_PARA_SUBIR: "regla 4: sobra ACSM",
  INCREMENTO_PCT_MIN: "regla 4: escala de sobra",
  INCREMENTO_PCT_MAX: "regla 4: escala de sobra",
  RIR_DESFASE_GLOBAL: "regla 4: lectura de tendencia RIR",
  RIR_SERIE_DE_LECTURA: "regla 4: lectura de tendencia RIR",
  RIR_VENTANA_TENDENCIA: "regla 4: ventana de tendencia RIR",
  USAR_RIR_COMO_SENAL: "regla 4: condicional de RIR",
  DESCARGA_FACTOR_CARGA: "regla 3: descarga",
  DESCARGA_FALLOS_CONSECUTIVOS: "regla 3: racha de fallos",
  RIR_TENDENCIA_ALTA: "regla 4: clasificación de tendencia RIR",
  RIR_TENDENCIA_BAJA: "regla 4: clasificación de tendencia RIR",
  RIR_MIN_LECTURAS: "regla 4: clasificación de tendencia RIR",
  META_POR_DEFECTO: "default de opciones.meta",
  NIVEL_POR_DEFECTO: "default de opciones.nivel",
};
