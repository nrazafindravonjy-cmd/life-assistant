import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { today } from '../../lib/db';
import { deleteWorkout, getWorkout, saveWorkout, SetRow, workoutTypes } from '../../lib/health';
import { useTheme } from '../../lib/theme';
import { Chip } from '../../ui/Chip';
import { DayField, Field, Input, Pick } from '../../ui/Field';
import { Glass } from '../../ui/Glass';
import { Screen } from '../../ui/Screen';
import { T } from '../../ui/Text';

const n = (s: string) => { const v = Number(s.replace(',', '.')); return s.trim() && Number.isFinite(v) ? v : null; };
type SetText = { exercise: string; reps: string; weight: string };

export default function WorkoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { p } = useTheme();
  const isNew = id === 'new';
  const [w, setW] = useState({ day: today(), type: 'Walk', minutes: '', distance: '', kcal: '', intensity: null as string | null, note: '' });
  const [sets, setSets] = useState<SetText[]>([]);

  useEffect(() => {
    if (isNew) return;
    getWorkout(db, id).then((x) => {
      if (!x) return router.back();
      setW({ day: x.day, type: x.type, minutes: x.minutes?.toString() ?? '', distance: x.distance?.toString() ?? '', kcal: x.kcal?.toString() ?? '', intensity: x.intensity?.toString() ?? null, note: x.note ?? '' });
      setSets((JSON.parse(x.sets ?? '[]') as SetRow[]).map((s) => ({ exercise: s.exercise, reps: String(s.reps), weight: String(s.weight) })));
    });
  }, [db, id, isNew]);

  const setRow = (i: number, x: Partial<SetText>) => setSets(sets.map((s, j) => (j === i ? { ...s, ...x } : s)));
  async function save() {
    const rows = sets.filter((s) => s.exercise.trim()).map((s) => ({ exercise: s.exercise.trim(), reps: n(s.reps) ?? 0, weight: n(s.weight) ?? 0 }));
    await saveWorkout(db, { id: isNew ? undefined : id, day: w.day, type: w.type, minutes: n(w.minutes), distance: n(w.distance), kcal: n(w.kcal),
      intensity: w.intensity ? Number(w.intensity) : null, sets: rows.length ? JSON.stringify(rows) : null, note: w.note.trim() || null });
    router.back();
  }

  return (
    <Screen tabs={false}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold">Cancel</T></Pressable>
        {!isNew && <Pressable onPress={() => Alert.alert('Delete workout?', '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { await deleteWorkout(db, id); router.back(); } }])} hitSlop={12}><T v="semibold" color="#B4432E">Delete</T></Pressable>}
      </View>
      <T v="hero">{isNew ? 'New workout' : w.type}</T>
      <Glass style={{ padding: 16, gap: 16 }}>
        <Field label="Type"><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{workoutTypes.map((t) => <Chip key={t} label={t} on={w.type === t} onPress={() => setW({ ...w, type: t })} />)}</View></Field>
        <Field label="Date"><DayField value={w.day} onChange={(d) => d && setW({ ...w, day: d })} /></Field>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Field label="Minutes"><Input value={w.minutes} onChangeText={(minutes) => setW({ ...w, minutes })} keyboardType="number-pad" /></Field></View>
          <View style={{ flex: 1 }}><Field label="Km"><Input value={w.distance} onChangeText={(distance) => setW({ ...w, distance })} keyboardType="decimal-pad" /></Field></View>
          <View style={{ flex: 1 }}><Field label="kcal"><Input value={w.kcal} onChangeText={(kcal) => setW({ ...w, kcal })} keyboardType="number-pad" /></Field></View>
        </View>
        <Field label="Effort"><Pick options={['1', '2', '3', '4', '5'].map((v) => ({ value: v as string | null, label: ['Easy', 'Light', 'Moderate', 'Hard', 'Max'][Number(v) - 1] }))} value={w.intensity} onChange={(intensity) => setW({ ...w, intensity })} /></Field>
      </Glass>
      <Glass style={{ padding: 16, gap: 10 }}>
        <T v="semibold">Sets</T>
        {sets.map((s, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <View style={{ flex: 2 }}><Input value={s.exercise} onChangeText={(exercise) => setRow(i, { exercise })} placeholder="Exercise" /></View>
            <View style={{ flex: 1 }}><Input value={s.reps} onChangeText={(reps) => setRow(i, { reps })} keyboardType="number-pad" placeholder="reps" /></View>
            <View style={{ flex: 1 }}><Input value={s.weight} onChangeText={(weight) => setRow(i, { weight })} keyboardType="decimal-pad" placeholder="kg" /></View>
            <Pressable onPress={() => setSets(sets.filter((_, j) => j !== i))} hitSlop={8} accessibilityLabel="Remove set"><T soft>×</T></Pressable>
          </View>
        ))}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip label="+ Set" onPress={() => setSets([...sets, { exercise: '', reps: '', weight: '' }])} />
          {sets.length > 0 && <Chip label="Repeat last" onPress={() => setSets([...sets, { ...sets[sets.length - 1] }])} />}
        </View>
      </Glass>
      <Glass style={{ padding: 16 }}><Field label="Note"><Input value={w.note} onChangeText={(note) => setW({ ...w, note })} placeholder="How did it feel?" multiline /></Field></Glass>
      <Glass onPress={save} style={{ padding: 16, alignItems: 'center', backgroundColor: p.accent, borderColor: p.accent }}><T v="semibold" color={p.onAccent}>Save</T></Glass>
    </Screen>
  );
}
