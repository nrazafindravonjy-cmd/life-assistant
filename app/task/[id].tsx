import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ReactNode, useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, TextInput, View } from 'react-native';
import { addDays, dayLabel, parseDay, ruleLabel, timeLabel } from '../../lib/dates';
import { today } from '../../lib/db';
import {
  deleteTask, ensureTag, getTask, listProjects, listTags, priorityColors, priorityNames, Project, setReminder, setStatus,
  setTaskTags, Status, subtasks, Tag, Task, taskTagIds, toggleDone, updateTask,
} from '../../lib/tasks';
import { fonts, useTheme } from '../../lib/theme';
import { Chip } from '../../ui/Chip';
import { Glass } from '../../ui/Glass';
import { QuickAdd } from '../../ui/QuickAdd';
import { Screen } from '../../ui/Screen';
import { Check, TaskRow } from '../../ui/TaskRow';
import { T } from '../../ui/Text';

const repeats: [string | null, string][] = [[null, 'Never'], ['day:1', 'Daily'], ['weekday:1', 'Weekdays'], ['week:1', 'Weekly'], ['week:2', 'Every 2 weeks'], ['month:1', 'Monthly'], ['year:1', 'Yearly']];
const statuses: [Status, string][] = [['todo', 'To do'], ['doing', 'In progress'], ['done', 'Done']];

function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <Glass style={{ padding: 16, gap: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T v="semibold">{title}</T>{right}
      </View>
      {children}
    </Glass>
  );
}

const Row = ({ children }: { children: ReactNode }) => (
  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>{children}</ScrollView>
);

export default function TaskDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { p } = useTheme();
  const [task, setTask] = useState<Task | null>(null);
  const [subs, setSubs] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [newTag, setNewTag] = useState('');

  const load = useCallback(async () => {
    const t = await getTask(db, id);
    if (!t) return router.back();
    setTask(t); setTitle(t.title); setNotes(t.notes ?? '');
    const [s, pr, tg, ti] = await Promise.all([subtasks(db, id), listProjects(db), listTags(db), taskTagIds(db, id)]);
    setSubs(s); setProjects(pr); setTags(tg); setTagIds(ti);
  }, [db, id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (!task) return <Screen tabs={false}><View /></Screen>;

  const patch = async (x: Parameters<typeof updateTask>[2]) => { await updateTask(db, task.id, x); load(); };

  function pickDate() {
    DateTimePickerAndroid.open({
      value: task!.due_date ? parseDay(task!.due_date) : new Date(), mode: 'date',
      onChange: (e, d) => { if (e.type === 'set' && d) patch({ due_date: today(d) }); },
    });
  }

  function pickReminder() {
    const base = task!.reminder_at ? new Date(task!.reminder_at) : task!.due_date ? parseDay(task!.due_date) : new Date();
    if (!task!.reminder_at) base.setHours(9, 0, 0, 0);
    DateTimePickerAndroid.open({
      value: base, mode: 'date',
      onChange: (e, d) => {
        if (e.type !== 'set' || !d) return;
        DateTimePickerAndroid.open({
          value: base, mode: 'time', is24Hour: true,
          onChange: async (e2, t) => {
            if (e2.type !== 'set' || !t) return;
            const at = new Date(d.getFullYear(), d.getMonth(), d.getDate(), t.getHours(), t.getMinutes());
            if (at.getTime() <= Date.now()) return Alert.alert('Pick a time in the future.');
            await setReminder(db, { ...task!, title }, at.getTime());
            if (!task!.due_date) await updateTask(db, task!.id, { due_date: today(at) });
            load();
          },
        });
      },
    });
  }

  async function toggleTag(tagId: string) {
    const next = tagIds.includes(tagId) ? tagIds.filter((x) => x !== tagId) : [...tagIds, tagId];
    await setTaskTags(db, task!.id, next); load();
  }
  async function addTag() {
    if (!newTag.trim()) return;
    const tid = await ensureTag(db, newTag.replace(/^@/, ''));
    setNewTag('');
    await setTaskTags(db, task!.id, [...new Set([...tagIds, tid])]); load();
  }

  function remove() {
    Alert.alert('Delete task?', task!.sub_total ? 'Its subtasks will be deleted too.' : undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => { await deleteTask(db, task!); router.back(); } },
    ]);
  }

  const input = { fontFamily: fonts.regular, fontSize: 15, color: p.ink };
  const d = today();

  return (
    <Screen tabs={false}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold">← Back</T></Pressable>
        <Pressable onPress={remove} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold" color="#B4432E">Delete</T></Pressable>
      </View>

      <View style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-start' }}>
        <View style={{ paddingTop: 8 }}><Check size={28} done={!!task.done} priority={task.priority} onPress={async () => { await toggleDone(db, task); load(); }} /></View>
        <TextInput value={title} onChangeText={setTitle} onEndEditing={() => title.trim() && title !== task.title && patch({ title: title.trim() })}
          multiline accessibilityLabel="Title" style={{ flex: 1, fontFamily: fonts.black, fontSize: 28, lineHeight: 32, letterSpacing: -0.6, color: p.ink, padding: 0 }} />
      </View>

      <Glass style={{ padding: 16 }}>
        <TextInput value={notes} onChangeText={setNotes} onEndEditing={() => notes !== (task.notes ?? '') && patch({ notes })}
          multiline placeholder="Notes" placeholderTextColor={p.inkSoft} accessibilityLabel="Notes" style={[input, { minHeight: 60, textAlignVertical: 'top' }]} />
      </Glass>

      <Section title="Status"><Row>{statuses.map(([s, l]) => <Chip key={s} label={l} on={task.status === s} onPress={async () => { await setStatus(db, task, s); load(); }} />)}</Row></Section>

      <Section title="Due" right={<T v="label" soft>{task.due_date ? dayLabel(task.due_date) : 'No date'}</T>}>
        <Row>
          <Chip label="Today" on={task.due_date === d} onPress={() => patch({ due_date: d })} />
          <Chip label="Tomorrow" on={task.due_date === addDays(d, 1)} onPress={() => patch({ due_date: addDays(d, 1) })} />
          <Chip label="Next week" on={task.due_date === addDays(d, 7)} onPress={() => patch({ due_date: addDays(d, 7) })} />
          <Chip label="Pick date…" onPress={pickDate} />
          {task.due_date && <Chip label="Clear" onPress={() => patch({ due_date: null, recurrence: null })} />}
        </Row>
      </Section>

      <Section title="Reminder" right={<T v="label" soft>{task.reminder_at ? `${dayLabel(today(new Date(task.reminder_at)))} · ${timeLabel(task.reminder_at)}` : 'None'}</T>}>
        <Row>
          <Chip label={task.reminder_at ? 'Change…' : 'Set reminder…'} onPress={pickReminder} />
          {task.reminder_at && <Chip label="Remove" onPress={async () => { await setReminder(db, task, null); load(); }} />}
        </Row>
      </Section>

      <Section title="Repeat" right={<T v="label" soft>{ruleLabel(task.recurrence)}</T>}>
        <Row>{repeats.map(([r, l]) => <Chip key={l} label={l} on={task.recurrence === r} onPress={() => patch({ recurrence: r, due_date: r && !task.due_date ? d : task.due_date })} />)}</Row>
      </Section>

      <Section title="Priority">
        <Row>{priorityNames.map((n, i) => <Chip key={n} label={n} on={task.priority === i} color={i ? priorityColors[i] : undefined} onPress={() => patch({ priority: i })} />)}</Row>
      </Section>

      <Section title="Project">
        <Row>
          <Chip label="Inbox" on={!task.project_id} onPress={() => patch({ project_id: null })} />
          {projects.map((pr) => <Chip key={pr.id} label={pr.name} on={task.project_id === pr.id} color={pr.color ?? undefined} onPress={() => patch({ project_id: pr.id })} />)}
        </Row>
      </Section>

      <Section title="Tags">
        {tags.length > 0 && <Row>{tags.map((tg) => <Chip key={tg.id} label={`@${tg.name}`} on={tagIds.includes(tg.id)} onPress={() => toggleTag(tg.id)} />)}</Row>}
        <TextInput value={newTag} onChangeText={setNewTag} onSubmitEditing={addTag} placeholder="New tag" placeholderTextColor={p.inkSoft} accessibilityLabel="New tag"
          autoCapitalize="none" style={[input, { height: 40, borderBottomWidth: 1, borderColor: p.line }]} />
      </Section>

      {!task.parent_id && (
        <Section title="Subtasks" right={<T v="label" soft>{task.sub_done}/{task.sub_total}</T>}>
          {subs.map((s, i) => <TaskRow key={s.id} task={s} last={i === subs.length - 1} hideProject onToggle={async (x) => { await toggleDone(db, x); load(); }} />)}
          <QuickAdd placeholder="Add a subtask…" defaults={{ parent_id: task.id, project_id: task.project_id }} onAdded={load} />
        </Section>
      )}
    </Screen>
  );
}
