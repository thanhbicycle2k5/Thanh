import { Plan, AppSettings, Alarm } from '../types';

export const defaultSettings: AppSettings = {
  displayName: '',
  language: 'en',
  theme: 'light',
  musicEnabled: false,
  musicVolume: 0.3,
  musicTrackId: 'lofi2',
  musicPlaybackMode: 'loop_all',
  customMusicDataUrl: '',
  customMusicName: '',
  notificationsEnabled: false,
  notificationSound: 'bird',
  startHour: 7,
  endHour: 22,
  boardOpacity: 1,
  catNewsEnabled: false,
  catColor: 'yellow',
  gymRestEnabled: false,
  gymRestDurationSeconds: 60,
  gymRestSoundEnabled: true,
  gymRestVibrationEnabled: true,
  showLunarCalendar: true,
  desktopSidebarEnabled: true,
  desktopFontSize: 'medium',
  desktopKeyboardShortcutsEnabled: true,
  weekTransitionEffect: 'slide',
  aiProvider: 'auto',
  localAIModel: 'qwen3:4b',
  streakBest: 0,
  streakDays: [],
  cosmicStarsEarned: 0,
  alarms: [],
};

type PendingSyncScope = 'plans' | 'week_meta' | 'settings';
const PLANS_KEY = 'chronos_excel_plans';
const DELETED_PLANS_KEY = 'chronos_deleted_plans';
const keyFor = (key: string, uid?: string | null) => uid ? `${key}_${uid}` : key;
const pendingSyncKey = (uid?: string | null, scope?: PendingSyncScope) => {
  const base = 'chronos_pending_sync';
  return scope ? keyFor(`${base}_${scope}`, uid) : keyFor(base, uid);
};
const themeKey = 'chronos_theme';

export type DeletedPlanRecord = {
  id: string;
  deletedAt: string;
  isSynced: boolean;
};

const nowIso = () => new Date().toISOString();

const isBackgroundConfig = (value: any): value is AppSettings['backgroundConfig'] => {
  return (
    value &&
    typeof value === 'object' &&
    (value.type === 'color' || value.type === 'gradient' || value.type === 'image') &&
    typeof value.value === 'string' &&
    (value.opacity === undefined || (typeof value.opacity === 'number' && Number.isFinite(value.opacity)))
  );
};

const normalizeAlarms = (value: unknown): Alarm[] => {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item): Alarm[] => {
    if (!item || typeof item !== 'object') return [];
    const alarm = item as Partial<Alarm>;
    if (
      typeof alarm.id !== 'string' ||
      typeof alarm.label !== 'string' ||
      typeof alarm.time !== 'string' ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(alarm.time) ||
      typeof alarm.enabled !== 'boolean'
    ) return [];
    const repeatDays = Array.isArray(alarm.repeatDays)
      ? [...new Set(alarm.repeatDays.filter((day): day is number =>
          Number.isInteger(day) && day >= 0 && day <= 6
        ))].sort((a, b) => a - b)
      : [];
    const oneTimeAt = typeof alarm.oneTimeAt === 'string' && !Number.isNaN(Date.parse(alarm.oneTimeAt))
      ? alarm.oneTimeAt
      : undefined;
    return [{
      id: alarm.id,
      label: alarm.label,
      time: alarm.time,
      repeatDays,
      enabled: alarm.enabled,
      ...(oneTimeAt ? { oneTimeAt } : {}),
      ...(alarm.timerMode === 'clock' || alarm.timerMode === 'countdown'
        ? { timerMode: alarm.timerMode }
        : {}),
    }];
  });
};

export const normalizeSettings = (raw: any): AppSettings => {
  const obj = raw && typeof raw === 'object' ? raw : {};

  const normalized: AppSettings = {
    displayName: typeof obj.displayName === 'string' ? obj.displayName : defaultSettings.displayName,
    language: obj.language === 'vi' ? 'vi' : 'en',
    theme: obj.theme === 'dark' ? 'dark' : 'light',
    musicEnabled: typeof obj.musicEnabled === 'boolean' ? obj.musicEnabled : defaultSettings.musicEnabled,
    musicVolume: typeof obj.musicVolume === 'number' && !Number.isNaN(obj.musicVolume) ? obj.musicVolume : defaultSettings.musicVolume,
    musicTrackId: typeof obj.musicTrackId === 'string' ? obj.musicTrackId : defaultSettings.musicTrackId,
    musicPlaybackMode: obj.musicPlaybackMode === 'play_once' || obj.musicPlaybackMode === 'loop_one' || obj.musicPlaybackMode === 'loop_all' || obj.musicPlaybackMode === 'shuffle' ? obj.musicPlaybackMode : defaultSettings.musicPlaybackMode,
    customMusicDataUrl: typeof obj.customMusicDataUrl === 'string' ? obj.customMusicDataUrl : defaultSettings.customMusicDataUrl,
    customMusicName: typeof obj.customMusicName === 'string' ? obj.customMusicName : defaultSettings.customMusicName,
    notificationsEnabled: typeof obj.notificationsEnabled === 'boolean' ? obj.notificationsEnabled : defaultSettings.notificationsEnabled,
    notificationSound: obj.notificationSound === 'none' || obj.notificationSound === 'bird' || obj.notificationSound === 'wind' || obj.notificationSound === 'bell' || obj.notificationSound === 'chime' ? obj.notificationSound : defaultSettings.notificationSound,
    startHour: typeof obj.startHour === 'number' && Number.isInteger(obj.startHour) ? obj.startHour : defaultSettings.startHour,
    endHour: typeof obj.endHour === 'number' && Number.isInteger(obj.endHour) ? obj.endHour : defaultSettings.endHour,
    backgroundConfig: isBackgroundConfig(obj.backgroundConfig)
      ? {
          ...obj.backgroundConfig,
          opacity: obj.backgroundConfig.opacity === undefined
            ? 1
            : Math.min(1, Math.max(0, obj.backgroundConfig.opacity)),
        }
      : undefined,
    boardOpacity: typeof obj.boardOpacity === 'number' && !Number.isNaN(obj.boardOpacity)
      ? Math.min(1, Math.max(0, obj.boardOpacity))
      : 1,
    catEnabled: typeof obj.catEnabled === 'boolean' ? obj.catEnabled : true,
    catNewsEnabled: typeof obj.catNewsEnabled === 'boolean' ? obj.catNewsEnabled : defaultSettings.catNewsEnabled,
    gymRestEnabled: typeof obj.gymRestEnabled === 'boolean' ? obj.gymRestEnabled : defaultSettings.gymRestEnabled,
    gymRestDurationSeconds: typeof obj.gymRestDurationSeconds === 'number' && Number.isInteger(obj.gymRestDurationSeconds) ? obj.gymRestDurationSeconds : defaultSettings.gymRestDurationSeconds,
    gymRestSoundEnabled: typeof obj.gymRestSoundEnabled === 'boolean' ? obj.gymRestSoundEnabled : defaultSettings.gymRestSoundEnabled,
    gymRestVibrationEnabled: typeof obj.gymRestVibrationEnabled === 'boolean' ? obj.gymRestVibrationEnabled : defaultSettings.gymRestVibrationEnabled,
    showLunarCalendar: typeof obj.showLunarCalendar === 'boolean' ? obj.showLunarCalendar : defaultSettings.showLunarCalendar,
    desktopSidebarEnabled: typeof obj.desktopSidebarEnabled === 'boolean' ? obj.desktopSidebarEnabled : defaultSettings.desktopSidebarEnabled,
    desktopFontSize: obj.desktopFontSize === 'small' || obj.desktopFontSize === 'medium' || obj.desktopFontSize === 'large' ? obj.desktopFontSize : defaultSettings.desktopFontSize,
    desktopKeyboardShortcutsEnabled: typeof obj.desktopKeyboardShortcutsEnabled === 'boolean' ? obj.desktopKeyboardShortcutsEnabled : defaultSettings.desktopKeyboardShortcutsEnabled,
    catColor: obj.catColor === 'orange' || obj.catColor === 'pink' || obj.catColor === 'blue' || obj.catColor === 'green' || obj.catColor === 'purple' || obj.catColor === 'yellow' || obj.catColor === 'teal' || obj.catColor === 'red' || obj.catColor === 'gray' || obj.catColor === 'black' || obj.catColor === 'white' ? obj.catColor : defaultSettings.catColor,
    weekTransitionEffect: obj.weekTransitionEffect === 'none' || obj.weekTransitionEffect === 'fade' || obj.weekTransitionEffect === 'slide' ? obj.weekTransitionEffect : defaultSettings.weekTransitionEffect,
    aiProvider: obj.aiProvider === 'local' || obj.aiProvider === 'device' || obj.aiProvider === 'gemini' || obj.aiProvider === 'auto' ? obj.aiProvider : defaultSettings.aiProvider,
    localAIModel: obj.localAIModel === 'qwen3:1.7b' || obj.localAIModel === 'qwen3:4b' ? obj.localAIModel : defaultSettings.localAIModel,
    streakBest: typeof obj.streakBest === 'number' && Number.isInteger(obj.streakBest) && obj.streakBest >= 0
      ? obj.streakBest
      : defaultSettings.streakBest,
    streakDays: Array.isArray(obj.streakDays)
      ? [...new Set<string>(obj.streakDays.filter((day: unknown): day is string => typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day)))].sort()
      : defaultSettings.streakDays,
    cosmicStarsEarned: typeof obj.cosmicStarsEarned === 'number'
      && Number.isInteger(obj.cosmicStarsEarned)
      && obj.cosmicStarsEarned >= 0
      ? obj.cosmicStarsEarned
      : defaultSettings.cosmicStarsEarned,
    alarms: normalizeAlarms(obj.alarms),
  };

  if (typeof obj.updatedAt === 'string' && !Number.isNaN(new Date(obj.updatedAt).getTime())) {
    normalized.updatedAt = obj.updatedAt;
  }

  return normalized;
};

export const getSettingsTimestamp = (settings?: Partial<AppSettings> | null): number => {
  if (!settings || typeof settings.updatedAt !== 'string') return 0;
  const ts = new Date(settings.updatedAt).getTime();
  return Number.isNaN(ts) ? 0 : ts;
};

const mergeStreakSettings = (...settingsList: Array<Partial<AppSettings>>): Partial<AppSettings> => {
  const normalized = settingsList.map(normalizeSettings);
  return {
    streakBest: Math.max(...normalized.map((settings) => settings.streakBest)),
    streakDays: [...new Set(normalized.flatMap((settings) => settings.streakDays))].sort(),
  };
};

const countNonDefaultSettings = (settings: Partial<AppSettings>): number => {
  const normalized = normalizeSettings(settings);
  return Object.entries(defaultSettings).reduce((count, [key, value]) => {
    const current = (normalized as any)[key];
    if (key === 'updatedAt') return count;
    if (JSON.stringify(current) !== JSON.stringify(value)) {
      return count + 1;
    }
    return count;
  }, 0);
};

export const mergeSettingsForSync = (localSettings?: Partial<AppSettings> | null, remoteSettings?: Partial<AppSettings> | null): AppSettings => {
  const local = normalizeSettings(localSettings ?? {});
  const remote = normalizeSettings(remoteSettings ?? {});
  const localTs = getSettingsTimestamp(localSettings);
  const remoteTs = getSettingsTimestamp(remoteSettings);

  if (!localTs && !remoteTs) {
    const localCustomScore = countNonDefaultSettings(localSettings ?? {});
    const remoteCustomScore = countNonDefaultSettings(remoteSettings ?? {});

    if (localCustomScore === 0 && remoteCustomScore > 0) {
      return normalizeSettings({ ...defaultSettings, ...remote, updatedAt: remote.updatedAt ?? new Date().toISOString() });
    }

    if (remoteCustomScore === 0 && localCustomScore > 0) {
      return normalizeSettings({ ...defaultSettings, ...local, updatedAt: local.updatedAt ?? new Date().toISOString() });
    }

    return normalizeSettings({ ...defaultSettings, ...local, ...remote, updatedAt: local.updatedAt ?? remote.updatedAt ?? new Date().toISOString() });
  }

  const winner = localTs > remoteTs ? local : remote;
  return normalizeSettings({
    ...defaultSettings,
    ...local,
    ...remote,
    ...winner,
    ...mergeStreakSettings(local, remote),
    updatedAt: winner.updatedAt ?? new Date().toISOString(),
  });
};

export const mergeSettingsChanges = (
  baseSettings: Partial<AppSettings>,
  updatedSettings: Partial<AppSettings>,
  latestSettings: Partial<AppSettings>,
): AppSettings => {
  const base = normalizeSettings(baseSettings);
  const updated = normalizeSettings(updatedSettings);
  const changes: Partial<AppSettings> = {};

  new Set([...Object.keys(base), ...Object.keys(updated)]).forEach((rawKey) => {
    if (rawKey === 'updatedAt') return;
    const key = rawKey as keyof AppSettings;
    if (JSON.stringify(base[key]) !== JSON.stringify(updated[key])) {
      Object.assign(changes, { [key]: updated[key] });
    }
  });

  return normalizeSettings({
    ...normalizeSettings(latestSettings),
    ...changes,
    ...mergeStreakSettings(latestSettings, updatedSettings),
    updatedAt: updated.updatedAt ?? normalizeSettings(latestSettings).updatedAt,
  });
};

const FIRED_NOTIFICATION_IDS_KEY = 'chronos_fired_notification_ids';

export const storage = {
  getPlans: (uid?: string | null): Plan[] => {
    try {
      const data = localStorage.getItem(keyFor(PLANS_KEY, uid));
      return data ? JSON.parse(data) : [];
    } catch (e) {
      console.error('Failed to load plans', e);
      return [];
    }
  },
  setPendingSync: (uid: string, scope: PendingSyncScope, pending: boolean) => {
    if (!uid) return;
    if (pending) {
      localStorage.setItem(pendingSyncKey(uid, scope), '1');
    } else {
      localStorage.removeItem(pendingSyncKey(uid, scope));
    }
  },
  hasPendingSyncFor: (uid: string | null | undefined, scope: PendingSyncScope) => {
    if (!uid) return false;
    return localStorage.getItem(pendingSyncKey(uid, scope)) === '1';
  },
  savePlans: (plans: Plan[], uid?: string | null, markPending = true) => {
    const stamped = plans.map((plan) => ({
      ...plan,
      updatedAt: plan.updatedAt ?? nowIso(),
      isSynced: plan.isSynced ?? !markPending,
    }));
    localStorage.setItem(keyFor(PLANS_KEY, uid), JSON.stringify(stamped));
    if (uid && markPending) {
      localStorage.setItem(pendingSyncKey(uid, 'plans'), '1');
    }
  },
  getDeletedPlans: (uid?: string | null): DeletedPlanRecord[] => {
    try {
      const data = localStorage.getItem(keyFor(DELETED_PLANS_KEY, uid));
      return data ? JSON.parse(data) : [];
    } catch (e) {
      console.error('Failed to load deleted plans', e);
      return [];
    }
  },
  saveDeletedPlans: (deletedPlans: DeletedPlanRecord[], uid?: string | null, markPending = true) => {
    const stamped = deletedPlans.map((deletedPlan) => ({
      ...deletedPlan,
      isSynced: deletedPlan.isSynced ?? !markPending,
    }));
    localStorage.setItem(keyFor(DELETED_PLANS_KEY, uid), JSON.stringify(stamped));
    if (uid && markPending) {
      localStorage.setItem(pendingSyncKey(uid, 'plans'), '1');
    }
  },
  getWeekMetas: (uid?: string | null): Record<string, any> => {
    try {
      const data = localStorage.getItem(keyFor('chronos_week_meta', uid));
      return data ? JSON.parse(data) : {};
    } catch (e) {
      return {};
    }
  },
  saveWeekMeta: (weekStart: string, meta: any, uid?: string | null, markPending = true) => {
    const metas = storage.getWeekMetas(uid);
    metas[weekStart] = { ...metas[weekStart], ...meta };
    localStorage.setItem(keyFor('chronos_week_meta', uid), JSON.stringify(metas));
    if (uid && markPending) {
      localStorage.setItem(pendingSyncKey(uid, 'week_meta'), '1');
    }
  },
  getSettings: (uid?: string | null): AppSettings => {
    try {
      const data = localStorage.getItem(keyFor('chronos_settings', uid));
      const parsed = data ? JSON.parse(data) : {};
      return normalizeSettings({ ...defaultSettings, ...parsed });
    } catch (e) {
      return defaultSettings;
    }
  },
  hasStoredSettings: (uid?: string | null) => {
    return localStorage.getItem(keyFor('chronos_settings', uid)) !== null;
  },
  saveSettings: (settings: Partial<AppSettings>, uid?: string | null, markPending = true) => {
    const current = storage.getSettings(uid);
    const normalized = normalizeSettings({
      ...current,
      ...settings,
      updatedAt: settings.updatedAt ?? current.updatedAt ?? nowIso(),
    });
    localStorage.setItem(keyFor('chronos_settings', uid), JSON.stringify(normalized));
    localStorage.setItem(themeKey, normalized.theme);
    if (uid && markPending) {
      localStorage.setItem(pendingSyncKey(uid, 'settings'), '1');
    }
  },
  addPlan: (plan: Plan, uid?: string | null) => {
    const plans = storage.getPlans(uid);
    storage.savePlans([
      ...plans,
      {
        ...plan,
        updatedAt: nowIso(),
        isSynced: false,
      },
    ], uid);
  },
  updatePlan: (updatedPlan: Plan, uid?: string | null) => {
    const plans = storage.getPlans(uid);
    storage.savePlans(plans.map((p) => p.id === updatedPlan.id ? {
      ...updatedPlan,
      updatedAt: nowIso(),
      isSynced: false,
    } : p), uid);
  },
  deletePlan: (id: string, uid?: string | null) => {
    const plans = storage.getPlans(uid);
    const deletedAt = nowIso();
    const deletedPlans = storage.getDeletedPlans(uid);
    storage.savePlans(plans.filter((p) => p.id !== id), uid);
    storage.saveDeletedPlans([
      ...deletedPlans.filter((d) => d.id !== id),
      { id, deletedAt, isSynced: false },
    ], uid);
  },
  markPlansSynced: (planIds: string[], uid?: string | null) => {
    const plans = storage.getPlans(uid);
    storage.savePlans(plans.map((plan) => planIds.includes(plan.id) ? { ...plan, isSynced: true } : plan), uid, false);
  },
  clearSyncedDeletedPlans: (uid?: string | null, force = false) => {
    const deletedPlans = storage.getDeletedPlans(uid);
    const remaining = force ? [] : deletedPlans.filter((d) => !d.isSynced);
    storage.saveDeletedPlans(remaining, uid, false);
  },
  getFiredNotificationIds: (uid?: string | null): string[] => {
    try {
      const data = localStorage.getItem(keyFor(FIRED_NOTIFICATION_IDS_KEY, uid));
      return data ? JSON.parse(data) : [];
    } catch (e) {
      console.error('Failed to load fired notification ids', e);
      return [];
    }
  },
  addFiredNotificationId: (notificationId: string, uid?: string | null) => {
    const ids = storage.getFiredNotificationIds(uid);
    if (!ids.includes(notificationId)) {
      ids.push(notificationId);
      localStorage.setItem(keyFor(FIRED_NOTIFICATION_IDS_KEY, uid), JSON.stringify(ids));
    }
  },
  hasPendingSync: (uid?: string | null) => {
    if (!uid) {
      return false;
    }
    return (
      localStorage.getItem(pendingSyncKey(uid, 'plans')) === '1' ||
      localStorage.getItem(pendingSyncKey(uid, 'week_meta')) === '1' ||
      localStorage.getItem(pendingSyncKey(uid, 'settings')) === '1'
    );
  },
  clearPendingSync: (uid?: string | null, scope?: PendingSyncScope) => {
    if (!uid) {
      return;
    }
    if (scope) {
      localStorage.removeItem(pendingSyncKey(uid, scope));
      return;
    }
    localStorage.removeItem(pendingSyncKey(uid, 'plans'));
    localStorage.removeItem(pendingSyncKey(uid, 'week_meta'));
    localStorage.removeItem(pendingSyncKey(uid, 'settings'));
  },
  clearFiredNotificationIds: (uid?: string | null) => {
    localStorage.removeItem(keyFor(FIRED_NOTIFICATION_IDS_KEY, uid));
  },
  resetUserData: (uid?: string | null) => {
    const emptySettings = normalizeSettings(defaultSettings);
    const scopedKeys = [
      keyFor('chronos_settings', uid),
      keyFor(PLANS_KEY, uid),
      keyFor('chronos_week_meta', uid),
      keyFor(DELETED_PLANS_KEY, uid),
      keyFor(FIRED_NOTIFICATION_IDS_KEY, uid),
      pendingSyncKey(uid, 'plans'),
      pendingSyncKey(uid, 'week_meta'),
      pendingSyncKey(uid, 'settings'),
    ];

    scopedKeys.forEach((key) => localStorage.removeItem(key));
    localStorage.setItem(keyFor('chronos_settings', uid), JSON.stringify(emptySettings));
    localStorage.setItem(themeKey, emptySettings.theme);
    localStorage.setItem(keyFor(PLANS_KEY, uid), JSON.stringify([]));
    localStorage.setItem(keyFor('chronos_week_meta', uid), JSON.stringify({}));
  }
};
