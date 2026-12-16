import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { dayLabel, diffDays, timeLabel } from '../lib/dates';
import { today } from '../lib/db';
import { priorityColors, Task } from '../lib/tasks';
import { useTheme } from '../lib/theme';
import { T } from './Text';

type Props = { task: Task; onToggle: (t: Task) => void; last?: boolean; hideProject?: boolean; hideDate?: boolean };

export function Check({ done, priority, onPress, size = 22 }: { done: boolean; priority: number; onPress: () => void; size?: number }) {
  const { p } = useTheme();
  const ring = priority ? priorityColors[priority] : p.inkSoft;
  return (
    <Pressable onPress={() => { Haptics.selectionAsync(); onPress(); }} hitSlop={10} accessibilityRole="checkbox" accessibilityState={{ checked: done }}
      style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1.6, borderColor: done ? p.accent : ring, backgroundColor: done ? p.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
      {done && <Svg width={12} height={12} viewBox="0 0 12 12"><Path d="M2 6.5l2.5 2.5L10 3.5" stroke="#fff" strokeWidth={1.8} fill="none" /></Svg>}
    </Pressable>
  );
}

export function TaskRow({ task, onToggle, last, hideProject, hideDate }: Props) {
  const { p } = useTheme();
  const overdue = !!task.due_date && !task.done && diffDays(task.due_date, today()) < 0;
  const meta: string[] = [];
  if (task.due_date && !hideDate) meta.push(dayLabel(task.due_date));
  if (task.reminder_at && !task.done) meta.push(`⏰ ${timeLabel(task.reminder_at)}`);
  if (task.recurrence) meta.push('↻');
  if (task.sub_total) meta.push(`${task.sub_done}/${task.sub_total}`);
  if (task.project_name && !hideProject) meta.push(`# ${task.project_name}`);
  if (task.tags) meta.push(task.tags.split(' ').map((x) => `@${x}`).join(' '));
  return (
    <Pressable onPress={() => router.push({ pathname: '/task/[id]', params: { id: task.id } })}
      style={({ pressed }) => ({ flexDirection: 'row', gap: 12, paddingVertical: 12, borderBottomWidth: last ? 0 : 1, borderColor: p.line, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ paddingTop: 1 }}><Check done={!!task.done} priority={task.priority} onPress={() => onToggle(task)} /></View>
      <View style={{ flex: 1, gap: 2 }}>
        <T style={{ textDecorationLine: task.done ? 'line-through' : 'none', opacity: task.done ? 0.5 : 1 }}>{task.title}</T>
        {meta.length > 0 && <T v="label" color={overdue ? '#B4432E' : p.inkSoft} numberOfLines={1}>{meta.join('  ·  ')}</T>}
      </View>
    </Pressable>
  );
}
