import * as Crypto from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';
import { addDays, parseDay } from './dates';
import { nowMs, today } from './db';

export type Item = { text: string; scale?: string; rev?: boolean };
export type Band = { max: number; label: string };
export type Test = {
  id: string; name: string; short: string; about: string; source: string; minutes: number; intro: string;
  options: string[]; values: number[]; items: Item[];
  /** Turns answers (index into options per item) into named scores. */
  score: (a: number[]) => Record<string, number>;
  main: string; range: [number, number]; bands?: Band[]; screening?: boolean; crisisItem?: number;
};

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const valueOf = (t: Pick<Test, 'values'>, ans: number, rev?: boolean) => (rev ? t.values[t.values.length - 1 - ans] : t.values[ans]);
function generic(t: Omit<Test, 'score'>, fn: (vals: number[]) => Record<string, number>): Test {
  return { ...t, score: (a) => fn(a.map((x, i) => valueOf(t, x, t.items[i].rev))) };
}
const bigFiveItems: Item[] = [
  { text: 'Am the life of the party.', scale: 'E' }, { text: 'Sympathize with others’ feelings.', scale: 'A' },
  { text: 'Get chores done right away.', scale: 'C' }, { text: 'Have frequent mood swings.', scale: 'N' },
  { text: 'Have a vivid imagination.', scale: 'I' }, { text: 'Don’t talk a lot.', scale: 'E', rev: true },
  { text: 'Am not interested in other people’s problems.', scale: 'A', rev: true }, { text: 'Often forget to put things back in their proper place.', scale: 'C', rev: true },
  { text: 'Am relaxed most of the time.', scale: 'N', rev: true }, { text: 'Am not interested in abstract ideas.', scale: 'I', rev: true },
  { text: 'Talk to a lot of different people at parties.', scale: 'E' }, { text: 'Feel others’ emotions.', scale: 'A' },
  { text: 'Like order.', scale: 'C' }, { text: 'Get upset easily.', scale: 'N' },
  { text: 'Have difficulty understanding abstract ideas.', scale: 'I', rev: true }, { text: 'Keep in the background.', scale: 'E', rev: true },
  { text: 'Am not really interested in others.', scale: 'A', rev: true }, { text: 'Make a mess of things.', scale: 'C', rev: true },
  { text: 'Seldom feel blue.', scale: 'N', rev: true }, { text: 'Do not have a good imagination.', scale: 'I', rev: true },
];
const freq2w = ['Not at all', 'Several days', 'More than half the days', 'Nearly every day'];

export const tests: Test[] = [
  generic({
    id: 'bigfive', name: 'Big Five personality', short: 'Mini-IPIP, 20 items', minutes: 4, main: 'Extraversion', range: [4, 20],
    about: 'Measures the five broad traits that research uses most: Extraversion, Agreeableness, Conscientiousness, Neuroticism and Intellect/Imagination. Each trait is scored from 4 to 20.',
    source: 'Donnellan, Oswald, Baird & Lucas (2006), items from the public-domain International Personality Item Pool.',
    intro: 'Describe yourself as you generally are now, not as you wish to be.',
    options: ['Very inaccurate', 'Moderately inaccurate', 'Neither', 'Moderately accurate', 'Very accurate'], values: [1, 2, 3, 4, 5],
    items: bigFiveItems,
  }, (v) => {
    const names: Record<string, string> = { E: 'Extraversion', A: 'Agreeableness', C: 'Conscientiousness', N: 'Neuroticism', I: 'Intellect' };
    const out: Record<string, number> = {};
    bigFiveItems.forEach((it, i) => { const k = names[it.scale!]; out[k] = (out[k] ?? 0) + v[i]; });
    return out;
  }),
  generic({
    id: 'who5', name: 'Wellbeing', short: 'WHO-5, 5 items', minutes: 1, main: 'Wellbeing', range: [0, 100],
    about: 'A short, widely validated measure of current mental wellbeing. The score runs from 0 to 100; 50 or below suggests low wellbeing worth paying attention to.',
    source: 'WHO-Five Well-Being Index, Psychiatric Research Unit, Mental Health Centre North Zealand. Free to use.',
    intro: 'Over the last two weeks…', options: ['At no time', 'Some of the time', 'Less than half of the time', 'More than half of the time', 'Most of the time', 'All of the time'], values: [0, 1, 2, 3, 4, 5],
    items: [{ text: 'I have felt cheerful and in good spirits.' }, { text: 'I have felt calm and relaxed.' }, { text: 'I have felt active and vigorous.' },
      { text: 'I woke up feeling fresh and rested.' }, { text: 'My daily life has been filled with things that interest me.' }],
    bands: [{ max: 28, label: 'Very low wellbeing — consider talking to a professional' }, { max: 50, label: 'Low wellbeing' }, { max: 100, label: 'Good wellbeing' }],
  }, (v) => ({ Wellbeing: sum(v) * 4 })),
  generic({
    id: 'pss10', name: 'Stress', short: 'PSS-10, 10 items', minutes: 2, main: 'Stress', range: [0, 40],
    about: 'Measures how unpredictable, uncontrollable and overloaded your life has felt in the last month. Scores run from 0 to 40.',
    source: 'Perceived Stress Scale, Cohen, Kamarck & Mermelstein (1983). Free for personal and non-commercial use.',
    intro: 'In the last month, how often have you…', options: ['Never', 'Almost never', 'Sometimes', 'Fairly often', 'Very often'], values: [0, 1, 2, 3, 4],
    items: [
      { text: 'been upset because of something that happened unexpectedly?' }, { text: 'felt that you were unable to control the important things in your life?' },
      { text: 'felt nervous and stressed?' }, { text: 'felt confident about your ability to handle your personal problems?', rev: true },
      { text: 'felt that things were going your way?', rev: true }, { text: 'found that you could not cope with all the things that you had to do?' },
      { text: 'been able to control irritations in your life?', rev: true }, { text: 'felt that you were on top of things?', rev: true },
      { text: 'been angered because of things that happened that were outside of your control?' }, { text: 'felt difficulties were piling up so high that you could not overcome them?' },
    ],
    bands: [{ max: 13, label: 'Low stress' }, { max: 26, label: 'Moderate stress' }, { max: 40, label: 'High stress' }],
  }, (v) => ({ Stress: sum(v) })),
  generic({
    id: 'phq9', name: 'Mood check', short: 'PHQ-9, 9 items', minutes: 2, main: 'Depression', range: [0, 27], screening: true, crisisItem: 8,
    about: 'A screening questionnaire for depressive symptoms used by doctors worldwide. It is not a diagnosis; only a professional can diagnose.',
    source: 'Patient Health Questionnaire, Kroenke, Spitzer & Williams (2001). No permission required to use.',
    intro: 'Over the last 2 weeks, how often have you been bothered by any of the following?', options: freq2w, values: [0, 1, 2, 3],
    items: [
      { text: 'Little interest or pleasure in doing things' }, { text: 'Feeling down, depressed, or hopeless' },
      { text: 'Trouble falling or staying asleep, or sleeping too much' }, { text: 'Feeling tired or having little energy' },
      { text: 'Poor appetite or overeating' }, { text: 'Feeling bad about yourself — or that you are a failure or have let yourself or your family down' },
      { text: 'Trouble concentrating on things, such as reading or watching television' },
      { text: 'Moving or speaking so slowly that other people could have noticed, or the opposite — being so fidgety or restless that you have been moving around a lot more than usual' },
      { text: 'Thoughts that you would be better off dead, or of hurting yourself in some way' },
    ],
    bands: [{ max: 4, label: 'Minimal' }, { max: 9, label: 'Mild' }, { max: 14, label: 'Moderate' }, { max: 19, label: 'Moderately severe' }, { max: 27, label: 'Severe' }],
  }, (v) => ({ Depression: sum(v) })),
  generic({
    id: 'gad7', name: 'Anxiety check', short: 'GAD-7, 7 items', minutes: 2, main: 'Anxiety', range: [0, 21], screening: true,
    about: 'A screening questionnaire for anxiety symptoms. It is not a diagnosis.',
    source: 'Generalized Anxiety Disorder 7, Spitzer, Kroenke, Williams & Löwe (2006). No permission required to use.',
    intro: 'Over the last 2 weeks, how often have you been bothered by the following problems?', options: freq2w, values: [0, 1, 2, 3],
    items: [
      { text: 'Feeling nervous, anxious, or on edge' }, { text: 'Not being able to stop or control worrying' }, { text: 'Worrying too much about different things' },
      { text: 'Trouble relaxing' }, { text: 'Being so restless that it is hard to sit still' }, { text: 'Becoming easily annoyed or irritable' },
      { text: 'Feeling afraid, as if something awful might happen' },
    ],
    bands: [{ max: 4, label: 'Minimal' }, { max: 9, label: 'Mild' }, { max: 14, label: 'Moderate' }, { max: 21, label: 'Severe' }],
  }, (v) => ({ Anxiety: sum(v) })),
  generic({
    id: 'rses', name: 'Self-esteem', short: 'Rosenberg, 10 items', minutes: 2, main: 'Self-esteem', range: [0, 30],
    about: 'The most used measure of global self-worth. Scores run from 0 to 30; below 15 suggests low self-esteem.',
    source: 'Rosenberg Self-Esteem Scale (1965). Free to use.',
    intro: 'How much do you agree with each statement?', options: ['Strongly disagree', 'Disagree', 'Agree', 'Strongly agree'], values: [0, 1, 2, 3],
    items: [
      { text: 'On the whole, I am satisfied with myself.' }, { text: 'At times I think I am no good at all.', rev: true },
      { text: 'I feel that I have a number of good qualities.' }, { text: 'I am able to do things as well as most other people.' },
      { text: 'I feel I do not have much to be proud of.', rev: true }, { text: 'I certainly feel useless at times.', rev: true },
      { text: 'I feel that I’m a person of worth, at least on an equal plane with others.' }, { text: 'I wish I could have more respect for myself.', rev: true },
      { text: 'All in all, I am inclined to feel that I am a failure.', rev: true }, { text: 'I take a positive attitude toward myself.' },
    ],
    bands: [{ max: 14, label: 'Low' }, { max: 25, label: 'Normal range' }, { max: 30, label: 'High' }],
  }, (v) => ({ 'Self-esteem': sum(v) })),
  generic({
    id: 'swls', name: 'Life satisfaction', short: 'SWLS, 5 items', minutes: 1, main: 'Satisfaction', range: [5, 35],
    about: 'Measures how satisfied you are with your life as a whole, by your own standards. Scores run from 5 to 35.',
    source: 'Satisfaction With Life Scale, Diener, Emmons, Larsen & Griffin (1985). Free to use.',
    intro: 'How much do you agree with each statement?',
    options: ['Strongly disagree', 'Disagree', 'Slightly disagree', 'Neither', 'Slightly agree', 'Agree', 'Strongly agree'], values: [1, 2, 3, 4, 5, 6, 7],
    items: [{ text: 'In most ways my life is close to my ideal.' }, { text: 'The conditions of my life are excellent.' }, { text: 'I am satisfied with my life.' },
      { text: 'So far I have gotten the important things I want in life.' }, { text: 'If I could live my life over, I would change almost nothing.' }],
    bands: [{ max: 9, label: 'Extremely dissatisfied' }, { max: 14, label: 'Dissatisfied' }, { max: 19, label: 'Slightly dissatisfied' }, { max: 20, label: 'Neutral' },
      { max: 25, label: 'Slightly satisfied' }, { max: 30, label: 'Satisfied' }, { max: 35, label: 'Extremely satisfied' }],
  }, (v) => ({ Satisfaction: sum(v) })),
  generic({
    id: 'grit', name: 'Grit', short: 'Grit-S, 8 items', minutes: 2, main: 'Grit', range: [1, 5],
    about: 'Passion and perseverance for long-term goals, split into consistency of interest and perseverance of effort. Scores run from 1 to 5.',
    source: 'Short Grit Scale, Duckworth & Quinn (2009). Free for non-commercial use.',
    intro: 'How much is each statement like you?', options: ['Not like me at all', 'Not much like me', 'Somewhat like me', 'Mostly like me', 'Very much like me'], values: [1, 2, 3, 4, 5],
    items: [
      { text: 'New ideas and projects sometimes distract me from previous ones.', rev: true, scale: 'Consistency' }, { text: 'Setbacks don’t discourage me.', scale: 'Perseverance' },
      { text: 'I have been obsessed with a certain idea or project for a short time but later lost interest.', rev: true, scale: 'Consistency' }, { text: 'I am a hard worker.', scale: 'Perseverance' },
      { text: 'I often set a goal but later choose to pursue a different one.', rev: true, scale: 'Consistency' },
      { text: 'I have difficulty maintaining my focus on projects that take more than a few months to complete.', rev: true, scale: 'Consistency' },
      { text: 'I finish whatever I begin.', scale: 'Perseverance' }, { text: 'I am diligent.', scale: 'Perseverance' },
    ],
  }, (v) => ({ Grit: sum(v) / 8, Consistency: (v[0] + v[2] + v[4] + v[5]) / 4, Perseverance: (v[1] + v[3] + v[6] + v[7]) / 4 })),
];

export const bandOf = (t: Test, v: number) => t.bands?.find((b) => v <= b.max)?.label ?? null;
export const getTest = (id: string) => tests.find((t) => t.id === id);

export const wheelAreas = ['Health', 'Career', 'Money', 'Relationships', 'Family', 'Fun', 'Growth', 'Environment'];

export type Result = { id: string; test: string; day: string; scores: Record<string, number>; created_at: number };
export async function saveResult(db: SQLiteDatabase, test: string, scores: Record<string, number>, answers: number[] | null) {
  const t = nowMs();
  await db.runAsync('INSERT INTO test_results (id, test, day, scores, answers, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    Crypto.randomUUID(), test, today(), JSON.stringify(scores), answers ? JSON.stringify(answers) : null, t, t);
}
export async function results(db: SQLiteDatabase, test?: string) {
  const rows = await db.getAllAsync<Omit<Result, 'scores'> & { scores: string }>(
    `SELECT id, test, day, scores, created_at FROM test_results WHERE deleted_at IS NULL ${test ? 'AND test = ?' : ''} ORDER BY created_at DESC`, ...(test ? [test] : []));
  return rows.map((r) => ({ ...r, scores: JSON.parse(r.scores) as Record<string, number> }));
}
export const deleteResult = (db: SQLiteDatabase, id: string) => db.runAsync('UPDATE test_results SET deleted_at = ?, updated_at = CAST((julianday() - 2440587.5) * 86400000 AS INTEGER) WHERE id = ?', nowMs(), id);

// Reviews --------------------------------------------------------------------
export const reviewKinds: Record<string, { name: string; questions: string[] }> = {
  week: { name: 'Weekly review', questions: ['What went well this week?', 'What did not go well, and why?', 'What did I learn?', 'What am I grateful for?', 'What are my 3 priorities for next week?'] },
  month: { name: 'Monthly review', questions: ['What were the highlights of this month?', 'Which goals moved forward, and which stalled?', 'How were my health, money and relationships?', 'What habit should I start, stop or keep?', 'What is my one big focus for next month?'] },
  year: { name: 'Yearly review', questions: ['What am I most proud of this year?', 'What were the hardest moments, and what did they teach me?', 'Who mattered most this year?', 'What do I want to leave behind?', 'What would make next year my best one yet?', 'Which three words describe the year I want?'] },
};
export function periodOf(kind: string, d = today()) {
  if (kind === 'year') return d.slice(0, 4);
  if (kind === 'month') return d.slice(0, 7);
  const x = parseDay(d); return addDays(d, -((x.getDay() + 6) % 7)); // Monday of the week
}
export type Review = { id: string; kind: string; period: string; answers: string; rating: number | null; updated_at: number };
export const listReviews = (db: SQLiteDatabase) => db.getAllAsync<Review>('SELECT * FROM reviews WHERE deleted_at IS NULL ORDER BY period DESC, kind');
export const getReview = (db: SQLiteDatabase, id: string) => db.getFirstAsync<Review>('SELECT * FROM reviews WHERE id = ?', id);
export async function openReview(db: SQLiteDatabase, kind: string) {
  const period = periodOf(kind);
  const ex = await db.getFirstAsync<{ id: string }>('SELECT id FROM reviews WHERE kind = ? AND period = ? AND deleted_at IS NULL', kind, period);
  if (ex) return ex.id;
  const id = Crypto.randomUUID(), t = nowMs();
  await db.runAsync('INSERT INTO reviews (id, kind, period, created_at, updated_at) VALUES (?, ?, ?, ?, ?)', id, kind, period, t, t);
  return id;
}
export const saveReview = (db: SQLiteDatabase, id: string, answers: Record<string, string>, rating: number | null) =>
  db.runAsync('UPDATE reviews SET answers = ?, rating = ?, updated_at = ? WHERE id = ?', JSON.stringify(answers), rating, nowMs(), id);
export const deleteReview = (db: SQLiteDatabase, id: string) => db.runAsync('UPDATE reviews SET deleted_at = ?, updated_at = CAST((julianday() - 2440587.5) * 86400000 AS INTEGER) WHERE id = ?', nowMs(), id);
