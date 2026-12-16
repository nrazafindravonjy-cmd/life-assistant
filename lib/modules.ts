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

/** Built modules have their own screen; the rest show the "coming soon" page. */
const routes: Record<string, string> = { tasks: '/tasks', calendar: '/calendar', habits: '/habits', journal: '/journal', health: '/health', self: '/self', lists: '/life', ai: '/assistant', notes: '/notes', finance: '/money' };

export function openModule(id: string, push: (href: never) => void) {
  push((routes[id] ?? { pathname: '/module/[id]', params: { id } }) as never);
}
