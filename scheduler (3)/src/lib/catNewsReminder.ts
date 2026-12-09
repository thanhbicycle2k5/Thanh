export const CAT_NEWS_REMINDER_INTERVAL_MS = 10 * 60 * 1000;

export const shouldShowCatNewsReminder = (lastShownAt: number, now: number): boolean => (
  Number.isFinite(lastShownAt)
  && Number.isFinite(now)
  && now - lastShownAt >= CAT_NEWS_REMINDER_INTERVAL_MS
);
