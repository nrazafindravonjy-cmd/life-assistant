import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { addDays, dayLabel, timeLabel } from '../lib/dates';
import { today } from '../lib/db';
import { isScheduled } from '../lib/habits';
import {
  addMeal, addMetric, addSleep, bmi, bpLabel, daysLeft, deleteMeal, deleteMetric, deleteSleep, frequentFoods, healthGoals, hours, listMeds, listWorkouts,
  Meal, meals, mealsOn, Med, medLogs, medTimes, Metric, metricHistory, metricKinds, records, setSetting, Sleep, sleepHistory, toggleDose, undoWater, waterOn, Workout,
} from '../lib/health';
import { useTheme } from '../lib/theme';
import { Chip } from '../ui/Chip';
import { Field, Input, Pick } from '../ui/Field';
import { Glass } from '../ui/Glass';
import { Screen } from '../ui/Screen';
import { T } from '../ui/Text';

type Tab = 'today' | 'body' | 'sleep' | 'food' | 'workouts' | 'meds';
type Goals = Awaited<ReturnType<typeof healthGoals>>;
type Food = Awaited<ReturnType<typeof frequentFoods>>[number];
const num = (s: string) => { const n = Number(s.replace(',', '.')); return Number.isFinite(n) && s.trim() ? n : null; };
const fmtH = (h: number) => `${Math.floor(h)}h${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;

export default function Health() {
  const db = useSQLiteContext();
  const { p } = useTheme();
  const [tab, setTab] = useState<Tab>('today');
  const [goals, setGoals] = useState<Goals | null>(null);
  const [water, setWater] = useState(0);
  const [kind, setKind] = useState('weight');
  const [hist, setHist] = useState<Metric[]>([]);
  const [weights, setWeights] = useState<Metric[]>([]);
  const [v1, setV1] = useState('');
  const [v2, setV2] = useState('');
  const [sleeps, setSleeps] = useState<Sleep[]>([]);
  const [bed, setBed] = useState<Date | null>(null);
  const [wake, setWake] = useState<Date | null>(null);
  const [quality, setQuality] = useState<number | null>(null);
  const [day, setDay] = useState(today());
  const [food, setFood] = useState<Meal[]>([]);
  const [freq, setFreq] = useState<Food[]>([]);
  const [mf, setMf] = useState({ meal: 'Lunch', name: '', kcal: '', protein: '' });
  const [works, setWorks] = useState<Workout[]>([]);
  const [meds, setMeds] = useState<Med[]>([]);
  const [taken, setTaken] = useState<Set<string>>(new Set());
  const [gEdit, setGEdit] = useState<Record<string, string> | null>(null);

  const load = useCallback(async () => {
    const [g, w, h, ws, sl, f, fq, wk, md, lg] = await Promise.all([
      healthGoals(db), waterOn(db), metricHistory(db, kind), metricHistory(db, 'weight'), sleepHistory(db), mealsOn(db, day), frequentFoods(db), listWorkouts(db), listMeds(db), medLogs(db, today()),
    ]);
    setGoals(g); setWater(w); setHist(h); setWeights(ws); setSleeps(sl); setFood(f); setFreq(fq); setWorks(wk); setMeds(md);
    setTaken(new Set(lg.map((l) => `${l.med_id}|${l.slot}`)));
  }, [db, kind, day]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (!goals) return <Screen tabs={false}><View /></Screen>;
  const kcal = food.reduce((a, m) => a + (m.kcal ?? 0), 0), protein = food.reduce((a, m) => a + (m.protein ?? 0), 0);
  const lastSleep = sleeps[0];
  const weight = weights[0]?.value;
  const dueMeds = meds.filter((m) => m.active && isScheduled(m, today()));
  const doses = dueMeds.flatMap((m) => medTimes(m).map((t) => ({ m, t })));
  const weekWorkouts = works.filter((w) => w.day > addDays(today(), -7));

  const bar = (val: number, goal: number, color = p.accent) => (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: p.line, overflow: 'hidden' }}><View style={{ width: `${Math.min(1, val / goal) * 100}%`, height: 8, borderRadius: 4, backgroundColor: color }} /></View>
  );
  const addWater = async (ml: number) => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); await addMetric(db, 'water', ml); load(); };
  const pickTime = (initial: Date, set: (d: Date) => void, dayOffset = 0) => DateTimePickerAndroid.open({
    value: initial, mode: 'time', is24Hour: true,
    onChange: (e, d) => { if (e.type !== 'set' || !d) return; const x = new Date(); x.setDate(x.getDate() + dayOffset); x.setHours(d.getHours(), d.getMinutes(), 0, 0); set(x); },
  });

  const waterCard = (
    <Glass style={{ padding: 16, gap: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v="semibold">Water</T><T v="label" soft>{(water / 1000).toFixed(2)} / {(goals.water / 1000).toFixed(1)} L</T></View>
      {bar(water, goals.water, '#5F86A3')}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip label="+ Glass 250" onPress={() => addWater(250)} /><Chip label="+ Bottle 500" onPress={() => addWater(500)} />
        <Chip label="Undo" onPress={async () => { await undoWater(db); load(); }} />
      </View>
    </Glass>
  );

  const medsCard = doses.length > 0 && (
    <Glass style={{ padding: 16, gap: 4 }}>
      <T v="semibold">Medication today</T>
      {doses.map(({ m, t }) => {
        const on = taken.has(`${m.id}|${t}`);
        return (
          <Pressable key={m.id + t} onPress={async () => { Haptics.selectionAsync(); await toggleDose(db, m, t); load(); }} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}>
            <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: p.accent, backgroundColor: on ? p.accent : 'transparent' }} />
            <T style={{ flex: 1, opacity: on ? 0.5 : 1 }}>{t} · {m.name}{m.dose ? ` (${m.dose})` : ''}</T>
          </Pressable>
        );
      })}
    </Glass>
  );

  const todayTab = (
    <>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {[
          ['Sleep', lastSleep && lastSleep.day === today() ? fmtH(hours(lastSleep)) : '–'],
          ['Food', `${kcal} kcal`],
          ['Weight', weight ? `${weight} kg` : '–'],
        ].map(([k, v]) => <Glass key={k} style={{ flex: 1, padding: 14, gap: 2 }}><T v="label" soft>{k}</T><T v="semibold">{v}</T></Glass>)}
      </View>
      {waterCard}
      {medsCard}
      <Glass style={{ padding: 16, gap: 8 }}>
        <T v="semibold">This week</T>
        <T soft>{weekWorkouts.length} workout{weekWorkouts.length === 1 ? '' : 's'} · {weekWorkouts.reduce((a, w) => a + (w.minutes ?? 0), 0)} active minutes</T>
        <T v="label" soft>The WHO recommends at least 150 minutes of moderate activity a week for adults.</T>
        {bar(weekWorkouts.reduce((a, w) => a + (w.minutes ?? 0), 0), 150, '#4F7A63')}
      </Glass>
      <Glass style={{ padding: 16, gap: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <T v="semibold">Goals & profile</T>
          <Pressable onPress={() => setGEdit(gEdit ? null : { height: String(goals.height ?? ''), water: String(goals.water), kcal: String(goals.kcal), sleep: String(goals.sleep), weightGoal: String(goals.weightGoal ?? '') })} hitSlop={10}>
            <T v="label" color={p.accent}>{gEdit ? 'Close' : 'Edit'}</T>
          </Pressable>
        </View>
        {gEdit ? (
          <>
            {[['height', 'Height (cm)'], ['weightGoal', 'Target weight (kg)'], ['water', 'Water per day (ml)'], ['kcal', 'Calories per day'], ['sleep', 'Sleep per night (hours)']].map(([k, l]) => (
              <Field key={k} label={l}><Input value={gEdit[k]} onChangeText={(v) => setGEdit({ ...gEdit, [k]: v })} keyboardType="decimal-pad" /></Field>
            ))}
            <Chip label="Save" on onPress={async () => { for (const [k, v] of Object.entries(gEdit)) if (num(v) !== null) await setSetting(db, `health.${k}`, String(num(v))); setGEdit(null); load(); }} />
          </>
        ) : (
          <T soft>
            {goals.height ? `${goals.height} cm` : 'Height not set'}{weight && goals.height ? ` · BMI ${bmi(weight, goals.height).v.toFixed(1)} (${bmi(weight, goals.height).label})` : ''}
            {goals.weightGoal && weight ? ` · ${Math.abs(weight - goals.weightGoal).toFixed(1)} kg to target` : ''}
          </T>
        )}
      </Glass>
    </>
  );

  const k = metricKinds[kind];
  const chart = [...hist].reverse().slice(-30);
  const lo = Math.min(...chart.map((m) => m.value)), hi = Math.max(...chart.map((m) => m.value));
  const body = (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {Object.entries(metricKinds).map(([id, m]) => <Chip key={id} label={m.label} on={kind === id} onPress={() => { setKind(id); setV1(''); setV2(''); }} />)}
      </View>
      <Glass style={{ padding: 16, gap: 12 }}>
        <T v="semibold">Log {k.label.toLowerCase()}</T>
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-end' }}>
          <View style={{ flex: 1 }}><Input value={v1} onChangeText={setV1} keyboardType="decimal-pad" placeholder={k.two ? 'Systolic' : k.unit} accessibilityLabel={k.label} /></View>
          {k.two && <View style={{ flex: 1 }}><Input value={v2} onChangeText={setV2} keyboardType="decimal-pad" placeholder={k.two} accessibilityLabel={k.two} /></View>}
          <Chip label="Add" on onPress={async () => { const a = num(v1); if (a === null) return; await addMetric(db, kind, a, k.two ? num(v2) : null); setV1(''); setV2(''); load(); }} />
        </View>
      </Glass>
      {chart.length > 1 && (
        <Glass style={{ padding: 16, gap: 8 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v="semibold">Trend</T><T v="label" soft>{lo} – {hi} {k.unit}</T></View>
          <View style={{ height: 90, flexDirection: 'row', alignItems: 'flex-end', gap: 3 }}>
            {chart.map((m) => <View key={m.id} style={{ flex: 1, height: `${hi === lo ? 50 : 15 + ((m.value - lo) / (hi - lo)) * 85}%`, borderRadius: 3, backgroundColor: p.accent }} />)}
          </View>
          {chart.length > 1 && <T v="label" soft>Change: {(chart[chart.length - 1].value - chart[0].value > 0 ? '+' : '') + (chart[chart.length - 1].value - chart[0].value).toFixed(1)} {k.unit} since {dayLabel(chart[0].day)}</T>}
        </Glass>
      )}
      <Glass style={{ padding: 16, gap: 2 }}>
        {hist.length === 0 && <T soft>No readings yet.</T>}
        {hist.slice(0, 40).map((m) => (
          <Pressable key={m.id} onLongPress={() => Alert.alert('Delete reading?', '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { await deleteMetric(db, m.id); load(); } }])}
            style={{ flexDirection: 'row', justifyContent: 'space-between', minHeight: 40, alignItems: 'center' }}>
            <T soft>{dayLabel(m.day)} · {timeLabel(m.at)}</T>
            <View style={{ alignItems: 'flex-end' }}>
              <T v="semibold">{m.value}{m.value2 !== null ? `/${m.value2}` : ''} {k.unit}</T>
              {kind === 'bp' && m.value2 !== null && <T v="label" soft>{bpLabel(m.value, m.value2)}</T>}
            </View>
          </Pressable>
        ))}
      </Glass>
    </>
  );

  const avgSleep = sleeps.slice(0, 7).length ? sleeps.slice(0, 7).reduce((a, s) => a + hours(s), 0) / sleeps.slice(0, 7).length : null;
  const sleepTab = (
    <>
      <Glass style={{ padding: 16, gap: 12 }}>
        <T v="semibold">Log last night</T>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip label={bed ? `Bed ${timeLabel(bed.getTime())}` : 'Bedtime'} on={!!bed} onPress={() => pickTime(bed ?? new Date(new Date().setHours(23, 0, 0, 0)), setBed, -1)} />
          <Chip label={wake ? `Woke ${timeLabel(wake.getTime())}` : 'Wake time'} on={!!wake} onPress={() => pickTime(wake ?? new Date(new Date().setHours(7, 0, 0, 0)), setWake)} />
        </View>
        <Field label="Quality">
          <Pick options={[1, 2, 3, 4, 5].map((n) => ({ value: String(n) as string | null, label: ['Very bad', 'Bad', 'OK', 'Good', 'Great'][n - 1] }))} value={quality ? String(quality) : null} onChange={(v) => setQuality(v ? Number(v) : null)} />
        </Field>
        <Chip label="Save sleep" on onPress={async () => {
          if (!bed || !wake) return Alert.alert('Pick bedtime and wake time');
          let b = bed.getTime();
          if (b >= wake.getTime()) b -= 86_400_000; else if (wake.getTime() - b > 86_400_000) b += 86_400_000;
          await addSleep(db, b, wake.getTime(), quality); setBed(null); setWake(null); setQuality(null); load();
        }} />
      </Glass>
      {avgSleep !== null && (
        <Glass style={{ padding: 16, gap: 8 }}>
          <T v="semibold">Last 7 nights: {fmtH(avgSleep)} on average</T>
          <View style={{ height: 90, flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
            {[...sleeps.slice(0, 14)].reverse().map((s) => <View key={s.id} style={{ flex: 1, height: `${Math.min(1, hours(s) / 12) * 100}%`, borderRadius: 4, backgroundColor: hours(s) >= goals.sleep ? p.accent : '#B7791F' }} />)}
          </View>
          <T v="label" soft>Goal {goals.sleep} h. Adults need 7 or more hours a night (AASM / Sleep Research Society).</T>
        </Glass>
      )}
      <Glass style={{ padding: 16, gap: 2 }}>
        {sleeps.map((s) => (
          <Pressable key={s.id} onLongPress={async () => { await deleteSleep(db, s.id); load(); }} style={{ flexDirection: 'row', justifyContent: 'space-between', minHeight: 40, alignItems: 'center' }}>
            <T soft>{dayLabel(s.day)} · {timeLabel(s.bed)}–{timeLabel(s.wake)}</T><T v="semibold">{fmtH(hours(s))}</T>
          </Pressable>
        ))}
        {sleeps.length === 0 && <T soft>No nights logged yet.</T>}
      </Glass>
    </>
  );

  const foodTab = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable onPress={() => setDay(addDays(day, -1))} hitSlop={14} accessibilityLabel="Previous day"><T v="h2">‹</T></Pressable>
        <T v="h2">{dayLabel(day)}</T>
        <Pressable onPress={() => day < today() && setDay(addDays(day, 1))} hitSlop={14} accessibilityLabel="Next day"><T v="h2">›</T></Pressable>
      </View>
      <Glass style={{ padding: 16, gap: 8 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v="semibold">{kcal} / {goals.kcal} kcal</T><T v="label" soft>{protein} g protein</T></View>
        {bar(kcal, goals.kcal, kcal > goals.kcal ? '#B4432E' : '#4F7A63')}
      </Glass>
      <Glass style={{ padding: 16, gap: 12 }}>
        <Pick options={meals.map((m) => ({ value: m, label: m }))} value={mf.meal} onChange={(meal) => setMf({ ...mf, meal })} />
        <Input value={mf.name} onChangeText={(name) => setMf({ ...mf, name })} placeholder="What did you eat? e.g. Vary sy laoka" accessibilityLabel="Food" />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Input value={mf.kcal} onChangeText={(v) => setMf({ ...mf, kcal: v })} keyboardType="number-pad" placeholder="kcal (optional)" /></View>
          <View style={{ flex: 1 }}><Input value={mf.protein} onChangeText={(v) => setMf({ ...mf, protein: v })} keyboardType="number-pad" placeholder="protein g" /></View>
        </View>
        <Chip label="Add food" on onPress={async () => {
          if (!mf.name.trim()) return;
          await addMeal(db, { day, meal: mf.meal, name: mf.name.trim(), kcal: num(mf.kcal), protein: num(mf.protein), note: null });
          setMf({ ...mf, name: '', kcal: '', protein: '' }); load();
        }} />
        {freq.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {freq.map((f) => <Chip key={f.name} label={`+ ${f.name}`} onPress={async () => { await addMeal(db, { day, meal: mf.meal, name: f.name, kcal: f.kcal, protein: f.protein, note: null }); load(); }} />)}
          </View>
        )}
      </Glass>
      {meals.map((m) => {
        const list = food.filter((f) => f.meal === m);
        if (!list.length) return null;
        return (
          <Glass key={m} style={{ padding: 16, gap: 2 }}>
            <T v="semibold">{m} · {list.reduce((a, f) => a + (f.kcal ?? 0), 0)} kcal</T>
            {list.map((f) => (
              <Pressable key={f.id} onLongPress={async () => { await deleteMeal(db, f.id); load(); }} style={{ flexDirection: 'row', justifyContent: 'space-between', minHeight: 36, alignItems: 'center' }}>
                <T>{f.name}</T><T v="label" soft>{f.kcal ?? '–'} kcal</T>
              </Pressable>
            ))}
          </Glass>
        );
      })}
    </>
  );

  const prs = records(works);
  const workoutsTab = (
    <>
      <Glass onPress={() => router.push({ pathname: '/workout/[id]', params: { id: 'new' } })} style={{ padding: 16, backgroundColor: p.accent, borderColor: p.accent }}>
        <T v="semibold" color={p.onAccent}>+ Log a workout</T>
      </Glass>
      {works.map((w) => (
        <Glass key={w.id} onPress={() => router.push({ pathname: '/workout/[id]', params: { id: w.id } })} style={{ padding: 16, gap: 4 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v="semibold">{w.type}</T><T v="label" soft>{dayLabel(w.day)}</T></View>
          <T soft>{[w.minutes && `${w.minutes} min`, w.distance && `${w.distance} km`, w.kcal && `${w.kcal} kcal`, w.sets && `${JSON.parse(w.sets).length} sets`].filter(Boolean).join(' · ') || '—'}</T>
        </Glass>
      ))}
      {prs.length > 0 && (
        <Glass style={{ padding: 16, gap: 6 }}>
          <T v="semibold">Personal records</T>
          {prs.map((r) => <View key={r.exercise} style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T>{r.exercise}</T><T v="semibold">{r.weight} kg × {r.reps}</T></View>)}
        </Glass>
      )}
    </>
  );

  const medsTab = (
    <>
      {medsCard}
      {meds.map((m) => {
        const dl = daysLeft(m);
        return (
          <Glass key={m.id} onPress={() => router.push({ pathname: '/med/[id]', params: { id: m.id } })} style={{ padding: 16, gap: 4, opacity: m.active ? 1 : 0.5 }}>
            <T v="semibold">{m.name}{m.dose ? ` · ${m.dose}` : ''}</T>
            <T v="label" soft>{medTimes(m).join(', ') || 'No set times'}{m.stock !== null ? ` · ${m.stock} left${dl !== null ? ` (~${dl} days)` : ''}` : ''}</T>
            {dl !== null && dl <= 5 && <T v="label" color="#B4432E">Running low, refill soon.</T>}
          </Glass>
        );
      })}
      <Glass onPress={() => router.push({ pathname: '/med/[id]', params: { id: 'new' } })} style={{ padding: 16 }}><T v="semibold" color={p.accent}>+ Add medication or supplement</T></Glass>
    </>
  );

  return (
    <Screen tabs={false}>
      <Pressable onPress={() => router.back()} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold">← Back</T></Pressable>
      <T v="hero">Health</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {(['today', 'body', 'sleep', 'food', 'workouts', 'meds'] as const).map((t) => <Chip key={t} label={t[0].toUpperCase() + t.slice(1)} on={tab === t} onPress={() => setTab(t)} />)}
      </View>
      {tab === 'today' && todayTab}
      {tab === 'body' && body}
      {tab === 'sleep' && sleepTab}
      {tab === 'food' && foodTab}
      {tab === 'workouts' && workoutsTab}
      {tab === 'meds' && medsTab}
      <T v="label" soft>Readings are for your own tracking and are not medical advice.</T>
    </Screen>
  );
}
