import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Switch, TextInput, View } from 'react-native';
import { dayLabel, parseDay, ruleLabel } from '../../lib/dates';
import { today } from '../../lib/db';
import { deleteEvent, Event, eventColors, fmtTime, getEvent, reminderOptions, saveEvent } from '../../lib/events';
import { fonts, useTheme } from '../../lib/theme';
import { Chip } from '../../ui/Chip';
import { Glass } from '../../ui/Glass';
import { Screen } from '../../ui/Screen';
import { T } from '../../ui/Text';

const repeats: [string | null, string][] = [[null, 'Never'], ['day:1', 'Daily'], ['weekday:1', 'Weekdays'], ['week:1', 'Weekly'], ['week:2', 'Every 2 weeks'], ['month:1', 'Monthly'], ['year:1', 'Yearly']];
const HOUR = 3_600_000;

export default function EventEditor() {
  const { id, day, hour } = useLocalSearchParams<{ id: string; day?: string; hour?: string }>();
  const isNew = id === 'new';
  const db = useSQLiteContext();
  const { p } = useTheme();
  const [orig, setOrig] = useState<Event | null>(null);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [location, setLocation] = useState('');
  const [color, setColor] = useState(eventColors[0]);
  const [allDay, setAllDay] = useState(false);
  const [start, setStart] = useState(() => {
    const d = parseDay(day || today());
    const h = hour ? Number(hour) : Math.min(22, new Date().getHours() + 1);
    d.setHours(h, 0, 0, 0);
    return d.getTime();
  });
  const [end, setEnd] = useState(start + HOUR);
  const [recurrence, setRecurrence] = useState<string | null>(null);
  const [reminder, setReminder] = useState<number | null>(10);

  useEffect(() => {
    if (isNew) return;
    getEvent(db, id).then((e) => {
      if (!e) return router.back();
      setOrig(e); setTitle(e.title); setNotes(e.notes ?? ''); setLocation(e.location ?? ''); setColor(e.color ?? eventColors[0]);
      setAllDay(!!e.all_day); setStart(e.start_at); setEnd(e.all_day ? e.end_at - 1 : e.end_at); setRecurrence(e.recurrence); setReminder(e.reminder_min);
    });
  }, [db, id, isNew]);

  /** Moves the start; the end keeps the same duration. */
  const moveStart = (ms: number) => { setEnd(ms + Math.max(end - start, allDay ? 0 : 15 * 60_000)); setStart(ms); };

  function pick(which: 'start' | 'end', mode: 'date' | 'time') {
    const cur = new Date(which === 'start' ? start : end);
    DateTimePickerAndroid.open({
      value: cur, mode, is24Hour: true,
      onChange: (e, d) => {
        if (e.type !== 'set' || !d) return;
        const n = new Date(cur);
        if (mode === 'date') n.setFullYear(d.getFullYear(), d.getMonth(), d.getDate()); else n.setHours(d.getHours(), d.getMinutes(), 0, 0);
        if (which === 'start') moveStart(n.getTime()); else setEnd(Math.max(n.getTime(), start + (allDay ? 0 : 15 * 60_000)));
      },
    });
  }

  async function save() {
    if (!title.trim()) return Alert.alert('Give the event a title.');
    let s = start, e = end;
    if (allDay) {
      const a = new Date(s); a.setHours(0, 0, 0, 0); s = a.getTime();
      const b = new Date(e); b.setHours(0, 0, 0, 0); b.setDate(b.getDate() + 1); e = b.getTime();
    }
    await saveEvent(db, isNew ? null : id, {
      title: title.trim(), notes: notes.trim() || null, location: location.trim() || null, color, start_at: s, end_at: e,
      all_day: allDay ? 1 : 0, recurrence, reminder_min: reminder, task_id: orig?.task_id ?? null,
    });
    router.back();
  }

  const remove = () => Alert.alert('Delete event?', recurrence ? 'All occurrences will be deleted.' : undefined, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: async () => { await deleteEvent(db, orig!); router.back(); } },
  ]);

  const input = { fontFamily: fonts.regular, fontSize: 15, color: p.ink };
  const when = (label: string, ms: number, which: 'start' | 'end') => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <T v="medium" soft style={{ width: 50 }}>{label}</T>
      <Chip label={dayLabel(today(new Date(ms)))} onPress={() => pick(which, 'date')} />
      {!allDay && <Chip label={fmtTime(ms)} onPress={() => pick(which, 'time')} />}
    </View>
  );

  return (
    <Screen tabs={false}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold">Cancel</T></Pressable>
        <Pressable onPress={save} style={{ minHeight: 40, paddingHorizontal: 18, borderRadius: 20, backgroundColor: p.ink, justifyContent: 'center' }}><T v="semibold" color={p.bg}>Save</T></Pressable>
      </View>
      <TextInput value={title} onChangeText={setTitle} placeholder="Event title" placeholderTextColor={p.inkSoft} autoFocus={isNew} accessibilityLabel="Event title"
        style={{ fontFamily: fonts.black, fontSize: 28, lineHeight: 34, letterSpacing: -0.6, color: p.ink, padding: 0 }} />

      <Glass style={{ padding: 16, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <T v="semibold" style={{ flex: 1 }}>All day</T>
          <Switch value={allDay} onValueChange={setAllDay} trackColor={{ true: p.accent }} />
        </View>
        {when('Starts', start, 'start')}
        {when('Ends', end, 'end')}
      </Glass>

      <Glass style={{ padding: 16, gap: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v="semibold">Repeat</T><T v="label" soft>{ruleLabel(recurrence)}</T></View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {repeats.map(([r, l]) => <Chip key={l} label={l} on={recurrence === r} onPress={() => setRecurrence(r)} />)}
        </ScrollView>
      </Glass>

      <Glass style={{ padding: 16, gap: 10 }}>
        <T v="semibold">Reminder</T>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {reminderOptions.map(([m, l]) => <Chip key={l} label={l} on={reminder === m} onPress={() => setReminder(m)} />)}
        </ScrollView>
      </Glass>

      <Glass style={{ padding: 16, gap: 12 }}>
        <T v="semibold">Colour</T>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          {eventColors.map((c) => (
            <Pressable key={c} onPress={() => setColor(c)} accessibilityLabel={`Colour ${c}`}
              style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c, borderWidth: color === c ? 3 : 0, borderColor: p.glassBorder }} />
          ))}
        </View>
      </Glass>

      <Glass style={{ padding: 16, gap: 8 }}>
        <TextInput value={location} onChangeText={setLocation} placeholder="Location" placeholderTextColor={p.inkSoft} accessibilityLabel="Location"
          style={[input, { height: 40, borderBottomWidth: 1, borderColor: p.line }]} />
        <TextInput value={notes} onChangeText={setNotes} placeholder="Notes" placeholderTextColor={p.inkSoft} multiline accessibilityLabel="Notes"
          style={[input, { minHeight: 70, textAlignVertical: 'top' }]} />
      </Glass>

      {!isNew && orig && (
        <Pressable onPress={remove} style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}><T v="semibold" color="#B4432E">Delete event</T></Pressable>
      )}
    </Screen>
  );
}
