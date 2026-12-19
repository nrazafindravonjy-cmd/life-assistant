import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { dayLabel, diffDays } from '../../lib/dates';
import { today } from '../../lib/db';
import { createProject, listProjects, listTasks, Project, projectColors, Task, toggleDone, View as TaskView } from '../../lib/tasks';
import { fonts, useTheme } from '../../lib/theme';
import { Chip } from '../../ui/Chip';
import { Glass } from '../../ui/Glass';
import { QuickAdd } from '../../ui/QuickAdd';
import { Back } from '../../ui/Back';
import { Screen } from '../../ui/Screen';
import { TaskRow } from '../../ui/TaskRow';
import { T } from '../../ui/Text';

const views: { id: TaskView; label: string }[] = [
  { id: 'today', label: 'Today' }, { id: 'upcoming', label: 'Upcoming' }, { id: 'inbox', label: 'Inbox' },
  { id: 'all', label: 'All' }, { id: 'done', label: 'Done' },
];

function group(view: TaskView, tasks: Task[]) {
  if (view === 'done') return [{ title: 'Completed', tasks }];
  const map = new Map<string, Task[]>();
  const d = today();
  for (const t of tasks) {
    const key = !t.due_date ? 'No date' : diffDays(t.due_date, d) < 0 ? 'Overdue' : dayLabel(t.due_date);
    map.set(key, [...(map.get(key) ?? []), t]);
  }
  return [...map].map(([title, tasks]) => ({ title, tasks }));
}

export default function Tasks() {
  const db = useSQLiteContext();
  const { p } = useTheme();
  const [view, setView] = useState<TaskView>('today');
  const [search, setSearch] = useState('');
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [newProject, setNewProject] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [t, pr] = await Promise.all([listTasks(db, view, search), listProjects(db)]);
    setTasks(t); setProjects(pr);
  }, [db, view, search]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const groups = useMemo(() => group(view, tasks), [view, tasks]);
  const toggle = async (t: Task) => { await toggleDone(db, t); load(); };

  async function addProject() {
    const name = newProject?.trim();
    if (name) await createProject(db, name, projectColors[projects.length % projectColors.length]);
    setNewProject(null);
    load();
  }

  return (
    <Screen>
      <Back onPress={() => router.navigate('/')} />
      <T v="hero">Tasks</T>
      <TextInput value={search} onChangeText={setSearch} placeholder="Search tasks" placeholderTextColor={p.inkSoft} accessibilityLabel="Search tasks"
        style={{ height: 44, borderRadius: 22, paddingHorizontal: 16, backgroundColor: p.glass, borderWidth: 1, borderColor: p.glassBorder, fontFamily: fonts.regular, fontSize: 15, color: p.ink }} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
        {views.map((v) => <Chip key={v.id} label={v.label} on={view === v.id} onPress={() => setView(v.id)} />)}
      </ScrollView>
      {view !== 'done' && (
        <QuickAdd hint={tasks.length === 0} onAdded={load}
          defaults={view === 'today' ? { due_date: today() } : undefined}
          placeholder={view === 'today' ? 'Add a task for today…' : 'Add a task…'} />
      )}

      {groups.length === 0 && (
        <Glass style={{ padding: 20 }}>
          <T v="semibold">{search ? 'No match.' : view === 'today' ? 'Nothing due today.' : 'Nothing here.'}</T>
          <T v="label" soft>{search ? 'Try another word.' : 'Enjoy the calm, or plan something ahead.'}</T>
        </Glass>
      )}
      {groups.map((g) => (
        <Glass key={g.title} style={{ paddingHorizontal: 18, paddingTop: 14, paddingBottom: 4 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T v="semibold" color={g.title === 'Overdue' ? '#B4432E' : p.ink}>{g.title}</T>
            <T v="label" soft>{g.tasks.length}</T>
          </View>
          {g.tasks.map((t, i) => <TaskRow key={t.id} task={t} onToggle={toggle} last={i === g.tasks.length - 1} hideDate={g.title !== 'Overdue' && view !== 'all' && view !== 'inbox' && view !== 'done'} />)}
        </Glass>
      ))}

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
        <T v="h2">Projects</T>
        <Pressable onPress={() => setNewProject('')} hitSlop={10} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold" color={p.accent}>+ New</T></Pressable>
      </View>
      {newProject !== null && (
        <TextInput autoFocus value={newProject} onChangeText={setNewProject} onSubmitEditing={addProject} onBlur={addProject}
          placeholder="Project name" placeholderTextColor={p.inkSoft} accessibilityLabel="Project name"
          style={{ height: 46, borderRadius: 16, paddingHorizontal: 14, backgroundColor: p.glass, borderWidth: 1, borderColor: p.glassBorder, fontFamily: fonts.regular, fontSize: 15, color: p.ink }} />
      )}
      {projects.length === 0 && newProject === null && <T v="label" soft>Group tasks by area of life: Home, Work, Studies…</T>}
      {projects.map((pr) => (
        <Glass key={pr.id} onPress={() => router.push({ pathname: '/project/[id]', params: { id: pr.id } })} style={{ padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: pr.color ?? p.accent }} />
          <T v="semibold" style={{ flex: 1 }}>{pr.name}</T>
          <T v="label" soft>{pr.open} open</T>
        </Glass>
      ))}
    </Screen>
  );
}
