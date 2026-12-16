import * as SecureStore from 'expo-secure-store';

export type ModuleDef = { id: string; name: string; blurb: string };

export const modules: ModuleDef[] = [
  { id: 'tasks', name: 'Tasks', blurb: 'Projects, subtasks, priorities and recurring to-dos.' },
  { id: 'calendar', name: 'Calendar', blurb: 'Day, week and month views with time-blocking.' },
  { id: 'notes', name: 'Notes', blurb: 'Quick notes, nested pages and databases.' },
  { id: 'habits', name: 'Habits & Goals', blurb: 'Streaks, statistics and milestones.' },
  { id: 'journal', name: 'Journal', blurb: 'Mood, energy, photos and guided prompts.' },
  { id: 'finance', name: 'Finance', blurb: 'Budgets, subscriptions and debts in Ariary.' },
  { id: 'health', name: 'Health', blurb: 'Body, sleep, food, workouts and medication.' },
  { id: 'self', name: 'Self', blurb: 'Personality, wellbeing and life reviews.' },
  { id: 'lists', name: 'Lists & Life', blurb: 'Shopping, recipes, vault, media, travel and more.' },
  { id: 'ai', name: 'Assistant', blurb: 'On-device AI that knows your life.' },
];

/** Each module's screen. */
const routes: Record<string, string> = { tasks: '/tasks', calendar: '/calendar', habits: '/habits', journal: '/journal', health: '/health', self: '/self', lists: '/life', ai: '/assistant', notes: '/notes', finance: '/money' };

/** Recently opened modules come first in "Jump back in" (most used where the eye starts). */
let recent: string[] = [];
SecureStore.getItemAsync('la.recent').then((r) => { if (r) recent = JSON.parse(r); }).catch(() => {});
export const byRecent = () => [...modules].sort((a, b) => (recent.indexOf(a.id) + 1 || 99) - (recent.indexOf(b.id) + 1 || 99));

/** Modules grouped by purpose for the "Everything" tab. */
export const groups: [string, string[]][] = [
  ['Plan', ['tasks', 'calendar', 'habits']],
  ['Capture', ['notes', 'journal', 'lists']],
  ['Wellbeing', ['health', 'self']],
  ['Money & help', ['finance', 'ai']],
];

export function openModule(id: string, push: (href: never) => void) {
  recent = [id, ...recent.filter((x) => x !== id)].slice(0, 10);
  SecureStore.setItemAsync('la.recent', JSON.stringify(recent)).catch(() => {});
  push((routes[id] ?? { pathname: '/module/[id]', params: { id } }) as never);
}
