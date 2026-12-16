import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Image, Pressable, TextInput, View } from 'react-native';
import { dayLabel, parseDay } from '../lib/dates';
import { today } from '../lib/db';
import { arr, createEntry, Entry, insights, listEntries, moodColors, moodLabels, purgeEmptyEntries } from '../lib/journal';
import { fonts, useTheme } from '../lib/theme';
import { Chip } from '../ui/Chip';
import { Glass } from '../ui/Glass';
import { Screen } from '../ui/Screen';
import { T } from '../ui/Text';

type Ins = Awaited<ReturnType<typeof insights>>;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export default function Journal() {
  const db = useSQLiteContext();
  const { p } = useTheme();
  const [tab, setTab] = useState<'entries' | 'calendar' | 'insights'>('entries');
  const [q, setQ] = useState('');
  const [fav, setFav] = useState(false);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [ins, setIns] = useState<Ins | null>(null);
  const [month, setMonth] = useState(() => today().slice(0, 7));

  const load = useCallback(async () => {
    await purgeEmptyEntries(db);
    const [e, i] = await Promise.all([listEntries(db, q, fav), insights(db)]);
    setEntries(e); setIns(i);
  }, [db, q, fav]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const open = (id: string) => router.push({ pathname: '/entry/[id]', params: { id } });
  const write = async (day = today()) => open(await createEntry(db, day));

  const entryCard = (e: Entry) => {
    const photos = arr(e.photos), acts = arr(e.activities);
    const text = e.body?.trim() || arr(e.gratitude).filter(Boolean).map((g) => `Grateful for ${g}`).join(' · ');
    return (
      <Glass key={e.id} onPress={() => open(e.id)} style={{ padding: 16, gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: moodColors[e.mood ?? 0], borderWidth: e.mood ? 0 : 1, borderColor: p.inkSoft }} />
          <T v="label" soft style={{ flex: 1 }}>{dayLabel(e.day)}{e.mood ? ` · ${moodLabels[e.mood]}` : ''}</T>
          {!!e.favorite && <T color={p.accent}>★</T>}
        </View>
        {!!e.title && <T v="h2">{e.title}</T>}
        {!!text && <T soft numberOfLines={3}>{text}</T>}
        {photos.length > 0 && (
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {photos.slice(0, 4).map((u) => <Image key={u} source={{ uri: u }} style={{ width: 64, height: 64, borderRadius: 12 }} />)}
          </View>
        )}
        {acts.length > 0 && <T v="label" soft numberOfLines={1}>{acts.join(' · ')}</T>}
      </Glass>
    );
  };

  const renderCalendar = () => {
    const first = parseDay(`${month}-01`);
    const lead = (first.getDay() + 6) % 7;
    const len = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const byDay = new Map<string, Entry[]>();
    for (const e of entries) if (e.day.startsWith(month)) byDay.set(e.day, [...(byDay.get(e.day) ?? []), e]);
    const cells = [...Array(lead).fill(null), ...Array.from({ length: len }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)];
    const shift = (n: number) => { const d = new Date(first.getFullYear(), first.getMonth() + n, 1); setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`); };
    return (
      <Glass style={{ padding: 16, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Pressable onPress={() => shift(-1)} hitSlop={12} accessibilityLabel="Previous month"><T v="h2">‹</T></Pressable>
          <T v="h2">{MONTHS[first.getMonth()]} {first.getFullYear()}</T>
          <Pressable onPress={() => shift(1)} hitSlop={12} accessibilityLabel="Next month"><T v="h2">›</T></Pressable>
        </View>
        <View style={{ flexDirection: 'row' }}>{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <T key={i} v="label" soft style={{ flex: 1, textAlign: 'center' }}>{d}</T>)}</View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {cells.map((d, i) => {
            if (!d) return <View key={`x${i}`} style={{ width: `${100 / 7}%`, aspectRatio: 1 }} />;
            const es = byDay.get(d) ?? [];
            const m = es.find((e) => e.mood)?.mood ?? 0;
            const isToday = d === today();
            return (
              <Pressable key={d} onPress={() => (es.length ? open(es[0].id) : d <= today() && write(d))} accessibilityLabel={`${dayLabel(d)}${es.length ? `, ${es.length} entries` : ''}`}
                style={{ width: `${100 / 7}%`, aspectRatio: 1, padding: 3 }}>
                <View style={{ flex: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: m ? moodColors[m] : 'transparent', borderWidth: isToday ? 2 : es.length ? 1 : 0, borderColor: isToday ? p.ink : p.line }}>
                  <T v="medium" color={m ? '#fff' : d > today() ? p.inkSoft : p.ink}>{Number(d.slice(8))}</T>
                </View>
              </Pressable>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {[1, 2, 3, 4, 5].map((m) => <View key={m} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: moodColors[m] }} /><T v="label" soft>{moodLabels[m]}</T></View>)}
        </View>
      </Glass>
    );
  };

  const renderInsights = () => {
    if (!ins) return null;
    const max = Math.max(1, ...ins.dist);
    const pts = ins.series.map((s, i) => ({ i, m: s.mood }));
    return (
      <>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {[['Streak', `${ins.streak} d`], ['Entries', String(ins.total)], ['Avg mood', ins.avgMood ? ins.avgMood.toFixed(1) : '–']].map(([k, v]) => (
            <Glass key={k} style={{ flex: 1, padding: 14, gap: 2 }}><T v="label" soft>{k}</T><T v="h2">{v}</T></Glass>
          ))}
        </View>
        <Glass style={{ padding: 16, gap: 10 }}>
          <T v="semibold">Mood, last 30 days</T>
          <View style={{ height: 100, flexDirection: 'row', alignItems: 'flex-end', gap: 2 }}>
            {pts.map(({ i, m }) => <View key={i} style={{ flex: 1, height: m ? `${(m / 5) * 100}%` : 3, borderRadius: 3, backgroundColor: m ? moodColors[Math.round(m)] : p.line }} />)}
          </View>
          <T v="label" soft>You wrote on {ins.daysWritten} of the last 30 days.{ins.avgEnergy ? ` Average energy ${ins.avgEnergy.toFixed(1)} / 5.` : ''}</T>
        </Glass>
        <Glass style={{ padding: 16, gap: 8 }}>
          <T v="semibold">Mood count</T>
          {[5, 4, 3, 2, 1].map((m) => (
            <View key={m} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <T v="label" style={{ width: 52 }}>{moodLabels[m]}</T>
              <View style={{ flex: 1, height: 10, borderRadius: 5, backgroundColor: p.line, overflow: 'hidden' }}><View style={{ width: `${(ins.dist[m - 1] / max) * 100}%`, height: 10, backgroundColor: moodColors[m] }} /></View>
              <T v="label" soft style={{ width: 24, textAlign: 'right' }}>{ins.dist[m - 1]}</T>
            </View>
          ))}
        </Glass>
        <Glass style={{ padding: 16, gap: 8 }}>
          <T v="semibold">What lifts or lowers your mood</T>
          {ins.effects.length === 0 && <T soft>Tag activities in your entries; after a few days the app shows which ones go with better or worse days.</T>}
          {ins.effects.slice(0, 10).map((e) => (
            <View key={e.activity} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T>{e.activity} <T v="label" soft>({e.n})</T></T>
              <T v="semibold" color={e.delta >= 0 ? p.accent : '#B4432E'}>{e.delta >= 0 ? '+' : ''}{e.delta.toFixed(1)}</T>
            </View>
          ))}
        </Glass>
      </>
    );
  };

  const hasToday = entries.some((e) => e.day === today());
  return (
    <Screen tabs={false}>
      <Pressable onPress={() => router.back()} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold">← Back</T></Pressable>
      <T v="hero">Journal</T>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {(['entries', 'calendar', 'insights'] as const).map((t) => <Chip key={t} label={t[0].toUpperCase() + t.slice(1)} on={tab === t} onPress={() => setTab(t)} />)}
      </View>
      <Glass onPress={() => write()} style={{ padding: 18, gap: 4, backgroundColor: p.accent, borderColor: p.accent }}>
        <T v="h2" color={p.onAccent}>{hasToday ? 'Add another entry' : 'How was today?'}</T>
        <T color={p.onAccent} style={{ opacity: 0.85 }}>Mood, energy, gratitude and a guided prompt.</T>
      </Glass>
      {tab === 'entries' && (
        <>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Glass style={{ flex: 1, paddingHorizontal: 14 }} radius={18}>
              <TextInput value={q} onChangeText={setQ} placeholder="Search entries" placeholderTextColor={p.inkSoft} accessibilityLabel="Search entries"
                style={{ height: 44, fontFamily: fonts.regular, color: p.ink }} />
            </Glass>
            <Chip label="★" on={fav} onPress={() => setFav(!fav)} />
          </View>
          {entries.length === 0 && <T soft>No entries yet. Writing a few lines a day is enough.</T>}
          {entries.map(entryCard)}
        </>
      )}
      {tab === 'calendar' && renderCalendar()}
      {tab === 'insights' && renderInsights()}
    </Screen>
  );
}
