import { today } from './db';

export const parseDay = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s: string, n: number) => { const d = parseDay(s); d.setDate(d.getDate() + n); return today(d); };
export const diffDays = (a: string, b: string) => Math.round((parseDay(a).getTime() - parseDay(b).getTime()) / 86_400_000);

/** "Today", "Tomorrow", "Yesterday", weekday within a week, else "12 Jan". */
export function dayLabel(s: string) {
  const n = diffDays(s, today());
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  const d = parseDay(s);
  if (n > 1 && n < 7) return d.toLocaleDateString('en-GB', { weekday: 'long' });
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
}

export const timeLabel = (ms: number) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

/** Recurrence rule "unit:interval" with unit day | weekday | week | month | year. */
export type Rule = { unit: 'day' | 'weekday' | 'week' | 'month' | 'year'; every: number };
export const parseRule = (r: string | null): Rule | null => {
  if (!r) return null;
  const [unit, n] = r.split(':');
  return { unit: unit as Rule['unit'], every: Math.max(1, Number(n) || 1) };
};
export const ruleString = (r: Rule) => `${r.unit}:${r.every}`;
export function ruleLabel(r: string | null) {
  const x = parseRule(r);
  if (!x) return 'Never';
  if (x.unit === 'weekday') return 'Every weekday';
  return x.every === 1 ? `Every ${x.unit}` : `Every ${x.every} ${x.unit}s`;
}

export function nextOccurrence(from: string, r: Rule) {
  const d = parseDay(from);
  if (r.unit === 'day') d.setDate(d.getDate() + r.every);
  else if (r.unit === 'week') d.setDate(d.getDate() + 7 * r.every);
  else if (r.unit === 'month') {
    const day = d.getDate();
    d.setDate(1); d.setMonth(d.getMonth() + r.every);
    d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  } else if (r.unit === 'year') d.setFullYear(d.getFullYear() + r.every);
  else do d.setDate(d.getDate() + 1); while (d.getDay() === 0 || d.getDay() === 6);
  return today(d);
}
