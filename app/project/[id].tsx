import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, TextInput, useWindowDimensions, View } from 'react-native';
import { dayLabel } from '../../lib/dates';
import { deleteProject, listProjects, Project, projectColors, projectTasks, setStatus, Status, Task, toggleDone, updateProject } from '../../lib/tasks';
import { fonts, useTheme } from '../../lib/theme';
import { Chip } from '../../ui/Chip';
import { Glass } from '../../ui/Glass';
import { QuickAdd } from '../../ui/QuickAdd';
import { Screen } from '../../ui/Screen';
import { Check, TaskRow } from '../../ui/TaskRow';
import { T } from '../../ui/Text';

const columns: [Status, string][] = [['todo', 'To do'], ['doing', 'In progress'], ['done', 'Done']];

export default function ProjectScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { p } = useTheme();
  const { width } = useWindowDimensions();
  const [project, setProject] = useState<Project | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [mode, setMode] = useState<'list' | 'board'>('list');
  const [name, setName] = useState('');
  const [showDone, setShowDone] = useState(false);

  const load = useCallback(async () => {
    const pr = (await listProjects(db)).find((x) => x.id === id);
    if (!pr) return router.back();
    setProject(pr); setName(pr.name);
    setTasks(await projectTasks(db, id));
  }, [db, id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (!project) return <Screen tabs={false}><View /></Screen>;

  const toggle = async (t: Task) => { await toggleDone(db, t); load(); };
  const move = async (t: Task, dir: -1 | 1) => {
    const i = columns.findIndex(([s]) => s === t.status) + dir;
    if (i >= 0 && i < columns.length) { await setStatus(db, t, columns[i][0]); load(); }
  };
  const remove = () => Alert.alert('Delete project?', 'Its tasks move to the Inbox.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: async () => { await deleteProject(db, project.id); router.back(); } },
  ]);

  const open = tasks.filter((t) => !t.done);
  const done = tasks.filter((t) => t.done);
  const colW = Math.min(300, width * 0.78);

  return (
    <Screen tabs={false}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold">← Back</T></Pressable>
        <Pressable onPress={remove} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold" color="#B4432E">Delete</T></Pressable>
      </View>
      <TextInput value={name} onChangeText={setName} onEndEditing={() => name.trim() && updateProject(db, project.id, name.trim(), project.color ?? projectColors[0])}
        accessibilityLabel="Project name" style={{ fontFamily: fonts.black, fontSize: 38, lineHeight: 42, letterSpacing: -1, color: p.ink, padding: 0 }} />
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        {projectColors.map((c) => (
          <Pressable key={c} accessibilityLabel={`Colour ${c}`} onPress={async () => { await updateProject(db, project.id, project.name, c); load(); }}
            style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c, borderWidth: project.color === c ? 3 : 0, borderColor: p.glassBorder }} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip label="List" on={mode === 'list'} onPress={() => setMode('list')} />
        <Chip label="Board" on={mode === 'board'} onPress={() => setMode('board')} />
        <View style={{ flex: 1 }} />
        <T v="label" soft style={{ alignSelf: 'center' }}>{open.length} open · {done.length} done</T>
      </View>
      <QuickAdd defaults={{ project_id: project.id }} onAdded={load} placeholder={`Add to ${project.name}…`} />

      {mode === 'list' ? (
        <>
          <Glass style={{ paddingHorizontal: 18, paddingVertical: 4 }}>
            {open.length === 0 && <T soft style={{ paddingVertical: 14 }}>All clear in this project.</T>}
            {open.map((t, i) => <TaskRow key={t.id} task={t} onToggle={toggle} hideProject last={i === open.length - 1} />)}
          </Glass>
          {done.length > 0 && (
            <Pressable onPress={() => setShowDone(!showDone)} style={{ minHeight: 44, justifyContent: 'center' }}>
              <T v="semibold" soft>{showDone ? 'Hide' : 'Show'} {done.length} completed</T>
            </Pressable>
          )}
          {showDone && (
            <Glass style={{ paddingHorizontal: 18, paddingVertical: 4 }}>
              {done.map((t, i) => <TaskRow key={t.id} task={t} onToggle={toggle} hideProject last={i === done.length - 1} />)}
            </Glass>
          )}
        </>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}
          snapToInterval={colW + 12} decelerationRate="fast">
          {columns.map(([s, label], ci) => {
            const items = tasks.filter((t) => t.status === s);
            return (
              <Glass key={s} style={{ width: colW, padding: 12, gap: 10, alignSelf: 'flex-start' }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v="semibold">{label}</T><T v="label" soft>{items.length}</T></View>
                {items.length === 0 && <T v="label" soft>Empty</T>}
                {items.map((t) => (
                  <Pressable key={t.id} onPress={() => router.push({ pathname: '/task/[id]', params: { id: t.id } })}
                    style={{ backgroundColor: p.glass, borderRadius: 16, padding: 12, gap: 8, borderWidth: 1, borderColor: p.glassBorder }}>
                    <View style={{ flexDirection: 'row', gap: 10 }}>
                      <Check done={!!t.done} priority={t.priority} onPress={() => toggle(t)} size={20} />
                      <T style={{ flex: 1 }}>{t.title}</T>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <T v="label" soft style={{ flex: 1 }}>{t.due_date ? dayLabel(t.due_date) : ''}{t.sub_total ? `  ·  ${t.sub_done}/${t.sub_total}` : ''}</T>
                      {ci > 0 && <Pressable onPress={() => move(t, -1)} accessibilityLabel="Move left" hitSlop={8} style={{ width: 36, height: 32, alignItems: 'center', justifyContent: 'center' }}><T v="semibold">←</T></Pressable>}
                      {ci < columns.length - 1 && <Pressable onPress={() => move(t, 1)} accessibilityLabel="Move right" hitSlop={8} style={{ width: 36, height: 32, alignItems: 'center', justifyContent: 'center' }}><T v="semibold">→</T></Pressable>}
                    </View>
                  </Pressable>
                ))}
              </Glass>
            );
          })}
        </ScrollView>
      )}
    </Screen>
  );
}
