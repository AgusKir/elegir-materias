import { DayIndex, ParsedComision, parseComisionCode, TurnoIndex } from './horarios';

export type AvailabilityState = 'green' | 'yellow' | 'gray';

/** 6 days (0..5) x 3 turnos (0..2) */
export type AvailabilityGrid = AvailabilityState[][];

export interface SolverSubjectInput {
  id: number;
  nombre: string;
  comisiones: string[];
}

export interface GroupedComisionOption {
  /** All comisión codes that share this exact schedule (e.g. ["1100", "1300"]) */
  codes: string[];
  slots: { day: DayIndex; turno: TurnoIndex; isYellow: boolean }[];
  mediodiaDays: { day: DayIndex; isYellow: boolean }[];
  isAsync: boolean;
  humanLabel: string;
  yellowCount: number;
  greenCount: number;
  /** Bitmask for standard 6x3 slots (bits 0..17) */
  slotMask: number;
  /** Bitmask for mediodía days (bits 0..5) */
  mediodiaMask: number;
}

export interface SolvedAssignment {
  subjectId: number;
  subjectNombre: string;
  option: GroupedComisionOption;
}

export interface ScheduleSolution {
  assignments: SolvedAssignment[];
  subjectCount: number;
  yellowCount: number;
  greenCount: number;
}

export interface ScheduleResultGroup {
  subjectCount: number;
  hasAllGreen: boolean;
  solutions: ScheduleSolution[];
}

export function createDefaultAvailability(): AvailabilityGrid {
  return Array.from({ length: 6 }, (_, day) =>
    Array.from({ length: 3 }, (_, turno) => (day === 5 && turno === 2 ? 'gray' : 'green'))
  );
}

function evaluateComision(
  parsed: ParsedComision,
  availability: AvailabilityGrid
): GroupedComisionOption | null {
  if (parsed.isAsync) {
    return {
      codes: [parsed.code],
      slots: [],
      mediodiaDays: [],
      isAsync: true,
      humanLabel: parsed.humanLabel,
      yellowCount: 0,
      greenCount: 1,
      slotMask: 0,
      mediodiaMask: 0,
    };
  }

  let yellowCount = 0;
  let greenCount = 0;
  let slotMask = 0;
  let mediodiaMask = 0;
  const evaluatedSlots: { day: DayIndex; turno: TurnoIndex; isYellow: boolean }[] = [];
  const evaluatedMediodia: { day: DayIndex; isYellow: boolean }[] = [];

  for (const s of parsed.slots) {
    const state = availability[s.day]?.[s.turno] ?? 'gray';
    if (state === 'gray') return null;
    const isYellow = state === 'yellow';
    if (isYellow) yellowCount++;
    else greenCount++;
    slotMask |= 1 << (s.day * 3 + s.turno);
    evaluatedSlots.push({ day: s.day, turno: s.turno, isYellow });
  }

  for (const day of parsed.mediodiaDays) {
    const morning = availability[day]?.[0] ?? 'gray';
    const afternoon = availability[day]?.[1] ?? 'gray';
    if (morning === 'gray' && afternoon === 'gray') return null;
    const hasGreen = morning === 'green' || afternoon === 'green';
    if (hasGreen) greenCount++;
    else yellowCount++;
    mediodiaMask |= 1 << day;
    evaluatedMediodia.push({ day, isYellow: !hasGreen });
  }

  return {
    codes: [parsed.code],
    slots: evaluatedSlots,
    mediodiaDays: evaluatedMediodia,
    isAsync: false,
    humanLabel: parsed.humanLabel,
    yellowCount,
    greenCount,
    slotMask,
    mediodiaMask,
  };
}

export function buildOptionsForSubject(
  subject: SolverSubjectInput,
  availability: AvailabilityGrid
): GroupedComisionOption[] {
  const bySignature = new Map<string, GroupedComisionOption>();

  for (const rawCode of subject.comisiones) {
    const parsed = parseComisionCode(rawCode, subject.id);
    if (!parsed) continue;
    const evaluated = evaluateComision(parsed, availability);
    if (!evaluated) continue;

    const sig = `${evaluated.isAsync ? 'A' : 'S'}:${evaluated.slotMask}:${evaluated.mediodiaMask}`;
    const existing = bySignature.get(sig);
    if (existing) {
      if (!existing.codes.includes(parsed.code)) {
        existing.codes.push(parsed.code);
      }
    } else {
      bySignature.set(sig, evaluated);
    }
  }

  return [...bySignature.values()].sort((a, b) => a.yellowCount - b.yellowCount);
}

const MAX_SOLUTIONS_PER_N = 300;
const MAX_EXPLORE_NODES = 60000;

export function solveSchedules(
  subjects: SolverSubjectInput[],
  availability: AvailabilityGrid
): ScheduleResultGroup[] {
  const prepared = subjects
    .map((s) => ({
      subject: s,
      options: buildOptionsForSubject(s, availability),
    }))
    .filter((entry) => entry.options.length > 0);

  if (prepared.length === 0) return [];

  // Order subjects with fewer options first to prune the search tree faster
  prepared.sort((a, b) => a.options.length - b.options.length);

  const totalSubjects = prepared.length;
  const groups: ScheduleResultGroup[] = [];

  for (let targetN = totalSubjects; targetN >= 1; targetN--) {
    const solutions: ScheduleSolution[] = [];
    let bestYellowSoFar = Infinity;
    let nodesVisited = 0;

    const currentAssignments: SolvedAssignment[] = [];

    const backtrack = (
      idx: number,
      remainingToPick: number,
      usedSlotMask: number,
      usedMediodiaMask: number,
      yellowSum: number,
      greenSum: number
    ) => {
      if (nodesVisited >= MAX_EXPLORE_NODES) return;
      nodesVisited++;

      if (remainingToPick === 0) {
        if (yellowSum < bestYellowSoFar) {
          bestYellowSoFar = yellowSum;
        }
        solutions.push({
          assignments: [...currentAssignments],
          subjectCount: targetN,
          yellowCount: yellowSum,
          greenCount: greenSum,
        });
        return;
      }

      if (totalSubjects - idx < remainingToPick) return;

      // Branch-and-bound: once we already have plenty of solutions, prune worse yellow counts
      if (solutions.length >= MAX_SOLUTIONS_PER_N && yellowSum > bestYellowSoFar) {
        return;
      }

      const { subject, options } = prepared[idx];

      // Branch 1: pick this subject with one of its non-colliding options
      for (const opt of options) {
        if ((usedSlotMask & opt.slotMask) !== 0) continue;
        if ((usedMediodiaMask & opt.mediodiaMask) !== 0) continue;

        const nextYellow = yellowSum + opt.yellowCount;
        if (solutions.length >= MAX_SOLUTIONS_PER_N && nextYellow > bestYellowSoFar) {
          continue;
        }

        currentAssignments.push({
          subjectId: subject.id,
          subjectNombre: subject.nombre,
          option: opt,
        });

        backtrack(
          idx + 1,
          remainingToPick - 1,
          usedSlotMask | opt.slotMask,
          usedMediodiaMask | opt.mediodiaMask,
          nextYellow,
          greenSum + opt.greenCount
        );

        currentAssignments.pop();
      }

      // Branch 2: skip this subject (only if enough subjects remain)
      if (totalSubjects - (idx + 1) >= remainingToPick) {
        backtrack(idx + 1, remainingToPick, usedSlotMask, usedMediodiaMask, yellowSum, greenSum);
      }
    };

    backtrack(0, targetN, 0, 0, 0, 0);

    if (solutions.length > 0) {
      solutions.sort((a, b) => {
        if (a.yellowCount !== b.yellowCount) return a.yellowCount - b.yellowCount;
        return b.greenCount - a.greenCount;
      });

      const trimmed = solutions.slice(0, MAX_SOLUTIONS_PER_N);
      const hasAllGreen = trimmed[0].yellowCount === 0;

      groups.push({
        subjectCount: targetN,
        hasAllGreen,
        solutions: trimmed,
      });

      if (hasAllGreen) {
        break;
      }
    }
  }

  return groups;
}
