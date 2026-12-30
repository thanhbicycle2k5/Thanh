import { Plan } from '../types';

export type SyncOperationType = 'create' | 'update' | 'delete';

export interface SyncQueueItem {
  id: string;
  uid: string | null;
  planId: string;
  type: SyncOperationType;
  plan?: Plan;
  basePlan?: Plan;
  timestamp: string;
  updatedAt: string;
  deviceId: string;
}

const SYNC_QUEUE_KEY = 'scheduler_sync_queue_v1';
const DEVICE_ID_KEY = 'scheduler_device_id_v1';

export const getDeviceId = (): string => {
  try {
    const storage = window.localStorage;
    const existing = storage.getItem(DEVICE_ID_KEY);
    if (existing) return existing;
    const next = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `device-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    storage.setItem(DEVICE_ID_KEY, next);
    return next;
  } catch {
    return 'device-fallback';
  }
};

export const normalizePlanForStorage = (plan: Partial<Plan>): Plan => {
  const now = new Date().toISOString();
  const safeDate = plan.date || now;
  const rawStartHour = typeof plan.startHour === 'number' && Number.isFinite(plan.startHour)
    ? plan.startHour
    : 0;
  const startHour = Math.min(23, Math.max(0, Math.trunc(rawStartHour)));
  const rawStartMinute = typeof plan.startMinute === 'number' && Number.isFinite(plan.startMinute)
    ? plan.startMinute
    : 0;
  const rawDuration = typeof plan.duration === 'number' && Number.isFinite(plan.duration)
    ? plan.duration
    : 1;
  const rawEndMinute = typeof plan.endMinute === 'number' && Number.isFinite(plan.endMinute)
    ? plan.endMinute
    : 0;
  const next: Plan = {
    ...plan,
    id: plan.id || `plan-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    title: plan.title || '',
    date: safeDate,
    startHour,
    startMinute: Math.min(55, Math.max(0, Math.round(rawStartMinute / 5) * 5)),
    endMinute: Math.min(55, Math.max(0, Math.round(rawEndMinute / 5) * 5)),
    duration: Math.min(12, Math.max(1, Math.round(rawDuration))),
    color: plan.color || 'yellow',
    notes: plan.notes || undefined,
    isSkipped: typeof plan.isSkipped === 'boolean' ? plan.isSkipped : undefined,
    reminderMinutes: typeof plan.reminderMinutes === 'number' ? plan.reminderMinutes : 0,
    applyMode: plan.applyMode || 'none',
    applyDays: plan.applyDays || undefined,
    applyWeekInterval: typeof plan.applyWeekInterval === 'number' ? plan.applyWeekInterval : undefined,
    applyWeekDays: plan.applyWeekDays || undefined,
    applyUntil: plan.applyUntil || undefined,
    recurrenceGroupId: plan.recurrenceGroupId || undefined,
    createdAt: plan.createdAt || now,
    updatedAt: plan.updatedAt || now,
    deviceId: plan.deviceId || getDeviceId(),
    syncStatus: plan.syncStatus || 'pending',
    version: typeof plan.version === 'number' ? plan.version : 1,
  };

  return next;
};

export const markPlanForSync = (plan: Partial<Plan>): Plan => {
  const now = new Date().toISOString();
  const normalized = normalizePlanForStorage(plan);
  const createdAt = normalized.createdAt || now;
  const version = (typeof normalized.version === 'number' ? normalized.version : 0) + 1;

  return {
    ...normalized,
    createdAt,
    updatedAt: now,
    serverUpdatedAt: undefined,
    deviceId: normalized.deviceId || getDeviceId(),
    syncStatus: 'pending',
    version,
  };
};

export const getSyncQueue = (): SyncQueueItem[] => {
  try {
    const raw = window.localStorage.getItem(SYNC_QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

export const getPendingPlanSyncOperations = (uid: string): SyncQueueItem[] => (
  getSyncQueue().filter((entry) => entry.uid === uid)
);

export const shouldMigrateGuestPlansToAccount = (
  localAccountPlans: readonly Plan[],
  cloudAccountPlans: readonly Plan[],
  hasPendingAccountPlanSync = false,
): boolean => (
  !hasPendingAccountPlanSync
  && localAccountPlans.length === 0
  && cloudAccountPlans.length === 0
);

export const hasQueuedOperations = (uid: string): boolean => {
  return getPendingPlanSyncOperations(uid).length > 0;
};

const saveSyncQueue = (queue: SyncQueueItem[]) => {
  window.localStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(queue));
};

export const enqueueSyncOperation = (
  uid: string | null,
  type: SyncOperationType,
  plan?: Plan,
  planIdOverride?: string,
  basePlan?: Plan,
): string => {
  const queue = getSyncQueue();
  const planId = planIdOverride || plan?.id || `queued-${Date.now()}`;
  const timestamp = new Date().toISOString();
  const previous = queue.find((entry) => entry.uid === uid && entry.planId === planId && entry.type === type);
  const item: SyncQueueItem = {
    id: `${planId}-${timestamp}-${Math.random().toString(16).slice(2)}`,
    uid,
    planId,
    type,
    plan: plan ? markPlanForSync(plan) : undefined,
    basePlan: previous?.basePlan ?? basePlan,
    timestamp,
    updatedAt: timestamp,
    deviceId: getDeviceId(),
  };

  const filtered = queue.filter((entry) => !(entry.uid === uid && entry.planId === planId && entry.type === type));
  filtered.push(item);
  saveSyncQueue(filtered);
  return item.id;
};

export const clearQueuedOperation = (uid: string | null, operationId: string): void => {
  const queue = getSyncQueue().filter((entry) => !(entry.uid === uid && entry.id === operationId));
  saveSyncQueue(queue);
};

const getPlanSyncTimestamp = (plan: Plan): number => {
  const timestamp = plan.serverUpdatedAt || plan.updatedAt || plan.createdAt || '';
  const parsed = new Date(timestamp).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
};

export const mergePlans = (localPlans: Plan[], remotePlans: Plan[]): Plan[] => {
  const merged = new Map<string, Plan>();

  [...localPlans, ...remotePlans].forEach((plan) => {
    const current = merged.get(plan.id);
    if (!current) {
      merged.set(plan.id, normalizePlanForStorage(plan));
      return;
    }

    const currentUpdated = getPlanSyncTimestamp(current);
    const incomingUpdated = getPlanSyncTimestamp(plan);
    const currentVersion = typeof current.version === 'number' ? current.version : 0;
    const incomingVersion = typeof plan.version === 'number' ? plan.version : 0;

    let winner: Plan = current;
    if (incomingUpdated > currentUpdated) {
      winner = plan;
    } else if (incomingUpdated === currentUpdated && incomingVersion > currentVersion) {
      winner = plan;
    } else if (incomingUpdated === currentUpdated && incomingVersion === currentVersion) {
      const incomingDevice = plan.deviceId ?? '';
      const currentDevice = current.deviceId ?? '';
      if (incomingDevice && incomingDevice !== currentDevice && incomingDevice > currentDevice) {
        winner = plan;
      }
    }

    const completedPlan = current.color === 'green'
      ? current
      : plan.color === 'green'
        ? plan
        : undefined;
    const explicitUncomplete = [current, plan].find((candidate) =>
      candidate.color !== 'green'
      && (candidate.syncStatus === 'pending' || candidate.serverUpdatedAt !== undefined)
    );
    const explicitSkip = [current, plan].some((candidate) =>
      candidate.isSkipped === true
      && (candidate.syncStatus === 'pending' || candidate.serverUpdatedAt !== undefined)
    );
    if (completedPlan && !explicitUncomplete && !explicitSkip) {
      winner = {
        ...winner,
        color: 'green',
        isSkipped: false,
      };
    }

    merged.set(plan.id, normalizePlanForStorage(winner));
  });

  return Array.from(merged.values()).sort((a, b) => {
    const left = new Date(a.date).getTime();
    const right = new Date(b.date).getTime();
    return left - right;
  });
};

export const reconcilePlans = (
  localPlans: Plan[],
  remotePlans: Plan[],
  pendingOperations: readonly SyncQueueItem[] = [],
): Plan[] => {
  const reconciled = new Map(mergePlans([], remotePlans).map((plan) => [plan.id, plan]));
  const localById = new Map(localPlans.map((plan) => [plan.id, plan]));

  pendingOperations.forEach((operation) => {
    if (operation.type === 'delete') {
      reconciled.delete(operation.planId);
      return;
    }

    const localPlan = localById.get(operation.planId) ?? operation.plan;
    if (!localPlan) return;

    const remotePlan = reconciled.get(operation.planId);
    const pendingPlan = remotePlan && operation.basePlan
      ? mergePlanChanges(operation.basePlan, localPlan, remotePlan)
      : localPlan;
    reconciled.set(operation.planId, pendingPlan);
  });

  return mergePlans([], Array.from(reconciled.values()));
};

const PLAN_CONTENT_FIELDS = [
  'title',
  'date',
  'startHour',
  'startMinute',
  'endMinute',
  'duration',
  'color',
  'notes',
  'isSkipped',
  'tags',
  'reminderMinutes',
  'applyMode',
  'applyDays',
  'applyWeekInterval',
  'applyWeekDays',
  'applyUntil',
  'recurrenceGroupId',
  'tags',
  'cosmicStarAwardedAt',
  'deletedAt',
] as const satisfies readonly (keyof Plan)[];

export const getUnconfirmedLocalPlans = (localPlans: Plan[], cloudPlans: Plan[]): Plan[] => {
  const cloudPlansById = new Map(cloudPlans.map((plan) => [plan.id, plan]));

  return localPlans.filter((localPlan) => {
    if (localPlan.syncStatus !== 'pending' || localPlan.serverUpdatedAt) return false;

    const cloudPlan = cloudPlansById.get(localPlan.id);
    if (!cloudPlan) return true;

    const contentChanged = PLAN_CONTENT_FIELDS.some(
      (field) => JSON.stringify(localPlan[field]) !== JSON.stringify(cloudPlan[field])
    );
    if (!contentChanged) return false;

    const localVersion = localPlan.version ?? 0;
    const cloudVersion = cloudPlan.version ?? 0;
    const localUpdatedAt = new Date(localPlan.updatedAt ?? 0).getTime();
    const cloudUpdatedAt = new Date(cloudPlan.updatedAt ?? 0).getTime();
    return localVersion > cloudVersion || localUpdatedAt > cloudUpdatedAt;
  });
};

export const mergePlanChanges = (basePlan: Plan, updatedPlan: Plan, latestPlan: Plan): Plan => {
  const merged = { ...latestPlan };
  const updatedTimestamp = getPlanSyncTimestamp(updatedPlan);
  const latestTimestamp = getPlanSyncTimestamp(latestPlan);
  const updatedVersion = typeof updatedPlan.version === 'number' ? updatedPlan.version : 0;
  const latestVersion = typeof latestPlan.version === 'number' ? latestPlan.version : 0;
  const updateIsNewer = updatedVersion > latestVersion
    || (
      updatedVersion === latestVersion
      && updatedTimestamp > latestTimestamp
      && (!latestPlan.serverUpdatedAt || !!updatedPlan.serverUpdatedAt)
    );

  PLAN_CONTENT_FIELDS.forEach((field) => {
    if (JSON.stringify(basePlan[field]) === JSON.stringify(updatedPlan[field])) return;
    const changedOnLatest = JSON.stringify(basePlan[field]) !== JSON.stringify(latestPlan[field]);
    if (changedOnLatest && !updateIsNewer) return;

    const value = updatedPlan[field];
    if (value === undefined) {
      Object.assign(merged, { [field]: undefined });
    } else {
      Object.assign(merged, { [field]: value });
    }
  });

  const completedPlan = updatedPlan.color === 'green'
    ? updatedPlan
    : latestPlan.color === 'green'
      ? latestPlan
      : undefined;
  const explicitUncomplete = updatedPlan.color !== 'green'
    && (updatedPlan.syncStatus === 'pending' || updatedPlan.serverUpdatedAt !== undefined);
  const explicitSkip = updatedPlan.isSkipped === true
    && (updatedPlan.syncStatus === 'pending' || updatedPlan.serverUpdatedAt !== undefined);
  if (completedPlan && !explicitUncomplete && !explicitSkip) {
    merged.color = 'green';
    merged.isSkipped = false;
  }

  return {
    ...merged,
    createdAt: latestPlan.createdAt ?? basePlan.createdAt ?? updatedPlan.createdAt,
    updatedAt: updateIsNewer ? updatedPlan.updatedAt : latestPlan.updatedAt ?? updatedPlan.updatedAt,
    serverUpdatedAt: updateIsNewer ? undefined : latestPlan.serverUpdatedAt,
    deviceId: updateIsNewer ? updatedPlan.deviceId ?? latestPlan.deviceId : latestPlan.deviceId ?? updatedPlan.deviceId,
    syncStatus: updatedPlan.syncStatus ?? latestPlan.syncStatus,
    version: Math.max(latestPlan.version ?? 0, updatedPlan.version ?? 0) + 1,
  };
};

export interface PlanUndoChanges {
  plans: Plan[];
  plansToSave: Array<{ plan: Plan; basePlan: Plan }>;
  planIdsToDelete: string[];
}

export const undoLatestPlanChanges = (
  beforePlans: Plan[],
  afterPlans: Plan[],
  currentPlans: Plan[],
  deviceId: string,
  updatedAt = new Date().toISOString(),
): PlanUndoChanges => {
  const beforeById = new Map(beforePlans.map((plan) => [plan.id, plan]));
  const afterById = new Map(afterPlans.map((plan) => [plan.id, plan]));
  const currentById = new Map(currentPlans.map((plan) => [plan.id, plan]));
  const restoredById = new Map(currentById);
  const plansToSave: PlanUndoChanges['plansToSave'] = [];
  const planIdsToDelete: string[] = [];

  new Set([...beforeById.keys(), ...afterById.keys()]).forEach((id) => {
    const before = beforeById.get(id);
    const after = afterById.get(id);
    const current = currentById.get(id);

    if (!before && after) {
      restoredById.delete(id);
      planIdsToDelete.push(id);
      return;
    }

    if (before && !after) {
      if (!current) {
        const restoredPlan: Plan = {
          ...before,
          updatedAt,
          deviceId,
          syncStatus: 'pending',
          version: (before.version ?? 0) + 1,
        };
        restoredById.set(id, restoredPlan);
        plansToSave.push({ plan: restoredPlan, basePlan: before });
      }
      return;
    }

    if (!before || !after || !current) return;

    const actionChangedContent = PLAN_CONTENT_FIELDS.some(
      (field) => JSON.stringify(before[field]) !== JSON.stringify(after[field])
    );
    if (!actionChangedContent) return;

    const restoredPlan: Plan = {
      ...mergePlanChanges(after, before, current),
      updatedAt,
      deviceId,
      syncStatus: 'pending',
      version: Math.max(before.version ?? 0, after.version ?? 0, current.version ?? 0) + 1,
    };
    restoredById.set(id, restoredPlan);
    plansToSave.push({ plan: restoredPlan, basePlan: after });
  });

  return {
    plans: mergePlans([], Array.from(restoredById.values())),
    plansToSave,
    planIdsToDelete,
  };
};

export const flushSyncQueue = async (
  uid: string,
  savePlan: (plan: Plan, basePlan?: Plan) => Promise<void | Plan>,
  deletePlan: (id: string) => Promise<void>,
  onError?: (error: unknown, operation: SyncQueueItem) => void,
): Promise<void> => {
  const queue = getSyncQueue().filter((entry) => entry.uid === uid);
  if (!queue.length) return;

  for (const entry of queue) {
    try {
      if (entry.type === 'delete') {
        await deletePlan(entry.planId);
      } else if (entry.plan) {
        await savePlan(entry.plan, entry.basePlan);
      }
    } catch (error) {
      onError?.(error, entry);
      continue;
    }

    saveSyncQueue(getSyncQueue().filter((queuedEntry) => !(queuedEntry.uid === uid && queuedEntry.id === entry.id)));
  }
};
