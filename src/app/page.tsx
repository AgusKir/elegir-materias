"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import {
  SubjectStatus,
  SubjectData,
  CalculationResult,
  ActiveTab,
  ParsedResultItem,
  SaveState,
  UserActiveState,
  PublicProfile,
  FriendRequestDoc,
  FriendshipDoc,
  FriendSnapshot,
  FriendView,
  PageTheme,
  MateriaPalette,
} from "../types";

import {
  PlanDeEstudios,
  LISTADO_MATERIAS,
  TABLA_NOMBRES,
  PREVIOUS_SUBJECTS_3671,
  getPrerequisitesMap
} from "../utils/planDeEstudios";
import SubjectGraphMap from "../components/SubjectGraphMap";
import HorariosSection from "../components/HorariosSection";
import GradeInput from "../components/GradeInput";
import ProfileSetupModal from "../components/ProfileSetupModal";
import FriendsDrawer from "../components/FriendsDrawer";
import FriendMapModal from "../components/FriendMapModal";
import {
  ensurePublicProfile,
  fetchPublicProfile,
  subscribeToFriendRequests,
  subscribeToFriendSnapshot,
  subscribeToFriendships,
  subscribeToMyProfile,
  syncFriendSnapshot,
} from "../lib/friends";
import {
  auth,
  isFirebaseConfigured,
  onAuthStateChanged,
  signInWithGoogle,
  completeRedirectSignIn,
  signOutGoogle,
  type User
} from "../lib/firebase";
import {
  fetchUserCloudData,
  saveUserCloudData,
  hasMeaningfulLocalData,
  areCriticalStatesEquivalent,
  countApprovedInStatuses
} from "../lib/cloudSync";

// Define the groups for rendering and quick selection
const SUBJECT_GROUPS = [
  {
    name: "Primer Año",
    key: "primero",
    // Quick select toggles this exact list of IDs
    quickSelectIds: [3621, 3622, 3623, 3624, 3625, 3626, 3627, 3628, 3629, 3630, 3631, 3632],
    subjects: [
      { id: 3621, nombre: "Matemática Discreta" },
      { id: 3622, nombre: "Análisis Matemático I" },
      { id: 3623, nombre: "Programación Inicial" },
      { id: 3624, nombre: "Introducción a los Sistemas de Información" },
      { id: 3625, nombre: "Sistemas de Numeración" },
      { id: 3626, nombre: "Principios de Calidad de Software" },
      { id: 3627, nombre: "Álgebra y Geometría Analítica I" },
      { id: 3628, nombre: "Física I" },
      { id: 3629, nombre: "Programación Estructurada Básica" },
      { id: 3630, nombre: "Introducción a la Gestión de Requisitos" },
      { id: 3631, nombre: "Fundamentos de Sistemas Embebidos" },
      { id: 3632, nombre: "Introducción a Proyectos Informáticos" }
    ]
  },
  {
    name: "Segundo Año",
    key: "segundo",
    // Quick select excludes 3680 since it's special and has different buttons
    quickSelectIds: [3633, 3634, 3635, 3636, 3637, 3638, 3676, 3639, 3640, 3641, 3642, 3643, 3644],
    subjects: [
      { id: 3633, nombre: "Análisis Matemático II" },
      { id: 3634, nombre: "Física II" },
      { id: 3635, nombre: "Tópicos de Programación" },
      { id: 3636, nombre: "Bases de Datos" },
      { id: 3637, nombre: "Análisis de Sistemas" },
      { id: 3638, nombre: "Arquitectura de Computadoras" },
      { id: 3676, nombre: "Responsabilidad Social Universitaria" },
      { id: 3639, nombre: "Análisis Matemático III" },
      { id: 3640, nombre: "Algoritmos y Estructuras de Datos" },
      { id: 3641, nombre: "Bases de Datos Aplicada" },
      { id: 3642, nombre: "Principios de Diseño de Sistemas" },
      { id: 3643, nombre: "Redes de Computadoras" },
      { id: 3644, nombre: "Gestión de las Organizaciones" },
      { id: 3680, nombre: "Taller de Integración" } // Special subject
    ]
  },
  {
    name: "Tercer Año",
    key: "tercero",
    quickSelectIds: [3645, 3646, 3647, 3648, 3649, 3650, 3651, 3652, 3653, 3654, 3655, 3675],
    subjects: [
      { id: 3645, nombre: "Álgebra y Geometría Analítica II" },
      { id: 3646, nombre: "Paradigmas de Programación" },
      { id: 3647, nombre: "Requisitos Avanzados" },
      { id: 3648, nombre: "Diseño de Software" },
      { id: 3649, nombre: "Sistemas Operativos" },
      { id: 3650, nombre: "Seguridad de la Información" },
      { id: 3675, nombre: "Práctica Profesional Supervisada" },
      { id: 3651, nombre: "Probabilidad y Estadística" },
      { id: 3652, nombre: "Programación Avanzada" },
      { id: 3653, nombre: "Arquitecturas de Sistemas Software" },
      { id: 3654, nombre: "Virtualización de Hardware" },
      { id: 3655, nombre: "Auditoría y Legislación" }
    ]
  },
  {
    name: "Cuarto Año",
    key: "cuarto",
    quickSelectIds: [3656, 3657, 3658, 3659, 3660, 3661, 3662, 3663, 3664, 3665, 3666, 3667],
    subjects: [
      { id: 3656, nombre: "Estadística Aplicada" },
      { id: 3657, nombre: "Autómatas y Gramáticas" },
      { id: 3658, nombre: "Programación Concurrente" },
      { id: 3659, nombre: "Gestión Aplicada al Desarrollo de Software I" },
      { id: 3660, nombre: "Sistemas Operativos Avanzados" },
      { id: 3661, nombre: "Gestión de Proyectos" },
      { id: 3662, nombre: "Matemática Aplicada" },
      { id: 3663, nombre: "Lenguajes y Compiladores" },
      { id: 3664, nombre: "Inteligencia Artificial" },
      { id: 3665, nombre: "Gestión Aplicada al Desarrollo de Software II" },
      { id: 3666, nombre: "Seguridad Aplicada y Forensia" },
      { id: 3667, nombre: "Gestión de la Calidad en Procesos de Sistemas" }
    ]
  },
  {
    name: "Quinto Año",
    key: "quinto",
    quickSelectIds: [3668, 3669, 3670, 3671, 3677, 3678, 3679],
    subjects: [
      { id: 3668, nombre: "Inteligencia Artificial Aplicada" },
      { id: 3669, nombre: "Innovación y Emprendedorismo" },
      { id: 3670, nombre: "Ciencia de Datos" },
      { id: 3671, nombre: "Proyecto Final de Carrera" },
      { id: 3677, nombre: "Electiva I" },
      { id: 3678, nombre: "Electiva II" },
      { id: 3679, nombre: "Electiva III" }
    ]
  },
  {
    name: "Transversales",
    key: "transversales",
    quickSelectIds: [901, 902, 903, 904, 911, 912],
    subjects: [
      { id: 901, nombre: "Inglés I" },
      { id: 902, nombre: "Inglés II" },
      { id: 903, nombre: "Inglés III" },
      { id: 904, nombre: "Inglés IV" },
      { id: 911, nombre: "Computación I" },
      { id: 912, nombre: "Computación II" }
    ]
  }
];

// All flat subjects mapping
const ALL_SUBJECT_IDS = SUBJECT_GROUPS.flatMap(g => g.subjects.map(s => s.id));

interface Toast {
  id: number;
  message: string;
  duration: number;
}

export default function Page() {
  const [mounted, setMounted] = useState(false);

  // Tab navigation
  const [activeTab, setActiveTab] = useState<ActiveTab>("calculadora");

  // Core configuration states
  const [colorMode, setColorMode] = useState<PageTheme>("dark");
  const lastLightThemeRef = useRef<PageTheme>("light");
  const lastDarkThemeRef = useRef<PageTheme>("dark");
  const [materiaPalette, setMateriaPalette] = useState<MateriaPalette>("default");
  const [showThemeMenu, setShowThemeMenu] = useState<boolean>(false);
  const themeMenuRef = useRef<HTMLDivElement>(null);
  const [numSubjects, setNumSubjects] = useState<number | null>(null);
  const [numSubjectsError, setNumSubjectsError] = useState<boolean>(false);
  const [semester, setSemester] = useState<number>(1);
  const [intermediatePriority, setIntermediatePriority] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Subjects state mapping: ID -> Status
  const [subjectStatuses, setSubjectStatuses] = useState<Record<number, SubjectStatus>>({});
  // Subject final grades (4..10) for approved subjects
  const [subjectGrades, setSubjectGrades] = useState<Record<number, number>>({});
  // Optional failed subjects/finals count for GPA calculation (+2 per failure)
  const [failedCount, setFailedCount] = useState<number>(0);
  // Show/hide Promedio KPI card
  const [showPromedio, setShowPromedio] = useState<boolean>(true);
  // Inline editor toggle for desaprobados inside the Promedio KPI card
  const [showDesaprobadosEditor, setShowDesaprobadosEditor] = useState<boolean>(false);
  const [aplazosAcknowledged, setAplazosAcknowledged] = useState<boolean>(true);
  const [showAplazosNotice, setShowAplazosNotice] = useState<boolean>(false);
  const [walkthroughStep, setWalkthroughStep] = useState<number | null>(null);

  useEffect(() => {
    try {
      const ack = localStorage.getItem("elegir-materias:aplazos-acknowledged") === "1";
      setAplazosAcknowledged(ack);
    } catch {
      setAplazosAcknowledged(false);
    }
  }, []);

  useEffect(() => {
    const ENABLE_SUMMER_WALKTHROUGH = true;
    if (!ENABLE_SUMMER_WALKTHROUGH) return;
    try {
      const seen = localStorage.getItem("elegir-materias:summer-walkthrough-seen") === "1";
      if (!seen) setWalkthroughStep(0);
    } catch {
      setWalkthroughStep(0);
    }
  }, []);
  // Brief highlight on contextual right-side control after status change
  const [recentlyChangedId, setRecentlyChangedId] = useState<number | null>(null);
  const highlightTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Undo/Redo history (up to 20 actions)
  type HistorySnapshot = {
    subjectStatuses: Record<number, SubjectStatus>;
    subjectGrades: Record<number, number>;
    failedCount: number;
  };
  const historyPastRef = useRef<HistorySnapshot[]>([]);
  const historyFutureRef = useRef<HistorySnapshot[]>([]);

  // Calculation outputs
  const [calculationResults, setCalculationResults] = useState<CalculationResult | null>(null);
  const [allAvailableSubjects, setAllAvailableSubjects] = useState<string[]>([]);
  const [hasCalculated, setHasCalculated] = useState<boolean>(false);

  // Save States state (up to 3 save slots)
  const [saveStatesModalMode, setSaveStatesModalMode] = useState<"save" | "load" | null>(null);
  const [overwriteWarningSlotId, setOverwriteWarningSlotId] = useState<number | null>(null);
  const [saveStates, setSaveStates] = useState<Record<number, SaveState | null>>({ 1: null, 2: null, 3: null });

  // Simulation mode for "Ver siguiente cuatri"
  const [isSimulatingNext, setIsSimulatingNext] = useState<boolean>(false);
  const [selectedOptionalIds, setSelectedOptionalIds] = useState<number[]>([]);
  const [simulationUndoStack, setSimulationUndoStack] = useState<Array<{
    subjectStatuses: Record<number, SubjectStatus>;
    semester: number;
  }>>([]);

  // Collapsed year groups state (persisted in localStorage, off/expanded by default)
  const [collapsedYears, setCollapsedYears] = useState<Record<string, boolean>>({});

  // Accessibility Colorblind Mode (none, protanopia, deuteranopia)
  const [colorBlindMode, setColorBlindMode] = useState<"none" | "protanopia" | "deuteranopia">("none");
  const [showAccessibilityMenu, setShowAccessibilityMenu] = useState<boolean>(false);
  const accessibilityMenuRef = useRef<HTMLDivElement>(null);

  // Active Toast messages
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [quickSelectToastShown, setQuickSelectToastShown] = useState<boolean>(false);

  // Google Account & Cloud Sync state
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    if (!user || !db) return;
    getDoc(doc(db, "users", user.uid))
      .then((snap) => {
        const data = snap.data();
        const hasAplazosInDb =
          snap.exists() &&
          (typeof data?.aplazos === "number" ||
            data?.aplazosAcknowledged === true ||
            (typeof data?.activeState?.failedCount === "number" && data.activeState.failedCount > 0));
        if (hasAplazosInDb) {
          setAplazosAcknowledged(true);
          try {
            localStorage.setItem("elegir-materias:aplazos-acknowledged", "1");
          } catch {
            // ignore storage errors
          }
        } else {
          let localAck = false;
          try {
            localAck = localStorage.getItem("elegir-materias:aplazos-acknowledged") === "1";
          } catch {
            // ignore storage errors
          }
          if (localAck) {
            setAplazosAcknowledged(true);
            if (db) {
              setDoc(
                doc(db, "users", user.uid),
                { aplazos: failedCount, aplazosAcknowledged: true },
                { merge: true }
              ).catch(() => { });
            }
          } else {
            setAplazosAcknowledged(false);
          }
        }
      })
      .catch(() => { });
  }, [user]);
  const [authLoading, setAuthLoading] = useState<boolean>(isFirebaseConfigured);
  const [syncStatus, setSyncStatus] = useState<"idle" | "syncing" | "synced" | "error">("idle");
  const [showUserMenu, setShowUserMenu] = useState<boolean>(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const [syncConflictModal, setSyncConflictModal] = useState<{
    cloudData: {
      updatedAt: number;
      activeState: UserActiveState;
      saveSlots: Record<number, SaveState | null>;
    };
  } | null>(null);
  const isAutoSyncReadyRef = useRef<boolean>(false);
  const skipNextAutoSaveRef = useRef<boolean>(false);

  // Social / Friendship system state
  const [myProfile, setMyProfile] = useState<PublicProfile | null>(null);
  const [profileLoaded, setProfileLoaded] = useState<boolean>(false);
  const [showProfileModal, setShowProfileModal] = useState<boolean>(false);
  const [returnToFriendsDrawer, setReturnToFriendsDrawer] = useState<boolean>(false);
  const [showFriendsDrawer, setShowFriendsDrawer] = useState<boolean>(false);
  const [friendMapTarget, setFriendMapTarget] = useState<FriendView | null>(null);
  const [friendRequests, setFriendRequests] = useState<FriendRequestDoc[]>([]);
  const [friendships, setFriendships] = useState<FriendshipDoc[]>([]);
  const [socialProfiles, setSocialProfiles] = useState<Record<string, PublicProfile>>({});
  const [friendSnapshots, setFriendSnapshots] = useState<Record<string, FriendSnapshot | null>>({});

  const prereqsMap = useMemo(() => getPrerequisitesMap(), []);

  // Disable background scrolling when any modal or drawer is open
  useEffect(() => {
    const isAnyModalOpen = Boolean(
      showProfileModal ||
      syncConflictModal ||
      saveStatesModalMode ||
      showFriendsDrawer ||
      friendMapTarget
    );
    if (!isAnyModalOpen) return;

    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [showProfileModal, syncConflictModal, saveStatesModalMode, showFriendsDrawer, friendMapTarget]);

  // 1. Initial State Loading on Mount
  useEffect(() => {
    // Determine Color Mode
    const savedColor = localStorage.getItem("colorMode") as PageTheme | null;
    const initialColor: PageTheme = savedColor || "dark";
    const savedLastLight = localStorage.getItem("lastLightTheme") as PageTheme | null;
    const savedLastDark = localStorage.getItem("lastDarkTheme") as PageTheme | null;
    if (savedLastLight === "light" || savedLastLight === "pink") {
      lastLightThemeRef.current = savedLastLight;
    }
    if (savedLastDark && savedLastDark !== "light" && savedLastDark !== "pink") {
      lastDarkThemeRef.current = savedLastDark;
    }
    if (initialColor === "light" || initialColor === "pink") {
      lastLightThemeRef.current = initialColor;
    } else {
      lastDarkThemeRef.current = initialColor;
    }
    setColorMode(initialColor);
    applyColorMode(initialColor);

    // Determine Materia Palette
    const savedPalette = localStorage.getItem("materiaPalette") as MateriaPalette | null;
    const initialPalette: MateriaPalette = savedPalette || "default";
    setMateriaPalette(initialPalette);
    applyMateriaPalette(initialPalette);

    // Config options
    const savedNum = localStorage.getItem("numSubjects");
    if (savedNum) setNumSubjects(parseInt(savedNum, 10));

    const savedSem = localStorage.getItem("semester");
    if (savedSem) setSemester(parseInt(savedSem, 10));

    const savedPriority = localStorage.getItem("intermediatePriority");
    if (savedPriority) setIntermediatePriority(savedPriority === "yes");

    // Load individual statuses
    const loadedStatuses: Record<number, SubjectStatus> = {};

    // Taller de integración default
    const currentIntegracion = localStorage.getItem("subject-status-3680");
    if (!currentIntegracion) {
      localStorage.setItem("subject-status-3680", "No la voy a cursar");
      loadedStatuses[3680] = "No la voy a cursar";
    }

    ALL_SUBJECT_IDS.forEach(id => {
      const status = localStorage.getItem(`subject-status-${id}`);
      if (status) {
        loadedStatuses[id] = status as SubjectStatus;
      } else if (id !== 3680) {
        loadedStatuses[id] = "No cursada";
      }
    });

    setSubjectStatuses(loadedStatuses);

    // Load grades, failedCount, and showPromedio
    const savedGradesRaw = localStorage.getItem("subjectGrades");
    if (savedGradesRaw) {
      try {
        setSubjectGrades(JSON.parse(savedGradesRaw));
      } catch (e) {
        console.error("Error loading subjectGrades", e);
      }
    }

    const savedFailed = localStorage.getItem("failedCount");
    if (savedFailed) {
      const parsed = parseInt(savedFailed, 10);
      if (!Number.isNaN(parsed) && parsed >= 0) setFailedCount(parsed);
    }

    const savedShowPromedio = localStorage.getItem("showPromedio");
    if (savedShowPromedio !== null) {
      setShowPromedio(savedShowPromedio === "true");
    }

    // Load save states 1, 2, 3
    const loadedSaveStates: Record<number, SaveState | null> = { 1: null, 2: null, 3: null };
    [1, 2, 3].forEach(slot => {
      const raw = localStorage.getItem(`elegir_materias_save_state_${slot}`);
      if (raw) {
        try {
          loadedSaveStates[slot] = JSON.parse(raw);
        } catch (e) {
          console.error(`Error loading save state slot ${slot}`, e);
        }
      }
    });
    setSaveStates(loadedSaveStates);

    // Load collapsed years (auto-collapse all on mobile entry without saving to localStorage)
    if (typeof window !== "undefined" && window.innerWidth <= 768) {
      setCollapsedYears({
        primero: true,
        segundo: true,
        tercero: true,
        cuarto: true,
        quinto: true,
        transversales: true,
      });
    } else {
      const savedCollapsed = localStorage.getItem("collapsedYears");
      if (savedCollapsed) {
        try {
          setCollapsedYears(JSON.parse(savedCollapsed));
        } catch (e) {
          console.error("Error loading collapsedYears", e);
        }
      }
    }

    // Load Colorblind Mode
    const savedCb = localStorage.getItem("colorBlindMode") as "none" | "protanopia" | "deuteranopia" | null;
    if (savedCb) {
      setColorBlindMode(savedCb);
      applyColorBlindMode(savedCb);
    }

    setMounted(true);
  }, []);

  // Helper: read current local state directly from localStorage (avoids stale closures on auth events)
  const readLocalStateSnapshot = (): {
    activeState: UserActiveState;
    saveSlots: Record<number, SaveState | null>;
  } => {
    const statuses: Record<number, SubjectStatus> = {};
    ALL_SUBJECT_IDS.forEach(id => {
      const st = localStorage.getItem(`subject-status-${id}`);
      if (st) {
        statuses[id] = st as SubjectStatus;
      } else if (id === 3680) {
        statuses[3680] = "No la voy a cursar";
      } else {
        statuses[id] = "No cursada";
      }
    });

    const savedNum = localStorage.getItem("numSubjects");
    const savedSem = localStorage.getItem("semester");
    const savedPriority = localStorage.getItem("intermediatePriority");
    const savedColor = localStorage.getItem("colorMode") as PageTheme | null;
    const savedPalette = localStorage.getItem("materiaPalette") as MateriaPalette | null;
    const savedCb = localStorage.getItem("colorBlindMode") as "none" | "protanopia" | "deuteranopia" | null;
    let parsedCollapsed: Record<string, boolean> = {};
    try {
      const rawCollapsed = localStorage.getItem("collapsedYears");
      if (rawCollapsed) parsedCollapsed = JSON.parse(rawCollapsed);
    } catch {
      parsedCollapsed = {};
    }

    let parsedGrades: Record<number, number> = {};
    try {
      const rawGrades = localStorage.getItem("subjectGrades");
      if (rawGrades) parsedGrades = JSON.parse(rawGrades);
    } catch {
      parsedGrades = {};
    }
    const savedFailed = localStorage.getItem("failedCount");
    const parsedFailed = savedFailed ? Math.max(0, parseInt(savedFailed, 10) || 0) : 0;
    const savedShowPromedio = localStorage.getItem("showPromedio");
    const parsedShowPromedio = savedShowPromedio !== null ? savedShowPromedio === "true" : true;

    const slots: Record<number, SaveState | null> = { 1: null, 2: null, 3: null };
    [1, 2, 3].forEach(slot => {
      const raw = localStorage.getItem(`elegir_materias_save_state_${slot}`);
      if (raw) {
        try {
          slots[slot] = JSON.parse(raw);
        } catch {
          slots[slot] = null;
        }
      }
    });

    return {
      activeState: {
        subjectStatuses: statuses,
        subjectGrades: parsedGrades,
        failedCount: parsedFailed,
        showPromedio: parsedShowPromedio,
        numSubjects: savedNum ? parseInt(savedNum, 10) : null,
        semester: savedSem ? parseInt(savedSem, 10) : 1,
        intermediatePriority: savedPriority === "yes",
        colorMode: savedColor || "dark",
        materiaPalette: savedPalette || "default",
        colorBlindMode: savedCb || "none",
        collapsedYears: parsedCollapsed
      },
      saveSlots: slots
    };
  };

  // Helper: apply an activeState + saveSlots to both React state and localStorage
  const applyStateToLocal = (
    active: UserActiveState,
    slots: Record<number, SaveState | null>
  ) => {
    skipNextAutoSaveRef.current = true;

    const fullStatuses: Record<number, SubjectStatus> = {};
    const checkedIds: number[] = [];
    ALL_SUBJECT_IDS.forEach(id => {
      const st = active.subjectStatuses[id] ?? (id === 3680 ? "No la voy a cursar" : "No cursada");
      fullStatuses[id] = st;
      if (st === "No cursada" && id !== 3680) {
        localStorage.removeItem(`subject-status-${id}`);
      } else {
        localStorage.setItem(`subject-status-${id}`, st);
      }
      if (st === "Aprobada" || st === "Final" || st === "En curso" || st === "No la voy a cursar") {
        checkedIds.push(id);
      }
    });
    localStorage.setItem("completedSubjects", JSON.stringify(checkedIds));
    setSubjectStatuses(fullStatuses);

    const nextGrades = active.subjectGrades || {};
    setSubjectGrades(nextGrades);
    if (Object.keys(nextGrades).length > 0) {
      localStorage.setItem("subjectGrades", JSON.stringify(nextGrades));
    } else {
      localStorage.removeItem("subjectGrades");
    }

    const nextFailed = active.failedCount ?? 0;
    setFailedCount(nextFailed);
    localStorage.setItem("failedCount", String(nextFailed));

    const nextShowPromedio = active.showPromedio !== false;
    setShowPromedio(nextShowPromedio);
    localStorage.setItem("showPromedio", String(nextShowPromedio));

    setNumSubjects(active.numSubjects);
    setNumSubjectsError(false);
    if (active.numSubjects !== null) {
      localStorage.setItem("numSubjects", String(active.numSubjects));
    } else {
      localStorage.removeItem("numSubjects");
    }

    setSemester(active.semester);
    localStorage.setItem("semester", String(active.semester));

    setIntermediatePriority(active.intermediatePriority);
    localStorage.setItem("intermediatePriority", active.intermediatePriority ? "yes" : "no");

    if (active.colorMode) {
      setColorMode(active.colorMode);
      localStorage.setItem("colorMode", active.colorMode);
      applyColorMode(active.colorMode);
    }
    if (active.materiaPalette) {
      setMateriaPalette(active.materiaPalette);
      localStorage.setItem("materiaPalette", active.materiaPalette);
      applyMateriaPalette(active.materiaPalette);
    }

    if (active.colorBlindMode) {
      setColorBlindMode(active.colorBlindMode);
      localStorage.setItem("colorBlindMode", active.colorBlindMode);
      applyColorBlindMode(active.colorBlindMode);
    }

    // collapsedYears is intentionally kept local-only (not overridden by cloud)

    const nextSlots: Record<number, SaveState | null> = { 1: null, 2: null, 3: null };
    [1, 2, 3].forEach(slotId => {
      const slotData = slots[slotId] ?? null;
      nextSlots[slotId] = slotData;
      if (slotData) {
        localStorage.setItem(`elegir_materias_save_state_${slotId}`, JSON.stringify(slotData));
      } else {
        localStorage.removeItem(`elegir_materias_save_state_${slotId}`);
      }
    });
    setSaveStates(nextSlots);
  };

  // Firebase Auth & Initial Cloud Sync
  useEffect(() => {
    if (!mounted || !isFirebaseConfigured || !auth) {
      setAuthLoading(false);
      return;
    }

    completeRedirectSignIn().catch(err => {
      console.error("Redirect sign-in error:", err);
    });

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        setUser(null);
        setAuthLoading(false);
        setSyncStatus("idle");
        setSyncConflictModal(null);
        isAutoSyncReadyRef.current = false;
        return;
      }

      setUser(firebaseUser);
      setAuthLoading(false);
      setSyncStatus("syncing");
      isAutoSyncReadyRef.current = false;

      try {
        const localSnapshot = readLocalStateSnapshot();
        const cloudData = await Promise.race([
          fetchUserCloudData(firebaseUser.uid),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error("FIRESTORE_TIMEOUT")), 10000)
          ),
        ]);

        if (!cloudData) {
          await saveUserCloudData(firebaseUser.uid, localSnapshot.activeState, localSnapshot.saveSlots);
          isAutoSyncReadyRef.current = true;
          setSyncStatus("synced");
          if (hasMeaningfulLocalData(localSnapshot.activeState, localSnapshot.saveSlots)) {
            showToast("Cuenta vinculada. Tu progreso se guardó en la nube.");
          } else {
            showToast("Sesión iniciada con Google.");
          }
          return;
        }

        const localHasData = hasMeaningfulLocalData(localSnapshot.activeState, localSnapshot.saveSlots);
        const sameData = areCriticalStatesEquivalent(
          localSnapshot.activeState,
          localSnapshot.saveSlots,
          cloudData.activeState,
          cloudData.saveSlots
        );

        if (!localHasData || sameData) {
          applyStateToLocal(cloudData.activeState, cloudData.saveSlots);
          isAutoSyncReadyRef.current = true;
          setSyncStatus("synced");
        } else {
          setSyncStatus("idle");
          setSyncConflictModal({ cloudData });
        }
      } catch (err) {
        console.error("Cloud sync error on sign-in:", err);
        setSyncStatus("error");
        showToast("No se pudo sincronizar con la nube. Revisá tu conexión.");
      }
    });

    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted]);

  // Debounced auto-save to Firestore when signed in
  useEffect(() => {
    if (!mounted || !user || !isAutoSyncReadyRef.current || syncConflictModal) return;

    if (skipNextAutoSaveRef.current) {
      skipNextAutoSaveRef.current = false;
      return;
    }

    setSyncStatus("syncing");
    const timer = setTimeout(async () => {
      try {
        await saveUserCloudData(
          user.uid,
          {
            subjectStatuses,
            subjectGrades,
            failedCount,
            showPromedio,
            numSubjects,
            semester,
            intermediatePriority,
            colorMode,
            materiaPalette,
            colorBlindMode,
            collapsedYears
          },
          saveStates
        );
        setSyncStatus("synced");
      } catch (err) {
        console.error("Auto-save error:", err);
        setSyncStatus("error");
      }
    }, 1000);

    return () => {
      clearTimeout(timer);
    };
  }, [
    mounted,
    user,
    syncConflictModal,
    subjectStatuses,
    subjectGrades,
    failedCount,
    showPromedio,
    saveStates,
    numSubjects,
    semester,
    intermediatePriority,
    colorMode,
    materiaPalette,
    colorBlindMode,
    collapsedYears
  ]);

  // Social subscriptions (profile, requests, friendships)
  useEffect(() => {
    if (!user) {
      setMyProfile(null);
      setProfileLoaded(false);
      setShowProfileModal(false);
      setFriendRequests([]);
      setFriendships([]);
      setSocialProfiles({});
      setFriendSnapshots({});
      return;
    }

    let active = true;
    ensurePublicProfile({
      uid: user.uid,
      displayName: user.displayName,
      photoURL: user.photoURL,
    })
      .then((profile) => {
        if (!active) return;
        if (profile) {
          setMyProfile(profile);
          setProfileLoaded(true);
        }
      })
      .catch((err) => {
        console.error("Error ensuring public profile:", err);
      });

    const unsubProfile = subscribeToMyProfile(user.uid, (profile) => {
      if (!active) return;
      setMyProfile(profile);
      setProfileLoaded(true);
    });
    const unsubRequests = subscribeToFriendRequests(user.uid, (reqs) => {
      if (!active) return;
      setFriendRequests(reqs);
    });
    const unsubFriendships = subscribeToFriendships(user.uid, (ships) => {
      if (!active) return;
      setFriendships(ships);
    });

    return () => {
      active = false;
      unsubProfile();
      unsubRequests();
      unsubFriendships();
    };
  }, [user]);

  // Fetch public profiles for all friends and pending request counterparties
  useEffect(() => {
    if (!user) return;
    const neededUids = new Set<string>();
    friendRequests.forEach((r) => {
      const other = r.fromUid === user.uid ? r.toUid : r.fromUid;
      neededUids.add(other);
    });
    friendships.forEach((f) => {
      const other = f.users.find((u) => u !== user.uid);
      if (other) neededUids.add(other);
    });

    let cancelled = false;
    neededUids.forEach((uid) => {
      if (socialProfiles[uid]) return;
      fetchPublicProfile(uid)
        .then((prof) => {
          if (!cancelled && prof) {
            setSocialProfiles((prev) => ({ ...prev, [uid]: prof }));
          }
        })
        .catch(() => { });
    });

    return () => {
      cancelled = true;
    };
  }, [user, friendRequests, friendships, socialProfiles]);

  // Subscribe to each friend's academic snapshot in real time
  useEffect(() => {
    if (!user) return;
    const friendUids = friendships
      .map((f) => f.users.find((u) => u !== user.uid))
      .filter((u): u is string => Boolean(u));

    const unsubs = friendUids.map((fUid) =>
      subscribeToFriendSnapshot(fUid, (snap) => {
        setFriendSnapshots((prev) => ({ ...prev, [fUid]: snap }));
      })
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [user, friendships]);

  // Sync my own friendSnapshot whenever my subjects, grades, or privacy flags change
  useEffect(() => {
    if (!mounted || !user || !myProfile) return;
    const timer = setTimeout(() => {
      syncFriendSnapshot({
        uid: user.uid,
        subjectStatuses,
        subjectGrades,
        failedCount,
        allowViewMap: myProfile.allowViewMap,
        allowViewPromedio: myProfile.allowViewPromedio,
      }).catch((err) => {
        console.error("Friend snapshot sync error:", err);
      });
    }, 600);

    return () => clearTimeout(timer);
  }, [
    mounted,
    user,
    myProfile,
    subjectStatuses,
    subjectGrades,
    failedCount,
  ]);

  // Close user menu dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setShowUserMenu(false);
      }
    };
    if (showUserMenu) {
      document.addEventListener("mousedown", handleOutsideClick);
    }
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [showUserMenu]);

  const handleGoogleSignIn = async () => {
    if (!isFirebaseConfigured) {
      showToast("La autenticación con Google aún no está configurada en este entorno.");
      return;
    }
    try {
      setAuthLoading(true);
      await signInWithGoogle();
    } catch (err: unknown) {
      setAuthLoading(false);
      const code = (err as { code?: string })?.code;
      if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
        return;
      }
      console.error("Google sign-in error:", err);
      showToast("Error al iniciar sesión con Google. Intentá nuevamente.");
    }
  };

  const handleGoogleSignOut = async () => {
    try {
      setShowUserMenu(false);
      await signOutGoogle();
      showToast("Sesión cerrada.");
    } catch (err) {
      console.error("Sign-out error:", err);
      showToast("Error al cerrar sesión.");
    }
  };

  const handleResolveConflictUseCloud = () => {
    if (!syncConflictModal) return;
    const { cloudData } = syncConflictModal;
    applyStateToLocal(cloudData.activeState, cloudData.saveSlots);
    setSyncConflictModal(null);
    isAutoSyncReadyRef.current = true;
    setSyncStatus("synced");
    showToast("Datos cargados desde tu cuenta de Google.");
  };

  const handleResolveConflictUseLocal = async () => {
    if (!syncConflictModal || !user) return;
    setSyncConflictModal(null);
    setSyncStatus("syncing");
    try {
      await saveUserCloudData(
        user.uid,
        {
          subjectStatuses,
          subjectGrades,
          failedCount,
          showPromedio,
          numSubjects,
          semester,
          intermediatePriority,
          colorMode,
          materiaPalette,
          colorBlindMode,
          collapsedYears
        },
        saveStates
      );
      isAutoSyncReadyRef.current = true;
      setSyncStatus("synced");
      showToast("Tus datos locales se guardaron en la nube.");
    } catch (err) {
      console.error("Conflict resolution upload error:", err);
      isAutoSyncReadyRef.current = true;
      setSyncStatus("error");
      showToast("Error al guardar tus datos en la nube.");
    }
  };

  const handleManualSyncNow = async () => {
    if (!user) return;
    setShowUserMenu(false);
    setSyncStatus("syncing");
    try {
      await saveUserCloudData(
        user.uid,
        {
          subjectStatuses,
          subjectGrades,
          failedCount,
          showPromedio,
          numSubjects,
          semester,
          intermediatePriority,
          colorMode,
          materiaPalette,
          colorBlindMode,
          collapsedYears
        },
        saveStates
      );
      setSyncStatus("synced");
      showToast("Progreso guardado en la nube.");
    } catch (err) {
      console.error("Manual sync error:", err);
      setSyncStatus("error");
      showToast("Error al sincronizar con la nube.");
    }
  };

  // Close accessibility & theme dropdowns on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (accessibilityMenuRef.current && !accessibilityMenuRef.current.contains(e.target as Node)) {
        setShowAccessibilityMenu(false);
      }
      if (themeMenuRef.current && !themeMenuRef.current.contains(e.target as Node)) {
        setShowThemeMenu(false);
      }
    };
    if (showAccessibilityMenu || showThemeMenu) {
      document.addEventListener("mousedown", handleOutsideClick);
    }
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [showAccessibilityMenu, showThemeMenu]);

  // Apply colorblind mode class to document body
  const applyColorBlindMode = (mode: "none" | "protanopia" | "deuteranopia") => {
    if (typeof document !== "undefined") {
      const body = document.body;
      body.classList.remove("colorblind-protanopia", "colorblind-deuteranopia");
      if (mode === "protanopia") {
        body.classList.add("colorblind-protanopia");
      } else if (mode === "deuteranopia") {
        body.classList.add("colorblind-deuteranopia");
      }
    }
  };

  // Toggle or select Colorblind Mode (mutually exclusive with custom Materia Palette)
  const handleColorBlindModeChange = (mode: "none" | "protanopia" | "deuteranopia") => {
    setColorBlindMode(mode);
    localStorage.setItem("colorBlindMode", mode);
    applyColorBlindMode(mode);
    if (mode !== "none" && materiaPalette !== "default") {
      setMateriaPalette("default");
      localStorage.setItem("materiaPalette", "default");
      applyMateriaPalette("default");
    }
    setShowAccessibilityMenu(false);
    const label = mode === "protanopia" ? "Protanopía" : mode === "deuteranopia" ? "Deuteranopía" : "Estándar";
    showToast(`Modo de accesibilidad: ${label}`);
  };

  // Toggle collapsed state for a year group
  const handleToggleYearCollapse = (groupKey: string) => {
    setCollapsedYears(prev => {
      const next = { ...prev, [groupKey]: !prev[groupKey] };
      localStorage.setItem("collapsedYears", JSON.stringify(next));
      return next;
    });
  };

  // Helper to apply page theme classes to document body
  const applyColorMode = (mode: PageTheme) => {
    if (typeof document !== "undefined") {
      const body = document.body;
      body.classList.remove("dark-mode", "light-mode", "theme-pink", "theme-black-red", "theme-green", "theme-lavender");
      if (mode === "light") {
        body.classList.add("light-mode");
      } else if (mode === "pink") {
        body.classList.add("theme-pink");
      } else if (mode === "black-red") {
        body.classList.add("dark-mode", "theme-black-red");
      } else if (mode === "green") {
        body.classList.add("dark-mode", "theme-green");
      } else if (mode === "lavender") {
        body.classList.add("dark-mode", "theme-lavender");
      } else {
        body.classList.add("dark-mode");
      }
    }
  };

  // Helper to apply materia palette classes to document body
  const applyMateriaPalette = (palette: MateriaPalette) => {
    if (typeof document !== "undefined") {
      const body = document.body;
      body.classList.remove("palette-pink", "palette-black-red", "palette-green", "palette-lavender");
      if (palette !== "default") {
        body.classList.add(`palette-${palette}`);
      }
    }
  };

  // Select Page Theme
  const handlePageThemeChange = (theme: PageTheme) => {
    setColorMode(theme);
    localStorage.setItem("colorMode", theme);
    if (theme === "light" || theme === "pink") {
      lastLightThemeRef.current = theme;
      localStorage.setItem("lastLightTheme", theme);
    } else {
      lastDarkThemeRef.current = theme;
      localStorage.setItem("lastDarkTheme", theme);
    }
    applyColorMode(theme);
    const labels: Record<PageTheme, string> = {
      dark: "Oscuro",
      light: "Claro",
      pink: "Cerezo",
      "black-red": "Timba",
      green: "Matrix",
      lavender: "Lavanda",
    };
    showToast(`Tema de página: ${labels[theme]}`);
  };

  // Select Materia Palette (mutually exclusive with Colorblind Mode)
  const handleMateriaPaletteChange = (palette: MateriaPalette) => {
    setMateriaPalette(palette);
    localStorage.setItem("materiaPalette", palette);
    applyMateriaPalette(palette);
    if (palette !== "default" && colorBlindMode !== "none") {
      setColorBlindMode("none");
      localStorage.setItem("colorBlindMode", "none");
      applyColorBlindMode("none");
    }
    const labels: Record<MateriaPalette, string> = {
      default: "Estándar",
      pink: "Rosa",
      "black-red": "Roja",
      green: "Verde",
      lavender: "Violeta",
    };
    showToast(`Paleta de materias: ${labels[palette]}`);
  };

  // Toggle color theme (quick light/dark switch remembering previous light/dark theme)
  const handleToggleColorMode = () => {
    const isCurrentlyLight = colorMode === "light" || colorMode === "pink";
    let nextColor: PageTheme;
    if (isCurrentlyLight) {
      lastLightThemeRef.current = colorMode;
      localStorage.setItem("lastLightTheme", colorMode);
      nextColor = lastDarkThemeRef.current;
    } else {
      lastDarkThemeRef.current = colorMode;
      localStorage.setItem("lastDarkTheme", colorMode);
      nextColor = lastLightThemeRef.current;
    }
    setColorMode(nextColor);
    localStorage.setItem("colorMode", nextColor);
    applyColorMode(nextColor);
  };

  // Sync basic inputs to localStorage
  const handleNumSubjectsChange = (val: number) => {
    setNumSubjects(val);
    setNumSubjectsError(false);
    localStorage.setItem("numSubjects", String(val));
  };

  const handleSemesterChange = (val: number) => {
    setSemester(val);
    localStorage.setItem("semester", String(val));
  };

  const handlePriorityChange = (val: boolean) => {
    setIntermediatePriority(val);
    localStorage.setItem("intermediatePriority", val ? "yes" : "no");
  };

  // 2. Toast managers
  const showToast = (message: string, duration = 15000) => {
    const id = Date.now();
    setToasts([{ id, message, duration }]);
    setTimeout(() => {
      removeToast(id);
    }, duration);
  };

  const removeToast = (id: number) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  const triggerContextHighlight = (id: number) => {
    setRecentlyChangedId(id);
    if (highlightTimeoutRef.current) clearTimeout(highlightTimeoutRef.current);
    highlightTimeoutRef.current = setTimeout(() => {
      setRecentlyChangedId(null);
    }, 900);
  };

  const pushHistorySnapshot = () => {
    historyPastRef.current = [
      ...historyPastRef.current.slice(-19),
      {
        subjectStatuses: { ...subjectStatuses },
        subjectGrades: { ...subjectGrades },
        failedCount
      }
    ];
    historyFutureRef.current = [];
  };

  const applyHistorySnapshot = (snap: HistorySnapshot) => {
    setSubjectStatuses(snap.subjectStatuses);
    setSubjectGrades(snap.subjectGrades);
    setFailedCount(snap.failedCount);

    ALL_SUBJECT_IDS.forEach(id => {
      const st = snap.subjectStatuses[id];
      if (!st || st === "No cursada") {
        localStorage.removeItem(`subject-status-${id}`);
      } else {
        localStorage.setItem(`subject-status-${id}`, st);
      }
    });

    if (Object.keys(snap.subjectGrades).length > 0) {
      localStorage.setItem("subjectGrades", JSON.stringify(snap.subjectGrades));
    } else {
      localStorage.removeItem("subjectGrades");
    }
    localStorage.setItem("failedCount", String(snap.failedCount));
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
        return;
      }
      const isMod = e.ctrlKey || e.metaKey;
      if (!isMod) return;

      if (e.key.toLowerCase() === "z" && !e.shiftKey) {
        if (historyPastRef.current.length === 0) return;
        e.preventDefault();
        const prev = historyPastRef.current[historyPastRef.current.length - 1];
        historyPastRef.current = historyPastRef.current.slice(0, -1);
        historyFutureRef.current = [
          ...historyFutureRef.current.slice(-19),
          { subjectStatuses: { ...subjectStatuses }, subjectGrades: { ...subjectGrades }, failedCount }
        ];
        applyHistorySnapshot(prev);
      } else if (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey)) {
        if (historyFutureRef.current.length === 0) return;
        e.preventDefault();
        const next = historyFutureRef.current[historyFutureRef.current.length - 1];
        historyFutureRef.current = historyFutureRef.current.slice(0, -1);
        historyPastRef.current = [
          ...historyPastRef.current.slice(-19),
          { subjectStatuses: { ...subjectStatuses }, subjectGrades: { ...subjectGrades }, failedCount }
        ];
        applyHistorySnapshot(next);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [subjectStatuses, subjectGrades, failedCount]);

  const handleSubjectGradeChange = (id: number, grade: number | null) => {
    pushHistorySnapshot();
    setSubjectGrades(prev => {
      const next = { ...prev };
      if (grade === null) {
        delete next[id];
      } else {
        next[id] = grade;
      }
      if (Object.keys(next).length > 0) {
        localStorage.setItem("subjectGrades", JSON.stringify(next));
      } else {
        localStorage.removeItem("subjectGrades");
      }
      return next;
    });
  };

  const handleFailedCountChange = (nextCount: number) => {
    pushHistorySnapshot();
    const clamped = Math.max(0, Math.min(200, Math.floor(nextCount || 0)));
    setFailedCount(clamped);
    localStorage.setItem("failedCount", String(clamped));
  };

  const handleToggleShowPromedio = (visible: boolean) => {
    setShowPromedio(visible);
    localStorage.setItem("showPromedio", String(visible));
    if (!visible) setShowDesaprobadosEditor(false);
  };

  const handleBatchSubjectStatusChange = (updates: Record<number, SubjectStatus>) => {
    pushHistorySnapshot();
    const nextStatuses = { ...subjectStatuses, ...updates };
    setSubjectStatuses(nextStatuses);

    Object.entries(updates).forEach(([idStr, status]) => {
      if (status === "No cursada") {
        localStorage.removeItem(`subject-status-${idStr}`);
      } else {
        localStorage.setItem(`subject-status-${idStr}`, status);
      }
    });
  };

  const handleSubjectStatusChange = (id: number, status: SubjectStatus) => {
    pushHistorySnapshot();
    triggerContextHighlight(id);
    const nextStatuses = { ...subjectStatuses, [id]: status };
    setSubjectStatuses(nextStatuses);

    // Save to localStorage
    if (status === "No cursada") {
      localStorage.removeItem(`subject-status-${id}`);
    } else {
      localStorage.setItem(`subject-status-${id}`, status);
    }

    // Sync 'completedSubjects' array (IDs of selected checkboxes in legacy system)
    const checkedIds: number[] = [];
    Object.entries(nextStatuses).forEach(([sid, sval]) => {
      const parsedId = parseInt(sid, 10);
      if (sval === "Aprobada" || sval === "Final" || sval === "En curso" || sval === "No la voy a cursar") {
        checkedIds.push(parsedId);
      }
    });
    localStorage.setItem("completedSubjects", JSON.stringify(checkedIds));

    // Handle 3622 (Análisis Matemático I) approval notification
    if (id === 3622 && status === "Aprobada") {
      if (!quickSelectToastShown) {
        showToast("Recordá que podés marcar al instante todas las materias de un año con las cajas que están a la derecha de la tabla :)");
        setQuickSelectToastShown(true);
      }
    }
  };

  // 4. Quick Group selection handlers
  const handleQuickSelectChange = (groupKey: string, checked: boolean) => {
    const group = SUBJECT_GROUPS.find(g => g.key === groupKey);
    if (!group) return;
    pushHistorySnapshot();

    const targetStatus = checked ? "Aprobada" : "No cursada";
    const nextStatuses = { ...subjectStatuses };

    group.quickSelectIds.forEach(id => {
      nextStatuses[id] = targetStatus;
      if (targetStatus === "No cursada") {
        localStorage.removeItem(`subject-status-${id}`);
      } else {
        localStorage.setItem(`subject-status-${id}`, targetStatus);
      }
    });

    setSubjectStatuses(nextStatuses);

    // Sync completedSubjects
    const checkedIds: number[] = [];
    Object.entries(nextStatuses).forEach(([sid, sval]) => {
      const parsedId = parseInt(sid, 10);
      if (sval === "Aprobada" || sval === "Final" || sval === "En curso" || sval === "No la voy a cursar") {
        checkedIds.push(parsedId);
      }
    });
    localStorage.setItem("completedSubjects", JSON.stringify(checkedIds));
  };

  // Get verification count for quick checklist headers
  const getGroupCompletedCount = (groupKey: string) => {
    const group = SUBJECT_GROUPS.find(g => g.key === groupKey);
    if (!group) return { passed: 0, total: 0 };

    let passed = 0;
    let total = group.subjects.length;
    const isIntegracionIgnored = subjectStatuses[3680] === "No la voy a cursar";

    if (groupKey === "segundo" && isIntegracionIgnored) {
      total -= 1;
    }

    group.subjects.forEach(s => {
      const status = subjectStatuses[s.id];
      if (status && status !== "No cursada" && status !== "En curso") {
        if (s.id === 3680 && isIntegracionIgnored) {
          return;
        }
        passed++;
      }
    });

    return { passed, total };
  };

  // Check if all quickSelectIds in a group are approved
  const isGroupAllApproved = (groupKey: string) => {
    const group = SUBJECT_GROUPS.find(g => g.key === groupKey);
    if (!group) return false;

    return group.quickSelectIds.every(id => subjectStatuses[id] === "Aprobada");
  };

  // 5. Total statistics dashboard values
  const stats = useMemo(() => {
    let approved = 0;
    let total = ALL_SUBJECT_IDS.length;
    const isIntegracionIgnored = subjectStatuses[3680] === "No la voy a cursar";

    if (isIntegracionIgnored) {
      total -= 1;
    }

    ALL_SUBJECT_IDS.forEach(id => {
      const status = subjectStatuses[id];
      if (status && status !== "No cursada" && status !== "En curso") {
        if (id === 3680 && isIntegracionIgnored) {
          return;
        }
        approved++;
      }
    });

    const percent = total > 0 ? Math.round((approved / total) * 100) : 0;

    // Estimate remaining semesters based on the calculation engine
    let estimatedSemesters = 0;
    if (mounted) {
      try {
        const tempPlan = new PlanDeEstudios();

        // Exclude Final (ignorar) IDs
        const finalIgnorarIds: number[] = [];
        ALL_SUBJECT_IDS.forEach(id => {
          if (subjectStatuses[id] === "Final (ignorar)") {
            finalIgnorarIds.push(id);
          }
        });

        // Filter listado to exclude ignored ones
        const filteredList = LISTADO_MATERIAS.split("\n")
          .filter(line => {
            const match = line.match(/^(\d+):?/);
            if (!match) return true;
            return !finalIgnorarIds.includes(parseInt(match[1], 10));
          })
          .join("\n");

        // Set approved subjects
        const approvedList: number[] = [];
        ALL_SUBJECT_IDS.forEach(id => {
          const val = subjectStatuses[id];
          if ((val === "Aprobada" || val === "Final" || val === "En curso" || val === "No la voy a cursar") && !finalIgnorarIds.includes(id)) {
            approvedList.push(id);
          }
        });

        tempPlan.cargarMateriasDesdeTexto(filteredList, approvedList);
        tempPlan.cargarNombresDesdeTexto(TABLA_NOMBRES);
        estimatedSemesters = tempPlan.cuatrisMinimosHastaRecibirse(semester);
      } catch (err) {
        console.error("Error calculating minimum semesters:", err);
      }
    }

    // Calculate Promedio (GPA)
    let gradeSum = 0;
    let gradeCount = 0;
    ALL_SUBJECT_IDS.forEach(id => {
      if (subjectStatuses[id] === "Aprobada") {
        const g = subjectGrades[id];
        if (typeof g === "number" && Number.isInteger(g) && g >= 4 && g <= 10) {
          gradeSum += g;
          gradeCount += 1;
        }
      }
    });
    const effectiveSum = gradeSum + failedCount * 2;
    const effectiveCount = gradeCount + failedCount;
    const promedio = effectiveCount > 0 ? (effectiveSum / effectiveCount).toFixed(2) : null;

    return { approved, total, percent, estimatedSemesters, promedio, gradedCount: gradeCount };
  }, [subjectStatuses, subjectGrades, failedCount, semester, mounted]);

  // Export recommendation to clipboard
  const handleExportToClipboard = () => {
    if (!calculationResults) return;

    const getMateriaName = (itemStr: string) => {
      const match = itemStr.match(/^\[(?:-?\d+|\(i\)|i)\]\s*(.+)\s*\((\d+)\)$/);
      return match ? match[1].trim() : itemStr;
    };

    let text = "";

    // 1. Fixed subjects
    calculationResults.materias_fijas.forEach(item => {
      text += getMateriaName(item) + "\n";
    });

    // 2. Optional subjects
    if (calculationResults.materias_opcionales.length > 0) {
      if (text.length > 0) text += "\n";
      text += `-- Más ${calculationResults.cantidad_a_elegir} de las siguientes materias --\n`;
      calculationResults.materias_opcionales.forEach(item => {
        text += getMateriaName(item) + "\n";
      });
    }

    navigator.clipboard.writeText(text.trim())
      .then(() => {
        showToast("Recomendación copiada al portapapeles.");
      })
      .catch(err => {
        console.error("Error al copiar al portapapeles: ", err);
        alert("No se pudo copiar al portapapeles. Por favor, copialo manualmente.");
      });
  };

  // Save & Load state handlers
  const handleSaveToSlot = (slotId: number, forceOverwrite = false) => {
    const existing = saveStates[slotId];
    if (existing && !forceOverwrite) {
      setOverwriteWarningSlotId(slotId);
      return;
    }

    let approved = 0;
    let total = ALL_SUBJECT_IDS.length;
    const isIntegracionIgnored = subjectStatuses[3680] === "No la voy a cursar";
    if (isIntegracionIgnored) total -= 1;

    ALL_SUBJECT_IDS.forEach(id => {
      const status = subjectStatuses[id];
      if (status && status !== "No cursada" && status !== "En curso") {
        if (id === 3680 && isIntegracionIgnored) return;
        approved++;
      }
    });

    const now = new Date();
    const dateFormatted = `${now.getDate().toString().padStart(2, '0')}/${(now.getMonth() + 1).toString().padStart(2, '0')}/${now.getFullYear()} ${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;

    const newState: SaveState = {
      slotId,
      timestamp: Date.now(),
      dateFormatted,
      approvedCount: approved,
      totalCount: total,
      subjectStatuses: { ...subjectStatuses },
      subjectGrades: { ...subjectGrades },
      failedCount,
      showPromedio,
      numSubjects,
      semester,
      intermediatePriority
    };

    localStorage.setItem(`elegir_materias_save_state_${slotId}`, JSON.stringify(newState));
    setSaveStates(prev => ({ ...prev, [slotId]: newState }));
    setOverwriteWarningSlotId(null);
    showToast(`¡Estado ${slotId} guardado correctamente!`);
  };

  const handleLoadFromSlot = (slotId: number) => {
    const targetState = saveStates[slotId];
    if (!targetState) return;

    setSubjectStatuses(targetState.subjectStatuses);

    ALL_SUBJECT_IDS.forEach(id => {
      const st = targetState.subjectStatuses[id];
      if (!st || st === "No cursada") {
        localStorage.removeItem(`subject-status-${id}`);
      } else {
        localStorage.setItem(`subject-status-${id}`, st);
      }
    });

    const checkedIds: number[] = [];
    Object.entries(targetState.subjectStatuses).forEach(([sid, sval]) => {
      const parsedId = parseInt(sid, 10);
      if (sval === "Aprobada" || sval === "Final" || sval === "En curso" || sval === "No la voy a cursar") {
        checkedIds.push(parsedId);
      }
    });
    localStorage.setItem("completedSubjects", JSON.stringify(checkedIds));

    if (targetState.subjectGrades !== undefined) {
      setSubjectGrades(targetState.subjectGrades);
      if (Object.keys(targetState.subjectGrades).length > 0) {
        localStorage.setItem("subjectGrades", JSON.stringify(targetState.subjectGrades));
      } else {
        localStorage.removeItem("subjectGrades");
      }
    }
    if (targetState.failedCount !== undefined) {
      setFailedCount(targetState.failedCount);
      localStorage.setItem("failedCount", String(targetState.failedCount));
    }
    if (targetState.showPromedio !== undefined) {
      setShowPromedio(targetState.showPromedio);
      localStorage.setItem("showPromedio", String(targetState.showPromedio));
    }

    let loadedSemester = semester;
    if (targetState.numSubjects !== undefined) {
      setNumSubjects(targetState.numSubjects);
      setNumSubjectsError(false);
      if (targetState.numSubjects !== null) {
        localStorage.setItem("numSubjects", String(targetState.numSubjects));
      } else {
        localStorage.removeItem("numSubjects");
      }
    }
    if (targetState.semester) {
      loadedSemester = targetState.semester;
      setSemester(targetState.semester);
      localStorage.setItem("semester", String(targetState.semester));
    }
    if (targetState.intermediatePriority !== undefined) {
      setIntermediatePriority(targetState.intermediatePriority);
      localStorage.setItem("intermediatePriority", targetState.intermediatePriority ? "yes" : "no");
    }

    setSaveStatesModalMode(null);
    showToast(`¡Estado ${slotId} cargado con éxito!`);

    if (hasCalculated) {
      handleCalculate(targetState.subjectStatuses, loadedSemester);
    }
  };

  const handleClearSlot = (slotId: number) => {
    if (confirm(`¿Estás seguro de que querés borrar los datos del Estado ${slotId}?`)) {
      localStorage.removeItem(`elegir_materias_save_state_${slotId}`);
      setSaveStates(prev => ({ ...prev, [slotId]: null }));
      showToast(`Estado ${slotId} eliminado.`);
    }
  };

  // Next semester subject selection toggle
  const toggleNextSemesterSubject = (numericId?: number) => {
    if (!numericId) return;

    if (selectedOptionalIds.includes(numericId)) {
      setSelectedOptionalIds(prev => prev.filter(id => id !== numericId));
    } else {
      const limit = numSubjects ?? 1;
      if (selectedOptionalIds.length >= limit) {
        if (limit === 1) {
          setSelectedOptionalIds([numericId]);
        } else {
          showToast(`Ya seleccionaste las ${limit} materias a cursar. Podés hacer click sobre una materia previamente seleccionada para desmarcarla.`, 4000);
        }
      } else {
        setSelectedOptionalIds(prev => [...prev, numericId]);
      }
    }
  };

  // 6. Core calculate action
  const handleCalculate = (overrideStatuses?: Record<number, SubjectStatus>, overrideSemester?: number) => {
    if (!numSubjects) {
      setNumSubjectsError(true);
      showToast("⚠️ Por favor seleccioná a cuántas materias te querés anotar.", 4000);
      return;
    }

    const activeStatuses = overrideStatuses || subjectStatuses;
    const activeSemester = overrideSemester !== undefined ? overrideSemester : semester;

    // Exclude Final (ignorar) IDs
    const finalIgnorarIds: number[] = [];
    ALL_SUBJECT_IDS.forEach(id => {
      if (activeStatuses[id] === "Final (ignorar)") {
        finalIgnorarIds.push(id);
      }
    });

    const approvedList: number[] = [];
    ALL_SUBJECT_IDS.forEach(id => {
      const val = activeStatuses[id];
      if ((val === "Aprobada" || val === "Final" || val === "En curso" || val === "No la voy a cursar") && !finalIgnorarIds.includes(id)) {
        approvedList.push(id);
      }
    });

    const filteredList = LISTADO_MATERIAS.split("\n")
      .filter(line => {
        const match = line.match(/^(\d+):?/);
        if (!match) return true;
        return !finalIgnorarIds.includes(parseInt(match[1], 10));
      })
      .join("\n");

    try {
      const planFiltrado = new PlanDeEstudios();
      planFiltrado.cargarMateriasDesdeTexto(filteredList, approvedList);
      planFiltrado.cargarNombresDesdeTexto(TABLA_NOMBRES);
      planFiltrado.calcularYGuardarLongitudes(activeSemester);

      // Adjust for 3671 (Proyecto Final) if semester is 1
      if (planFiltrado.datos_materias[3671] && activeSemester === 1) {
        planFiltrado.ajustarCuatrimestre3671YPropagar(activeSemester);
      }

      // Adjust for Intermediate Priorities (prioritize RSU before 4th/5th year)
      if (intermediatePriority) {
        const intermedioIds = new Set<number>();
        for (let i = 3621; i <= 3655; i++) intermedioIds.add(i);
        intermedioIds.add(3675);
        intermedioIds.add(3676);
        intermedioIds.add(901);
        intermedioIds.add(902);

        let maxIntermedioValor = 0;
        Object.entries(planFiltrado.datos_materias).forEach(([id, datos]) => {
          const idNum = parseInt(id, 10);
          if (intermedioIds.has(idNum) && planFiltrado.materias[idNum]) {
            maxIntermedioValor = Math.max(maxIntermedioValor, datos.valor_corchete);
          }
        });

        Object.entries(planFiltrado.datos_materias).forEach(([id, datos]) => {
          const idNum = parseInt(id, 10);
          if (!intermedioIds.has(idNum) && planFiltrado.materias[idNum]) {
            datos.valor_corchete += maxIntermedioValor;
          }
        });
      }

      // Query results robustly (matching logic from legacy calculate click handler)
      let requestCount = numSubjects;
      let calculated: CalculationResult;
      let fijasFiltradas: string[] = [];
      let opcFiltradas: string[] = [];

      const getMateriaId = (mStr: string) => {
        const match = mStr.match(/\((\d+)\)\s*$/);
        return match ? parseInt(match[1], 10) : null;
      };

      while (true) {
        calculated = planFiltrado.materiasProximoCuatri(requestCount);

        fijasFiltradas = (calculated.materias_fijas || []).filter(item => {
          const id = getMateriaId(item);
          if (id === null) return !finalIgnorarIds.includes(0);
          if (id === 3671 && activeSemester !== 1) return false;
          return !finalIgnorarIds.includes(id);
        });

        opcFiltradas = (calculated.materias_opcionales || []).filter(item => {
          const id = getMateriaId(item);
          if (id === null) return !finalIgnorarIds.includes(0);
          if (id === 3671 && activeSemester !== 1) return false;
          return !finalIgnorarIds.includes(id);
        });

        if (fijasFiltradas.length + opcFiltradas.length >= numSubjects || requestCount > numSubjects + 10) {
          break;
        }
        requestCount++;
      }

      // Get all available subjects list
      const allAvailable = planFiltrado.puedoCursarEnCuatri(1);
      let filteredAllAvailable = allAvailable.filter(item => {
        const id = getMateriaId(item);
        if (id === null) return !finalIgnorarIds.includes(0);
        if (id === 3671 && activeSemester !== 1) return false;
        return !finalIgnorarIds.includes(id);
      });

      // --- CONDITIONAL ENROLLMENT RULES FOR 3671 IN SEMESTER 1 ---
      // If semester === 1, check the 4 prerequisites of 3671 (3656, 3659, 3660, 3667)
      if (activeSemester === 1) {
        const prev3671Approved = PREVIOUS_SUBJECTS_3671.map(id => {
          const st = activeStatuses[id];
          return st === "Aprobada" || st === "Final" || st === "No la voy a cursar";
        });
        const all4PrevApproved = prev3671Approved.every(Boolean);

        // Check if all 4 are either approved OR eligible to take this cuatri (i.e. their prereqs are met)
        const all4PrevReadyForCond = PREVIOUS_SUBJECTS_3671.every(id => {
          const st = activeStatuses[id];
          if (st === "Aprobada" || st === "Final" || st === "No la voy a cursar") return true;
          const prereqs = prereqsMap[id] || [];
          return prereqs.every(pId => {
            const pst = activeStatuses[pId];
            return pst === "Aprobada" || pst === "Final" || pst === "No la voy a cursar";
          });
        });

        // If all 4 are fulfilled (either approved or available to take) and NOT all 4 are approved:
        if (all4PrevReadyForCond && !all4PrevApproved) {
          const conditional3671Str = `[(i)] Proyecto Final de Carrera (3671)`;

          // Replace or insert 3671 into recommended list
          const existing3671IndexFijas = fijasFiltradas.findIndex(s => s.includes("(3671)"));
          if (existing3671IndexFijas !== -1) {
            fijasFiltradas[existing3671IndexFijas] = conditional3671Str;
          } else {
            const existing3671IndexOpc = opcFiltradas.findIndex(s => s.includes("(3671)"));
            if (existing3671IndexOpc !== -1) {
              opcFiltradas[existing3671IndexOpc] = conditional3671Str;
            } else {
              fijasFiltradas.push(conditional3671Str);
            }
          }

          // Ensure it's in allAvailableSubjects as well
          const existingAvailIndex = filteredAllAvailable.findIndex(s => s.includes("(3671)"));
          if (existingAvailIndex !== -1) {
            filteredAllAvailable[existingAvailIndex] = conditional3671Str;
          } else {
            filteredAllAvailable.push(conditional3671Str);
          }
        }
      }

      // Pre-select top numSubjects IDs for next semester advancement convenience
      const preselected: number[] = [];
      const addIfValid = (itemStr: string) => {
        const id = getMateriaId(itemStr);
        if (id && !preselected.includes(id) && preselected.length < numSubjects) {
          preselected.push(id);
        }
      };

      fijasFiltradas.forEach(addIfValid);
      opcFiltradas.forEach(addIfValid);
      filteredAllAvailable.forEach(addIfValid);
      setSelectedOptionalIds(preselected);

      // Set recommended subjects
      setCalculationResults({
        materias_fijas: fijasFiltradas,
        materias_opcionales: opcFiltradas,
        cantidad_a_elegir: Math.max(0, numSubjects - fijasFiltradas.length)
      });

      setAllAvailableSubjects(filteredAllAvailable);
      setIsSimulatingNext(false);
      setHasCalculated(true);
    } catch (error: any) {
      console.error(error);
      alert(`Error al calcular las materias: ${error.message}`);
    }
  };

  // Start simulation mode handler
  const handleStartSimulation = () => {
    if (!hasCalculated || allAvailableSubjects.length === 0) return;

    const targetCount = Math.min(numSubjects || 0, allAvailableSubjects.length);
    if (selectedOptionalIds.length < targetCount) {
      const preselected: number[] = [];
      const addIfValid = (itemStr: string) => {
        const parsed = parseResultItem(itemStr);
        if (parsed.numericId && !preselected.includes(parsed.numericId) && preselected.length < targetCount) {
          preselected.push(parsed.numericId);
        }
      };
      if (calculationResults) {
        calculationResults.materias_fijas.forEach(addIfValid);
        calculationResults.materias_opcionales.forEach(addIfValid);
      }
      allAvailableSubjects.forEach(addIfValid);
      setSelectedOptionalIds(preselected);
    }
    setIsSimulatingNext(true);
  };

  // Cancel simulation mode handler
  const handleCancelSimulation = () => {
    setIsSimulatingNext(false);
  };

  // Confirm and advance semester handler
  const handleNextSemester = () => {
    if (!hasCalculated || allAvailableSubjects.length === 0) return;

    const targetCount = Math.min(numSubjects || 0, allAvailableSubjects.length);

    if (selectedOptionalIds.length < targetCount) {
      showToast(`⚠️ Por favor seleccioná ${targetCount} materia(s) de "Todas las materias que podrías cursar" antes de avanzar al siguiente cuatrimestre.`, 6000);
      return;
    }

    const nextStatuses = { ...subjectStatuses };
    setSimulationUndoStack(prev => [...prev, { subjectStatuses: { ...subjectStatuses }, semester }]);
    selectedOptionalIds.forEach(id => {
      if (id === 3671) {
        if (subjectStatuses[3671] === "Final" || subjectStatuses[3671] === "En curso") {
          nextStatuses[3671] = "Aprobada";
          localStorage.setItem("subject-status-3671", "Aprobada");
        } else {
          nextStatuses[3671] = "En curso";
          localStorage.setItem("subject-status-3671", "En curso");
        }
      } else {
        nextStatuses[id] = "Aprobada";
        localStorage.setItem(`subject-status-${id}`, "Aprobada");
      }
    });

    setSubjectStatuses(nextStatuses);

    const checkedIds: number[] = [];
    Object.entries(nextStatuses).forEach(([sid, sval]) => {
      const parsedId = parseInt(sid, 10);
      if (sval === "Aprobada" || sval === "Final" || sval === "En curso" || sval === "No la voy a cursar") {
        checkedIds.push(parsedId);
      }
    });
    localStorage.setItem("completedSubjects", JSON.stringify(checkedIds));

    // Toggle semester: 1 -> 2, 2 -> 1, 3 -> 1
    const nextSem = semester === 1 ? 2 : 1;
    setSemester(nextSem);
    localStorage.setItem("semester", String(nextSem));

    const countApproved = selectedOptionalIds.length;
    setSelectedOptionalIds([]);
    setIsSimulatingNext(false);

    showToast(`¡Avanzaste al siguiente cuatrimestre! Se aprobaron las ${countApproved} materias seleccionadas y se calculó la nueva recomendación.`, 6000);

    // Recalculate instantly
    handleCalculate(nextStatuses, nextSem);
  };



  // Undo last simulated semester
  const handleUndoSimulation = () => {
    if (simulationUndoStack.length === 0) return;
    const last = simulationUndoStack[simulationUndoStack.length - 1];
    setSimulationUndoStack(prev => prev.slice(0, -1));

    setSubjectStatuses(last.subjectStatuses);
    const checkedIds: number[] = [];
    Object.entries(last.subjectStatuses).forEach(([sid, sval]) => {
      const parsedId = parseInt(sid, 10);
      if (sval === "No cursada") {
        localStorage.removeItem(`subject-status-${parsedId}`);
      } else {
        localStorage.setItem(`subject-status-${parsedId}`, sval);
      }
      if (sval === "Aprobada" || sval === "Final" || sval === "En curso" || sval === "No la voy a cursar") {
        checkedIds.push(parsedId);
      }
    });
    localStorage.setItem("completedSubjects", JSON.stringify(checkedIds));

    setSemester(last.semester);
    localStorage.setItem("semester", String(last.semester));
    setSelectedOptionalIds([]);
    setIsSimulatingNext(false);

    showToast("Se deshizo la simulación del cuatrimestre.");
    handleCalculate(last.subjectStatuses, last.semester);
  };

  // 7. Reset all selections
  const handleReset = () => {
    if (confirm("¿Estás seguro de que querés resetear todas las materias seleccionadas?")) {
      localStorage.clear();

      const resetStatuses: Record<number, SubjectStatus> = {};
      ALL_SUBJECT_IDS.forEach(id => {
        if (id === 3680) {
          localStorage.setItem("subject-status-3680", "No la voy a cursar");
          resetStatuses[3680] = "No la voy a cursar";
        } else {
          resetStatuses[id] = "No cursada";
        }
      });

      setSubjectStatuses(resetStatuses);
      setSubjectGrades({});
      setFailedCount(0);
      setShowPromedio(true);
      setShowDesaprobadosEditor(false);
      setNumSubjects(null);
      setNumSubjectsError(false);
      setSemester(1);
      setIntermediatePriority(false);
      setCalculationResults(null);
      setAllAvailableSubjects([]);
      setSelectedOptionalIds([]);
      setIsSimulatingNext(false);
      setSimulationUndoStack([]);
      setHasCalculated(false);
      setCollapsedYears({});

      showToast("Selección reseteada con éxito.");
    }
  };

  // Filter subjects based on search query
  const filteredGroups = useMemo(() => {
    if (!searchQuery.trim()) return SUBJECT_GROUPS;

    const query = searchQuery.toLowerCase().trim();
    return SUBJECT_GROUPS.map(group => {
      const matchingSubjects = group.subjects.filter(
        s => s.nombre.toLowerCase().includes(query) || String(s.id).includes(query)
      );
      return {
        ...group,
        subjects: matchingSubjects
      };
    }).filter(group => group.subjects.length > 0);
  }, [searchQuery]);

  // Clean parsing helper for rendering result text
  const parseResultItem = (itemStr: string): ParsedResultItem => {
    // format is "[corchete] Nombre (id)" or "[(i)] Nombre (id)"
    const match = itemStr.match(/^\[(\(i\)|i|-?\d+)\]\s*(.+)\s*\((\d+)\)$/);
    if (match) {
      const [_, corcheteStr, nombre, idStr] = match;
      const numId = parseInt(idStr, 10);
      const isCondBracket = corcheteStr === "(i)" || corcheteStr === "i";
      const val = isCondBracket ? 0 : parseInt(corcheteStr, 10);

      let badgeClass = "blue";
      if (isCondBracket) badgeClass = "info";
      else if (val <= 1) badgeClass = "critical";
      else if (val === 2) badgeClass = "orange";
      else if (val === 3) badgeClass = "yellow";
      else if (val === 4) badgeClass = "green-light";
      else if (val === 5) badgeClass = "green-dark";
      else badgeClass = "blue";

      let isConditional = isCondBracket;
      let conditionalMessage = "";

      if (isCondBracket || (numId === 3671 && semester === 1)) {
        isConditional = true;
        conditionalMessage = "Podrías cursarla si te anotás en cursada condicional y este mismo cuatri rendís las correlativas que te faltan. Para más información, contactate con el coordinador de la carrera.";
      } else if ((semester === 2 || semester === 3) && PREVIOUS_SUBJECTS_3671.includes(numId)) {
        isConditional = true;
        conditionalMessage = "Esta materia podrías cursarla el primer cuatri junto al proyecto final si te anotás en cursada condicional. Para más información, contactate con el coordinador de la carrera.";
      }

      return {
        id: idStr,
        numericId: numId,
        nombre: nombre.trim(),
        corchete: val,
        displayCorchete: isCondBracket ? "(i)" : val,
        badgeClass,
        isConditional,
        conditionalMessage
      };
    }

    const idMatch = itemStr.match(/\((\d+)\)/);
    const numId = idMatch ? parseInt(idMatch[1], 10) : undefined;
    return {
      id: numId ? String(numId) : "N/A",
      numericId: numId,
      nombre: itemStr,
      corchete: 0,
      displayCorchete: "0",
      badgeClass: "info"
    };
  };

  // Maps for SubjectGraphMap
  const recommendedMap = useMemo(() => {
    const map: Record<number, ParsedResultItem> = {};
    if (!calculationResults) return map;
    calculationResults.materias_fijas.forEach(item => {
      const parsed = parseResultItem(item);
      if (parsed.numericId) map[parsed.numericId] = parsed;
    });
    calculationResults.materias_opcionales.forEach(item => {
      const parsed = parseResultItem(item);
      if (parsed.numericId) map[parsed.numericId] = parsed;
    });
    return map;
  }, [calculationResults, semester]);

  const availableMap = useMemo(() => {
    const map: Record<number, ParsedResultItem> = {};
    allAvailableSubjects.forEach(item => {
      const parsed = parseResultItem(item);
      if (parsed.numericId) map[parsed.numericId] = parsed;
    });
    return map;
  }, [allAvailableSubjects, semester]);

  const myEnCursoIds = useMemo(() => {
    return ALL_SUBJECT_IDS.filter((id) => subjectStatuses[id] === "En curso");
  }, [subjectStatuses]);

  const incomingFriendRequestsCount = useMemo(() => {
    if (!user) return 0;
    return friendRequests.filter((r) => r.toUid === user.uid).length;
  }, [friendRequests, user]);

  const friendViews: FriendView[] = useMemo(() => {
    if (!user) return [];
    return friendships
      .map((f) => {
        const friendUid = f.users.find((u) => u !== user.uid);
        if (!friendUid) return null;
        const profile = socialProfiles[friendUid];
        if (!profile) return null;
        return {
          uid: friendUid,
          pairId: f.pairId,
          profile,
          snapshot: friendSnapshots[friendUid] ?? null,
        };
      })
      .filter((item): item is FriendView => item !== null);
  }, [user, friendships, socialProfiles, friendSnapshots]);

  const needsUsernameOnboarding = Boolean(user && profileLoaded && !myProfile?.username);

  if (!mounted) {
    return (
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "100vh" }}>
        <p style={{ color: "#94a3b8", fontSize: "1.2rem", fontWeight: "600" }}>Cargando calculadora...</p>
      </div>
    );
  }

  return (
    <div className="app-container">
      {/* Toast notifications */}
      <div className="toast-container">
        {toasts.map(toast => (
          <div key={toast.id} className="toast">
            <div className="toast-msg">{toast.message}</div>
            <button className="toast-close" onClick={() => removeToast(toast.id)}>×</button>
            <div
              className="toast-progress"
              style={{ animation: `shrinkWidth ${toast.duration}ms linear forwards` }}
            />
          </div>
        ))}
      </div>

      {/* Top action toggles */}
      <div className="top-actions">
        <div className="top-actions-left">
          {/* Google Account Sign-In / User Menu */}
          <div className="auth-menu-container" ref={userMenuRef}>
            {user ? (
              <>
                <button
                  type="button"
                  className="user-profile-btn"
                  onClick={() => setShowUserMenu(prev => !prev)}
                  title={user.email || "Cuenta de Google"}
                  aria-label="Menú de cuenta"
                >
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || "Usuario"}
                      className="user-avatar"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <span className="user-avatar-fallback">
                      {(user.displayName || user.email || "U").charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span className="user-name-label">
                    {myProfile?.displayName?.split(" ")[0] || user.displayName?.split(" ")[0] || "Mi cuenta"}
                  </span>
                  <span
                    className={`sync-dot sync-${syncStatus}`}
                    title={
                      syncStatus === "syncing"
                        ? "Guardando en la nube..."
                        : syncStatus === "synced"
                          ? "Guardado en la nube"
                          : syncStatus === "error"
                            ? "Error de sincronización"
                            : "Conectado"
                    }
                  />
                </button>

                {showUserMenu && (
                  <div className="user-dropdown glass-card">
                    <div className="user-dropdown-header">
                      <div className="user-dropdown-name">
                        {myProfile?.displayName || user.displayName || "Usuario de Google"}
                      </div>
                      {myProfile?.username && (
                        <div className="user-dropdown-username">@{myProfile.username}</div>
                      )}
                      <div className="user-dropdown-email">{user.email}</div>
                      <div className={`user-sync-badge sync-${syncStatus}`}>
                        {syncStatus === "syncing" && "⏳ Guardando en la nube..."}
                        {syncStatus === "synced" && "☁️ Guardado automáticamente"}
                        {syncStatus === "error" && "⚠️ Error al sincronizar"}
                        {syncStatus === "idle" && "☁️ Cuenta conectada"}
                      </div>
                    </div>
                    <div className="user-dropdown-actions">
                      <button
                        type="button"
                        className="user-dropdown-btn"
                        onClick={() => {
                          setShowUserMenu(false);
                          setShowProfileModal(true);
                        }}
                      >
                        ⚙️ Perfil y privacidad
                      </button>
                      <button
                        type="button"
                        className="user-dropdown-btn"
                        onClick={handleManualSyncNow}
                      >
                        🔄 Sincronizar datos
                      </button>
                      <button
                        type="button"
                        className="user-dropdown-btn danger"
                        onClick={handleGoogleSignOut}
                      >
                        Cerrar sesión
                      </button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <button
                type="button"
                className="google-signin-btn"
                onClick={handleGoogleSignIn}
                disabled={authLoading}
                title="Iniciar sesión con Google para guardar tu progreso en la nube"
              >
                <svg className="google-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>{authLoading ? "Cargando..." : "Iniciar sesión"}</span>
              </button>
            )}
          </div>

          {/* Friends Drawer Toggle */}
          <button
            type="button"
            className={`friends-top-btn ${walkthroughStep === 2 ? "walkthrough-highlight" : ""}`}
            onClick={() => setShowFriendsDrawer(true)}
            title="Amigos y materias en curso"
            aria-label="Abrir panel de amigos"
          >
            <span className="friends-top-icon" aria-hidden="true">👥</span>
            <span className="friends-top-label">Amigos</span>
            {incomingFriendRequestsCount > 0 && (
              <span className="friends-badge" title={`${incomingFriendRequestsCount} solicitudes pendientes`}>
                {incomingFriendRequestsCount}
              </span>
            )}
          </button>
        </div>

        {/* Accessibility Daltonismo Dropdown */}
        <div className="accessibility-menu-container" ref={accessibilityMenuRef}>
          <button
            type="button"
            className={`toggle-mode-btn ${colorBlindMode !== "none" ? "active-accessibility" : ""}`}
            onClick={() => setShowAccessibilityMenu(prev => !prev)}
            title="Opciones de accesibilidad"
            aria-label="Opciones de accesibilidad y daltonismo"
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="10" />
              <circle cx="12" cy="6.5" r="1.5" />
              <path d="M12 8v5.5" />
              <path d="M7.5 10.5h9" />
              <path d="m9.5 18 2.5-4.5 2.5 4.5" />
            </svg>
          </button>

          {showAccessibilityMenu && (
            <div className="accessibility-dropdown glass-card">
              <div className="accessibility-dropdown-title">
                Accesibilidad
              </div>
              <div className="accessibility-options">
                <button
                  type="button"
                  className={`accessibility-option-btn ${colorBlindMode === "none" ? "active" : ""}`}
                  onClick={() => handleColorBlindModeChange("none")}
                >
                  <span className="option-badge standard">🎨</span>
                  <div className="option-text">
                    <strong>Estándar</strong>
                    <span>Colores habituales</span>
                  </div>
                </button>

                <button
                  type="button"
                  className={`accessibility-option-btn ${colorBlindMode === "protanopia" ? "active" : ""}`}
                  onClick={() => handleColorBlindModeChange("protanopia")}
                >
                  <span className="option-badge protanopia">🔵</span>
                  <div className="option-text">
                    <strong>Protanopía</strong>
                    <span>Déficit de tonos rojos</span>
                  </div>
                </button>

                <button
                  type="button"
                  className={`accessibility-option-btn ${colorBlindMode === "deuteranopia" ? "active" : ""}`}
                  onClick={() => handleColorBlindModeChange("deuteranopia")}
                >
                  <span className="option-badge deuteranopia">🟡</span>
                  <div className="option-text">
                    <strong>Deuteranopía</strong>
                    <span>Déficit de tonos verdes</span>
                  </div>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Themes Dropdown (Page Theme & Materia Palette) */}
        <div className="accessibility-menu-container" ref={themeMenuRef}>
          <button
            type="button"
            className={`toggle-mode-btn ${walkthroughStep === 3 ? "walkthrough-highlight" : ""}`}
            onClick={() => setShowThemeMenu(prev => !prev)}
            title="Temas y paletas de colores"
            aria-label="Temas de página y paleta de materias"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="13.5" cy="6.5" r=".5" fill="currentColor" />
              <circle cx="17.5" cy="10.5" r=".5" fill="currentColor" />
              <circle cx="8.5" cy="7.5" r=".5" fill="currentColor" />
              <circle cx="6.5" cy="12.5" r=".5" fill="currentColor" />
              <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" />
            </svg>
          </button>

          {showThemeMenu && (
            <div className="accessibility-dropdown theme-dropdown glass-card">
              <div className="accessibility-dropdown-title">
                Tema de página
              </div>
              <div className="theme-grid">
                {[
                  { id: "dark" as PageTheme, label: "Oscuro", swatch: "linear-gradient(135deg, #0d1527, #2563eb)" },
                  { id: "light" as PageTheme, label: "Claro", swatch: "linear-gradient(135deg, #f8fafc, #94a3b8)" },
                  { id: "pink" as PageTheme, label: "Cerezo", swatch: "linear-gradient(135deg, #fdf2f8, #ec4899)" },
                  { id: "black-red" as PageTheme, label: "Timba", swatch: "linear-gradient(135deg, #0b090a, #e11d48)" },
                  { id: "green" as PageTheme, label: "Matrix", swatch: "linear-gradient(135deg, #06130e, #10b981)" },
                  { id: "lavender" as PageTheme, label: "Lavanda", swatch: "linear-gradient(135deg, #131122, #a78bfa)" },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`theme-chip-btn ${colorMode === t.id ? "active" : ""}`}
                    onClick={() => handlePageThemeChange(t.id)}
                  >
                    <span className="theme-swatch" style={{ background: t.swatch }} />
                    <span>{t.label}</span>
                  </button>
                ))}
              </div>

              <div className="accessibility-dropdown-title" style={{ marginTop: "12px" }}>
                Paleta de materias
              </div>
              <div className="theme-grid">
                {[
                  { id: "default" as MateriaPalette, label: "Estándar", swatch: "linear-gradient(135deg, #10b981, #f59e0b)" },
                  { id: "pink" as MateriaPalette, label: "Rosa", swatch: "linear-gradient(135deg, #f472b6, #fb7185)" },
                  { id: "black-red" as MateriaPalette, label: "Roja", swatch: "linear-gradient(135deg, #ef4444, #991b1b)" },
                  { id: "green" as MateriaPalette, label: "Verde", swatch: "linear-gradient(135deg, #34d399, #059669)" },
                  { id: "lavender" as MateriaPalette, label: "Violeta", swatch: "linear-gradient(135deg, #c084fc, #818cf8)" },
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`theme-chip-btn ${materiaPalette === p.id ? "active" : ""}`}
                    onClick={() => handleMateriaPaletteChange(p.id)}
                  >
                    <span className="theme-swatch" style={{ background: p.swatch }} />
                    <span>{p.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <button
          className="toggle-mode-btn"
          onClick={handleToggleColorMode}
          title={colorMode !== "light" && colorMode !== "pink" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
          aria-label={colorMode !== "light" && colorMode !== "pink" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
        >
          {colorMode !== "light" && colorMode !== "pink" ? (
            /* Sun icon when in dark mode (clicking will switch to light) */
            <svg
              className="toggle-icon sun-icon"
              xmlns="http://www.w3.org/2000/svg"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2" />
              <path d="M12 20v2" />
              <path d="m4.93 4.93 1.41 1.41" />
              <path d="m17.66 17.66 1.41 1.41" />
              <path d="M2 12h2" />
              <path d="M20 12h2" />
              <path d="m6.34 17.66-1.41 1.41" />
              <path d="m19.07 4.93-1.41 1.41" />
            </svg>
          ) : (
            /* Moon icon when in light mode (clicking will switch to dark) */
            <svg
              className="toggle-icon moon-icon"
              xmlns="http://www.w3.org/2000/svg"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
            </svg>
          )}
        </button>
      </div>

      {/* Header section */}
      <header className="header-section">
        <h1 className="main-title">Calculá las mejores materias a las que anotarte</h1>
        <h2 className="subtitle">Elegí las materias que aprobaste hasta ahora y obtené una recomendación óptima para recibirte en el menor tiempo posible.</h2>

        {/* Section Navigation Tabs: Calculadora & Mapa */}
        <div className="main-tab-nav">
          <button
            type="button"
            className={`tab-nav-btn ${activeTab === "calculadora" ? "active" : ""}`}
            onClick={() => setActiveTab("calculadora")}
          >
            <svg className="tab-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
            </svg>
            Calculadora
          </button>
          <button
            type="button"
            className={`tab-nav-btn ${activeTab === "mapa" ? "active" : ""} ${walkthroughStep === 1 ? "walkthrough-highlight" : ""}`}
            onClick={() => setActiveTab("mapa")}
          >
            <svg className="tab-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
            </svg>
            Mapa de Correlatividades
          </button>
          <button
            type="button"
            className={`tab-nav-btn ${activeTab === "horarios" ? "active" : ""} ${walkthroughStep === 0 ? "walkthrough-highlight" : ""}`}
            onClick={() => setActiveTab("horarios")}
          >
            <svg className="tab-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            Horarios
          </button>
        </div>
      </header>

      {walkthroughStep !== null && (
        <div className="summer-walkthrough-toast" role="status" aria-live="polite">
          <p className="summer-walkthrough-text">
            {walkthroughStep === 0 &&
              "¡Ya está publicada la oferta de materias de verano! En la sección Horarios podés ver en qué horarios te podés anotar."}
            {walkthroughStep === 1 &&
              "También podés ver tu progreso en el Mapa de Correlatividades"}
            {walkthroughStep === 2 &&
              "También podés agregar amigos, ver sus materias y saber qué materias podrían cursar juntos :D"}
            {walkthroughStep === 3 &&
              "Y desde el botón de Temas podés personalizar el color de la página y de las materias."}
          </p>
          <button
            type="button"
            className="summer-walkthrough-btn"
            onClick={() => {
              if (walkthroughStep < 3) {
                setWalkthroughStep(walkthroughStep + 1);
              } else {
                setWalkthroughStep(null);
                try {
                  localStorage.setItem("elegir-materias:summer-walkthrough-seen", "1");
                } catch {
                  // ignore storage errors
                }
              }
            }}
          >
            {walkthroughStep < 3 ? "Siguiente" : "Finalizar"}
          </button>
        </div>
      )}

      {/* Stats Dashboard */}
      <section className={`stats-dashboard glass-card ${activeTab === "horarios" ? "hide-mobile-horarios" : ""}`}>
        <div className="stat-item">
          <div className="stat-value completed">{stats.approved} / {stats.total}</div>
          <div className="stat-label">Materias Completadas</div>
          <div className="progress-container">
            <div className="progress-fill-bar" style={{ width: `${stats.percent}%` }} />
          </div>
        </div>
        <div className="stat-item">
          <div className="stat-value">{stats.percent}%</div>
          <div className="stat-label">Porcentaje de Carrera</div>
        </div>
        <div className="stat-item">
          <div className="stat-value">{stats.estimatedSemesters}</div>
          <div className="stat-label">
            Cuatris Mínimos Hasta Recibirte
            <button
              className="help-trigger"
              data-tooltip="El camino más largo de correlativas que te faltan cursar. No es un número realista salvo que hagas muchas materias por cuatri."
            >
              ⓘ
            </button>
          </div>
        </div>

        {showPromedio ? (
          <div className="stat-item stat-item-promedio">
            <button
              type="button"
              className="kpi-visibility-btn"
              onClick={() => handleToggleShowPromedio(false)}
              title="Ocultar tarjeta de promedio"
              aria-label="Ocultar tarjeta de promedio"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                <line x1="1" y1="1" x2="23" y2="23" />
              </svg>
            </button>
            <div className="stat-value">
              {aplazosAcknowledged ? (
                stats.promedio ?? "—"
              ) : (
                <div
                  className="aplazos-badge-wrapper"
                  onMouseEnter={() => setShowAplazosNotice(true)}
                  onMouseLeave={() => setShowAplazosNotice(false)}
                >
                  <button
                    type="button"
                    className="aplazos-important-badge"
                    onClick={() => setShowAplazosNotice((prev) => !prev)}
                    aria-label="Aviso importante sobre promedio y aplazos"
                  >
                    !
                  </button>
                  {showAplazosNotice && (
                    <div className="aplazos-notice-popover" role="dialog" aria-label="Aviso sobre aplazos">
                      <p>
                        Por cada final o materia en la que tu nota sea 2, la facultad te baja un poco el promedio en el analítico. Con el botón de &quot;Sumar aplazos&quot; podés registrarlos para tener una mejor noción de tu promedio.
                      </p>
                      <button
                        type="button"
                        className="aplazos-entendido-btn"
                        onClick={() => {
                          setAplazosAcknowledged(true);
                          setShowAplazosNotice(false);
                          setShowDesaprobadosEditor(true);
                          try {
                            localStorage.setItem("elegir-materias:aplazos-acknowledged", "1");
                          } catch {
                            // ignore storage errors
                          }
                          if (user && db) {
                            setDoc(
                              doc(db, "users", user.uid),
                              { aplazos: failedCount, aplazosAcknowledged: true },
                              { merge: true }
                            ).catch(() => { });
                          }
                        }}
                      >
                        Entendido
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
            <div className="stat-label">
              Promedio
              <button
                type="button"
                className="help-trigger"
                data-tooltip="Calculado con las notas finales cargadas en materias aprobadas."
              >
                ⓘ
              </button>
            </div>
            <button
              type="button"
              className={`desaprobados-toggle-chip ${failedCount > 0 ? "has-value" : ""}`}
              onClick={() => setShowDesaprobadosEditor(prev => !prev)}
            >
              {failedCount > 0 ? `Aplazos: ${failedCount}` : "Sumar aplazos"}
            </button>
            {showDesaprobadosEditor && (
              <div className="desaprobados-editor">
                <div className="desaprobados-editor-header">
                  <span>Aplazos</span>
                  <button
                    type="button"
                    className="help-trigger"
                    data-tooltip="Por cada final o materia en la que tu nota sea 2, la facultad te baja un poco el promedio en el analítico."
                  >
                    ⓘ
                  </button>
                  <button
                    type="button"
                    className="desaprobados-close-btn"
                    onClick={() => setShowDesaprobadosEditor(false)}
                    aria-label="Cerrar editor de desaprobados"
                  >
                    ✕
                  </button>
                </div>
                <div className="desaprobados-stepper">
                  <button
                    type="button"
                    className="stepper-btn"
                    onClick={() => handleFailedCountChange(failedCount - 1)}
                    disabled={failedCount <= 0}
                    aria-label="Restar desaprobado"
                  >
                    −
                  </button>
                  <input
                    type="number"
                    min={0}
                    max={200}
                    className="desaprobados-input"
                    value={failedCount}
                    onChange={(e) => handleFailedCountChange(parseInt(e.target.value, 10) || 0)}
                    aria-label="Cantidad de materias o finales desaprobados"
                  />
                  <button
                    type="button"
                    className="stepper-btn"
                    onClick={() => handleFailedCountChange(failedCount + 1)}
                    aria-label="Sumar desaprobado"
                  >
                    +
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </section>
      {!showPromedio && (
        <div className="kpi-show-promedio-wrap">
          <button
            type="button"
            className="kpi-show-promedio-btn"
            onClick={() => handleToggleShowPromedio(true)}
            title="Mostrar tarjeta de promedio"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
            Mostrar promedio
          </button>
        </div>
      )}

      {/* View Switcher: Calculadora vs Mapa vs Horarios */}
      {activeTab === "mapa" ? (
        <SubjectGraphMap
          subjectStatuses={subjectStatuses}
          subjectGrades={subjectGrades}
          onStatusChange={handleSubjectStatusChange}
          onGradeChange={handleSubjectGradeChange}
          onBatchStatusChange={handleBatchSubjectStatusChange}
          recommendedMap={recommendedMap}
          availableMap={availableMap}
          semester={semester}
          onNavigateToCalculator={() => setActiveTab("calculadora")}
        />
      ) : activeTab === "horarios" ? (
        <HorariosSection
          allSubjects={SUBJECT_GROUPS.flatMap((g) => g.subjects)}
          prerequisitesMap={prereqsMap}
          subjectStatuses={subjectStatuses}
          recommendedMap={recommendedMap}
          availableMap={availableMap}
          hasCalculated={hasCalculated}
          semester={semester}
        />
      ) : (
        <>
          {/* Search and filtering */}
          <div className="search-container">
            <svg className="search-icon-svg" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              className="search-input"
              placeholder="Buscar materia por nombre o código..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          {/* Main Grid */}
          <main className="dashboard-grid">

            {/* Quick Selection Card */}
            <div className="glass-card quick-select-card">
              <div className="quick-select-title" style={{ marginBottom: "14px" }}>
                Aprobar las materias de:
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                {SUBJECT_GROUPS.map(group => {
                  const isAllChecked = isGroupAllApproved(group.key);
                  const shortName = group.name === "Primer Año" ? "Todo 1°" :
                    group.name === "Segundo Año" ? "Todo 2°" :
                      group.name === "Tercer Año" ? "Todo 3°" :
                        group.name === "Cuarto Año" ? "Todo 4°" :
                          group.name === "Quinto Año" ? "Todo 5°" : "Transversales";
                  return (
                    <label
                      key={`quick-right-${group.key}`}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        margin: 0,
                        cursor: "pointer",
                        fontSize: "0.85rem",
                        background: isAllChecked ? "rgba(var(--accent-rgb), 0.14)" : "rgba(255, 255, 255, 0.02)",
                        border: isAllChecked ? "1px solid var(--btn-primary-bg)" : "1px solid var(--border-color)",
                        padding: "8px 12px",
                        borderRadius: "var(--radius-sm)",
                        color: isAllChecked ? "var(--text-primary)" : "var(--text-secondary)",
                        userSelect: "none",
                        transition: "var(--transition-smooth)"
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={isAllChecked}
                        onChange={(e) => handleQuickSelectChange(group.key, e.target.checked)}
                        style={{ cursor: "pointer" }}
                      />
                      {shortName}
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Left Column: Subjects checklist */}
            <section className="glass-card checklist-section">
              <div className="subject-checklist-container">
                {filteredGroups.map(group => {
                  const count = getGroupCompletedCount(group.key);
                  const isAllChecked = isGroupAllApproved(group.key);
                  const isCollapsed = Boolean(collapsedYears[group.key]);

                  return (
                    <div key={group.key} className={`year-section ${isCollapsed ? "is-collapsed" : ""}`}>
                      <div
                        className="year-title"
                        onClick={() => handleToggleYearCollapse(group.key)}
                        style={{ cursor: "pointer", userSelect: "none" }}
                        title={isCollapsed ? "Desplegar materias de este año" : "Colapsar materias de este año"}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <span
                            className={`year-chevron ${isCollapsed ? "collapsed" : ""}`}
                            aria-hidden="true"
                          >
                            ▼
                          </span>
                          <span>{group.name}</span>
                        </div>
                        <span
                          style={{ fontSize: "0.85rem", fontWeight: "normal", color: "var(--text-muted)", display: "flex", alignItems: "center", gap: "10px" }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span>({count.passed} / {count.total})</span>
                          <label
                            style={{ display: "inline-flex", alignItems: "center", gap: "4px", margin: 0, cursor: "pointer", fontSize: "0.8rem", color: "var(--text-secondary)" }}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              checked={isAllChecked}
                              onChange={(e) => handleQuickSelectChange(group.key, e.target.checked)}
                              style={{ cursor: "pointer" }}
                            />
                            Aprobar Todo
                          </label>
                        </span>
                      </div>

                      {!isCollapsed && (
                        <div className="subject-rows-container">
                          {group.subjects.map(subject => {
                            const status = subjectStatuses[subject.id] || "No cursada";

                            const stateClass = status === "Final (ignorar)" ? "Final-ignorar" :
                              status === "No la voy a cursar" ? "No-la-voy-a-cursar" :
                                status === "En curso" ? "En-curso" : status;
                            const isFinalGroup = status === "Final" || status === "Final (ignorar)";
                            const isNoCursadaGroup = status === "No cursada" || status === "En curso";

                            return (
                              <div key={subject.id} className={`subject-row state-${stateClass}`}>
                                <div className="subject-info">
                                  ({subject.id}) {subject.nombre}
                                </div>

                                <div className="subject-actions">
                                  {subject.id === 3680 ? (
                                    <>
                                      <button
                                        type="button"
                                        className={`status-toggle-btn btn-no-cursar ${status === "No la voy a cursar" ? "active-btn" : ""}`}
                                        onClick={() => handleSubjectStatusChange(subject.id, "No la voy a cursar")}
                                      >
                                        Ignorar
                                      </button>
                                      <button
                                        type="button"
                                        className={`status-toggle-btn btn-aprobada ${status === "Aprobada" ? "active-btn" : ""}`}
                                        onClick={() => handleSubjectStatusChange(subject.id, "Aprobada")}
                                      >
                                        Aprobada
                                      </button>
                                      <button
                                        type="button"
                                        className={`status-toggle-btn btn-no-cursada ${isNoCursadaGroup ? "active-btn" : ""}`}
                                        onClick={() => handleSubjectStatusChange(subject.id, "No cursada")}
                                      >
                                        No cursada
                                      </button>
                                      {(status === "Aprobada" || isNoCursadaGroup) && (
                                        <>
                                          <span className="subject-actions-separator" aria-hidden="true" />
                                          <span className={`subject-actions-right ${recentlyChangedId === subject.id ? "contextual-highlight" : ""}`}>
                                            {status === "Aprobada" ? (
                                              <GradeInput
                                                value={subjectGrades[subject.id]}
                                                onChange={(g) => handleSubjectGradeChange(subject.id, g)}
                                                ariaLabel={`Nota final de ${subject.nombre}`}
                                                autoFocus={recentlyChangedId === subject.id}
                                              />
                                            ) : (
                                              <button
                                                type="button"
                                                className={`status-toggle-btn btn-en-curso ${status === "En curso" ? "active-btn" : ""}`}
                                                onClick={() => handleSubjectStatusChange(subject.id, status === "En curso" ? "No cursada" : "En curso")}
                                              >
                                                En curso
                                              </button>
                                            )}
                                          </span>
                                        </>
                                      )}
                                    </>
                                  ) : subject.id === 3671 ? (
                                    <>
                                      <button
                                        type="button"
                                        className={`status-toggle-btn btn-aprobada ${status === "Aprobada" ? "active-btn" : ""}`}
                                        onClick={() => handleSubjectStatusChange(subject.id, "Aprobada")}
                                      >
                                        Aprobada
                                      </button>
                                      <button
                                        type="button"
                                        className={`status-toggle-btn btn-no-cursada ${isNoCursadaGroup ? "active-btn" : ""}`}
                                        onClick={() => handleSubjectStatusChange(subject.id, "No cursada")}
                                      >
                                        No cursada
                                      </button>
                                      <span className="subject-actions-separator" aria-hidden="true" />
                                      <span className={`subject-actions-right ${recentlyChangedId === subject.id ? "contextual-highlight" : ""}`}>
                                        {status === "Aprobada" ? (
                                          <GradeInput
                                            value={subjectGrades[subject.id]}
                                            onChange={(g) => handleSubjectGradeChange(subject.id, g)}
                                            ariaLabel={`Nota final de ${subject.nombre}`}
                                            autoFocus={recentlyChangedId === subject.id}
                                          />
                                        ) : (
                                          <button
                                            type="button"
                                            className={`status-toggle-btn btn-en-curso ${status === "En curso" ? "active-btn" : ""}`}
                                            onClick={() => handleSubjectStatusChange(subject.id, status === "En curso" ? "No cursada" : "En curso")}
                                          >
                                            En curso
                                          </button>
                                        )}
                                      </span>
                                    </>
                                  ) : (
                                    <>
                                      <button
                                        type="button"
                                        className={`status-toggle-btn btn-aprobada ${status === "Aprobada" ? "active-btn" : ""}`}
                                        onClick={() => handleSubjectStatusChange(subject.id, "Aprobada")}
                                      >
                                        Aprobada
                                      </button>
                                      <button
                                        type="button"
                                        className={`status-toggle-btn btn-final ${isFinalGroup ? "active-btn" : ""}`}
                                        onClick={() => handleSubjectStatusChange(subject.id, "Final")}
                                        title="Te va a recomendar las correlativas. No las vas a poder promocionar salvo que metas el final"
                                      >
                                        Final
                                      </button>
                                      <button
                                        type="button"
                                        className={`status-toggle-btn btn-no-cursada ${isNoCursadaGroup ? "active-btn" : ""}`}
                                        onClick={() => handleSubjectStatusChange(subject.id, "No cursada")}
                                      >
                                        No cursada
                                      </button>
                                      <span className="subject-actions-separator" aria-hidden="true" />
                                      <span className={`subject-actions-right ${recentlyChangedId === subject.id ? "contextual-highlight" : ""}`}>
                                        {status === "Aprobada" && (
                                          <GradeInput
                                            value={subjectGrades[subject.id]}
                                            onChange={(g) => handleSubjectGradeChange(subject.id, g)}
                                            ariaLabel={`Nota final de ${subject.nombre}`}
                                            autoFocus={recentlyChangedId === subject.id}
                                          />
                                        )}
                                        {isFinalGroup && (
                                          <button
                                            type="button"
                                            className={`status-toggle-btn btn-final-ignorar ${status === "Final (ignorar)" ? "active-btn" : ""}`}
                                            onClick={() => handleSubjectStatusChange(subject.id, status === "Final (ignorar)" ? "Final" : "Final (ignorar)")}
                                            title="No te va a recomendar las correlativas"
                                          >
                                            Ignorar
                                          </button>
                                        )}
                                        {isNoCursadaGroup && (
                                          <button
                                            type="button"
                                            className={`status-toggle-btn btn-en-curso ${status === "En curso" ? "active-btn" : ""}`}
                                            onClick={() => handleSubjectStatusChange(subject.id, status === "En curso" ? "No cursada" : "En curso")}
                                          >
                                            En curso
                                          </button>
                                        )}
                                      </span>
                                    </>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}

                {filteredGroups.length === 0 && (
                  <p style={{ textAlign: "center", color: "var(--text-muted)", padding: "16px" }}>
                    No se encontraron materias que coincidan con la búsqueda.
                  </p>
                )}
              </div>
            </section>

            {/* Right Column: Settings & Calculator controls */}
            <section className="settings-panel">

              {/* Configuration Card */}
              <div className="glass-card">
                <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>

                  {/* Size config */}
                  <div className="setting-row">
                    <div className="setting-label">
                      ¿A cuántas materias te querés anotar?
                    </div>
                    <div className="pill-grid">
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(val => (
                        <button
                          key={val}
                          type="button"
                          className={`pill-btn ${numSubjects === val ? "active" : ""}`}
                          onClick={() => handleNumSubjectsChange(val)}
                        >
                          {val}
                        </button>
                      ))}
                      {numSubjects !== null && numSubjects >= 7 && (
                        <div className="lucky-warning">
                          <span>😱 ¡Mucha suerte!</span>
                        </div>
                      )}
                    </div>
                    {numSubjectsError && (
                      <div className="num-subjects-error">
                        <span>⚠️ Seleccioná una cantidad de materias para continuar</span>
                      </div>
                    )}
                  </div>

                  {/* Semester config */}
                  <div className="setting-row">
                    <div className="setting-label">
                      ¿Para qué cuatrimestre te vas a anotar?
                    </div>
                    <div className="pill-grid">
                      {[
                        { label: "Primero", val: 1 },
                        { label: "Segundo", val: 2 },
                        { label: "Verano", val: 3 }
                      ].map(opt => (
                        <button
                          key={opt.val}
                          type="button"
                          className={`pill-btn ${semester === opt.val ? "active" : ""}`}
                          onClick={() => handleSemesterChange(opt.val)}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Title priority config */}
                  <div className="setting-row">
                    <div className="setting-label">
                      ¿Querés priorizar el título intermedio?
                      <button
                        className="help-trigger"
                        data-tooltip="Activar esto va a hacer que, por ejemplo, te recomiende cursar RSU (materia de segundo sin correlativas posteriores) antes que cualquier materia de cuarto o quinto. No es lo más óptimo para el tiempo de recibirse pero sí para el intermedio."
                      >
                        ⓘ
                      </button>
                    </div>
                    <div className="pill-grid">
                      {[
                        { label: "No", val: false },
                        { label: "Sí", val: true }
                      ].map(opt => (
                        <button
                          key={String(opt.val)}
                          type="button"
                          className={`pill-btn ${intermediatePriority === opt.val ? "active" : ""}`}
                          onClick={() => handlePriorityChange(opt.val)}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Reset/Calc CTA Row */}
                  <div className="action-buttons-row">
                    <button
                      type="button"
                      className="main-btn btn-save-state"
                      onClick={() => setSaveStatesModalMode("save")}
                    >
                      💾 Guardar estado
                    </button>

                    <button
                      type="button"
                      className="main-btn btn-load-state"
                      onClick={() => setSaveStatesModalMode("load")}
                    >
                      📂 Cargar estado
                    </button>

                    <button
                      type="button"
                      className="main-btn btn-calculate"
                      onClick={() => handleCalculate()}
                    >
                      Calcular recomendación
                    </button>

                    <button
                      type="button"
                      className="main-btn btn-reset"
                      onClick={handleReset}
                    >
                      Resetear
                    </button>
                  </div>

                </div>
              </div>

              {/* Results Display Panel */}
              {hasCalculated && (
                <div className="glass-card">
                  <div className="results-container">

                    {/* 1. Recommended subjects next semester */}
                    {!isSimulatingNext && (
                      <div>
                        <div className="result-card-heading">
                          <span>Materias recomendadas para cursar:</span>
                          <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                            <button
                              type="button"
                              className="btn-next-semester"
                              onClick={() => {
                                setActiveTab("mapa");
                                window.scrollTo({ top: 0, behavior: "smooth" });
                              }}
                              title="Ver las materias recomendadas en el mapa interactivo"
                            >
                              🗺️ Ver en mapa
                            </button>
                            <div style={{ display: "flex", flexDirection: "column", gap: "6px", alignItems: "stretch" }}>
                              <button
                                type="button"
                                className="btn-next-semester"
                                onClick={handleStartSimulation}
                                title="Simular el siguiente cuatrimestre seleccionando qué materias vas a aprobar"
                              >
                                ⏩ Simular siguiente cuatri
                              </button>
                              {simulationUndoStack.length > 0 && (
                                <button
                                  type="button"
                                  className="btn-next-semester btn-undo-simulation"
                                  onClick={handleUndoSimulation}
                                  title="Deshacer el último cuatrimestre simulado"
                                >
                                  ↩️ Deshacer simulación
                                </button>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={handleExportToClipboard}
                              className="btn-copy-results"
                            >
                              📋 Copiar
                            </button>
                            <button
                              className="help-trigger"
                              data-tooltip="El sistema calcula el camino de correlativas más largo hasta recibirte y en base a eso te ordena las materias según la longitud de su camino, de mayor a menor. El número a la izquierda significa cuántos cuatris tenés para aprobarla (sin contar verano), antes de atrasarte en tu tiempo mínimo hasta recibirse."
                            >
                              ⓘ
                            </button>
                          </div>
                        </div>

                        {calculationResults && (calculationResults.materias_fijas.length > 0 || calculationResults.materias_opcionales.length > 0) ? (
                          <div className="result-list">
                            {calculationResults.materias_fijas.map((item, idx) => {
                              const parsed = parseResultItem(item);
                              return (
                                <div
                                  key={`fija-${idx}`}
                                  className="result-item"
                                >
                                  <span className={`result-badge ${parsed.badgeClass}`}>
                                    {parsed.displayCorchete}
                                  </span>
                                  <span className="result-text">
                                    {parsed.nombre}
                                  </span>
                                  {parsed.isConditional && (
                                    <span
                                      className="conditional-info-trigger"
                                      data-tooltip={parsed.conditionalMessage}
                                      title={parsed.conditionalMessage}
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      (i)
                                    </span>
                                  )}
                                  <span className="result-code" style={{ marginLeft: "auto", color: "var(--text-muted)", fontSize: "0.875rem" }}>
                                    ({parsed.id})
                                  </span>
                                </div>
                              );
                            })}

                            {calculationResults.materias_opcionales.length > 0 && calculationResults.cantidad_a_elegir > 0 && (
                              <div style={{ marginTop: "12px", marginBottom: "4px" }}>
                                <p style={{ fontSize: "0.875rem", fontWeight: "600", color: "var(--text-secondary)" }}>
                                  Más {calculationResults.cantidad_a_elegir} de las siguientes materias, según tu preferencia:
                                </p>
                              </div>
                            )}

                            {calculationResults.materias_opcionales.map((item, idx) => {
                              const parsed = parseResultItem(item);
                              return (
                                <div
                                  key={`opc-${idx}`}
                                  className="result-item"
                                  style={{ borderStyle: "dashed" }}
                                >
                                  <span className={`result-badge ${parsed.badgeClass}`}>
                                    {parsed.displayCorchete}
                                  </span>
                                  <span className="result-text">
                                    {parsed.nombre}
                                  </span>
                                  {parsed.isConditional && (
                                    <span
                                      className="conditional-info-trigger"
                                      data-tooltip={parsed.conditionalMessage}
                                      title={parsed.conditionalMessage}
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      (i)
                                    </span>
                                  )}
                                  <span className="result-code" style={{ marginLeft: "auto", color: "var(--text-muted)", fontSize: "0.875rem" }}>
                                    ({parsed.id})
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="empty-results">No tenés ninguna materia disponible para cursar actualmente.</div>
                        )}
                      </div>
                    )}

                    {/* 2. All unlocked subjects (puedo cursar) */}
                    <div style={{ borderTop: !isSimulatingNext ? "1px solid var(--border-color)" : "none", paddingTop: !isSimulatingNext ? "32px" : "0", marginTop: !isSimulatingNext ? "32px" : "0" }}>
                      <div className="result-card-heading" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
                        <div>
                          <span>Todas las materias que podrías cursar:</span>
                          <p style={{ fontSize: "0.825rem", color: "var(--text-muted)", margin: "4px 0 0 0" }}>
                            Mientras más bajo el número, más urgente es cursarla.
                          </p>
                        </div>
                        {isSimulatingNext && (
                          <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                            <button
                              type="button"
                              className="btn-next-semester"
                              onClick={handleNextSemester}
                              title="Avanzar al siguiente cuatrimestre aprobando las materias seleccionadas"
                            >
                              ✓ Confirmar y avanzar cuatrimestre
                            </button>
                            <button
                              type="button"
                              className="btn-copy-results"
                              onClick={handleCancelSimulation}
                            >
                              Cancelar
                            </button>
                          </div>
                        )}
                      </div>

                      {isSimulatingNext && (
                        <div className="optional-selection-banner" style={{ margin: "16px 0" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                            <p style={{ fontSize: "0.875rem", fontWeight: "600", color: "var(--text-primary)", margin: 0 }}>
                              💡 Seleccioná las {numSubjects ?? 0} materias que querés aprobar para avanzar al siguiente cuatri (hacé click sobre cualquier materia):
                            </p>
                            <span className="optional-counter-badge" style={{ color: selectedOptionalIds.length === Math.min(numSubjects ?? 0, allAvailableSubjects.length) ? "var(--status-aprobada-text)" : "var(--status-final-text)" }}>
                              Seleccionadas: {selectedOptionalIds.length} / {Math.min(numSubjects ?? 0, allAvailableSubjects.length)}
                            </span>
                          </div>
                        </div>
                      )}

                      {allAvailableSubjects.length > 0 ? (
                        <div className="result-list">
                          {allAvailableSubjects.map((item, idx) => {
                            const parsed = parseResultItem(item);
                            const isSelected = isSimulatingNext && parsed.numericId ? selectedOptionalIds.includes(parsed.numericId) : false;
                            return (
                              <div
                                key={`avail-${idx}`}
                                className={`result-item ${isSimulatingNext ? "optional-selectable" : ""} ${isSelected ? "selected" : ""}`}
                                onClick={() => {
                                  if (isSimulatingNext) {
                                    toggleNextSemesterSubject(parsed.numericId);
                                  }
                                }}
                                title={isSimulatingNext ? "Hacé click para seleccionar o desmarcar esta materia para el siguiente cuatrimestre" : undefined}
                                style={{ cursor: isSimulatingNext ? "pointer" : "default" }}
                              >
                                <span className={`result-badge ${isSelected ? "green-dark" : parsed.badgeClass}`}>
                                  {isSelected ? "✓" : parsed.displayCorchete}
                                </span>
                                <span className="result-text" style={{ fontWeight: isSelected ? "700" : "400" }}>
                                  {parsed.nombre}
                                </span>
                                {isSelected && (
                                  <span className="selected-tag">
                                    Elegida
                                  </span>
                                )}
                                {parsed.isConditional && (
                                  <span
                                    className="conditional-info-trigger"
                                    data-tooltip={parsed.conditionalMessage}
                                    title={parsed.conditionalMessage}
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    (i)
                                  </span>
                                )}
                                <span className="result-code" style={{ marginLeft: "auto", color: "var(--text-muted)", fontSize: "0.875rem" }}>
                                  ({parsed.id})
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="empty-results">No tenés ninguna materia disponible para cursar actualmente.</div>
                      )}

                      {isSimulatingNext && allAvailableSubjects.length > 0 && (
                        <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "20px" }}>
                          <button
                            type="button"
                            className="btn-copy-results"
                            onClick={handleCancelSimulation}
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            className="btn-next-semester"
                            onClick={handleNextSemester}
                          >
                            ✓ Confirmar y avanzar cuatrimestre
                          </button>
                        </div>
                      )}
                    </div>


                  </div>
                </div>
              )}

            </section>

          </main>
        </>
      )}

      {/* Save / Load State Modal */}
      {saveStatesModalMode !== null && (
        <div className="modal-backdrop" onClick={() => { setSaveStatesModalMode(null); setOverwriteWarningSlotId(null); }}>
          <div className="modal-content glass-card" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">
                {saveStatesModalMode === "save" ? "💾 Guardar estado actual" : "📂 Cargar estado guardado"}
              </h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => { setSaveStatesModalMode(null); setOverwriteWarningSlotId(null); }}
              >
                ✕
              </button>
            </div>

            <div className="modal-mode-tabs">
              <button
                type="button"
                className={`modal-tab-btn ${saveStatesModalMode === "save" ? "active" : ""}`}
                onClick={() => { setSaveStatesModalMode("save"); setOverwriteWarningSlotId(null); }}
              >
                Guardar estado
              </button>
              <button
                type="button"
                className={`modal-tab-btn ${saveStatesModalMode === "load" ? "active" : ""}`}
                onClick={() => { setSaveStatesModalMode("load"); setOverwriteWarningSlotId(null); }}
              >
                Cargar estado
              </button>
            </div>

            <p className="modal-description">
              {saveStatesModalMode === "save"
                ? "Guardá tu progreso o configuración actual en una de las 3 ranuras disponibles."
                : "Seleccioná uno de los estados guardados anteriormente para restaurar tu progreso."}
            </p>

            {/* Overwrite warning prompt if triggered */}
            {overwriteWarningSlotId !== null ? (
              <div className="modal-warning-box">
                <div className="warning-title">⚠️ ¿Sobrescribir Estado {overwriteWarningSlotId}?</div>
                <p className="warning-text">
                  El Estado {overwriteWarningSlotId} ya tiene datos guardados del{" "}
                  <strong>{saveStates[overwriteWarningSlotId]?.dateFormatted}</strong> con{" "}
                  <strong>{saveStates[overwriteWarningSlotId]?.approvedCount} materias aprobadas</strong>.
                  Si continuás, se va a reemplazar por tu selección actual.
                </p>
                <div className="warning-actions">
                  <button
                    type="button"
                    className="main-btn btn-danger"
                    onClick={() => handleSaveToSlot(overwriteWarningSlotId, true)}
                  >
                    Sí, sobrescribir
                  </button>
                  <button
                    type="button"
                    className="main-btn btn-secondary"
                    onClick={() => setOverwriteWarningSlotId(null)}
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            ) : (
              <div className="slots-grid">
                {[1, 2, 3].map(slotId => {
                  const slotData = saveStates[slotId];
                  return (
                    <div key={slotId} className={`slot-card ${slotData ? "occupied" : "empty"}`}>
                      <div className="slot-header">
                        <span className="slot-badge">Estado {slotId}</span>
                        {slotData && (
                          <button
                            type="button"
                            className="slot-delete-btn"
                            onClick={() => handleClearSlot(slotId)}
                            title="Eliminar este estado guardado"
                          >
                            🗑️
                          </button>
                        )}
                      </div>

                      {slotData ? (
                        <div className="slot-body">
                          <div className="slot-main-info">
                            {slotData.approvedCount} / {slotData.totalCount} materias
                          </div>
                          <div className="slot-date">🕒 {slotData.dateFormatted}</div>
                          {slotData.semester && (
                            <div className="slot-sub-info">
                              {slotData.semester === 1 ? "Primer cuatri" : slotData.semester === 2 ? "Segundo cuatri" : "Curso de verano"}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="slot-body empty-body">
                          <span>Ranura vacía</span>
                        </div>
                      )}

                      <div className="slot-footer">
                        {saveStatesModalMode === "save" ? (
                          <button
                            type="button"
                            className="slot-action-btn btn-save"
                            onClick={() => handleSaveToSlot(slotId)}
                          >
                            {slotData ? "Sobrescribir" : "Guardar en Estado " + slotId}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="slot-action-btn btn-load"
                            disabled={!slotData}
                            onClick={() => handleLoadFromSlot(slotId)}
                          >
                            {slotData ? "Cargar Estado " + slotId : "Sin datos"}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Cloud Sync Conflict Resolution Modal */}
      {syncConflictModal && (
        <div className="modal-backdrop">
          <div className="modal-content glass-card conflict-modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">☁️ Se encontraron datos en la nube</h3>
            </div>
            <p className="modal-description">
              Tu cuenta de Google ya tiene progreso guardado, y también tenés cambios locales en este dispositivo. ¿Qué datos querés conservar?
            </p>
            <div className="conflict-comparison-grid">
              {(() => {
                const cloudState = syncConflictModal.cloudData.activeState;
                const cloudApproved = countApprovedInStatuses(cloudState.subjectStatuses);
                const localApproved = countApprovedInStatuses(subjectStatuses);
                const cloudSlots = [1, 2, 3].filter(id => Boolean(syncConflictModal.cloudData.saveSlots[id])).length;
                const localSlots = [1, 2, 3].filter(id => Boolean(saveStates[id])).length;

                const calcProm = (statuses: Record<number, SubjectStatus>, grades?: Record<number, number>, failed = 0) => {
                  const vals: number[] = [];
                  Object.entries(statuses).forEach(([idStr, st]) => {
                    if (st === "Aprobada") {
                      const g = grades?.[Number(idStr)];
                      if (typeof g === "number" && g >= 1 && g <= 10) vals.push(g);
                    }
                  });
                  for (let i = 0; i < failed; i++) vals.push(2);
                  if (vals.length === 0) return "—";
                  return (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2);
                };

                const cloudProm = calcProm(cloudState.subjectStatuses, cloudState.subjectGrades, cloudState.failedCount);
                const localProm = calcProm(subjectStatuses, subjectGrades, failedCount);
                const cloudPrio = Boolean(cloudState.intermediatePriority);
                const localPrio = Boolean(intermediatePriority);

                const diffApproved = cloudApproved !== localApproved;
                const diffSlots = cloudSlots !== localSlots;
                const diffProm = cloudProm !== localProm;
                const diffPrio = cloudPrio !== localPrio;
                const showPrio = cloudPrio || localPrio;

                return (
                  <>
                    <div className="conflict-card">
                      <div className="conflict-card-title">☁️ Los de la nube</div>
                      <div className={`conflict-card-stat ${diffApproved ? "conflict-stat-diff" : ""}`}>
                        <strong>{cloudApproved}</strong> materias cargadas
                      </div>
                      <div className={`conflict-card-stat ${diffProm ? "conflict-stat-diff" : ""}`}>
                        Promedio: <strong>{cloudProm}</strong>
                      </div>
                      {showPrio && (
                        <div className={`conflict-card-stat ${diffPrio ? "conflict-stat-diff" : ""}`}>
                          Priorizar intermedio: <strong>{cloudPrio ? "Activado" : "Desactivado"}</strong>
                        </div>
                      )}
                      <div className={`conflict-card-stat ${diffSlots ? "conflict-stat-diff" : ""}`}>
                        <strong>{cloudSlots}</strong> estado(s) guardado(s)
                      </div>
                      {syncConflictModal.cloudData.updatedAt > 0 && (
                        <div className="conflict-card-date">
                          Última actualización: {new Date(syncConflictModal.cloudData.updatedAt).toLocaleString("es-AR")}
                        </div>
                      )}
                    </div>

                    <div className="conflict-card">
                      <div className="conflict-card-title">💻 Los de este dispositivo</div>
                      <div className={`conflict-card-stat ${diffApproved ? "conflict-stat-diff" : ""}`}>
                        <strong>{localApproved}</strong> materias cargadas
                      </div>
                      <div className={`conflict-card-stat ${diffProm ? "conflict-stat-diff" : ""}`}>
                        Promedio: <strong>{localProm}</strong>
                      </div>
                      {showPrio && (
                        <div className={`conflict-card-stat ${diffPrio ? "conflict-stat-diff" : ""}`}>
                          Priorizar intermedio: <strong>{localPrio ? "Activado" : "Desactivado"}</strong>
                        </div>
                      )}
                      <div className={`conflict-card-stat ${diffSlots ? "conflict-stat-diff" : ""}`}>
                        <strong>{localSlots}</strong> estado(s) guardado(s)
                      </div>
                      <div className="conflict-card-date">Estado local actual</div>
                    </div>
                  </>
                );
              })()}
            </div>

            <div className="conflict-actions">
              <button
                type="button"
                className="main-btn btn-primary"
                onClick={handleResolveConflictUseCloud}
              >
                ☁️ Usar de la nube
              </button>
              <button
                type="button"
                className="main-btn btn-secondary"
                onClick={handleResolveConflictUseLocal}
              >
                💻 Usar datos locales (sobrescribe la nube)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Profile Setup / Username Onboarding & Privacy Modal */}
      {user && (needsUsernameOnboarding || showProfileModal) && (
        <ProfileSetupModal
          key={`${user.uid}-${myProfile?.username ?? "new"}-${showProfileModal}`}
          isOpen
          isOnboarding={needsUsernameOnboarding}
          uid={user.uid}
          photoURL={user.photoURL}
          defaultDisplayName={user.displayName || "Estudiante"}
          currentProfile={myProfile}
          onClose={() => {
            setShowProfileModal(false);
            if (returnToFriendsDrawer) {
              setReturnToFriendsDrawer(false);
              setShowFriendsDrawer(true);
            }
          }}
          onSaved={(savedProfile) => {
            setMyProfile(savedProfile);
            setShowProfileModal(false);
            if (returnToFriendsDrawer) {
              setReturnToFriendsDrawer(false);
              setShowFriendsDrawer(true);
            }
            showToast(
              needsUsernameOnboarding
                ? `¡Bienvenido, @${savedProfile.username}!`
                : "Perfil y privacidad actualizados."
            );
          }}
          onSignOut={handleGoogleSignOut}
        />
      )}

      {/* Friends Drawer */}
      <FriendsDrawer
        isOpen={showFriendsDrawer}
        onClose={() => setShowFriendsDrawer(false)}
        currentUid={user?.uid ?? null}
        myUsername={myProfile?.username ?? null}
        myEnCursoIds={myEnCursoIds}
        mySubjectStatuses={subjectStatuses}
        friends={friendViews}
        requests={friendRequests}
        requestProfiles={socialProfiles}
        onOpenFriendMap={(friend) => {
          setFriendMapTarget(friend);
        }}
        onOpenProfileSettings={() => {
          setReturnToFriendsDrawer(true);
          setShowFriendsDrawer(false);
          setShowProfileModal(true);
        }}
        onSignIn={() => {
          setShowFriendsDrawer(false);
          handleGoogleSignIn();
        }}
        onToast={showToast}
      />

      {/* Friend Map Viewer Modal */}
      <FriendMapModal
        friend={friendMapTarget}
        semester={semester}
        onClose={() => setFriendMapTarget(null)}
      />

      {/* Footer link section */}
      <footer className="footer-section">
        <div className="footer-copy">© 2025 - {new Date().getFullYear()} Agustín Kiryczun</div>
        <div className="footer-links">
          <a
            href="https://agustinkiryczun.vercel.app"
            target="_blank"
            rel="noopener noreferrer"
            className="footer-link-btn"
          >
            <svg
              style={{ width: "18px", height: "18px", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round" }}
              viewBox="0 0 24 24"
            >
              <circle cx="12" cy="12" r="10" />
              <line x1="2" y1="12" x2="22" y2="12" />
              <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
            </svg>
            Portfolio
          </a>
          <a
            href="https://github.com/AgusKir/elegir-materias"
            target="_blank"
            rel="noopener noreferrer"
            className="footer-link-btn"
          >
            <img src="./assets/github-logo.svg" alt="GitHub" />
            GitHub
          </a>
          <a
            href="mailto:agustin.kiryczun@gmail.com"
            className="footer-link-btn"
          >
            <img src="./assets/email-logo.svg" alt="Email" />
            Email
          </a>
        </div>
      </footer>
    </div>
  );
}


