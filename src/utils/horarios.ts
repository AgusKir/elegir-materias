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
  '1333': [{ day: 0, turno: 0 }, { day: 2, turno: 0 }], // L X mañana
  '1343': [{ day: 0, turno: 0 }, { day: 1, turno: 0 }, { day: 3, turno: 0 }], // L M J mañana
  '1363': [{ day: 0, turno: 0 }, { day: 5, turno: 0 }], // L S mañana
  '1663': [{ day: 0, turno: 1 }, { day: 5, turno: 0 }], // L tarde S mañana
  '1959': [{ day: 0, turno: 2 }, { day: 2, turno: 2 }, { day: 4, turno: 2 }], // L X V noche
  '1966': [{ day: 0, turno: 2 }, { day: 5, turno: 1 }], // L noche S tarde
  '1976': [{ day: 0, turno: 2 }, { day: 5, turno: 1 }], // L noche S tarde
  '2353': [{ day: 1, turno: 0 }, { day: 3, turno: 0 }, { day: 4, turno: 0 }], // M J V mañana
  '2363': [{ day: 1, turno: 0 }, { day: 5, turno: 0 }], // M S mañana
  '2663': [{ day: 1, turno: 1 }, { day: 5, turno: 0 }], // M tarde S mañana
  '2959': [{ day: 1, turno: 2 }, { day: 3, turno: 2 }, { day: 4, turno: 2 }], // M J V noche
  '2966': [{ day: 1, turno: 2 }, { day: 5, turno: 1 }], // M noche S tarde
  '2976': [{ day: 1, turno: 2 }, { day: 5, turno: 1 }], // M noche S tarde
  '3363': [{ day: 2, turno: 0 }, { day: 5, turno: 0 }], // X S mañana
  '3663': [{ day: 2, turno: 1 }, { day: 5, turno: 0 }], // X tarde S mañana
  '3959': [{ day: 1, turno: 2 }, { day: 2, turno: 2 }, { day: 4, turno: 2 }], // M X V noche
  '3966': [{ day: 2, turno: 2 }, { day: 5, turno: 1 }], // X noche S tarde
  '3976': [{ day: 2, turno: 2 }, { day: 5, turno: 1 }], // X noche S tarde
  '4363': [{ day: 3, turno: 0 }, { day: 5, turno: 0 }], // J S mañana
  '4663': [{ day: 3, turno: 1 }, { day: 5, turno: 0 }], // J tarde S mañana
  '4966': [{ day: 3, turno: 2 }, { day: 5, turno: 1 }], // J noche S tarde
  '4976': [{ day: 3, turno: 2 }, { day: 5, turno: 1 }], // J noche S tarde
  '5363': [{ day: 4, turno: 0 }, { day: 5, turno: 0 }], // V S mañana
  '5663': [{ day: 4, turno: 1 }, { day: 5, turno: 0 }], // V tarde S mañana
  '5966': [{ day: 4, turno: 2 }, { day: 5, turno: 1 }], // V noche S tarde
  '5976': [{ day: 4, turno: 2 }, { day: 5, turno: 1 }], // V noche S tarde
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

export function parseComisionCode(rawCode: string, subjectId?: number): ParsedComision | null {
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

  const is911or912 = subjectId === 911 || subjectId === 912;
  const subjectSpecificSlots: Record<string, { day: DayIndex; turno: TurnoIndex }[]> = {
    '1939': is911or912
      ? [{ day: 0, turno: 2 }, { day: 2, turno: 2 }]
      : [{ day: 0, turno: 2 }, { day: 1, turno: 2 }, { day: 2, turno: 2 }],
    '2343': is911or912
      ? [{ day: 1, turno: 0 }, { day: 3, turno: 0 }]
      : [{ day: 1, turno: 0 }, { day: 2, turno: 0 }, { day: 3, turno: 0 }],
    '2949': is911or912
      ? [{ day: 1, turno: 2 }, { day: 3, turno: 2 }]
      : [{ day: 1, turno: 2 }, { day: 2, turno: 2 }, { day: 3, turno: 2 }],
  };

  const multiSlots = subjectSpecificSlots[code] ?? MULTI_SLOT_EXCEPTIONS[code];
  if (multiSlots) {
    const label = multiSlots.map((s) => `${DAYS_SHORT[s.day]} ${TURNOS[s.turno].label}`).join(' y ');
    return {
      code,
      slots: multiSlots,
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
