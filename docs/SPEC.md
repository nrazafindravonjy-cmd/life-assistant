# The Life Assistant — Specification v1

## 1. Product
- Personal Android app, English UI, single user, 100% free, offline-first.
- Target device: Xiaomi 15T Pro (12 GB RAM). Other Android phones supported.
- Goal: replace Notion, Keep and every scattered app with one app; each module is as complete as a dedicated app.

## 2. Tech stack
- React Native + Expo (TypeScript), APK built with EAS (free tier).
- Local database: SQLite (expo-sqlite) with Drizzle ORM; full-text search (FTS5).
- Encryption: SQLCipher database, app lock with PIN + fingerprint (expo-local-authentication).
- On-device AI: llama.rn running a small GGUF model (Qwen / Gemma, 1–4B), downloaded once, fully offline.
- Voice input: on-device speech recognition (Android).
- Notifications: local scheduled notifications. Home-screen widgets: react-native-android-widget.

## 3. Sync, PC access, backup (no cloud)
- PC: the phone runs a local web server; the PC opens an address in a browser on the same Wi-Fi and can read and edit everything (pairing code + local password).
- Phones: automatic sync when devices share the same Wi-Fi (discovery via mDNS, last-write-wins per field with change log).
- Backup: automatic encrypted weekly export file, copied to the PC when connected; manual export/import any time.

## 4. Design
- Inspired by the reference image: perforated "postage stamp" cards, alternating cream/black cards, large numerals, small code labels (e.g. "LA.SYS 000421"), generated gradients instead of photos.
- Different typography from the reference (to be proposed in a mockup), light + dark themes.
- Home = Today dashboard (agenda, tasks, habits, budget, mood, AI briefing), each module reachable from a stamp grid.

## 5. Modules
1. **Notes & Databases** — quick notes (Keep-like: colors, checklists, pins, labels, reminders) and Notion-like pages: nested pages, blocks (text, headings, lists, toggles, code, images, embeds), databases with properties and views (table, kanban, calendar, gallery, list), filters, sorts, templates.
2. **Tasks** — projects, sections, subtasks, priorities, due dates, recurrence, reminders, tags, Today / Upcoming / Inbox views, kanban.
3. **Calendar** — internal calendar: day/week/month/agenda views, recurring events, reminders, time-blocking with tasks.
4. **Finance (Ariary, MGA)** — accounts, income/expenses, categories, per-category budgets, subscriptions with renewal alerts, debts/loans (owed by/to), savings goals, reports and charts.
5. **Health** — weight and body measures, workouts and exercise library, sleep, water, meals and nutrition, medications with reminders, cycle tracking, symptoms.
6. **Habits & Goals** — habits with streaks and statistics, long-term goals broken into milestones linked to tasks.
7. **Journal** — daily entries, mood and energy, photos, guided prompts, gratitude, calendar view.
8. **Lists & Life** — shopping lists, recipes (linked to shopping), password vault, document scanner, contacts and birthdays, books/films/series to track, travel planner, flashcards (spaced repetition), Pomodoro/focus timer, home inventory, vehicle maintenance.
9. **Self (assessment)** — Big Five (IPIP), HEXACO, Grit, WHO-5, PSS-10, PHQ-9, GAD-7 (screening only, not a diagnosis), Rosenberg self-esteem, SWLS, attachment (ECR-R), Schwartz values, chronotype (MEQ), emotional intelligence (TEIQue-SF), cognitive mini-tests (reaction time, digit span, n-back), wheel of life, weekly/monthly/yearly reviews, history charts.
10. **AI Assistant** — chat over all your data, daily plan, summaries, natural-language and voice capture ("add 20 000 Ar for lunch"), insights crossing modules (sleep vs mood, spending vs stress).

## 6. Cross-cutting
- Links between any items, backlinks, global search, tags, quick-add button, widgets (today tasks, quick add, habits), notifications.

## 7. Build order
1. Foundation: project, design system, database, lock, navigation, Today dashboard.
2. Tasks → Calendar → Notes & Databases → Habits & Goals → Journal → Finance → Health → Self → Lists & Life.
3. AI Assistant + voice.
4. Widgets, PC web access, phone sync, backups.
Each step ends with an installable APK.
