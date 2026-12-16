import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import * as ImagePicker from 'expo-image-picker';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useRef, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, TextInput, View } from 'react-native';
import { dayLabel, parseDay } from '../../lib/dates';
import { today } from '../../lib/db';
import {
  activityList, arr, deleteEntry, energyLabels, Entry, getEntry, keepPhoto, moodColors, moodLabels, randomPrompt, removePhoto, updateEntry,
} from '../../lib/journal';
import { fonts, useTheme } from '../../lib/theme';
import { Chip } from '../../ui/Chip';
import { Glass } from '../../ui/Glass';
import { Screen } from '../../ui/Screen';
import { T } from '../../ui/Text';

export default function EntryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { p } = useTheme();
  const [e, setE] = useState<Entry | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [grat, setGrat] = useState(['', '', '']);
  const [tags, setTags] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    const x = await getEntry(db, id);
    if (!x) return router.back();
    setE(x); setTitle(x.title ?? ''); setBody(x.body ?? ''); setTags(x.tags ?? '');
    const g = arr(x.gratitude); setGrat([g[0] ?? '', g[1] ?? '', g[2] ?? '']);
  }, [db, id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const patch = async (x: Parameters<typeof updateEntry>[2]) => { await updateEntry(db, id, x); setE((o) => (o ? { ...o, ...x } as Entry : o)); };
  /** Text fields save 400 ms after the last keystroke. */
  const later = (x: Parameters<typeof updateEntry>[2]) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => updateEntry(db, id, x), 400);
  };

  if (!e) return <Screen tabs={false}><View /></Screen>;
  const acts = arr(e.activities), photos = arr(e.photos);
  const input = { fontFamily: fonts.regular, fontSize: 16, color: p.ink, padding: 0 };

  async function addPhoto(camera: boolean) {
    if (camera) { const perm = await ImagePicker.requestCameraPermissionsAsync(); if (!perm.granted) return; }
    const r = camera
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, allowsMultipleSelection: true, selectionLimit: 6 });
    if (r.canceled) return;
    const kept = await Promise.all(r.assets.map((a) => keepPhoto(a.uri)));
    await patch({ photos: JSON.stringify([...photos, ...kept]) });
  }

  const scale = (label: string, value: number | null, labels: string[], key: 'mood' | 'energy') => (
    <View style={{ gap: 8 }}>
      <T v="semibold">{label}{value ? ` · ${labels[value]}` : ''}</T>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {[1, 2, 3, 4, 5].map((n) => {
          const on = value === n, col = key === 'mood' ? moodColors[n] : p.accent;
          return (
            <Pressable key={n} onPress={() => patch({ [key]: on ? null : n })} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={labels[n]}
              style={{ flex: 1, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: col,
                backgroundColor: on ? col : 'transparent', opacity: key === 'energy' && !on ? 0.35 + n * 0.13 : 1 }}>
              <T v="semibold" color={on ? '#fff' : p.ink}>{n}</T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  return (
    <Screen tabs={false}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold">← Journal</T></Pressable>
        <View style={{ flexDirection: 'row', gap: 18 }}>
          <Pressable onPress={() => patch({ favorite: e.favorite ? 0 : 1 })} hitSlop={12} accessibilityLabel="Favourite"><T v="h2" color={p.accent}>{e.favorite ? '★' : '☆'}</T></Pressable>
          <Pressable onPress={() => Alert.alert('Delete entry?', 'This entry and its photos are removed.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { await deleteEntry(db, e); router.back(); } }])}
            hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold" color="#B4432E">Delete</T></Pressable>
        </View>
      </View>
      <Pressable onPress={() => DateTimePickerAndroid.open({ value: parseDay(e.day), mode: 'date', maximumDate: new Date(), onChange: (ev, d) => ev.type === 'set' && d && patch({ day: today(d) }) })}>
        <T v="label" soft>{dayLabel(e.day)} · change</T>
      </Pressable>
      <TextInput value={title} onChangeText={(v) => { setTitle(v); later({ title: v }); }} placeholder="Title" placeholderTextColor={p.inkSoft} accessibilityLabel="Title"
        style={{ fontFamily: fonts.black, fontSize: 28, color: p.ink, padding: 0 }} />

      <Glass style={{ padding: 16, gap: 16 }}>
        {scale('Mood', e.mood, moodLabels, 'mood')}
        {scale('Energy', e.energy, energyLabels, 'energy')}
      </Glass>

      <Glass style={{ padding: 16, gap: 10 }}>
        <T v="semibold">What did you do?</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {activityList.map((a) => <Chip key={a} label={a} on={acts.includes(a)} onPress={() => patch({ activities: JSON.stringify(acts.includes(a) ? acts.filter((x) => x !== a) : [...acts, a]) })} />)}
        </View>
      </Glass>

      <Glass style={{ padding: 16, gap: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <T v="label" soft>PROMPT</T>
          <Pressable onPress={() => patch({ prompt: randomPrompt(e.prompt) })} hitSlop={10}><T v="label" color={p.accent}>Another one</T></Pressable>
        </View>
        <T v="h2">{e.prompt}</T>
        <TextInput value={body} onChangeText={(v) => { setBody(v); later({ body: v }); }} multiline placeholder="Write freely…" placeholderTextColor={p.inkSoft} accessibilityLabel="Entry text"
          style={[input, { minHeight: 160, textAlignVertical: 'top', lineHeight: 24 }]} />
      </Glass>

      <Glass style={{ padding: 16, gap: 8 }}>
        <T v="semibold">Three things I&apos;m grateful for</T>
        {grat.map((g, i) => (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 }}>
            <T v="semibold" color={p.accent}>{i + 1}</T>
            <TextInput value={g} onChangeText={(v) => { const n = [...grat]; n[i] = v; setGrat(n); later({ gratitude: JSON.stringify(n) }); }}
              placeholder="…" placeholderTextColor={p.inkSoft} accessibilityLabel={`Gratitude ${i + 1}`} style={[input, { flex: 1 }]} />
          </View>
        ))}
      </Glass>

      <Glass style={{ padding: 16, gap: 10 }}>
        <T v="semibold">Photos</T>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {photos.map((u) => (
            <Pressable key={u} onLongPress={() => Alert.alert('Remove photo?', '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => { removePhoto(u); patch({ photos: JSON.stringify(photos.filter((x) => x !== u)) }); } }])}
              accessibilityLabel="Photo, long press to remove">
              <Image source={{ uri: u }} style={{ width: 110, height: 110, borderRadius: 16 }} />
            </Pressable>
          ))}
        </ScrollView>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip label="Camera" onPress={() => addPhoto(true)} />
          <Chip label="Gallery" onPress={() => addPhoto(false)} />
        </View>
      </Glass>

      <Glass style={{ padding: 16, gap: 6 }}>
        <T v="semibold">Tags</T>
        <TextInput value={tags} onChangeText={(v) => { setTags(v); later({ tags: v }); }} placeholder="travel, family, idea" placeholderTextColor={p.inkSoft} accessibilityLabel="Tags"
          autoCapitalize="none" style={[input, { height: 40 }]} />
      </Glass>
    </Screen>
  );
}
