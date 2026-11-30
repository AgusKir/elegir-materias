import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "./firebase";
import { LISTADO_MATERIAS } from "../utils/planDeEstudios";
import type {
  FriendRequestDoc,
  FriendSnapshot,
  FriendshipDoc,
  PrivacySettings,
  PublicProfile,
  SubjectStatus,
} from "../types";

const ALL_SUBJECT_IDS: number[] = LISTADO_MATERIAS.split("\n")
  .map((line) => parseInt(line.trim().split(":")[0], 10))
  .filter((id) => !Number.isNaN(id));

export const USERNAME_REGEX = /^[a-z0-9_.]{3,20}$/;

export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@+/, "").toLowerCase();
}

export function validateUsername(raw: string): string | null {
  const normalized = normalizeUsername(raw);
  if (!normalized) return "Ingresá un nombre de usuario.";
  if (normalized.length < 3 || normalized.length > 20) {
    return "Debe tener entre 3 y 20 caracteres.";
  }
  if (!USERNAME_REGEX.test(normalized)) {
    return "Solo letras minúsculas, números, guión bajo (_) y punto (.).";
  }
  return null;
}

export function validateDisplayName(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return "Ingresá un nombre visible.";
  if (trimmed.length > 40) return "Máximo 40 caracteres.";
  return null;
}

export function getCanonicalPairId(uidA: string, uidB: string): [string, string, string] {
  const sorted: [string, string] = uidA < uidB ? [uidA, uidB] : [uidB, uidA];
  return [sorted[0], sorted[1], `${sorted[0]}_${sorted[1]}`];
}

export const DEFAULT_PRIVACY_SETTINGS: PrivacySettings = {
  allowFriendRequests: true,
  allowViewMap: true,
  allowViewPromedio: false,
};

export async function ensurePublicProfile(params: {
  uid: string;
  displayName?: string | null;
  photoURL?: string | null;
}): Promise<PublicProfile | null> {
  if (!db) return null;
  const profileRef = doc(db, "publicProfiles", params.uid);
  const snap = await getDoc(profileRef);
  if (snap.exists()) {
    return snap.data() as PublicProfile;
  }

  const fallbackName = (params.displayName || "Estudiante").trim().slice(0, 40) || "Estudiante";
  const initialProfile: PublicProfile = {
    uid: params.uid,
    username: null,
    displayName: fallbackName,
    photoURL: params.photoURL ? params.photoURL.slice(0, 512) : null,
    allowFriendRequests: true,
    allowViewMap: true,
    allowViewPromedio: false,
    updatedAt: Date.now(),
  };

  await setDoc(profileRef, initialProfile);
  return initialProfile;
}

export async function fetchPublicProfile(uid: string): Promise<PublicProfile | null> {
  if (!db) return null;
  const snap = await getDoc(doc(db, "publicProfiles", uid));
  return snap.exists() ? (snap.data() as PublicProfile) : null;
}

export async function checkUsernameAvailability(
  rawUsername: string,
  currentUid?: string
): Promise<{ available: boolean; normalized: string; error?: string }> {
  const normalized = normalizeUsername(rawUsername);
  const validationError = validateUsername(normalized);
  if (validationError) {
    return { available: false, normalized, error: validationError };
  }
  if (!db) {
    return { available: false, normalized, error: "Firebase no está configurado." };
  }

  const snap = await getDoc(doc(db, "usernames", normalized));
  if (!snap.exists()) {
    return { available: true, normalized };
  }
  const ownerUid = snap.data()?.uid;
  if (currentUid && ownerUid === currentUid) {
    return { available: true, normalized };
  }
  return { available: false, normalized, error: "Ese nombre de usuario ya está en uso." };
}

export async function saveUserProfileAndUsername(params: {
  uid: string;
  username: string;
  displayName: string;
  photoURL: string | null;
  privacy: PrivacySettings;
}): Promise<PublicProfile> {
  if (!db) throw new Error("FIREBASE_NOT_CONFIGURED");
  const firestore = db;

  const normalizedUsername = normalizeUsername(params.username);
  const usernameErr = validateUsername(normalizedUsername);
  if (usernameErr) throw new Error(usernameErr);

  const trimmedDisplayName = params.displayName.trim().slice(0, 40);
  const displayNameErr = validateDisplayName(trimmedDisplayName);
  if (displayNameErr) throw new Error(displayNameErr);

  const now = Date.now();
  const profileRef = doc(firestore, "publicProfiles", params.uid);
  const newUsernameRef = doc(firestore, "usernames", normalizedUsername);

  return runTransaction(firestore, async (tx) => {
    const profileSnap = await tx.get(profileRef);
    const existingProfile = profileSnap.exists() ? (profileSnap.data() as PublicProfile) : null;
    const oldUsername = existingProfile?.username ?? null;

    if (oldUsername !== normalizedUsername) {
      const newUsernameSnap = await tx.get(newUsernameRef);
      if (newUsernameSnap.exists() && newUsernameSnap.data()?.uid !== params.uid) {
        throw new Error("USERNAME_TAKEN");
      }
    }

    const nextProfile: PublicProfile = {
      uid: params.uid,
      username: normalizedUsername,
      displayName: trimmedDisplayName,
      photoURL: params.photoURL ? params.photoURL.slice(0, 512) : null,
      allowFriendRequests: params.privacy.allowFriendRequests,
      allowViewMap: params.privacy.allowViewMap,
      allowViewPromedio: params.privacy.allowViewPromedio,
      updatedAt: now,
    };

    if (oldUsername && oldUsername !== normalizedUsername) {
      tx.delete(doc(firestore, "usernames", oldUsername));
    }

    if (oldUsername !== normalizedUsername) {
      tx.set(newUsernameRef, {
        uid: params.uid,
        username: normalizedUsername,
        updatedAt: now,
      });
    }

    tx.set(profileRef, nextProfile);
    return nextProfile;
  });
}

export async function updatePrivacySettings(
  uid: string,
  privacy: PrivacySettings
): Promise<void> {
  if (!db) throw new Error("FIREBASE_NOT_CONFIGURED");
  await updateDoc(doc(db, "publicProfiles", uid), {
    allowFriendRequests: privacy.allowFriendRequests,
    allowViewMap: privacy.allowViewMap,
    allowViewPromedio: privacy.allowViewPromedio,
    updatedAt: Date.now(),
  });
}

export async function syncFriendSnapshot(params: {
  uid: string;
  subjectStatuses: Record<number, SubjectStatus>;
  subjectGrades: Record<number, number>;
  failedCount: number;
  allowViewMap: boolean;
  allowViewPromedio: boolean;
}): Promise<void> {
  if (!db) return;

  const enCursoIds: number[] = [];
  const serializedStatuses: Record<string, SubjectStatus> = {};

  for (const id of ALL_SUBJECT_IDS) {
    const status = params.subjectStatuses[id];
    if (status === "En curso") {
      enCursoIds.push(id);
    }
    if (params.allowViewMap && status && status !== "No cursada") {
      serializedStatuses[String(id)] = status;
    }
  }

  let promedio: string | null = null;
  let gradedCount = 0;
  const serializedGrades: Record<string, number> = {};

  if (params.allowViewPromedio) {
    let gradeSum = 0;
    for (const id of ALL_SUBJECT_IDS) {
      if (params.subjectStatuses[id] === "Aprobada") {
        const g = params.subjectGrades[id];
        if (typeof g === "number" && Number.isInteger(g) && g >= 4 && g <= 10) {
          gradeSum += g;
          gradedCount += 1;
          serializedGrades[String(id)] = g;
        }
      }
    }
    const effectiveSum = gradeSum + params.failedCount * 2;
    const effectiveCount = gradedCount + params.failedCount;
    promedio = effectiveCount > 0 ? (effectiveSum / effectiveCount).toFixed(2) : null;
  }

  const snapshot: FriendSnapshot = {
    enCursoIds,
    subjectStatuses: serializedStatuses,
    subjectGrades: serializedGrades,
    promedio,
    gradedCount,
    updatedAt: Date.now(),
  };

  await setDoc(doc(db, "friendSnapshots", params.uid), snapshot);
}

export async function sendFriendRequestByUsername(
  fromUid: string,
  rawTargetUsername: string
): Promise<{ targetProfile: PublicProfile }> {
  if (!db) throw new Error("FIREBASE_NOT_CONFIGURED");
  const normalized = normalizeUsername(rawTargetUsername);
  const validationErr = validateUsername(normalized);
  if (validationErr) throw new Error(validationErr);

  const usernameSnap = await getDoc(doc(db, "usernames", normalized));
  if (!usernameSnap.exists()) {
    throw new Error("USER_NOT_FOUND");
  }

  const targetUid = usernameSnap.data()?.uid as string;
  if (!targetUid) throw new Error("USER_NOT_FOUND");
  if (targetUid === fromUid) throw new Error("SELF_REQUEST");

  const targetProfile = await fetchPublicProfile(targetUid);
  if (!targetProfile) throw new Error("USER_NOT_FOUND");
  if (!targetProfile.allowFriendRequests) throw new Error("REQUESTS_DISABLED");

  const [u1, u2, pairId] = getCanonicalPairId(fromUid, targetUid);

  const friendshipSnap = await getDoc(doc(db, "friendships", pairId));
  if (friendshipSnap.exists()) {
    throw new Error("ALREADY_FRIENDS");
  }

  const requestRef = doc(db, "friendRequests", pairId);
  const existingReq = await getDoc(requestRef);
  if (existingReq.exists()) {
    const reqData = existingReq.data() as Omit<FriendRequestDoc, "pairId">;
    if (reqData.fromUid === fromUid) {
      throw new Error("REQUEST_ALREADY_SENT");
    }
    throw new Error("INCOMING_REQUEST_EXISTS");
  }

  await setDoc(requestRef, {
    fromUid,
    toUid: targetUid,
    participants: [u1, u2],
    createdAt: Date.now(),
  });

  return { targetProfile };
}

export async function acceptFriendRequest(
  currentUid: string,
  otherUid: string
): Promise<void> {
  if (!db) throw new Error("FIREBASE_NOT_CONFIGURED");
  const [u1, u2, pairId] = getCanonicalPairId(currentUid, otherUid);
  const batch = writeBatch(db);
  batch.set(doc(db, "friendships", pairId), {
    users: [u1, u2],
    createdAt: Date.now(),
    acceptedBy: currentUid,
  });
  batch.delete(doc(db, "friendRequests", pairId));
  await batch.commit();
}

export async function declineOrCancelFriendRequest(pairId: string): Promise<void> {
  if (!db) throw new Error("FIREBASE_NOT_CONFIGURED");
  await deleteDoc(doc(db, "friendRequests", pairId));
}

export async function removeFriend(pairId: string): Promise<void> {
  if (!db) throw new Error("FIREBASE_NOT_CONFIGURED");
  await deleteDoc(doc(db, "friendships", pairId));
}

export function subscribeToMyProfile(
  uid: string,
  onUpdate: (profile: PublicProfile | null) => void
): Unsubscribe {
  if (!db) return () => {};
  return onSnapshot(
    doc(db, "publicProfiles", uid),
    (snap) => {
      onUpdate(snap.exists() ? (snap.data() as PublicProfile) : null);
    },
    (err) => {
      console.error("Profile subscription error:", err);
    }
  );
}

export function subscribeToFriendRequests(
  uid: string,
  onUpdate: (requests: FriendRequestDoc[]) => void
): Unsubscribe {
  if (!db) return () => {};
  const q = query(
    collection(db, "friendRequests"),
    where("participants", "array-contains", uid)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: FriendRequestDoc[] = snap.docs.map((d) => ({
        pairId: d.id,
        ...(d.data() as Omit<FriendRequestDoc, "pairId">),
      }));
      onUpdate(items);
    },
    (err) => {
      console.error("Friend requests subscription error:", err);
    }
  );
}

export function subscribeToFriendships(
  uid: string,
  onUpdate: (friendships: FriendshipDoc[]) => void
): Unsubscribe {
  if (!db) return () => {};
  const q = query(
    collection(db, "friendships"),
    where("users", "array-contains", uid)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: FriendshipDoc[] = snap.docs.map((d) => ({
        pairId: d.id,
        ...(d.data() as Omit<FriendshipDoc, "pairId">),
      }));
      onUpdate(items);
    },
    (err) => {
      console.error("Friendships subscription error:", err);
    }
  );
}

export function subscribeToFriendSnapshot(
  friendUid: string,
  onUpdate: (snapshot: FriendSnapshot | null) => void
): Unsubscribe {
  if (!db) return () => {};
  let unsub: Unsubscribe = () => {};
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let cancelled = false;
  let attempts = 0;

  const attach = () => {
    if (cancelled || !db) return;
    unsub = onSnapshot(
      doc(db, "friendSnapshots", friendUid),
      (snap) => {
        attempts = 0;
        onUpdate(snap.exists() ? (snap.data() as FriendSnapshot) : null);
      },
      (err: unknown) => {
        const code = (err as { code?: string } | null)?.code;
        if (code === "permission-denied" && !cancelled && attempts < 5) {
          attempts += 1;
          retryTimer = setTimeout(attach, 600 * attempts);
          return;
        }
        console.error("Friend snapshot subscription error:", err);
      }
    );
  };

  attach();

  return () => {
    cancelled = true;
    if (retryTimer) clearTimeout(retryTimer);
    unsub();
  };
}
