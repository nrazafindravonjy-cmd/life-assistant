export type ModuleDef = { id: string; name: string; code: string; kanji: string; blurb: string };

export const modules: ModuleDef[] = [
  { id: 'tasks', name: 'Tasks', code: '000410', kanji: '任務', blurb: 'Projects, subtasks, priorities and recurring to-dos.' },
  { id: 'calendar', name: 'Calendar', code: '000411', kanji: '暦', blurb: 'Day, week and month views with time-blocking.' },
  { id: 'notes', name: 'Notes', code: '000412', kanji: '記録', blurb: 'Quick notes, nested pages and databases.' },
  { id: 'habits', name: 'Habits & Goals', code: '000413', kanji: '習慣', blurb: 'Streaks, statistics and milestones.' },
  { id: 'journal', name: 'Journal', code: '000414', kanji: '日記', blurb: 'Mood, energy, photos and guided prompts.' },
  { id: 'finance', name: 'Finance', code: '000415', kanji: '元帳', blurb: 'Budgets, subscriptions and debts in Ariary.' },
  { id: 'health', name: 'Health', code: '000416', kanji: '健康', blurb: 'Body, sleep, food, workouts and medication.' },
  { id: 'self', name: 'Self', code: '000417', kanji: '自己', blurb: 'Personality, wellbeing and life reviews.' },
  { id: 'lists', name: 'Lists & Life', code: '000418', kanji: '一覧', blurb: 'Shopping, recipes, vault, media, travel and more.' },
  { id: 'ai', name: 'Assistant', code: '000419', kanji: '助手', blurb: 'On-device AI that knows your life.' },
];
