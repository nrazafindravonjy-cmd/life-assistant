import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, TextInput, View } from 'react-native';
import { dayLabel, timeLabel } from '../../lib/dates';
import { today } from '../../lib/db';
import { deleteNote, getNote, Item, Note, noteColors, parseItems, setNoteReminder, uid, updateNote } from '../../lib/notes';
import { fonts, useTheme } from '../../lib/theme';
import { Chip } from '../../ui/Chip';
import { Glass } from '../../ui/Glass';
import { Screen } from '../../ui/Screen';
import { T } from '../../ui/Text';

export default function NoteEditor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { p } = useTheme();
  const [note, setNote] = useState<Note | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [items, setItems] = useState<Item[] | null>(null);
  const [labels, setLabels] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [focusId, setFocusId] = useState<string | null>(null);
  const loaded = useRef(false);

  useEffect(() => {
    getNote(db, id).then((n) => {
      if (!n) return router.back();
      setNote(n); setTitle(n.title); setBody(n.body); setItems(n.items === null ? null : parseItems(n)); setLabels(n.labels);
      loaded.current = true;
    });
  }, [db, id]);

  // Autosave shortly after typing stops.
  useEffect(() => {
    if (!loaded.current) return;
    const t = setTimeout(() => updateNote(db, id, { title, body, items: items ? JSON.stringify(items) : null, labels }), 400);
    return () => clearTimeout(t);
  }, [db, id, title, body, items, labels]);

  if (!note) return <Screen tabs={false}><View /></Screen>;
  const refresh = async () => setNote(await getNote(db, id));
  const set = async (x: Parameters<typeof updateNote>[2]) => { await updateNote(db, id, x); refresh(); };

  const setItem = (iid: string, x: Partial<Item>) => setItems((l) => l!.map((it) => (it.id === iid ? { ...it, ...x } : it)));
  const addItem = (after?: string) => {
    const it = { id: uid(), text: '', done: false };
    setItems((l) => { const a = [...(l ?? [])]; const i = after ? a.findIndex((x) => x.id === after) + 1 : a.filter((x) => !x.done).length; a.splice(i, 0, it); return a; });
    setFocusId(it.id);
  };
  const toggleMode = () => {
    if (items) { setBody(items.map((i) => i.text).filter(Boolean).join('\n')); setItems(null); }
    else { setItems(body.split('\n').filter((l) => l.trim()).map((text) => ({ id: uid(), text: text.replace(/^[-•*]\s*/, ''), done: false }))); setBody(''); }
  };
  const addLabel = () => {
    const l = newLabel.trim().toLowerCase().replace(/^#/, '').replace(/\s+/g, '-');
    if (l && !labels.split(' ').includes(l)) setLabels([labels, l].filter(Boolean).join(' '));
    setNewLabel('');
  };
  function pickReminder() {
    const base = new Date(); base.setHours(base.getHours() + 1, 0, 0, 0);
    DateTimePickerAndroid.open({ value: base, mode: 'date', onChange: (e, d) => {
      if (e.type !== 'set' || !d) return;
      DateTimePickerAndroid.open({ value: base, mode: 'time', is24Hour: true, onChange: async (e2, t) => {
        if (e2.type !== 'set' || !t) return;
        const at = new Date(d.getFullYear(), d.getMonth(), d.getDate(), t.getHours(), t.getMinutes()).getTime();
        if (at <= Date.now()) return Alert.alert('Pick a time in the future.');
        await setNoteReminder(db, { ...note!, title }, at); refresh();
      } });
    } });
  }
  const remove = () => Alert.alert('Delete note?', undefined, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { await deleteNote(db, note); router.back(); } }]);

  const open = items?.filter((i) => !i.done) ?? [], done = items?.filter((i) => i.done) ?? [];
  const itemRow = (it: Item) => (
    <View key={it.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 }}>
      <Pressable onPress={() => setItem(it.id, { done: !it.done })} hitSlop={8} accessibilityRole="checkbox" accessibilityState={{ checked: it.done }}
        style={{ width: 20, height: 20, borderRadius: 5, borderWidth: 1.6, borderColor: it.done ? p.accent : p.inkSoft, backgroundColor: it.done ? p.accent : 'transparent' }} />
      <TextInput value={it.text} onChangeText={(text) => setItem(it.id, { text })} autoFocus={focusId === it.id} onSubmitEditing={() => addItem(it.id)} blurOnSubmit={false}
        onKeyPress={(e) => { if (e.nativeEvent.key === 'Backspace' && !it.text) setItems((l) => l!.filter((x) => x.id !== it.id)); }}
        placeholder="List item" placeholderTextColor={p.inkSoft} accessibilityLabel="List item"
        style={{ flex: 1, fontFamily: fonts.regular, fontSize: 15, color: p.ink, textDecorationLine: it.done ? 'line-through' : 'none', opacity: it.done ? 0.5 : 1, paddingVertical: 6 }} />
      <Pressable onPress={() => setItems((l) => l!.filter((x) => x.id !== it.id))} hitSlop={8} accessibilityLabel="Remove item"><T soft>×</T></Pressable>
    </View>
  );

  return (
    <Screen tabs={false}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center', flex: 1 }}><T v="semibold">← Notes</T></Pressable>
        <Chip label={note.pinned ? 'Pinned' : 'Pin'} on={!!note.pinned} onPress={() => set({ pinned: note.pinned ? 0 : 1 })} />
        <Chip label={note.archived ? 'Unarchive' : 'Archive'} onPress={async () => { await set({ archived: note.archived ? 0 : 1 }); router.back(); }} />
      </View>
      <Glass style={{ padding: 18, gap: 8, backgroundColor: note.color ?? p.glass }}>
        <TextInput value={title} onChangeText={setTitle} placeholder="Title" placeholderTextColor={note.color ? '#55575E' : p.inkSoft} multiline accessibilityLabel="Title"
          style={{ fontFamily: fonts.black, fontSize: 24, lineHeight: 28, color: note.color ? '#141414' : p.ink, padding: 0 }} />
        {items === null ? (
          <TextInput value={body} onChangeText={setBody} placeholder="Note" placeholderTextColor={note.color ? '#55575E' : p.inkSoft} multiline autoFocus={!note.title && !note.body} accessibilityLabel="Note"
            style={{ fontFamily: fonts.regular, fontSize: 16, lineHeight: 23, color: note.color ? '#141414' : p.ink, minHeight: 200, textAlignVertical: 'top', padding: 0 }} />
        ) : (
          <>
            {open.map(itemRow)}
            <Pressable onPress={() => addItem()} style={{ minHeight: 40, justifyContent: 'center' }}><T v="medium" color={p.accent}>+ List item</T></Pressable>
            {done.length > 0 && <T v="label" soft style={{ marginTop: 6 }}>{done.length} checked</T>}
            {done.map(itemRow)}
          </>
        )}
      </Glass>

      <Glass style={{ padding: 16, gap: 10 }}>
        <T v="semibold">Colour</T>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {noteColors.map((c) => (
            <Pressable key={c ?? 'none'} onPress={() => set({ color: c })} accessibilityLabel={c ? `Colour ${c}` : 'No colour'}
              style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c ?? p.glass, borderWidth: note.color === c ? 3 : 1, borderColor: note.color === c ? p.ink : p.glassBorder }} />
          ))}
        </View>
      </Glass>

      <Glass style={{ padding: 16, gap: 10 }}>
        <T v="semibold">Labels</T>
        {!!labels && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {labels.split(' ').map((l) => <Chip key={l} label={`#${l}  ×`} onPress={() => setLabels(labels.split(' ').filter((x) => x !== l).join(' '))} />)}
        </ScrollView>}
        <TextInput value={newLabel} onChangeText={setNewLabel} onSubmitEditing={addLabel} placeholder="Add label" placeholderTextColor={p.inkSoft} autoCapitalize="none" accessibilityLabel="Add label"
          style={{ fontFamily: fonts.regular, fontSize: 15, color: p.ink, height: 40, borderBottomWidth: 1, borderColor: p.line }} />
      </Glass>

      <Glass style={{ padding: 16, gap: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <T v="semibold">Reminder</T>
          <T v="label" soft>{note.reminder_at ? `${dayLabel(today(new Date(note.reminder_at)))} · ${timeLabel(note.reminder_at)}` : 'None'}</T>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip label={note.reminder_at ? 'Change…' : 'Remind me…'} onPress={pickReminder} />
          {note.reminder_at && <Chip label="Remove" onPress={async () => { await setNoteReminder(db, note, null); refresh(); }} />}
        </View>
      </Glass>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Glass onPress={toggleMode} style={{ flex: 1, padding: 14, alignItems: 'center' }}><T v="semibold">{items ? 'To text' : 'To checklist'}</T></Glass>
        <Glass onPress={remove} style={{ flex: 1, padding: 14, alignItems: 'center' }}><T v="semibold" color="#B4432E">Delete</T></Glass>
      </View>
      <T v="label" soft style={{ textAlign: 'center' }}>Edited {dayLabel(today(new Date(note.updated_at)))} · {timeLabel(note.updated_at)}</T>
    </Screen>
  );
}
