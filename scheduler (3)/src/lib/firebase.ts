import { initializeApp, getApps, getApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  onAuthStateChanged,
  User,
} from "firebase/auth";
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  setDoc,
  getDoc,
  getDocFromServer,
  collection,
  getDocs,
  getDocsFromServer,
  deleteDoc,
  writeBatch,
  onSnapshot,
  Timestamp,
  FieldPath,
  query,
  where,
  orderBy,
  limit,
  runTransaction,
  deleteField,
  serverTimestamp,
} from "firebase/firestore";
import { Plan, AppSettings } from "../types";
import { mergePlanChanges, mergePlans } from "./sync";
import { mergeSettingsChanges, normalizeSettings } from "./storage";
import { LeaderboardEntry, LeaderboardPeriod } from "./leaderboard";
const normalizeServerUpdatedAt = (plan: Plan): Plan => {
  const rawServerUpdatedAt = (plan as Plan & { serverUpdatedAt?: unknown }).serverUpdatedAt;
  const timestamp = rawServerUpdatedAt as unknown as Timestamp;
  if (!rawServerUpdatedAt || !(timestamp instanceof Timestamp)) return plan;
  return { ...plan, serverUpdatedAt: timestamp.toDate().toISOString() };
};

const firebaseConfig = {
  apiKey: "AIzaSyAI2wBxUR9V5OHr1fVNHJbNv0ReUqxjOww",
  authDomain: "wadebicycle.firebaseapp.com",
  projectId: "wadebicycle",
  storageBucket: "wadebicycle.firebasestorage.app",
  messagingSenderId: "365678601546",
  appId: "1:365678601546:web:40c042ab0961b693ec0db3",
  measurementId: "G-66ZD4J6QX3"
};

const isNewApp = getApps().length === 0;
const app = isNewApp ? initializeApp(firebaseConfig) : getApp();

export const auth = getAuth(app);

// Keep Firestore data available offline and share the cache across browser tabs.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager(),
  }),
});

const provider = new GoogleAuthProvider();
provider.addScope("profile");
provider.addScope("email");
provider.setCustomParameters({ prompt: "select_account" });

let isSigningIn = false;

export const signInWithGoogle = async (): Promise<void> => {
  if (isSigningIn) {
    console.log("Sign-in already in progress...");
    return;
  }
  isSigningIn = true;
  
  try {
    // Some browsers block popups if there's any delay.
    // We call it immediately.
    const result = await signInWithPopup(auth, provider);
    console.log("Sign-in successful", result.user.email);
  } catch (error: any) {
    const code = error?.code;
    const message = error?.message;
    console.error("Authentication Error:", code, message);
    
    // Handle cancelled/multi-request errors silently or with a log
    if (code === 'auth/cancelled-popup-request' || code === 'auth/popup-closed-by-user') {
      console.log("User closed the popup or request was cancelled.");
      return;
    }

    if (code === 'auth/popup-blocked') {
      console.warn("Popup blocked. Trying redirect as fallback.");
      try {
        await signInWithRedirect(auth, provider);
      } catch (redirectError) {
        console.error("Redirect auth failed too:", redirectError);
        throw new Error("Popup blocked and redirect failed. Please enable popups for this site.");
      }
      return;
    }

    if (code === 'auth/unauthorized-domain') {
      const currentDomain = window.location.hostname;
      const errorMsg = `Domain ${currentDomain} is not authorized in Firebase Console. Please add it to Authentication > Settings > Authorized domains.`;
      console.error(errorMsg);
      throw new Error(errorMsg);
    }
    
    // Provide a generic but helpful message for other errors
    throw new Error(`Login failed: ${message || 'Unknown error'}`);
  } finally {
    isSigningIn = false;
  }
};

export const settleRedirectAuth = () => getRedirectResult(auth);

export const signOutUser = () => signOut(auth);
export const clearAuthState = async () => {
  await signOut(auth).catch(() => {});
};
export const onAuthChanged = (callback: (user: User | null) => void) =>
  onAuthStateChanged(auth, callback);

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  }
}

const getDocsFromServerOrCache = async (queryRef: Parameters<typeof getDocs>[0]) => {
  try {
    return await getDocsFromServer(queryRef);
  } catch (error) {
    if (typeof navigator !== 'undefined' && navigator.onLine) throw error;
    return getDocs(queryRef);
  }
};

const getDocFromServerOrCache = async (docRef: Parameters<typeof getDoc>[0]) => {
  try {
    return await getDocFromServer(docRef);
  } catch (error) {
    if (typeof navigator !== 'undefined' && navigator.onLine) throw error;
    return getDoc(docRef);
  }
};

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  }
  const errorJson = JSON.stringify(errInfo);
  console.error('Firestore Error: ', errorJson);
  throw new Error(errorJson);
}

export const cloudStorage = {
  getPlans: async (uid: string): Promise<Plan[]> => {
    const path = `users/${uid}/plans`;
    try {
      const plansCol = collection(db, "users", uid, "plans");
      const snapshot = await getDocsFromServerOrCache(plansCol);
      return snapshot.docs.map((d) => normalizeServerUpdatedAt(d.data() as Plan));
    } catch (e) {
      return handleFirestoreError(e, OperationType.GET, path);
    }
  },

  savePlan: async (uid: string, plan: Plan, basePlan?: Plan): Promise<Plan> => {
    const path = `users/${uid}/plans/${plan.id}`;
    const planRef = doc(db, "users", uid, "plans", plan.id);
    try {
      return await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(planRef);
        const latestPlan = snapshot.exists()
          ? normalizeServerUpdatedAt(snapshot.data() as Plan)
          : undefined;
        const mergedPlan = latestPlan
          ? basePlan
            ? mergePlanChanges(basePlan, plan, latestPlan)
            : mergePlans([plan], [latestPlan])[0]
          : plan;
        const cleanPlan = Object.fromEntries(
          Object.entries(mergedPlan).filter(([, value]) => value !== undefined)
        );
        transaction.set(planRef, {
          ...cleanPlan,
          serverUpdatedAt: serverTimestamp(),
        });
        return mergedPlan;
      });
      const savedSnapshot = await getDocFromServer(planRef);
      return normalizeServerUpdatedAt(savedSnapshot.data() as Plan);
    } catch (e: any) {
      return handleFirestoreError(e, OperationType.WRITE, path);
    }
  },

  savePlans: async (uid: string, plans: Plan[]): Promise<void> => {
    const plansCol = collection(db, "users", uid, "plans");
    const existingSnapshot = await getDocsFromServer(plansCol);
    const existingIds = new Set(existingSnapshot.docs.map((doc) => doc.id));
    const newIds = new Set(plans.map((plan) => plan.id));

    const batch = writeBatch(db);
    plans.forEach((plan) => {
      const planRef = doc(db, "users", uid, "plans", plan.id);
      const cleaned: Record<string, any> = { ...plan };
      Object.keys(cleaned).forEach((k) => {
        if (cleaned[k] === undefined) delete cleaned[k];
      });
      batch.set(planRef, {
        ...cleaned,
        serverUpdatedAt: serverTimestamp(),
      });
    });

    existingSnapshot.docs.forEach((docSnapshot) => {
      if (!newIds.has(docSnapshot.id)) {
        batch.delete(docSnapshot.ref);
      }
    });

    try {
      await batch.commit();
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, `users/${uid}/plans`);
    }
  },

  deletePlan: async (uid: string, planId: string): Promise<void> => {
    const path = `users/${uid}/plans/${planId}`;
    try {
      const planRef = doc(db, "users", uid, "plans", planId);
      await deleteDoc(planRef);
    } catch (e) {
      handleFirestoreError(e, OperationType.DELETE, path);
    }
  },

  deleteAllPlans: async (uid: string): Promise<void> => {
    const path = `users/${uid}/plans`;
    try {
      const plansCol = collection(db, "users", uid, "plans");
      const snapshot = await getDocsFromServer(plansCol);
      const batch = writeBatch(db);
      snapshot.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    } catch (e) {
      handleFirestoreError(e, OperationType.DELETE, path);
    }
  },

  getWeekMetas: async (uid: string): Promise<Record<string, any>> => {
    const path = `users/${uid}/meta/weekMetas`;
    try {
      const ref = doc(db, "users", uid, "meta", "weekMetas");
      const snap = await getDocFromServerOrCache(ref);
      return snap.exists() ? snap.data() : {};
    } catch (e) {
      return handleFirestoreError(e, OperationType.GET, path);
    }
  },

  saveWeekMeta: async (uid: string, weekStart: string, meta: any): Promise<void> => {
    const path = `users/${uid}/meta/weekMetas`;
    try {
      const ref = doc(db, "users", uid, "meta", "weekMetas");
      const entries = Object.entries(meta).filter(([, value]) => value !== undefined);
      const fields = entries.map(([field]) => new FieldPath(weekStart, field));
      if (fields.length > 0) {
        await setDoc(ref, { [weekStart]: Object.fromEntries(entries) }, { mergeFields: fields });
      }
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, path);
    }
  },

  getSettings: async (uid: string): Promise<Partial<AppSettings>> => {
    const path = `users/${uid}/meta/settings`;
    try {
      const ref = doc(db, "users", uid, "meta", "settings");
      const snap = await getDocFromServerOrCache(ref);
      return snap.exists() ? (snap.data() as Partial<AppSettings>) : {};
    } catch (e) {
      return handleFirestoreError(e, OperationType.GET, path);
    }
  },

  saveSettings: async (
    uid: string,
    settings: Partial<AppSettings>,
    baseSettings?: Partial<AppSettings>,
  ): Promise<Partial<AppSettings>> => {
    const path = `users/${uid}/meta/settings`;
    try {
      const ref = doc(db, "users", uid, "meta", "settings");
      return await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(ref);
        const latestSettings = snapshot.exists() ? snapshot.data() as Partial<AppSettings> : {};

        if (!baseSettings) {
          const cleanSettings = Object.fromEntries(
            Object.entries(settings).filter(([, value]) => value !== undefined)
          );
          transaction.set(ref, cleanSettings, { merge: true });
          return normalizeSettings({ ...latestSettings, ...cleanSettings });
        }

        const base = normalizeSettings(baseSettings);
        const updated = normalizeSettings(settings);
        const patch: Record<string, unknown> = {};
        new Set([...Object.keys(base), ...Object.keys(updated)]).forEach((rawKey) => {
          if (rawKey === 'updatedAt') return;
          const key = rawKey as keyof AppSettings;
          if (JSON.stringify(base[key]) === JSON.stringify(updated[key])) return;
          patch[key] = updated[key] === undefined ? deleteField() : updated[key];
        });
        if (settings.updatedAt !== undefined) patch.updatedAt = settings.updatedAt;

        const mergedSettings = mergeSettingsChanges(baseSettings, settings, latestSettings);
        patch.streakBest = mergedSettings.streakBest;
        patch.streakDays = mergedSettings.streakDays;

        transaction.set(ref, patch, { merge: true });
        return {
          ...latestSettings,
          ...mergedSettings,
        };
      });
    } catch (e) {
      return handleFirestoreError(e, OperationType.WRITE, path);
    }
  },

  saveQuickNote: async (uid: string, content: string): Promise<void> => {
    const path = `users/${uid}/meta/settings`;
    try {
      const ref = doc(db, "users", uid, "meta", "settings");
      await setDoc(ref, { quickNote: content }, { merge: true });
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, path);
    }
  },
};

export const subscribePlans = (
  uid: string,
  callback: (plans: Plan[]) => void,
  onError?: (e: Error) => void
): (() => void) => {
  const path = `users/${uid}/plans`;
  const plansCol = collection(db, "users", uid, "plans");
  let refreshInFlight = false;
  const unsubscribe = onSnapshot(
    plansCol,
    { includeMetadataChanges: true },
    (snapshot) => {
      if (snapshot.metadata.fromCache) return;
      const plans = snapshot.docs.map((d) => normalizeServerUpdatedAt(d.data() as Plan));
      callback(plans);
    },
    (error) => {
      const normalizedError = error instanceof Error ? error : new Error(String(error));
      onError?.(normalizedError);
    }
  );

  const refreshPlans = async () => {
    if (refreshInFlight) return;
    refreshInFlight = true;
    try {
      const snapshot = await getDocsFromServer(plansCol);
      callback(snapshot.docs.map((d) => normalizeServerUpdatedAt(d.data() as Plan)));
    } catch (error) {
      const normalizedError = error instanceof Error ? error : new Error(String(error));
      onError?.(normalizedError);
    } finally {
      refreshInFlight = false;
    }
  };

  void refreshPlans();
  const refreshTimer = window.setInterval(refreshPlans, 30_000);

  return () => {
    window.clearInterval(refreshTimer);
    unsubscribe();
  };
};

export const subscribeSettings = (
  uid: string,
  callback: (settings: Partial<AppSettings>) => void,
  onError?: (e: Error) => void
): (() => void) => {
  const settingsRef = doc(db, "users", uid, "meta", "settings");
  return onSnapshot(
    settingsRef,
    { includeMetadataChanges: true },
    (snapshot) => {
      if (snapshot.metadata.fromCache) return;
      callback(snapshot.exists() ? (snapshot.data() as Partial<AppSettings>) : {});
    },
    (error) => {
      const normalizedError = error instanceof Error ? error : new Error(String(error));
      onError?.(normalizedError);
    }
  );
};

export const subscribeQuickNote = (
  uid: string,
  callback: (content: string | null, fromCache: boolean) => void,
  onError?: (e: Error) => void
): (() => void) => {
  const path = `users/${uid}/meta/settings`;
  const settingsRef = doc(db, "users", uid, "meta", "settings");
  return onSnapshot(
    settingsRef,
    { includeMetadataChanges: true },
    (snapshot) => {
      const content = snapshot.exists() && typeof snapshot.data().quickNote === "string"
        ? snapshot.data().quickNote as string
        : null;
      callback(content, snapshot.metadata.fromCache);
    },
    (error) => {
      const normalizedError = error instanceof Error ? error : new Error(String(error));
      console.error(`Firestore subscription failed at ${path}:`, normalizedError);
      onError?.(normalizedError);
    }
  );
};

export const subscribeWeekMetas = (
  uid: string,
  callback: (metas: Record<string, any>) => void,
  onError?: (e: Error) => void
): (() => void) => {
  const metasRef = doc(db, "users", uid, "meta", "weekMetas");
  return onSnapshot(
    metasRef,
    { includeMetadataChanges: true },
    (snapshot) => {
      if (snapshot.metadata.fromCache) return;
      callback(snapshot.exists() ? snapshot.data() : {});
    },
    (error) => {
      const normalizedError = error instanceof Error ? error : new Error(String(error));
      onError?.(normalizedError);
    }
  );
};

export const getWeeklyLeaderboardEntries = async (
  period: LeaderboardPeriod,
  periodStarting: string
): Promise<LeaderboardEntry[]> => {
  const collectionName = `${period}lyLeaderboard`;
  const leaderboardQuery = query(
    collection(db, collectionName),
    where('periodStarting', '==', periodStarting),
    orderBy('score', 'desc'),
    orderBy('completed', 'desc'),
    limit(5)
  );
  const snapshot = await getDocs(leaderboardQuery);
  return snapshot.docs.map((item) => item.data() as LeaderboardEntry);
};

export const getLeaderboardEntry = async (
  period: LeaderboardPeriod,
  uid: string
): Promise<LeaderboardEntry | null> => {
  const collectionName = `${period}lyLeaderboard`;
  const snapshot = await getDoc(doc(db, collectionName, uid));
  return snapshot.exists() ? snapshot.data() as LeaderboardEntry : null;
};

export const saveLeaderboardEntry = async (period: LeaderboardPeriod, entry: LeaderboardEntry): Promise<void> => {
  const collectionName = `${period}lyLeaderboard`;
  await setDoc(doc(db, collectionName, entry.uid), entry);
};

export const deleteLeaderboardEntry = async (period: LeaderboardPeriod, uid: string): Promise<void> => {
  const collectionName = `${period}lyLeaderboard`;
  await deleteDoc(doc(db, collectionName, uid));
};

export interface SharedScheduleSnapshot {
  ownerUid: string;
  ownerLabel?: string;
  startWeek: string;
  endWeek: string;
  plans: Plan[];
  startHour: number;
  endHour: number;
  scheduleViewMode?: 'hourly' | 'professional';
  language: AppSettings['language'];
  createdAt: string;
  expiresAt: Timestamp;
}

export interface SharedScheduleLink {
  id: string;
  ownerUid: string;
  ownerLabel?: string;
  startWeek: string;
  endWeek: string;
  createdAt: string;
  expiresAt: Timestamp;
}

const isExpiredShare = (expiresAt: Timestamp | Date | string | undefined): boolean => {
  if (!expiresAt) return true;
  const expiryMs = expiresAt instanceof Timestamp
    ? expiresAt.toMillis()
    : new Date(expiresAt).getTime();
  return Number.isFinite(expiryMs) ? Date.now() >= expiryMs : true;
};

export const createSharedSchedule = async (snapshot: SharedScheduleSnapshot): Promise<string> => {
  const shareId = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `share-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const cleanPlans = snapshot.plans.map((plan) => Object.fromEntries(
    Object.entries(plan).filter(([, value]) => value !== undefined)
  ) as Plan);
  const shareRef = doc(db, 'sharedSchedules', shareId);
  const ownerLinkRef = doc(db, 'users', snapshot.ownerUid, 'sharedSchedules', shareId);
  const batch = writeBatch(db);
  batch.set(shareRef, { ...snapshot, plans: cleanPlans });
  batch.set(ownerLinkRef, {
    id: shareId,
    ownerUid: snapshot.ownerUid,
    ownerLabel: snapshot.ownerLabel,
    startWeek: snapshot.startWeek,
    endWeek: snapshot.endWeek,
    createdAt: snapshot.createdAt,
    expiresAt: snapshot.expiresAt,
  });
  await batch.commit();
  return shareId;
};

export const deleteExpiredSharedSchedules = async (uid: string): Promise<void> => {
  const currentLinks = await getDocs(collection(db, 'users', uid, 'sharedSchedules'));
  const expiredIds = currentLinks.docs
    .map((item) => item.data() as SharedScheduleLink)
    .filter((link) => isExpiredShare(link.expiresAt))
    .map((link) => link.id);

  if (expiredIds.length === 0) return;

  const batch = writeBatch(db);
  expiredIds.forEach((shareId) => {
    batch.delete(doc(db, 'sharedSchedules', shareId));
    batch.delete(doc(db, 'users', uid, 'sharedSchedules', shareId));
  });
  await batch.commit();
};

export const subscribeSharedScheduleLinks = (
  uid: string,
  callback: (links: SharedScheduleLink[]) => void,
  onError?: (e: Error) => void
): (() => void) => {
  const linksCol = collection(db, 'users', uid, 'sharedSchedules');
  return onSnapshot(
    linksCol,
    async (snapshot) => {
      const links = snapshot.docs
        .map((item) => item.data() as SharedScheduleLink)
        .filter((link) => !isExpiredShare(link.expiresAt))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      const expiredIds = snapshot.docs
        .map((item) => item.data() as SharedScheduleLink)
        .filter((link) => isExpiredShare(link.expiresAt))
        .map((link) => link.id);

      if (expiredIds.length > 0) {
        try {
          const batch = writeBatch(db);
          expiredIds.forEach((shareId) => {
            batch.delete(doc(db, 'sharedSchedules', shareId));
            batch.delete(doc(db, 'users', uid, 'sharedSchedules', shareId));
          });
          await batch.commit();
        } catch (error) {
          console.warn('Unable to auto-delete expired shared links:', error);
        }
      }

      callback(links);
    },
    (error) => {
      const normalizedError = error instanceof Error ? error : new Error(String(error));
      onError?.(normalizedError);
    }
  );
};

export const updateSharedScheduleOwnerLabel = async (uid: string, shareId: string, ownerLabel: string): Promise<void> => {
  const batch = writeBatch(db);
  batch.update(doc(db, 'sharedSchedules', shareId), { ownerLabel });
  batch.update(doc(db, 'users', uid, 'sharedSchedules', shareId), { ownerLabel });
  await batch.commit();
};

export const getSharedSchedule = async (shareId: string): Promise<SharedScheduleSnapshot | null> => {
  const snapshot = await getDoc(doc(db, 'sharedSchedules', shareId));
  if (!snapshot.exists()) return null;
  const share = snapshot.data() as SharedScheduleSnapshot;
  if (isExpiredShare(share.expiresAt)) {
    try {
      await deleteDoc(doc(db, 'sharedSchedules', shareId));
    } catch (error) {
      console.warn('Unable to delete expired shared schedule:', error);
    }
    return null;
  }
  return share;
};

export const subscribeSharedSchedule = (
  shareId: string,
  callback: (snapshot: SharedScheduleSnapshot | null) => void,
  onError?: (error: Error) => void
): (() => void) => onSnapshot(
  // Shared schedules are intentionally readable without an authenticated user.
  doc(db, 'sharedSchedules', shareId),
  (snapshot) => callback(snapshot.exists() ? snapshot.data() as SharedScheduleSnapshot : null),
  (error) => onError?.(error instanceof Error ? error : new Error(String(error)))
);

export const deleteSharedSchedule = async (shareId: string): Promise<void> => {
  const ownerUid = auth.currentUser?.uid;
  if (!ownerUid) throw new Error('Bạn cần đăng nhập để hủy chia sẻ.');
  const batch = writeBatch(db);
  batch.delete(doc(db, 'sharedSchedules', shareId));
  batch.delete(doc(db, 'users', ownerUid, 'sharedSchedules', shareId));
  await batch.commit();
};
