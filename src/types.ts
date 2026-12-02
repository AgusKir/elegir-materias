export type SubjectStatus = 'Aprobada' | 'Final' | 'Final (ignorar)' | 'En curso' | 'No la voy a cursar' | 'No cursada';

export type ActiveTab = 'calculadora' | 'mapa' | 'horarios';

export interface SubjectData {
  id: number;
  nombre: string;
  year: string;
  prerequisites: number[];
}

export interface CalculationResult {
  materias_fijas: string[];
  materias_opcionales: string[];
  cantidad_a_elegir: number;
}

export interface ParsedResultItem {
  id: number | string;
  numericId?: number;
  nombre: string;
  corchete: number;
  displayCorchete: string | number;
  badgeClass: string;
  isConditional?: boolean;
  conditionalMessage?: string;
}

export type PageTheme = "dark" | "light" | "pink" | "black-red" | "green" | "lavender";
export type MateriaPalette = "default" | "pink" | "black-red" | "green" | "lavender";

export interface SaveState {
  slotId: number; // 1, 2, or 3
  timestamp: number;
  dateFormatted: string;
  approvedCount: number;
  totalCount: number;
  subjectStatuses: Record<number, SubjectStatus>;
  subjectGrades?: Record<number, number>;
  failedCount?: number;
  showPromedio?: boolean;
  numSubjects?: number | null;
  semester?: number;
  intermediatePriority?: boolean;
}

export interface UserActiveState {
  subjectStatuses: Record<number, SubjectStatus>;
  subjectGrades?: Record<number, number>;
  failedCount?: number;
  showPromedio?: boolean;
  numSubjects: number | null;
  semester: number;
  intermediatePriority: boolean;
  colorMode?: PageTheme;
  materiaPalette?: MateriaPalette;
  colorBlindMode?: "none" | "protanopia" | "deuteranopia";
  collapsedYears?: Record<string, boolean>;
}

export interface UserCloudData {
  schemaVersion: 1;
  updatedAt: number;
  activeState: {
    subjectStatuses: Record<string, SubjectStatus>;
    subjectGrades?: Record<string, number>;
    failedCount?: number;
    showPromedio?: boolean;
    numSubjects: number | null;
    semester: number;
    intermediatePriority: boolean;
    colorMode?: PageTheme;
    materiaPalette?: MateriaPalette;
    colorBlindMode?: "none" | "protanopia" | "deuteranopia";
    collapsedYears?: Record<string, boolean>;
  };
  saveSlots: {
    "1": SaveState | null;
    "2": SaveState | null;
    "3": SaveState | null;
  };
}

export interface PrivacySettings {
  allowFriendRequests: boolean;
  allowViewMap: boolean;
  allowViewPromedio: boolean;
}

export interface PublicProfile {
  uid: string;
  username: string | null;
  displayName: string;
  photoURL: string | null;
  allowFriendRequests: boolean;
  allowViewMap: boolean;
  allowViewPromedio: boolean;
  updatedAt: number;
}

export interface FriendSnapshot {
  enCursoIds: number[];
  subjectStatuses: Record<string, SubjectStatus>;
  subjectGrades?: Record<string, number>;
  promedio: string | null;
  gradedCount: number;
  updatedAt: number;
}

export interface FriendRequestDoc {
  pairId: string;
  fromUid: string;
  toUid: string;
  participants: [string, string];
  createdAt: number;
}

export interface FriendshipDoc {
  pairId: string;
  users: [string, string];
  createdAt: number;
  acceptedBy: string;
}

export interface FriendView {
  uid: string;
  pairId: string;
  profile: PublicProfile;
  snapshot: FriendSnapshot | null;
}




