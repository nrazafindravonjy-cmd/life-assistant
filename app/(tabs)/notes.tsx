import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { dayLabel, timeLabel } from '../../lib/dates';
import { today } from '../../lib/db';
import {
  allLabels, childPages, createNote, createPage, databaseTemplates, favoritePages, listNotes, Note, Page, parseItems, purgeEmptyNotes, templates,
} from '../../lib/notes';
import { fonts, useTheme } from '../../lib/theme';
import { Chip } from '../../ui/Chip';
import { Glass } from '../../ui/Glass';
import { Back } from '../../ui/Back';
import { Screen } from '../../ui/Screen';
import { T } from '../../ui/Text';

function NoteCard({ n }: { n: Note }) {
  const { p, dark } = useTheme();
  const items = parseItems(n);
  const tinted = !!n.color && !dark;
  return (
    <Pressable onPress={() => router.push({ pathname: '/note/[id]', params: { id: n.id } })}
      style={({ pressed }) => ({ borderRadius: 20, padding: 14, gap: 6, marginBottom: 10, backgroundColor: tinted ? n.color! : p.glass, borderWidth: 1, borderColor: dark && n.color ? n.color : p.glassBorder, opacity: pressed ? 0.75 : 1 })}>
      {!!n.title && <T v="semibold" color={tinted ? '#141414' : p.ink} numberOfLines={2}>{n.title}</T>}
      {!!n.body && <T v="label" color={tinted ? '#3A3C42' : p.inkSoft} style={{ fontSize: 13, lineHeight: 18 }} numberOfLines={8}>{n.body}</T>}
      {items.slice(0, 6).map((it) => (
        <T key={it.id} v="label" color={tinted ? '#3A3C42' : p.inkSoft} style={{ fontSize: 13, textDecorationLine: it.done ? 'line-through' : 'none' }} numberOfLines={1}>{it.done ? '☑' : '☐'} {it.text}</T>
      ))}
      {items.length > 6 && <T v="label" color={tinted ? '#3A3C42' : p.inkSoft}>+{items.length - 6} more</T>}
      {(n.labels || n.reminder_at) && (
        <T v="label" color={tinted ? '#3A3C42' : p.inkSoft} numberOfLines={1}>
          {[n.reminder_at ? `⏰ ${dayLabel(today(new Date(n.reminder_at)))} ${timeLabel(n.reminder_at)}` : '', ...n.labels.split(' ').filter(Boolean).map((l) => `#${l}`)].filter(Boolean).join('  ')}
        </T>
      )}
    </Pressable>
  );
}

function PageRow({ pg, depth = 0 }: { pg: Page; depth?: number }) {
  const { p } = useTheme();
  const open = () => router.push({ pathname: pg.kind === 'database' ? '/database/[id]' : '/page/[id]', params: { id: pg.id } });
  return (
    <Pressable onPress={open} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingLeft: depth * 16, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: pg.kind === 'database' ? p.accent : p.glass, borderWidth: 1, borderColor: p.glassBorder, alignItems: 'center', justifyContent: 'center' }}>
        <T v="semibold" color={pg.kind === 'database' ? p.onAccent : p.ink}>{pg.kind === 'database' ? '▦' : (pg.title.trim()[0] ?? '·').toUpperCase()}</T>
      </View>
      <View style={{ flex: 1 }}>
        <T v="medium" numberOfLines={1}>{pg.title || 'Untitled'}</T>
        <T v="label" soft>{pg.kind === 'database' ? `Database · ${pg.children} entries` : pg.children ? `${pg.children} sub-pages` : 'Page'}</T>
      </View>
      {!!pg.favorite && <T v="label" color={p.accent}>★</T>}
    </Pressable>
  );
}

export default function Notes() {
  const db = useSQLiteContext();
  const { p } = useTheme();
  const [tab, setTab] = useState<'notes' | 'pages'>('notes');
  const [search, setSearch] = useState('');
  const [label, setLabel] = useState('');
  const [archived, setArchived] = useState(false);
  const [notes, setNotes] = useState<Note[]>([]);
  const [labels, setLabels] = useState<string[]>([]);
  const [pages, setPages] = useState<Page[]>([]);
  const [favs, setFavs] = useState<Page[]>([]);
  const [picker, setPicker] = useState(false);

  const load = useCallback(async () => {
    await purgeEmptyNotes(db);
    const [n, l, pg, f] = await Promise.all([listNotes(db, { archived, label, search }), allLabels(db), childPages(db, null, search), favoritePages(db)]);
    setNotes(n); setLabels(l); setPages(pg); setFavs(f);
  }, [db, archived, label, search]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const newNote = async (checklist: boolean) => router.push({ pathname: '/note/[id]', params: { id: await createNote(db, checklist, label) } });
  async function newPage(tid: string) {
    setPicker(false);
    const t = templates.find((x) => x.id === tid);
    if (t) { const m = t.make(); return router.push({ pathname: '/page/[id]', params: { id: await createPage(db, null, { title: m.title, blocks: JSON.stringify(m.blocks)}) } }); }
    const d = databaseTemplates.find((x) => x.id === tid)!;
    router.push({ pathname: '/database/[id]', params: { id: await createPage(db, null, { kind: 'database', title: d.id === 'empty' ? '' : d.name, schema: JSON.stringify(d.make()) }) } });
  }

  const left = notes.filter((_, i) => i % 2 === 0), right = notes.filter((_, i) => i % 2 === 1);

  return (
    <Screen>
      <Back onPress={() => router.navigate('/')} />
      <T v="hero">Notes</T>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip label="Quick notes" on={tab === 'notes'} onPress={() => setTab('notes')} />
        <Chip label="Pages" on={tab === 'pages'} onPress={() => setTab('pages')} />
      </View>
      <TextInput value={search} onChangeText={setSearch} placeholder={tab === 'notes' ? 'Search notes' : 'Search pages'} placeholderTextColor={p.inkSoft} accessibilityLabel="Search"
        style={{ height: 44, borderRadius: 22, paddingHorizontal: 16, backgroundColor: p.glass, borderWidth: 1, borderColor: p.glassBorder, fontFamily: fonts.regular, fontSize: 15, color: p.ink }} />

      {tab === 'notes' ? (
        <>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Glass onPress={() => newNote(false)} style={{ flex: 1, padding: 14, alignItems: 'center' }}><T v="semibold">+ Note</T></Glass>
            <Glass onPress={() => newNote(true)} style={{ flex: 1, padding: 14, alignItems: 'center' }}><T v="semibold">+ Checklist</T></Glass>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
            <Chip label="All" on={!label && !archived} onPress={() => { setLabel(''); setArchived(false); }} />
            {labels.map((l) => <Chip key={l} label={`#${l}`} on={label === l} onPress={() => { setLabel(label === l ? '' : l); setArchived(false); }} />)}
            <Chip label="Archive" on={archived} onPress={() => { setArchived(!archived); setLabel(''); }} />
          </ScrollView>
          {notes.length === 0 && <Glass style={{ padding: 20 }}><T v="semibold">{archived ? 'Archive is empty.' : 'No notes yet.'}</T><T v="label" soft>Capture a thought, a list, an idea.</T></Glass>}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>{left.map((n) => <NoteCard key={n.id} n={n} />)}</View>
            <View style={{ flex: 1 }}>{right.map((n) => <NoteCard key={n.id} n={n} />)}</View>
          </View>
        </>
      ) : (
        <>
          <Glass onPress={() => setPicker(!picker)} style={{ padding: 14, alignItems: 'center' }}><T v="semibold">{picker ? 'Close' : '+ New page or database'}</T></Glass>
          {picker && (
            <Glass style={{ padding: 16, gap: 4 }}>
              <T v="label" soft>PAGES</T>
              {templates.map((t) => (
                <Pressable key={t.id} onPress={() => newPage(t.id)} style={{ paddingVertical: 10 }}><T v="medium">{t.name}</T><T v="label" soft>{t.blurb}</T></Pressable>
              ))}
              <T v="label" soft style={{ marginTop: 8 }}>DATABASES</T>
              {databaseTemplates.map((t) => (
                <Pressable key={t.id} onPress={() => newPage(t.id)} style={{ paddingVertical: 10 }}><T v="medium">{t.name}</T><T v="label" soft>{t.blurb}</T></Pressable>
              ))}
            </Glass>
          )}
          {favs.length > 0 && !search && (
            <Glass style={{ paddingHorizontal: 16, paddingTop: 12 }}>
              <T v="semibold">Favourites</T>
              {favs.map((pg) => <PageRow key={pg.id} pg={pg} />)}
            </Glass>
          )}
          <Glass style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 }}>
            <T v="semibold">{search ? 'Results' : 'All pages'}</T>
            {pages.length === 0 && <T soft style={{ paddingVertical: 12 }}>{search ? 'No match.' : 'Your wiki starts here.'}</T>}
            {pages.map((pg) => <PageRow key={pg.id} pg={pg} />)}
          </Glass>
        </>
      )}
    </Screen>
  );
}
