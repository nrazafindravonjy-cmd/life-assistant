import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, TextInput, View } from 'react-native';
import { addDays, parseDay } from '../../lib/dates';
import { today } from '../../lib/db';
import { archiveHabit, deleteHabit, getHabit, Goal, Habit, habitColors, isScheduled, logsBetween, saveHabit, Stats, stats, WEEK } from '../../lib/habits';
import { fonts, useTheme } from '../../lib/theme';
import { Chip } from '../../ui/Chip';
import { Glass } from '../../ui/Glass';
import { Screen } from '../../ui/Screen';
import { T } from '../../ui/Text';

const WEEKS = 17;

export default function HabitEditor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';
  const db = useSQLiteContext();
  const { p } = useTheme();
  const [habit, setHabit] = useState<Habit | null>(null);
  const [name, setName] = useState('');
  const [color, setColor] = useState(habitColors[0]);
  const [schedule, setSchedule] = useState('1111111');
  const [target, setTarget] = useState('1');
  const [unit, setUnit] = useState('');
  const [reminder, setReminder] = useState<string | null>(null);
  const [goalId, setGoalId] = useState<string | null>(null);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [logs, setLogs] = useState<Map<string, number>>(new Map());
  const [st, setSt] = useState<Stats | null>(null);

  useEffect(() => {
    db.getAllAsync<Goal>(`SELECT * FROM goals WHERE deleted_at IS NULL AND status = 'active' ORDER BY title`).then(setGoals);
    if (isNew) return;
    (async () => {
      const h = await getHabit(db, id);
      if (!h) return router.back();
      setHabit(h); setName(h.name); setColor(h.color ?? habitColors[0]); setSchedule(h.schedule); setTarget(String(h.target)); setUnit(h.unit ?? ''); setReminder(h.reminder); setGoalId(h.goal_id);
      const l = await logsBetween(db, addDays(today(), -400), today(), id);
      setLogs(l); setSt(stats(h, l));
    })();
  }, [db, id, isNew]);

  async function save() {
    if (!name.trim()) return Alert.alert('Name the habit.');
    if (!schedule.includes('1')) return Alert.alert('Pick at least one day.');
    await saveHabit(db, isNew ? null : id, { name: name.trim(), color, schedule, target: Math.max(1, parseInt(target, 10) || 1), unit: unit.trim() || null, reminder, goal_id: goalId });
    router.back();
  }
  const pickTime = () => {
    const d = new Date(); const [h, m] = (reminder ?? '08:00').split(':').map(Number); d.setHours(h, m, 0, 0);
    DateTimePickerAndroid.open({ value: d, mode: 'time', is24Hour: true, onChange: (e, t) => e.type === 'set' && t && setReminder(`${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`) });
  };
  const remove = () => Alert.alert('Delete habit?', 'Its history is deleted too. Archive it to keep the history.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Archive', onPress: async () => { await archiveHabit(db, id, true); router.back(); } },
    { text: 'Delete', style: 'destructive', onPress: async () => { await deleteHabit(db, id); router.back(); } },
  ]);

  const input = { fontFamily: fonts.regular, fontSize: 15, color: p.ink, height: 44, borderBottomWidth: 1, borderColor: p.line };
  // Heatmap: WEEKS columns × 7 rows (Mon..Sun), last column is this week.
  const start = addDays(today(), -((parseDay(today()).getDay() + 6) % 7) - (WEEKS - 1) * 7);

  return (
    <Screen tabs={false}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold">Cancel</T></Pressable>
        <Pressable onPress={save} style={{ minHeight: 40, paddingHorizontal: 18, borderRadius: 20, backgroundColor: p.ink, justifyContent: 'center' }}><T v="semibold" color={p.bg}>Save</T></Pressable>
      </View>
      <TextInput value={name} onChangeText={setName} placeholder="Habit name" placeholderTextColor={p.inkSoft} autoFocus={isNew} accessibilityLabel="Habit name"
        style={{ fontFamily: fonts.black, fontSize: 28, lineHeight: 34, color: p.ink, padding: 0 }} />

      {st && habit && (
        <>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {[['Streak', st.current], ['Best', st.best], ['30 days', `${st.rate30}%`], ['Total', st.total]].map(([l, v]) => (
              <Glass key={l} style={{ flex: 1, padding: 12 }}><T v="label" soft>{l}</T><T v="number" adjustsFontSizeToFit numberOfLines={1}>{v}</T></Glass>
            ))}
          </View>
          <Glass style={{ padding: 14, gap: 8 }}>
            <T v="semibold">Last {WEEKS} weeks</T>
            <View style={{ flexDirection: 'row', gap: 3 }}>
              {Array.from({ length: WEEKS }, (_, w) => (
                <View key={w} style={{ flex: 1, gap: 3 }}>
                  {Array.from({ length: 7 }, (_, d) => {
                    const day = addDays(start, w * 7 + d);
                    const v = logs.get(`${habit.id}|${day}`) ?? 0;
                    const future = day > today();
                    return <View key={d} style={{ aspectRatio: 1, borderRadius: 3, backgroundColor: future ? 'transparent' : v >= habit.target ? color : v ? `${color}77` : isScheduled(habit, day) ? p.line : 'transparent' }} />;
                  })}
                </View>
              ))}
            </View>
          </Glass>
        </>
      )}

      <Glass style={{ padding: 16, gap: 10 }}>
        <T v="semibold">Days</T>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {WEEK.map((w, i) => (
            <Pressable key={w} onPress={() => setSchedule(schedule.slice(0, i) + (schedule[i] === '1' ? '0' : '1') + schedule.slice(i + 1))} accessibilityLabel={w} accessibilityState={{ selected: schedule[i] === '1' }}
              style={{ flex: 1, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: schedule[i] === '1' ? p.ink : p.glass }}>
              <T v="label" color={schedule[i] === '1' ? p.bg : p.ink}>{w[0]}</T>
            </Pressable>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Chip label="Every day" on={schedule === '1111111'} onPress={() => setSchedule('1111111')} />
          <Chip label="Weekdays" on={schedule === '1111100'} onPress={() => setSchedule('1111100')} />
          <Chip label="Weekends" on={schedule === '0000011'} onPress={() => setSchedule('0000011')} />
        </View>
      </Glass>

      <Glass style={{ padding: 16, gap: 6 }}>
        <T v="semibold">Daily target</T>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <TextInput value={target} onChangeText={setTarget} keyboardType="number-pad" accessibilityLabel="Target" style={[input, { width: 70 }]} />
          <TextInput value={unit} onChangeText={setUnit} placeholder="unit (glasses, pages, min…)" placeholderTextColor={p.inkSoft} accessibilityLabel="Unit" style={[input, { flex: 1 }]} />
        </View>
        <T v="label" soft>With a target above 1, tap to count up and long-press to count down.</T>
      </Glass>

      <Glass style={{ padding: 16, gap: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v="semibold">Reminder</T><T v="label" soft>{reminder ?? 'None'}</T></View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip label={reminder ? 'Change time…' : 'Set time…'} onPress={pickTime} />
          {reminder && <Chip label="Remove" onPress={() => setReminder(null)} />}
        </View>
      </Glass>

      <Glass style={{ padding: 16, gap: 10 }}>
        <T v="semibold">Colour</T>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          {habitColors.map((c) => <Pressable key={c} onPress={() => setColor(c)} accessibilityLabel={`Colour ${c}`} style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c, borderWidth: color === c ? 3 : 0, borderColor: p.glassBorder }} />)}
        </View>
      </Glass>

      {goals.length > 0 && (
        <Glass style={{ padding: 16, gap: 10 }}>
          <T v="semibold">Supports goal</T>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            <Chip label="None" on={!goalId} onPress={() => setGoalId(null)} />
            {goals.map((g) => <Chip key={g.id} label={g.title} on={goalId === g.id} onPress={() => setGoalId(g.id)} />)}
          </ScrollView>
        </Glass>
      )}

      {!isNew && (
        <Pressable onPress={remove} style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}><T v="semibold" color="#B4432E">Archive or delete</T></Pressable>
      )}
    </Screen>
  );
}
