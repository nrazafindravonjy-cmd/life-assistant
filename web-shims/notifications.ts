// Notifications are phone-only; the preview accepts and ignores them.
export const AndroidImportance = { DEFAULT: 3, HIGH: 4, MAX: 5, LOW: 2, MIN: 1 } as const;
export const SchedulableTriggerInputTypes = { DATE: 'date', WEEKLY: 'weekly', YEARLY: 'yearly', DAILY: 'daily', TIME_INTERVAL: 'timeInterval' } as const;
let n = 0;
export const setNotificationHandler = (_h: unknown) => {};
export const setNotificationChannelAsync = async (..._a: unknown[]) => null;
export const getPermissionsAsync = async () => ({ granted: true, status: 'granted' });
export const requestPermissionsAsync = getPermissionsAsync;
export const scheduleNotificationAsync = async (_r: unknown) => `web-${++n}`;
export const cancelScheduledNotificationAsync = async (_id: string) => {};
