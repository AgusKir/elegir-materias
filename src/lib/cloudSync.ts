import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "./firebase";
import { LISTADO_MATERIAS } from "../utils/planDeEstudios";
import type { SaveState, SubjectStatus, UserActiveState, UserCloudData } from "../types";

const VALID_SUBJECT_IDS = new Set<number>(
  LISTADO_MATERIAS.split("\n")
    .map((line) => parseInt(line.trim().split(":")[0], 10))
    .filter((id) => !Number.isNaN(id))
);
const VALID_STATUSES = new Set<SubjectStatus>([
  "Aprobada",
  "Final",
  "Final (ignorar)",
  "En curso",
  "No la voy a cursar",
  "No cursada",
]);
const VALID_YEAR_KEYS = new Set<string>([
  "primero",
  "segundo",
  "tercero",
  "cuarto",
  "quinto",
  "transversales",
]);

const VALID_PAGE_THEMES = new Set(["dark", "light", "pink", "black-red", "green", "lavender"]);

function sanitizeColorMode(val: unknown): UserActiveState["colorMode"] {
  return typeof val === "string" && VALID_PAGE_THEMES.has(val)
    ? (val as UserActiveState["colorMode"])
    : "dark";
}

function sanitizeStatusMap(raw: unknown): Record<number, SubjectStatus> {
  const result: Record<number, SubjectStatus> = {};
  if (!raw || typeof raw !== "object") return result;

  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    const id = Number(key);
    if (
      Number.isInteger(id) &&
      VALID_SUBJECT_IDS.has(id) &&
      typeof val === "string" &&
      VALID_STATUSES.has(val as SubjectStatus)
    ) {
      result[id] = val as SubjectStatus;
    }
  }
  return result;
}

function serializeStatusMap(map: Record<number, SubjectStatus>): Record<string, SubjectStatus> {
  const out: Record<string, SubjectStatus> = {};
  for (const [key, val] of Object.entries(map)) {
    const id = Number(key);
    if (
      Number.isInteger(id) &&
      VALID_SUBJECT_IDS.has(id) &&
      VALID_STATUSES.has(val) &&
      val !== "No cursada"
    ) {
      out[String(id)] = val;
    }
  }
  return out;
}

function sanitizeGradesMap(raw: unknown): Record<number, number> {
  const result: Record<number, number> = {};
  if (!raw || typeof raw !== "object") return result;

  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    const id = Number(key);
    if (
      Number.isInteger(id) &&
      VALID_SUBJECT_IDS.has(id) &&
      typeof val === "number" &&
      Number.isInteger(val) &&
      (val === 0 || (val >= 4 && val <= 10))
    ) {
      result[id] = val;
    }
  }
  return result;
}

function serializeGradesMap(map?: Record<number, number>): Record<string, number> {
  const out: Record<string, number> = {};
  if (!map) return out;
  for (const [key, val] of Object.entries(map)) {
    const id = Number(key);
    if (
      Number.isInteger(id) &&
      VALID_SUBJECT_IDS.has(id) &&
      typeof val === "number" &&
      Number.isInteger(val) &&
      (val === 0 || (val >= 4 && val <= 10))
    ) {
      out[String(id)] = val;
    }
  }
  return out;
}

function sanitizeFailedCount(val: unknown): number {
  if (typeof val === "number" && Number.isInteger(val) && val >= 0 && val <= 200) {
    return val;
  }
  return 0;
}

function sanitizeNumSubjects(val: unknown): number | null {
  if (val === null || val === undefined) return null;
  if (typeof val === "number" && Number.isInteger(val) && val >= 1 && val <= 20) {
    return val;
  }
  return null;
}

function sanitizeSemester(val: unknown): number {
  if (val === 1 || val === 2 || val === 3) return val;
  return 1;
}

function sanitizeCollapsedYears(raw: unknown): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (VALID_YEAR_KEYS.has(k) && typeof v === "boolean") {
      out[k] = v;
    }
  }
  return out;
}

function sanitizeSaveSlot(raw: unknown, expectedSlotId: 1 | 2 | 3): SaveState | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  const timestamp =
    typeof obj.timestamp === "number" && Number.isFinite(obj.timestamp) && obj.timestamp > 0
      ? Math.floor(obj.timestamp)
      : Date.now();

  const dateFormatted =
    typeof obj.dateFormatted === "string" ? obj.dateFormatted.slice(0, 32) : "";

  const approvedCount =
    typeof obj.approvedCount === "number" && Number.isInteger(obj.approvedCount) && obj.approvedCount >= 0
      ? Math.min(obj.approvedCount, 100)
      : 0;

  const totalCount =
    typeof obj.totalCount === "number" && Number.isInteger(obj.totalCount) && obj.totalCount >= 0
      ? Math.min(obj.totalCount, 100)
      : VALID_SUBJECT_IDS.size;

  const subjectStatuses = sanitizeStatusMap(obj.subjectStatuses);
  const subjectGrades = sanitizeGradesMap(obj.subjectGrades);

  const sanitized: SaveState = {
    slotId: expectedSlotId,
    timestamp,
    dateFormatted,
    approvedCount,
    totalCount,
    subjectStatuses,
  };

  if (Object.keys(subjectGrades).length > 0) {
    sanitized.subjectGrades = subjectGrades;
  }
  if ("failedCount" in obj) {
    sanitized.failedCount = sanitizeFailedCount(obj.failedCount);
  }
  if ("showPromedio" in obj && typeof obj.showPromedio === "boolean") {
    sanitized.showPromedio = obj.showPromedio;
  }
  if ("numSubjects" in obj) {
    sanitized.numSubjects = sanitizeNumSubjects(obj.numSubjects);
  }
  if ("semester" in obj) {
    sanitized.semester = sanitizeSemester(obj.semester);
  }
  if ("intermediatePriority" in obj && typeof obj.intermediatePriority === "boolean") {
    sanitized.intermediatePriority = obj.intermediatePriority;
  }

  return sanitized;
}

function serializeSaveSlotForFirestore(slot: SaveState | null, slotId: 1 | 2 | 3): SaveState | null {
  if (!slot) return null;
  const serializedStatuses: Record<number, SubjectStatus> = {};
  for (const [k, v] of Object.entries(serializeStatusMap(slot.subjectStatuses))) {
    serializedStatuses[Number(k)] = v;
  }

  const out: SaveState = {
    slotId,
    timestamp: Math.max(1, Math.floor(slot.timestamp || Date.now())),
    dateFormatted: String(slot.dateFormatted || "").slice(0, 32),
    approvedCount: Math.max(0, Math.min(100, Math.floor(slot.approvedCount || 0))),
    totalCount: Math.max(0, Math.min(100, Math.floor(slot.totalCount || VALID_SUBJECT_IDS.size))),
    subjectStatuses: serializedStatuses,
  };

  if (slot.subjectGrades) {
    const serializedGrades: Record<number, number> = {};
    for (const [k, v] of Object.entries(serializeGradesMap(slot.subjectGrades))) {
      serializedGrades[Number(k)] = v;
    }
    if (Object.keys(serializedGrades).length > 0) {
      out.subjectGrades = serializedGrades;
    }
  }
  if (typeof slot.failedCount === "number") {
    out.failedCount = sanitizeFailedCount(slot.failedCount);
  }
  if (typeof slot.showPromedio === "boolean") {
    out.showPromedio = slot.showPromedio;
  }
  if (slot.numSubjects !== undefined) {
    out.numSubjects = sanitizeNumSubjects(slot.numSubjects);
  }
  if (slot.semester !== undefined) {
    out.semester = sanitizeSemester(slot.semester);
  }
  if (typeof slot.intermediatePriority === "boolean") {
    out.intermediatePriority = slot.intermediatePriority;
  }
  return out;
}

export function buildCloudPayload(
  active: UserActiveState,
  saveSlots: Record<number, SaveState | null>
): UserCloudData {
  return {
    schemaVersion: 1,
    updatedAt: Date.now(),
    activeState: {
      subjectStatuses: serializeStatusMap(active.subjectStatuses),
      subjectGrades: serializeGradesMap(active.subjectGrades),
      failedCount: sanitizeFailedCount(active.failedCount),
      showPromedio: active.showPromedio !== false,
      numSubjects: sanitizeNumSubjects(active.numSubjects),
      semester: sanitizeSemester(active.semester),
      intermediatePriority: Boolean(active.intermediatePriority),
      colorMode: sanitizeColorMode(active.colorMode),
      colorBlindMode:
        active.colorBlindMode === "protanopia" || active.colorBlindMode === "deuteranopia"
          ? active.colorBlindMode
          : "none",
      collapsedYears: sanitizeCollapsedYears(active.collapsedYears),
    },
    saveSlots: {
      "1": serializeSaveSlotForFirestore(saveSlots[1] ?? null, 1),
      "2": serializeSaveSlotForFirestore(saveSlots[2] ?? null, 2),
      "3": serializeSaveSlotForFirestore(saveSlots[3] ?? null, 3),
    },
  };
}

export function parseCloudPayload(raw: unknown): {
  updatedAt: number;
  activeState: UserActiveState;
  saveSlots: Record<number, SaveState | null>;
} | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (!obj.activeState || typeof obj.activeState !== "object") return null;

  const activeObj = obj.activeState as Record<string, unknown>;
  const slotsObj = (obj.saveSlots && typeof obj.saveSlots === "object"
    ? obj.saveSlots
    : {}) as Record<string, unknown>;

  const activeState: UserActiveState = {
    subjectStatuses: sanitizeStatusMap(activeObj.subjectStatuses),
    subjectGrades: sanitizeGradesMap(activeObj.subjectGrades),
    failedCount: sanitizeFailedCount(activeObj.failedCount),
    showPromedio: typeof activeObj.showPromedio === "boolean" ? activeObj.showPromedio : true,
    numSubjects: sanitizeNumSubjects(activeObj.numSubjects),
    semester: sanitizeSemester(activeObj.semester),
    intermediatePriority: Boolean(activeObj.intermediatePriority),
    colorMode: sanitizeColorMode(activeObj.colorMode),
    colorBlindMode:
      activeObj.colorBlindMode === "protanopia" || activeObj.colorBlindMode === "deuteranopia"
        ? activeObj.colorBlindMode
        : "none",
    collapsedYears: sanitizeCollapsedYears(activeObj.collapsedYears),
  };

  const saveSlots: Record<number, SaveState | null> = {
    1: sanitizeSaveSlot(slotsObj["1"], 1),
    2: sanitizeSaveSlot(slotsObj["2"], 2),
    3: sanitizeSaveSlot(slotsObj["3"], 3),
  };

  const updatedAt =
    typeof obj.updatedAt === "number" && Number.isFinite(obj.updatedAt) ? obj.updatedAt : 0;

  return { updatedAt, activeState, saveSlots };
}

export async function fetchUserCloudData(uid: string) {
  if (!db) return null;
  const ref = doc(db, "users", uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  return parseCloudPayload(snap.data());
}

export async function saveUserCloudData(
  uid: string,
  active: UserActiveState,
  saveSlots: Record<number, SaveState | null>
): Promise<number> {
  if (!db) throw new Error("FIRESTORE_NOT_AVAILABLE");
  const payload = buildCloudPayload(active, saveSlots);
  const ref = doc(db, "users", uid);
  await setDoc(ref, payload, { merge: true });
  return payload.updatedAt;
}

export function hasMeaningfulLocalData(
  active: UserActiveState,
  saveSlots: Record<number, SaveState | null>
): boolean {
  if (saveSlots[1] || saveSlots[2] || saveSlots[3]) return true;
  if (active.numSubjects !== null) return true;
  if (active.semester !== 1) return true;
  if (active.intermediatePriority) return true;
  if (active.failedCount && active.failedCount > 0) return true;
  if (active.subjectGrades && Object.keys(active.subjectGrades).length > 0) return true;

  for (const [idStr, status] of Object.entries(active.subjectStatuses)) {
    const id = Number(idStr);
    if (id === 3680) {
      if (status !== "No la voy a cursar") return true;
    } else if (status && status !== "No cursada") {
      return true;
    }
  }
  return false;
}

export function countApprovedInStatuses(statuses: Record<number, SubjectStatus>): number {
  let count = 0;
  for (const [idStr, status] of Object.entries(statuses)) {
    const id = Number(idStr);
    if (status === "Aprobada" || status === "Final") {
      if (id === 3680 && statuses[3680] === "No la voy a cursar") continue;
      count++;
    }
  }
  return count;
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (typeof a !== "object") return false;

  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, idx) => deepEqual(item, b[idx]));
  }

  const objA = a as Record<string, unknown>;
  const objB = b as Record<string, unknown>;
  const keysA = Object.keys(objA).filter(k => objA[k] !== undefined);
  const keysB = Object.keys(objB).filter(k => objB[k] !== undefined);

  if (keysA.length !== keysB.length) return false;
  return keysA.every(k => Object.prototype.hasOwnProperty.call(objB, k) && deepEqual(objA[k], objB[k]));
}

export function areStatesEquivalent(
  aActive: UserActiveState,
  aSlots: Record<number, SaveState | null>,
  bActive: UserActiveState,
  bSlots: Record<number, SaveState | null>
): boolean {
  const normA = buildCloudPayload(aActive, aSlots);
  const normB = buildCloudPayload(bActive, bSlots);
  return (
    deepEqual(normA.activeState, normB.activeState) &&
    deepEqual(normA.saveSlots, normB.saveSlots)
  );
}

export function areCriticalStatesEquivalent(
  aActive: UserActiveState,
  aSlots: Record<number, SaveState | null>,
  bActive: UserActiveState,
  bSlots: Record<number, SaveState | null>
): boolean {
  const normA = buildCloudPayload(aActive, aSlots);
  const normB = buildCloudPayload(bActive, bSlots);
  return (
    deepEqual(normA.activeState.subjectStatuses, normB.activeState.subjectStatuses) &&
    deepEqual(normA.activeState.subjectGrades, normB.activeState.subjectGrades) &&
    normA.activeState.failedCount === normB.activeState.failedCount &&
    normA.activeState.intermediatePriority === normB.activeState.intermediatePriority &&
    deepEqual(normA.saveSlots, normB.saveSlots)
  );
}
