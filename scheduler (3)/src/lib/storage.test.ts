import test from 'node:test';
import assert from 'node:assert/strict';

import { defaultSettings, mergeSettingsChanges, mergeSettingsForSync, normalizeSettings } from './storage';
import { clearQueuedOperation, enqueueSyncOperation, flushSyncQueue, getPendingPlanSyncOperations, getUnconfirmedLocalPlans, markPlanForSync, mergePlanChanges, mergePlans, reconcilePlans, shouldMigrateGuestPlansToAccount, undoLatestPlanChanges, normalizePlanForStorage } from './sync';
import { calculateStreak, getCompletedDayKeys } from './streak';
import { Plan } from '../types';

test('invalid grid fields are normalized before rendering', () => {
  const normalized = normalizePlanForStorage({
    id: 'invalid-grid-fields',
    title: 'Task',
    date: '2026-12-20',
    startHour: 24,
    startMinute: 75,
    endMinute: 27,
    duration: 99,
    color: 'yellow',
  });

  assert.equal(normalized.startHour, 23);
  assert.equal(normalized.startMinute, 55);
  assert.equal(normalized.endMinute, 25);
  assert.equal(normalized.duration, 12);
});

test('guest tasks migrate only into an account without local, cloud, or pending tasks', () => {
  const guestTask: Plan = {
    id: 'guest-task',
    title: 'Guest task',
    date: '2026-12-30',
    startHour: 9,
    duration: 1,
    color: 'yellow',
  };
  const accountTask: Plan = { ...guestTask, id: 'account-task' };

  assert.equal(shouldMigrateGuestPlansToAccount([], []), true);
  assert.equal(shouldMigrateGuestPlansToAccount([accountTask], []), false);
  assert.equal(shouldMigrateGuestPlansToAccount([], [accountTask]), false);
  assert.equal(shouldMigrateGuestPlansToAccount([], [], true), false);
  assert.equal(shouldMigrateGuestPlansToAccount([], [guestTask], false), false);
});

test('phone and desktop preserve moved/completed task fields', () => {
  const normalized = normalizePlanForStorage({
    id: 'cross-device-task',
    title: 'Synced task',
    date: '2026-12-12',
    startHour: 14,
    startMinute: 30,
    duration: 2,
    color: 'green',
    tags: ['work', 'urgent'],
    cosmicStarAwardedAt: '2026-12-11T12:00:00.000Z',
  });

  assert.equal(normalized.date, '2026-12-12');
  assert.equal(normalized.startHour, 14);
  assert.equal(normalized.startMinute, 30);
  assert.equal(normalized.color, 'green');
  assert.deepEqual(normalized.tags, ['work', 'urgent']);
  assert.equal(normalized.cosmicStarAwardedAt, '2026-12-11T12:00:00.000Z');
});

test('end-minute edits merge across devices with other task changes', () => {
  const base: Plan = {
    id: 'end-minute-sync',
    title: 'Task',
    date: '2026-12-12',
    startHour: 8,
    startMinute: 30,
    duration: 1,
    color: 'yellow',
    endMinute: 0,
    updatedAt: '2026-12-12T08:00:00.000Z',
    version: 1,
  };
  const localEdit = {
    ...base,
    endMinute: 30,
    syncStatus: 'pending' as const,
    updatedAt: '2026-12-12T09:00:00.000Z',
    version: 2,
  };
  const remoteEdit = { ...base, notes: 'Updated remotely' };

  const merged = mergePlanChanges(base, localEdit, remoteEdit);

  assert.equal(merged.endMinute, 30);
  assert.equal(merged.notes, 'Updated remotely');
});

test('cosmic star total is preserved and invalid totals normalize to zero', () => {
  assert.equal(normalizeSettings({ cosmicStarsEarned: 17 }).cosmicStarsEarned, 17);
  assert.equal(normalizeSettings({ cosmicStarsEarned: -1 }).cosmicStarsEarned, 0);
  assert.equal(defaultSettings.cosmicStarsEarned, 0);
});

test('none is a valid notification sound setting', () => {
  assert.equal(normalizeSettings({ notificationSound: 'none' }).notificationSound, 'none');
});

test('cat news bulletin is disabled by default and persists explicit choices', () => {
  assert.equal(normalizeSettings({}).catNewsEnabled, false);
  assert.equal(normalizeSettings({ catNewsEnabled: false }).catNewsEnabled, false);
  assert.equal(normalizeSettings({ catNewsEnabled: true }).catNewsEnabled, true);
});

test('selected Local AI model is persisted and invalid models use the default', () => {
  assert.equal(normalizeSettings({ localAIModel: 'qwen3:1.7b' }).localAIModel, 'qwen3:1.7b');
  assert.equal(normalizeSettings({ localAIModel: 'unknown' }).localAIModel, 'qwen3:4b');
});

test('display name is persisted and invalid values use the empty default', () => {
  assert.equal(normalizeSettings({ displayName: 'Mina' }).displayName, 'Mina');
  assert.equal(normalizeSettings({ displayName: 42 }).displayName, '');
  assert.equal(defaultSettings.displayName, '');
});

test('streak history is normalized for local and cloud settings', () => {
  const settings = normalizeSettings({
    streakBest: 7,
    streakDays: ['2026-10-02', '2026-10-01', 'invalid', '2026-10-02'],
  });

  assert.equal(settings.streakBest, 7);
  assert.deepEqual(settings.streakDays, ['2026-10-01', '2026-10-02']);
});

test('false skipped state is preserved in task normalization for cloud sync', () => {
  const [notSkipped] = mergePlans([], [{
    id: 'not-skipped',
    title: 'Completed task',
    date: '2026-10-19',
    startHour: 9,
    duration: 1,
    color: 'green',
    isSkipped: false,
  }]);

  assert.equal(notSkipped.isSkipped, false);
});

test('remote settings win when newer than stale local settings', () => {
  const local = { ...defaultSettings, theme: 'light' as const, updatedAt: '2024-01-01T00:00:00.000Z' };
  const remote = { ...defaultSettings, theme: 'dark' as const, updatedAt: '2024-01-02T00:00:00.000Z' };

  const merged = mergeSettingsForSync(local, remote);

  assert.equal(merged.theme, 'dark');
  assert.equal(merged.updatedAt, remote.updatedAt);
});

test('local settings win when they are newer than cloud settings', () => {
  const local = { ...defaultSettings, language: 'vi' as const, updatedAt: '2024-01-03T00:00:00.000Z' };
  const remote = { ...defaultSettings, language: 'en' as const, updatedAt: '2024-01-02T00:00:00.000Z' };

  const merged = mergeSettingsForSync(local, remote);

  assert.equal(merged.language, 'vi');
  assert.equal(merged.updatedAt, local.updatedAt);
});

test('streak history merges across devices even when another setting is newer', () => {
  const local = {
    ...defaultSettings,
    language: 'vi' as const,
    streakBest: 3,
    streakDays: ['2026-12-17', '2026-12-18'],
    updatedAt: '2026-12-19T10:00:00.000Z',
  };
  const remote = {
    ...defaultSettings,
    language: 'en' as const,
    streakBest: 8,
    streakDays: ['2026-12-15', '2026-12-16', '2026-12-17'],
    updatedAt: '2026-12-19T09:00:00.000Z',
  };

  const merged = mergeSettingsForSync(local, remote);

  assert.equal(merged.language, 'vi');
  assert.equal(merged.streakBest, 8);
  assert.deepEqual(merged.streakDays, ['2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18']);
});

test('cloud settings win timestamp ties so merged values reach every device', () => {
  const timestamp = '2024-01-03T00:00:00.000Z';
  const local = { ...defaultSettings, theme: 'light' as const, updatedAt: timestamp };
  const remote = { ...defaultSettings, theme: 'dark' as const, updatedAt: timestamp };

  assert.equal(mergeSettingsForSync(local, remote).theme, 'dark');
});

test('settings edits preserve newer values for fields unchanged on this device', () => {
  const base = {
    ...defaultSettings,
    theme: 'light' as const,
    language: 'en' as const,
    updatedAt: '2026-10-01T10:00:00.000Z',
  };
  const edited = {
    ...base,
    theme: 'dark' as const,
    updatedAt: '2026-10-01T11:00:00.000Z',
  };
  const latestCloud = {
    ...base,
    language: 'vi' as const,
    updatedAt: '2026-10-01T10:30:00.000Z',
  };

  const merged = mergeSettingsChanges(base, edited, latestCloud);

  assert.equal(merged.theme, 'dark');
  assert.equal(merged.language, 'vi');
});

test('transaction settings edits merge streak history from the latest cloud value', () => {
  const base = {
    ...defaultSettings,
    streakBest: 2,
    streakDays: ['2026-12-17'],
    updatedAt: '2026-12-19T10:00:00.000Z',
  };
  const edited = {
    ...base,
    streakBest: 4,
    streakDays: ['2026-12-17', '2026-12-18'],
    updatedAt: '2026-12-19T11:00:00.000Z',
  };
  const latestCloud = {
    ...base,
    streakBest: 7,
    streakDays: ['2026-12-15', '2026-12-16', '2026-12-17'],
    updatedAt: '2026-12-19T10:30:00.000Z',
  };

  const merged = mergeSettingsChanges(base, edited, latestCloud);

  assert.equal(merged.streakBest, 7);
  assert.deepEqual(merged.streakDays, ['2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18']);
});

test('default local settings do not override real user settings without timestamps', () => {
  const local = { ...defaultSettings };
  const remote = {
    ...defaultSettings,
    language: 'vi' as const,
    theme: 'dark' as const,
    notificationsEnabled: true,
    startHour: 8,
    endHour: 20,
    showLunarCalendar: false,
    catColor: 'blue' as const,
  };

  const merged = mergeSettingsForSync(local, remote);

  assert.equal(merged.language, 'vi');
  assert.equal(merged.theme, 'dark');
  assert.equal(merged.notificationsEnabled, true);
  assert.equal(merged.startHour, 8);
});

test('mobile completion merges with a newer desktop move', () => {
  const base: Plan = {
    id: 'move-and-complete',
    title: 'Task',
    date: '2026-12-11',
    startHour: 9,
    duration: 1,
    color: 'yellow',
    updatedAt: '2026-12-11T10:00:00.000Z',
    version: 1,
  };
  const desktopMove: Plan = {
    ...base,
    date: '2026-12-12',
    startHour: 15,
    updatedAt: '2026-12-11T11:00:00.000Z',
    version: 2,
  };
  const phoneCompletion: Plan = {
    ...base,
    color: 'green',
    cosmicStarAwardedAt: '2026-12-11T11:30:00.000Z',
    updatedAt: '2026-12-11T10:30:00.000Z',
    version: 2,
  };

  const reconciled = reconcilePlans([phoneCompletion], [desktopMove], [{
    id: 'phone-complete',
    uid: 'user',
    planId: phoneCompletion.id,
    type: 'update',
    plan: phoneCompletion,
    basePlan: base,
    timestamp: phoneCompletion.updatedAt!,
    updatedAt: phoneCompletion.updatedAt!,
    deviceId: 'phone-device',
  }]);
  assert.equal(reconciled[0].date, '2026-12-12');
  assert.equal(reconciled[0].startHour, 15);
  assert.equal(reconciled[0].color, 'green');
  assert.equal(reconciled[0].cosmicStarAwardedAt, '2026-12-11T11:30:00.000Z');
});

test('desktop completion sync updates phone completed days and streak', () => {
  const phonePlan: Plan = {
    id: 'desktop-completion-streak',
    title: 'Synced task',
    date: '2026-12-20',
    startHour: 9,
    duration: 1,
    color: 'yellow',
    updatedAt: '2026-12-20T09:00:00.000Z',
    serverUpdatedAt: '2026-12-20T09:00:00.000Z',
  };
  const desktopCompletion: Plan = {
    ...phonePlan,
    color: 'green',
    updatedAt: '2026-12-20T09:30:00.000Z',
    serverUpdatedAt: '2026-12-20T10:00:00.000Z',
  };

  const merged = mergePlans([phonePlan], [desktopCompletion]);
  const completedDayKeys = getCompletedDayKeys(merged);
  const streak = calculateStreak(completedDayKeys, new Date(2026, 11, 20, 12));

  assert.equal(merged[0].color, 'green');
  assert.deepEqual(completedDayKeys, ['2026-12-20']);
  assert.equal(streak.current, 1);
  assert.equal(streak.completedToday, true);
});

test('server timestamp wins over a device clock that is ahead', () => {
  const stalePhonePlan: Plan = {
    id: 'clock-skew-task',
    title: 'Phone version',
    date: '2026-12-20',
    startHour: 9,
    duration: 1,
    color: 'yellow',
    updatedAt: '2026-12-20T15:00:00.000Z',
    serverUpdatedAt: '2026-12-20T10:00:00.000Z',
  };
  const latestDesktopPlan: Plan = {
    ...stalePhonePlan,
    title: 'Desktop version',
    color: 'green',
    updatedAt: '2026-12-20T09:00:00.000Z',
    serverUpdatedAt: '2026-12-20T11:00:00.000Z',
  };

  const merged = mergePlans([stalePhonePlan], [latestDesktopPlan]);

  assert.equal(merged[0].title, 'Desktop version');
  assert.equal(merged[0].color, 'green');
});

test('local edits clear the previous server timestamp', () => {
  const cloudPlan: Plan = {
    id: 'local-edit-task',
    title: 'Cloud task',
    date: '2026-12-20',
    startHour: 9,
    duration: 1,
    color: 'yellow',
    updatedAt: '2026-12-20T10:00:00.000Z',
    serverUpdatedAt: '2026-12-20T10:00:00.000Z',
  };

  const edited = markPlanForSync({ ...cloudPlan, title: 'Edited task' });

  assert.equal(edited.serverUpdatedAt, undefined);
  assert.equal(edited.title, 'Edited task');
});

test('unconfirmed local tasks are selected for recovery without overriding newer cloud tasks', () => {
  const localOnly: Plan = {
    id: 'local-only',
    title: 'Local-only task',
    date: '2026-12-20',
    startHour: 9,
    duration: 1,
    color: 'yellow',
    syncStatus: 'pending',
    version: 1,
  };
  const cloudBase: Plan = {
    ...localOnly,
    id: 'updated-locally',
    title: 'Cloud title',
    syncStatus: 'synced',
    version: 2,
    updatedAt: '2026-12-20T10:00:00.000Z',
    serverUpdatedAt: '2026-12-20T10:00:00.000Z',
  };
  const localUpdate: Plan = {
    ...cloudBase,
    title: 'Local update',
    syncStatus: 'pending',
    version: 3,
    updatedAt: '2026-12-20T09:00:00.000Z',
    serverUpdatedAt: undefined,
  };
  const staleLocal: Plan = {
    ...cloudBase,
    id: 'newer-in-cloud',
    title: 'Stale local title',
    syncStatus: 'pending',
    version: 1,
    updatedAt: '2026-12-20T08:00:00.000Z',
    serverUpdatedAt: undefined,
  };
  const newerCloud: Plan = {
    ...cloudBase,
    id: 'newer-in-cloud',
    title: 'Newer cloud title',
    version: 2,
    updatedAt: '2026-12-20T11:00:00.000Z',
  };

  const unconfirmed = getUnconfirmedLocalPlans(
    [localOnly, localUpdate, staleLocal, { ...localUpdate, id: 'already-synced', serverUpdatedAt: '2026-12-20T12:00:00.000Z' }],
    [cloudBase, newerCloud],
  );

  assert.deepEqual(unconfirmed.map((plan) => plan.id), ['local-only', 'updated-locally']);
});

test('newer cloud revision wins a same-field conflict with a queued local edit', () => {
  const base: Plan = {
    id: 'clock-behind-edit',
    title: 'Base task',
    date: '2026-12-20',
    startHour: 9,
    duration: 1,
    color: 'yellow',
    updatedAt: '2026-12-20T10:00:00.000Z',
    serverUpdatedAt: '2026-12-20T10:00:00.000Z',
    version: 1,
  };
  const localEdit: Plan = {
    ...base,
    title: 'Local edit',
    updatedAt: '2026-12-20T09:00:00.000Z',
    serverUpdatedAt: undefined,
    syncStatus: 'pending',
    version: 2,
  };
  const latestCloud: Plan = {
    ...base,
    title: 'Cloud edit',
    updatedAt: '2026-12-20T10:30:00.000Z',
    serverUpdatedAt: '2026-12-20T11:00:00.000Z',
    version: 2,
  };

  const merged = mergePlanChanges(base, localEdit, latestCloud);

  assert.equal(merged.title, 'Cloud edit');
  assert.equal(merged.serverUpdatedAt, '2026-12-20T11:00:00.000Z');
});

test('queued local changes with a newer revision still win same-field conflicts', () => {
  const base: Plan = {
    id: 'offline-newer-revision',
    title: 'Base task',
    date: '2026-12-20',
    startHour: 9,
    duration: 1,
    color: 'yellow',
    updatedAt: '2026-12-20T10:00:00.000Z',
    version: 1,
  };
  const localEdit: Plan = {
    ...base,
    title: 'Local edit',
    updatedAt: '2026-12-20T09:00:00.000Z',
    syncStatus: 'pending',
    version: 3,
  };
  const latestCloud: Plan = {
    ...base,
    title: 'Cloud edit',
    updatedAt: '2026-12-20T11:00:00.000Z',
    serverUpdatedAt: '2026-12-20T11:00:00.000Z',
    version: 2,
  };

  const merged = mergePlanChanges(base, localEdit, latestCloud);

  assert.equal(merged.title, 'Local edit');
});

test('explicit yellow update wins over a completed cloud task', () => {
  const completedPlan: Plan = {
    id: 'undo-completion',
    title: 'Task',
    date: '2026-12-20',
    startHour: 9,
    duration: 1,
    color: 'green',
    updatedAt: '2026-12-20T10:00:00.000Z',
    serverUpdatedAt: '2026-12-20T10:00:00.000Z',
  };
  const yellowUpdate: Plan = {
    ...completedPlan,
    color: 'yellow',
    isSkipped: false,
    updatedAt: '2026-12-20T10:30:00.000Z',
    serverUpdatedAt: undefined,
    syncStatus: 'pending',
  };

  const merged = mergePlans([yellowUpdate], [completedPlan]);
  const mergedChanges = mergePlanChanges(completedPlan, yellowUpdate, completedPlan);

  assert.equal(merged[0].color, 'yellow');
  assert.equal(mergedChanges.color, 'yellow');
});

test('completed status stays green while another task edit is merged', () => {
  const completedPlan: Plan = {
    id: 'completed-on-phone',
    title: 'Completed task',
    date: '2026-10-19',
    startHour: 9,
    duration: 1,
    color: 'green',
    isSkipped: false,
    updatedAt: '2026-10-20T10:00:00.000Z',
    version: 2,
  };
  const staleIncompletePlan: Plan = {
    ...completedPlan,
    color: 'gray',
    isSkipped: false,
    updatedAt: '2026-10-20T12:00:00.000Z',
    version: 3,
  };
  const editedOtherTask: Plan = {
    id: 'edited-on-desktop',
    title: 'Edited other task',
    date: '2026-10-20',
    startHour: 11,
    duration: 1,
    color: 'yellow',
    updatedAt: '2026-10-20T11:00:00.000Z',
    version: 2,
  };

  const merged = mergePlans([completedPlan, editedOtherTask], [staleIncompletePlan]);
  const mergedCompletedPlan = merged.find((plan) => plan.id === completedPlan.id);

  assert.equal(mergedCompletedPlan?.color, 'green');
  assert.equal(mergedCompletedPlan?.isSkipped, false);
  assert.equal(merged.some((plan) => plan.id === editedOtherTask.id), true);
});

test('same task id keeps the newest version across desktop and mobile', () => {
  const mobilePlan = {
    id: 'task-36-beach',
    title: 'Đi biển',
    date: '2026-08-31',
    startHour: 6,
    duration: 3,
    color: 'green' as const,
    notes: 'weekend',
    recurrenceGroupId: 'weekly-root-1',
    updatedAt: '2026-09-01T08:00:00.000Z',
    createdAt: '2026-08-30T00:00:00.000Z',
  };

  const desktopPlan = {
    id: 'task-36-beach',
    title: 'Đi biển',
    date: '2026-08-31',
    startHour: 6,
    duration: 3,
    color: 'yellow' as const,
    notes: 'stale old value',
    updatedAt: '2026-08-31T09:00:00.000Z',
    createdAt: '2026-08-30T00:00:00.000Z',
  };

  const merged = mergePlans([desktopPlan], [mobilePlan]);

  assert.equal(merged.length, 1);
  assert.equal(merged[0].id, 'task-36-beach');
  assert.equal(merged[0].color, 'green');
  assert.equal(merged[0].notes, 'weekend');
  assert.equal(merged[0].recurrenceGroupId, 'weekly-root-1');
});

test('cloud snapshot removes stale local tasks after a synced deletion', () => {
  const task = (id: string, title: string): Plan => ({
    id,
    title,
    date: '2026-10-19',
    startHour: 9,
    duration: 1,
    color: 'yellow',
    updatedAt: '2026-10-20T10:00:00.000Z',
  });
  const staleDesktopTasks = [task('deleted-task', 'NCKH')];
  const currentPhoneTasks = [task('replacement-task', 'Hỗ trợ phòng CTSV online')];

  const reconciled = reconcilePlans(staleDesktopTasks, currentPhoneTasks);

  assert.deepEqual(reconciled.map((plan) => plan.id), ['replacement-task']);
  assert.equal(reconciled[0].title, 'Hỗ trợ phòng CTSV online');
});

test('phone replaces stale local tasks with the latest desktop cloud snapshot', () => {
  const task: Plan = {
    id: 'shared-task',
    title: 'Old phone title',
    date: '2026-10-19',
    startHour: 9,
    duration: 1,
    color: 'yellow',
    updatedAt: '2026-10-20T10:00:00.000Z',
  };
  const stalePhoneTasks = [task, {
    ...task,
    id: 'deleted-on-desktop',
    title: 'Old task',
  }];
  const latestDesktopTasks = [{
    ...task,
    title: 'Updated on desktop',
    updatedAt: '2026-10-20T11:00:00.000Z',
  }];

  const reconciled = reconcilePlans(stalePhoneTasks, latestDesktopTasks);

  assert.deepEqual(reconciled.map((plan) => plan.id), ['shared-task']);
  assert.equal(reconciled[0].title, 'Updated on desktop');
});

test('pending local tasks are preserved while offline changes are syncing', () => {
  const localTask: Plan = {
    id: 'offline-task',
    title: 'Added offline',
    date: '2026-10-19',
    startHour: 9,
    duration: 1,
    color: 'yellow',
  };
  const remoteTask: Plan = {
    ...localTask,
    id: 'remote-task',
    title: 'Already synced',
  };

  const reconciled = reconcilePlans([localTask], [remoteTask], [{
    id: 'offline-create',
    uid: 'user',
    planId: localTask.id,
    type: 'create',
    plan: localTask,
    timestamp: '2026-10-20T10:00:00.000Z',
    updatedAt: '2026-10-20T10:00:00.000Z',
    deviceId: 'offline-device',
  }]);

  assert.deepEqual(reconciled.map((plan) => plan.id).sort(), ['offline-task', 'remote-task']);
});

test('stale device status does not override cloud unless its update is queued', () => {
  const completedInCloud: Plan = {
    id: 'shared-task',
    title: 'Shared task',
    date: '2026-10-19',
    startHour: 9,
    duration: 1,
    color: 'green',
    updatedAt: '2026-10-20T12:00:00.000Z',
    version: 3,
  };
  const staleLocal: Plan = { ...completedInCloud, color: 'gray', version: 1, updatedAt: '2026-10-20T10:00:00.000Z' };

  const reconciled = reconcilePlans([staleLocal], [completedInCloud]);

  assert.equal(reconciled[0].color, 'green');
});

test('a queued status change is retained and merged against the cloud task', () => {
  const basePlan: Plan = {
    id: 'queued-status-task',
    title: 'Task',
    date: '2026-10-19',
    startHour: 9,
    duration: 1,
    color: 'gray',
    notes: 'Original',
    updatedAt: '2026-10-20T10:00:00.000Z',
    version: 1,
  };
  const pendingPlan = {
    ...basePlan,
    color: 'green' as const,
    updatedAt: '2026-10-20T11:00:00.000Z',
    version: 2,
  };
  const remotePlan = { ...basePlan, notes: 'Edited on another device' };

  const reconciled = reconcilePlans([pendingPlan], [remotePlan], [{
    id: 'queued-status',
    uid: 'user',
    planId: pendingPlan.id,
    type: 'update',
    plan: pendingPlan,
    basePlan,
    timestamp: '2026-10-20T11:00:00.000Z',
    updatedAt: '2026-10-20T11:00:00.000Z',
    deviceId: 'offline-device',
  }]);

  assert.equal(reconciled[0].color, 'green');
  assert.equal(reconciled[0].notes, 'Edited on another device');
});

test('a queued change does not resurrect another stale local task', () => {
  const pending: Plan = {
    id: 'pending-task',
    title: 'Pending update',
    date: '2026-10-19',
    startHour: 9,
    duration: 1,
    color: 'green',
  };
  const staleTask: Plan = { ...pending, id: 'deleted-remotely', title: 'Stale task', color: 'gray' };

  const reconciled = reconcilePlans([pending, staleTask], [], [{
    id: 'pending-update',
    uid: 'user',
    planId: pending.id,
    type: 'update',
    plan: pending,
    timestamp: '2026-10-20T11:00:00.000Z',
    updatedAt: '2026-10-20T11:00:00.000Z',
    deviceId: 'offline-device',
  }]);

  assert.deepEqual(reconciled.map((plan) => plan.id), ['pending-task']);
});

test('a queued deletion hides the remote task until deletion sync completes', () => {
  const task: Plan = {
    id: 'queued-delete-task',
    title: 'Deleted offline',
    date: '2026-10-19',
    startHour: 9,
    duration: 1,
    color: 'yellow',
  };

  const reconciled = reconcilePlans([], [task], [{
    id: 'queued-delete',
    uid: 'user',
    planId: task.id,
    type: 'delete',
    timestamp: '2026-10-20T11:00:00.000Z',
    updatedAt: '2026-10-20T11:00:00.000Z',
    deviceId: 'offline-device',
  }]);

  assert.deepEqual(reconciled, []);
});

test('newer local completion and skipped state win over stale cloud snapshots', () => {
  const localPlan: Plan = {
    id: 'skipped-task',
    title: 'Skipped',
    date: '2026-10-19',
    startHour: 9,
    duration: 1,
    color: 'gray',
    isSkipped: true,
    updatedAt: '2026-10-20T12:00:00.000Z',
    version: 3,
  };
  const staleCloudPlan: Plan = {
    ...localPlan,
    color: 'yellow',
    isSkipped: undefined,
    updatedAt: '2026-10-20T11:00:00.000Z',
    version: 2,
  };
  const [mergedPlan] = mergePlans([localPlan], [staleCloudPlan]);

  assert.equal(mergedPlan.isSkipped, true);
  assert.equal(mergedPlan.color, 'gray');

  const [completedPlan] = mergePlans([{
    ...localPlan,
    color: 'green',
    isSkipped: undefined,
  }], [staleCloudPlan]);
  assert.equal(completedPlan.color, 'green');
});

test('an explicit skip of a completed task survives local and cloud plan merges', () => {
  const completedPlan: Plan = {
    id: 'completed-then-skipped',
    title: 'Task',
    date: '2026-10-19',
    startHour: 9,
    duration: 1,
    color: 'green',
    isSkipped: false,
    updatedAt: '2026-10-20T10:00:00.000Z',
    version: 2,
  };
  const skippedPlan: Plan = {
    ...completedPlan,
    color: 'gray',
    isSkipped: true,
    syncStatus: 'pending',
    updatedAt: '2026-10-20T11:00:00.000Z',
    version: 3,
  };

  const [mergedPlan] = mergePlans([completedPlan], [skippedPlan]);
  assert.equal(mergedPlan.color, 'gray');
  assert.equal(mergedPlan.isSkipped, true);

  const mergedChanges = mergePlanChanges(completedPlan, skippedPlan, completedPlan);
  assert.equal(mergedChanges.color, 'gray');
  assert.equal(mergedChanges.isSkipped, true);

  const [reconciledPlan] = reconcilePlans([skippedPlan], [completedPlan], [{
    id: 'queued-skip',
    uid: 'user',
    planId: completedPlan.id,
    type: 'update',
    plan: skippedPlan,
    basePlan: completedPlan,
    timestamp: skippedPlan.updatedAt!,
    updatedAt: skippedPlan.updatedAt!,
    deviceId: 'offline-device',
  }]);
  assert.equal(reconciledPlan.color, 'gray');
  assert.equal(reconciledPlan.isSkipped, true);
});

test('plan edits preserve fields updated by another device since the local snapshot', () => {
  const base: Plan = {
    id: 'cross-device-task',
    title: 'Old title',
    date: '2026-10-19',
    startHour: 9,
    duration: 1,
    color: 'yellow',
    notes: 'old notes',
    updatedAt: '2026-10-20T10:00:00.000Z',
    version: 1,
  };
  const desktopEdit: Plan = {
    ...base,
    title: 'Updated title',
    updatedAt: '2026-10-20T11:00:00.000Z',
    version: 2,
  };
  const latestMobilePlan: Plan = {
    ...base,
    color: 'green',
    notes: 'updated on phone',
    updatedAt: '2026-10-20T10:30:00.000Z',
    version: 2,
  };

  const merged = mergePlanChanges(base, desktopEdit, latestMobilePlan);

  assert.equal(merged.title, 'Updated title');
  assert.equal(merged.color, 'green');
  assert.equal(merged.notes, 'updated on phone');
  assert.equal(merged.version, 3);
});

test('task status updates sync without overwriting newer task details', () => {
  const base: Plan = {
    id: 'status-task',
    title: 'Task title',
    date: '2026-10-19',
    startHour: 9,
    duration: 1,
    color: 'gray',
    notes: 'Original notes',
    updatedAt: '2026-10-20T10:00:00.000Z',
    version: 1,
  };
  const statusUpdate: Plan = {
    ...base,
    color: 'green',
    isSkipped: false,
    updatedAt: '2026-10-20T11:00:00.000Z',
    version: 2,
  };
  const latestFromOtherDevice: Plan = {
    ...base,
    title: 'Renamed on the other device',
    notes: 'Newer notes',
    updatedAt: '2026-10-20T10:30:00.000Z',
    version: 2,
  };

  const merged = mergePlanChanges(base, statusUpdate, latestFromOtherDevice);

  assert.equal(merged.color, 'green');
  assert.equal(merged.isSkipped, false);
  assert.equal(merged.title, 'Renamed on the other device');
  assert.equal(merged.notes, 'Newer notes');
});

test('completed task status stays green when another device sends a stale or newer incomplete status', () => {
  const base: Plan = {
    id: 'stale-queued-status',
    title: 'Task title',
    date: '2026-10-19',
    startHour: 9,
    duration: 1,
    color: 'yellow',
    updatedAt: '2026-10-20T10:00:00.000Z',
    version: 1,
  };
  const queuedUpdate: Plan = {
    ...base,
    color: 'gray',
    updatedAt: '2026-10-20T11:00:00.000Z',
    version: 2,
  };
  const cloudCompletion: Plan = {
    ...base,
    color: 'green',
    isSkipped: false,
    updatedAt: '2026-10-20T12:00:00.000Z',
    version: 3,
  };

  const merged = mergePlanChanges(base, queuedUpdate, cloudCompletion);

  assert.equal(merged.color, 'green');
  assert.equal(merged.isSkipped, false);
  assert.equal(merged.updatedAt, cloudCompletion.updatedAt);

  const newerQueuedUpdate = {
    ...queuedUpdate,
    updatedAt: '2026-10-20T13:00:00.000Z',
  };
  const mergedNewerUpdate = mergePlanChanges(base, newerQueuedUpdate, cloudCompletion);

  assert.equal(mergedNewerUpdate.color, 'green');
  assert.equal(mergedNewerUpdate.isSkipped, false);
  assert.equal(mergedNewerUpdate.updatedAt, cloudCompletion.updatedAt);
});

test('clearing an older sync request keeps a newer edit for the same task', () => {
  const values = new Map<string, string>();
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      localStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
      },
    },
  });

  const plan: Plan = {
    id: 'concurrent-update',
    title: 'Original edit',
    date: '2026-10-19',
    startHour: 9,
    duration: 1,
    color: 'yellow',
  };

  try {
    const olderOperationId = enqueueSyncOperation('user', 'update', plan);
    enqueueSyncOperation('user', 'update', { ...plan, title: 'Newer edit' });
    clearQueuedOperation('user', olderOperationId);

    const remaining = getPendingPlanSyncOperations('user');
    assert.equal(remaining.length, 1);
    assert.notEqual(remaining[0].id, olderOperationId);
    assert.equal(remaining[0].plan?.title, 'Newer edit');
  } finally {
    if (previousWindow) {
      Object.defineProperty(globalThis, 'window', previousWindow);
    } else {
      Reflect.deleteProperty(globalThis, 'window');
    }
  }
});

test('flushing a queued update preserves its timestamp and newer queued edits', async () => {
  const values = new Map<string, string>();
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      localStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
      },
    },
  });

  const basePlan: Plan = {
    id: 'offline-status',
    title: 'Offline task',
    date: '2026-10-19',
    startHour: 9,
    duration: 1,
    color: 'yellow',
    updatedAt: '2026-10-20T10:00:00.000Z',
  };
  const queuedPlan: Plan = {
    ...basePlan,
    color: 'gray',
    updatedAt: '2026-10-20T11:00:00.000Z',
    version: 2,
    syncStatus: 'pending',
  };
  values.set('scheduler_sync_queue_v1', JSON.stringify([{
    id: 'offline-status-update',
    uid: 'user',
    planId: queuedPlan.id,
    type: 'update',
    plan: queuedPlan,
    basePlan,
    timestamp: queuedPlan.updatedAt,
    updatedAt: queuedPlan.updatedAt,
    deviceId: 'offline-device',
  }]));

  try {
    let savedPlan: Plan | undefined;
    await flushSyncQueue('user', async (plan) => {
      savedPlan = plan;
      enqueueSyncOperation('user', 'update', { ...plan, title: 'Newer edit' }, undefined, basePlan);
    }, async () => undefined);

    assert.equal(savedPlan?.updatedAt, queuedPlan.updatedAt);
    const remaining = getPendingPlanSyncOperations('user');
    assert.equal(remaining.length, 1);
    assert.equal(remaining[0].plan?.title, 'Newer edit');
  } finally {
    if (previousWindow) {
      Object.defineProperty(globalThis, 'window', previousWindow);
    } else {
      Reflect.deleteProperty(globalThis, 'window');
    }
  }
});

test('failed queued operations report the error and remain pending', async () => {
  const values = new Map<string, string>();
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      localStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
      },
    },
  });
  const plan: Plan = {
    id: 'failed-cloud-write',
    title: 'Pending task',
    date: '2026-10-19',
    startHour: 9,
    duration: 1,
    color: 'yellow',
  };
  const operationId = enqueueSyncOperation('user', 'create', plan);
  let reportedError: unknown;
  let reportedOperationId: string | undefined;

  try {
    await flushSyncQueue(
      'user',
      async () => { throw new Error('Firestore unavailable'); },
      async () => undefined,
      (error, operation) => {
        reportedError = error;
        reportedOperationId = operation.id;
      },
    );

    assert.equal((reportedError as Error).message, 'Firestore unavailable');
    assert.equal(reportedOperationId, operationId);
    assert.equal(getPendingPlanSyncOperations('user').length, 1);
  } finally {
    if (previousWindow) {
      Object.defineProperty(globalThis, 'window', previousWindow);
    } else {
      Reflect.deleteProperty(globalThis, 'window');
    }
  }
});

test('undo reverts only fields changed by the action and preserves unrelated newer changes', () => {
  const before: Plan = {
    id: 'edited-task',
    title: 'Before',
    date: '2026-10-19',
    startHour: 9,
    duration: 1,
    color: 'yellow',
    notes: 'original notes',
    updatedAt: '2026-10-20T10:00:00.000Z',
    version: 1,
  };
  const after: Plan = {
    ...before,
    title: 'After',
    updatedAt: '2026-10-20T11:00:00.000Z',
    version: 2,
  };
  const latest = {
    ...after,
    notes: 'newer change from another device',
    updatedAt: '2026-10-20T12:00:00.000Z',
    version: 3,
  };
  const unrelatedTask: Plan = {
    ...before,
    id: 'unrelated-task',
    title: 'Unrelated newer task',
    updatedAt: '2026-10-20T12:00:00.000Z',
    version: 2,
  };

  const undo = undoLatestPlanChanges(
    [before],
    [after],
    [latest, unrelatedTask],
    'test-device',
    '2026-10-20T13:00:00.000Z',
  );
  const restored = undo.plans.find((plan) => plan.id === before.id);

  assert.equal(restored?.title, 'Before');
  assert.equal(restored?.notes, 'newer change from another device');
  assert.equal(undo.plans.find((plan) => plan.id === unrelatedTask.id)?.title, unrelatedTask.title);
  assert.equal(undo.plansToSave.length, 1);
  assert.equal(undo.plansToSave[0].basePlan.id, after.id);
});

test('undoing a deletion restores that task without removing other current tasks', () => {
  const deletedTask: Plan = {
    id: 'deleted-task',
    title: 'Restore this task',
    date: '2026-10-19',
    startHour: 9,
    duration: 1,
    color: 'yellow',
  };
  const otherTask: Plan = {
    ...deletedTask,
    id: 'other-task',
    title: 'Keep this task',
  };

  const undo = undoLatestPlanChanges(
    [deletedTask],
    [],
    [otherTask],
    'test-device',
    '2026-10-20T13:00:00.000Z',
  );

  assert.deepEqual(new Set(undo.plans.map((plan) => plan.id)), new Set(['deleted-task', 'other-task']));
  assert.equal(undo.plansToSave.length, 1);
});
