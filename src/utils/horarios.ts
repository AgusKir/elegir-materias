import horariosData from '../data/horarios.json';

export const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'] as const;
export const DAYS_SHORT = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'] as const;

export const TURNOS = [
  { index: 0, label: 'Mañana', range: '08 a 12' },
  { index: 1, label: 'Tarde', range: '14 a 18' },
  { index: 2, label: 'Noche', range: '19 a 23' },
] as const;

export type DayIndex = 0 | 1 | 2 | 3 | 4 | 5;
export type TurnoIndex = 0 | 1 | 2;
export type SlotKey = `${DayIndex}-${TurnoIndex}`;

export interface ParsedComision {
  code: string;
  /** Standard (day, turno) slots occupied by this comisión. */
  slots: { day: DayIndex; turno: TurnoIndex }[];
  /** Days on which this comisión occupies the 12:00–14:00 mediodía window. */
  mediodiaDays: DayIndex[];
  /** True for 6900 (Asincrónica). */
  isAsync: boolean;
  /** Human-readable summary (e.g. "Lun Mañana", "Mar y Vie 12 a 14", "Asincrónica"). */
  humanLabel: string;
}

/**
 * Maps materia code (e.g. "0901", "3621") to its available comisión codes
 * for the current semester (e.g. ["1300", "1600"]).
 */
export const HORARIOS_POR_MATERIA: Record<string, string[]> = horariosData;

export function getComisiones(idMateria: number | string): string[] {
  const key = String(idMateria).padStart(4, '0');
  return HORARIOS_POR_MATERIA[key] ?? [];
}

export function isNoOfertada(comisiones: string[]): boolean {
  return comisiones.length === 0 || comisiones.every((c) => c.trim().toLowerCase() === 'no ofertada');
}

const EXCEPTION_REDIRECTS: Record<string, string> = {
  '7224': '2600',
  '7444': '4600',
  '7664': '6600',
  '7333': '6400',
  '7574': '5400',
};

const MULTI_SLOT_EXCEPTIONS: Record<string, { day: DayIndex; turno: TurnoIndex }[]> = {
  '8185': [
    { day: 0, turno: 1 }, // Lunes Tarde
    { day: 4, turno: 1 }, // Viernes Tarde
  ],
};

const MEDIODIA_EXCEPTIONS: Record<string, DayIndex[]> = {
  '7100': [0],       // Lunes 12 a 14
  '7300': [2],       // Miércoles 12 a 14
  '7600': [5],       // Sábado 12 a 14
  '7174': [0, 3],    // Lunes y Jueves 12 a 14
  '7274': [1, 3],    // Martes y Jueves 12 a 14
  '7175': [0, 4],    // Lunes y Viernes 12 a 14
  '7275': [1, 4],    // Martes y Viernes 12 a 14
};

function formatDaysList(days: DayIndex[]): string {
  return days.map((d) => DAYS_SHORT[d]).join(' y ');
}

export function parseComisionCode(rawCode: string): ParsedComision | null {
  const code = rawCode.trim();
  if (!code || code.toLowerCase() === 'no ofertada') return null;

  if (code === '6900') {
    return {
      code,
      slots: [],
      mediodiaDays: [],
      isAsync: true,
      humanLabel: 'Asincrónica',
    };
  }

  if (MEDIODIA_EXCEPTIONS[code]) {
    const mediodiaDays = MEDIODIA_EXCEPTIONS[code];
    return {
      code,
      slots: [],
      mediodiaDays,
      isAsync: false,
      humanLabel: `${formatDaysList(mediodiaDays)} 12 a 14`,
    };
  }

  if (MULTI_SLOT_EXCEPTIONS[code]) {
    const slots = MULTI_SLOT_EXCEPTIONS[code];
    const label = slots.map((s) => `${DAYS_SHORT[s.day]} ${TURNOS[s.turno].label}`).join(' y ');
    return {
      code,
      slots,
      mediodiaDays: [],
      isAsync: false,
      humanLabel: label,
    };
  }

  const normalized = EXCEPTION_REDIRECTS[code] ?? code;
  if (!/^\d{4}$/.test(normalized)) return null;

  const dayDigit = parseInt(normalized[0], 10);
  const turnoDigit = parseInt(normalized[1], 10);
  if (dayDigit < 1 || dayDigit > 6 || turnoDigit < 1 || turnoDigit > 9) return null;

  const day = (dayDigit - 1) as DayIndex;
  const turno: TurnoIndex = turnoDigit <= 3 ? 0 : turnoDigit <= 6 ? 1 : 2;

  // Saturday nights do not exist
  if (day === 5 && turno === 2) return null;

  return {
    code,
    slots: [{ day, turno }],
    mediodiaDays: [],
    isAsync: false,
    humanLabel: `${DAYS_SHORT[day]} ${TURNOS[turno].label}`,
  };
}
