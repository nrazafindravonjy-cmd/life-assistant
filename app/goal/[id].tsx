import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, TextInput, View } from 'react-native';
import { dayLabel, parseDay } from '../../lib/dates';
import { today } from '../../lib/db';
import {
  addMilestone, areas, deleteGoal, deleteMilestone, getGoal, Goal, Habit, habitColors, Milestone, milestones, toggleMilestone, updateGoal,
} from '../../lib/habits';
import { createTask, Task, toggleDone } from '../../lib/tasks';
import { fonts, useTheme } from '../../lib/theme';
import { Chip } from '../../ui/Chip';
import { Glass } from '../../ui/Glass';
import { Screen } from '../../ui/Screen';
import { TaskRow } from '../../ui/TaskRow';
import { T } from '../../ui/Text';

export default function GoalScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { p } = useTheme();
  const [goal, setGoal] = useState<Goal | null>(null);
  const [title, setTitle] = useState('');
  const [why, setWhy] = useState('');
  const [ms, setMs] = useState<Milestone[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [newMs, setNewMs] = useState('');
  const [newTask, setNewTask] = useState('');

  const load = useCallback(async () => {
    const g = await getGoal(db, id);
    if (!g) return router.back();
    setGoal(g); setTitle(g.title); setWhy(g.why ?? '');
    const [m, t, h] = await Promise.all([
      milestones(db, id),
      db.getAllAsync<Task>(`SELECT * FROM tasks WHERE goal_id = ? AND deleted_at IS NULL ORDER BY done, due_date IS NULL, due_date`, id),
      db.getAllAsync<Habit>('SELECT * FROM habits WHERE goal_id = ? AND deleted_at IS NULL AND archived = 0', id),
    ]);
    setMs(m); setTasks(t); setHabits(h);
  }, [db, id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (!goal) return <Screen tabs={false}><View /></Screen>;
  const set = async (x: Parameters<typeof updateGoal>[2]) => { await updateGoal(db, id, x); load(); };
  const total = ms.length + tasks.length, done = ms.filter((m) => m.done).length + tasks.filter((t) => t.done).length;
  const pct = goal.status === 'done' ? 100 : total ? Math.round((done / total) * 100) : 0;
  const col = goal.color ?? p.accent;
  const daysLeft = goal.deadline ? Math.round((parseDay(goal.deadline).getTime() - parseDay(today()).getTime()) / 86_400_000) : null;
  const input = { fontFamily: fonts.regular, fontSize: 15, color: p.ink };

  return (
    <Screen tabs={false}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold">← Goals</T></Pressable>
        <Pressable onPress={() => Alert.alert('Delete goal?', 'Milestones are deleted; linked tasks and habits are kept.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { await deleteGoal(db, id); router.back(); } }])}
          hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold" color="#B4432E">Delete</T></Pressable>
      </View>
      <TextInput value={title} onChangeText={setTitle} onEndEditing={() => title.trim() && set({ title: title.trim() })} multiline accessibilityLabel="Goal"
        style={{ fontFamily: fonts.black, fontSize: 30, lineHeight: 36, letterSpacing: -0.6, color: p.ink, padding: 0 }} />

      <Glass style={{ padding: 16, gap: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <T v="number" color={col}>{pct}%</T>
          <T v="label" soft>{daysLeft === null ? 'No deadline' : daysLeft >= 0 ? `${daysLeft} days left` : `${-daysLeft} days late`}</T>
        </View>
        <View style={{ height: 10, borderRadius: 5, backgroundColor: p.line, overflow: 'hidden' }}><View style={{ width: `${pct}%`, height: 10, backgroundColor: col }} /></View>
        <T v="label" soft>{done} of {total} steps done</T>
      </Glass>

      <Glass style={{ padding: 16, gap: 6 }}>
        <T v="semibold">Why it matters</T>
        <TextInput value={why} onChangeText={setWhy} onEndEditing={() => set({ why })} multiline placeholder="Your reason keeps you going on hard days." placeholderTextColor={p.inkSoft} accessibilityLabel="Why"
          style={[input, { minHeight: 50, textAlignVertical: 'top' }]} />
      </Glass>

      <Glass style={{ padding: 16, gap: 10 }}>
        <T v="semibold">Status</T>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(['active', 'done', 'dropped'] as const).map((s) => <Chip key={s} label={s[0].toUpperCase() + s.slice(1)} on={goal.status === s} onPress={() => set({ status: s })} />)}
        </View>
        <T v="semibold">Area of life</T>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {areas.map((a) => <Chip key={a} label={a} on={goal.area === a} onPress={() => set({ area: goal.area === a ? null : a })} />)}
        </ScrollView>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v="semibold">Deadline</T><T v="label" soft>{goal.deadline ? dayLabel(goal.deadline) : 'None'}</T></View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip label="Pick date…" onPress={() => DateTimePickerAndroid.open({ value: goal.deadline ? parseDay(goal.deadline) : new Date(), mode: 'date', onChange: (e, d) => e.type === 'set' && d && set({ deadline: today(d) }) })} />
          {goal.deadline && <Chip label="Clear" onPress={() => set({ deadline: null })} />}
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          {habitColors.map((c) => <Pressable key={c} onPress={() => set({ color: c })} accessibilityLabel={`Colour ${c}`} style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c, borderWidth: goal.color === c ? 3 : 0, borderColor: p.glassBorder }} />)}
        </View>
      </Glass>

      <Glass style={{ padding: 16, gap: 4 }}>
        <T v="semibold">Milestones</T>
        {ms.map((m) => (
          <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}>
            <Pressable onPress={async () => { await toggleMilestone(db, m); load(); }} hitSlop={8} accessibilityRole="checkbox" accessibilityState={{ checked: !!m.done }}
              style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 1.6, borderColor: m.done ? col : p.inkSoft, backgroundColor: m.done ? col : 'transparent' }} />
            <T style={{ flex: 1, textDecorationLine: m.done ? 'line-through' : 'none', opacity: m.done ? 0.5 : 1 }}>{m.title}</T>
            <Pressable onPress={async () => { await deleteMilestone(db, m.id); load(); }} hitSlop={8} accessibilityLabel="Remove milestone"><T soft>×</T></Pressable>
          </View>
        ))}
        <TextInput value={newMs} onChangeText={setNewMs} onSubmitEditing={async () => { if (newMs.trim()) { await addMilestone(db, id, newMs.trim()); setNewMs(''); load(); } }}
          blurOnSubmit={false} placeholder="+ Add milestone" placeholderTextColor={p.inkSoft} accessibilityLabel="New milestone" style={[input, { height: 44 }]} />
      </Glass>

      <Glass style={{ padding: 16, gap: 4 }}>
        <T v="semibold">Tasks for this goal</T>
        {tasks.map((t, i) => <TaskRow key={t.id} task={t} last={i === tasks.length - 1} onToggle={async (x) => { await toggleDone(db, x); load(); }} />)}
        <TextInput value={newTask} onChangeText={setNewTask} onSubmitEditing={async () => {
          if (!newTask.trim()) return;
          const tid = await createTask(db, { title: newTask.trim() });
          await db.runAsync('UPDATE tasks SET goal_id = ? WHERE id = ?', id, tid);
          setNewTask(''); load();
        }} blurOnSubmit={false} placeholder="+ Add task" placeholderTextColor={p.inkSoft} accessibilityLabel="New task" style={[input, { height: 44 }]} />
      </Glass>

      {habits.length > 0 && (
        <Glass style={{ padding: 16, gap: 6 }}>
          <T v="semibold">Supporting habits</T>
          {habits.map((h) => <Pressable key={h.id} onPress={() => router.push({ pathname: '/habit/[id]', params: { id: h.id } })} style={{ minHeight: 40, justifyContent: 'center' }}><T>↻ {h.name}</T></Pressable>)}
        </Glass>
      )}
    </Screen>
  );
}
