export const CAT_NEWS_REMINDER_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;

export const shouldShowCatNewsReminder = (lastShownAt: number | null, now: number): boolean => (
  lastShownAt === null
  || !Number.isFinite(lastShownAt)
  || (Number.isFinite(now) && now - lastShownAt >= CAT_NEWS_REMINDER_INTERVAL_MS)
);
