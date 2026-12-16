import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, TextInput, View } from 'react-native';
import {
  Block, blockTypes, BlockType, breadcrumbs, childPages, createPage, databaseTemplates, deletePage, getPage, Option, Page, parseBlocks,
  parseProps, parseSchema, Schema, uid, updatePage,
} from '../../lib/notes';
import { fonts, useTheme } from '../../lib/theme';
import { Chip } from '../../ui/Chip';
import { Glass } from '../../ui/Glass';
import { PropValue } from '../../ui/Props';
import { Screen } from '../../ui/Screen';
import { T } from '../../ui/Text';

const shortcuts: [RegExp, BlockType][] = [[/^#\s$/, 'h1'], [/^##\s$/, 'h2'], [/^###\s$/, 'h3'], [/^[-*]\s$/, 'bullet'], [/^1[.)]\s$/, 'number'], [/^\[\]\s$/, 'todo'], [/^>\s$/, 'quote'], [/^```$/, 'code'], [/^---$/, 'divider'], [/^!\s$/, 'callout']];
const continues: BlockType[] = ['bullet', 'number', 'todo'];

export default function PageEditor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { p } = useTheme();
  const [page, setPage] = useState<Page | null>(null);
  const [parent, setParent] = useState<Page | null>(null);
  const [crumbs, setCrumbs] = useState<Page[]>([]);
  const [title, setTitle] = useState('');
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [props, setProps] = useState<Record<string, unknown>>({});
  const [subs, setSubs] = useState<Page[]>([]);
  const [focus, setFocus] = useState<string | null>(null);
  const loaded = useRef(false);

  const load = useCallback(async () => {
    const pg = await getPage(db, id);
    if (!pg) return router.back();
    setPage(pg);
    if (!loaded.current) {
      setTitle(pg.title); setBlocks(parseBlocks(pg)); setProps(parseProps(pg));
      if (!pg.title && parseBlocks(pg).length <= 1) setFocus('title');
      loaded.current = true;
    }
    const [c, s] = await Promise.all([breadcrumbs(db, id), childPages(db, id)]);
    setCrumbs(c); setSubs(s); setParent(c.length ? c[c.length - 1] : null);
  }, [db, id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  useEffect(() => {
    if (!loaded.current) return;
    const t = setTimeout(() => updatePage(db, id, { title, blocks: JSON.stringify(blocks), props: JSON.stringify(props) }), 400);
    return () => clearTimeout(t);
  }, [db, id, title, blocks, props]);

  if (!page) return <Screen tabs={false}><View /></Screen>;
  const schema: Schema | null = parent?.kind === 'database' ? parseSchema(parent) : null;

  const patch = (bid: string, x: Partial<Block>) => setBlocks((l) => l.map((b) => (b.id === bid ? { ...b, ...x } : b)));
  const insertAfter = (bid: string | null, type: BlockType = 'text', text = '') => {
    const nb: Block = { id: uid(), type, text, ...(type === 'todo' ? { checked: false } : {}) };
    setBlocks((l) => { const a = [...l]; a.splice(bid ? a.findIndex((b) => b.id === bid) + 1 : a.length, 0, nb); return a; });
    setFocus(nb.id);
  };
  const remove = (bid: string) => setBlocks((l) => {
    const i = l.findIndex((b) => b.id === bid);
    setFocus(l[i - 1]?.id ?? 'title');
    return l.filter((b) => b.id !== bid);
  });
  const move = (bid: string, d: -1 | 1) => setBlocks((l) => {
    const i = l.findIndex((b) => b.id === bid), j = i + d;
    if (j < 0 || j >= l.length) return l;
    const a = [...l]; [a[i], a[j]] = [a[j], a[i]]; return a;
  });

  function onText(b: Block, text: string) {
    const sc = shortcuts.find(([re]) => re.test(text));
    if (sc && b.type === 'text') {
      if (sc[1] === 'divider') { patch(b.id, { type: 'divider', text: '' }); return insertAfter(b.id); }
      return patch(b.id, { type: sc[1], text: '' });
    }
    // Enter splits the block (except in code blocks, which keep newlines).
    if (b.type !== 'code' && text.includes('\n')) {
      const [head, ...rest] = text.split('\n');
      if (!head && continues.includes(b.type)) return patch(b.id, { type: 'text', text: rest.join('\n') });
      patch(b.id, { text: head });
      return insertAfter(b.id, continues.includes(b.type) ? b.type : 'text', rest.join(' '));
    }
    patch(b.id, { text });
  }
  function onBackspace(b: Block) {
    if (b.text) return;
    if (b.type !== 'text') return patch(b.id, { type: 'text' });
    if (blocks.length > 1) remove(b.id);
  }

  const addOption = (propId: string, o: Option) => {
    if (!parent || !schema) return;
    const s = { ...schema, props: schema.props.map((x) => (x.id === propId ? { ...x, options: [...(x.options ?? []), o] } : x)) };
    updatePage(db, parent.id, { schema: JSON.stringify(s) }).then(load);
  };
  const del = () => Alert.alert('Delete page?', subs.length ? 'Its sub-pages will be deleted too.' : undefined, [
    { text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { await deletePage(db, id); router.back(); } },
  ]);
  const newSub = async (kind: 'page' | 'database') => {
    const nid = await createPage(db, id, kind === 'page' ? { blocks: JSON.stringify([{ id: uid(), type: 'text', text: '' }]) } : { kind, schema: JSON.stringify(databaseTemplates[0].make()) });
    router.push({ pathname: kind === 'page' ? '/page/[id]' : '/database/[id]', params: { id: nid } });
  };

  const nums = blocks.reduce<number[]>((a, b, i) => [...a, b.type === 'number' ? (blocks[i - 1]?.type === 'number' ? a[i - 1] + 1 : 1) : 0], []);
  const style = (t: BlockType) => ({
    fontFamily: t === 'h1' || t === 'h2' ? fonts.black : t === 'h3' ? fonts.bold : t === 'code' ? 'monospace' : fonts.regular,
    fontSize: t === 'h1' ? 28 : t === 'h2' ? 22 : t === 'h3' ? 18 : t === 'code' ? 13 : 16,
    lineHeight: t === 'h1' ? 34 : t === 'h2' ? 28 : t === 'h3' ? 24 : t === 'code' ? 19 : 24,
    color: p.ink, flex: 1, padding: 0, fontStyle: t === 'quote' ? ('italic' as const) : ('normal' as const),
  });

  return (
    <Screen tabs={false}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold">←</T></Pressable>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ alignItems: 'center' }}>
          <T v="label" soft numberOfLines={1}>{['Pages', ...crumbs.map((c) => c.title || 'Untitled')].join('  /  ')}</T>
        </ScrollView>
        <Pressable onPress={async () => { await updatePage(db, id, { favorite: page.favorite ? 0 : 1 }); load(); }} hitSlop={10} accessibilityLabel="Favourite" style={{ minWidth: 36, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
          <T v="semibold" color={page.favorite ? p.accent : p.inkSoft}>{page.favorite ? '★' : '☆'}</T>
        </Pressable>
        <Pressable onPress={del} hitSlop={10} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold" color="#B4432E">Delete</T></Pressable>
      </View>

      <TextInput value={title} onChangeText={setTitle} placeholder="Untitled" placeholderTextColor={p.inkSoft} multiline autoFocus={focus === 'title'} accessibilityLabel="Page title"
        onSubmitEditing={() => blocks[0] ? setFocus(blocks[0].id) : insertAfter(null)} blurOnSubmit
        style={{ fontFamily: fonts.black, fontSize: 34, lineHeight: 40, letterSpacing: -0.8, color: p.ink, padding: 0 }} />

      {schema && schema.props.length > 0 && (
        <Glass style={{ padding: 14, gap: 10 }}>
          {schema.props.map((pr) => (
            <View key={pr.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <T v="label" soft style={{ width: 90 }} numberOfLines={1}>{pr.name}</T>
              <PropValue prop={pr} value={props[pr.id]} onChange={(v) => setProps((x) => ({ ...x, [pr.id]: v }))} onAddOption={(o) => addOption(pr.id, o)} />
            </View>
          ))}
        </Glass>
      )}

      <Glass style={{ padding: 16, gap: 6 }}>
        {blocks.map((b, bi) => {
          const focused = focus === b.id;
          if (b.type === 'divider') return (
            <Pressable key={b.id} onPress={() => setFocus(b.id)} onLongPress={() => remove(b.id)} style={{ paddingVertical: 10 }}>
              <View style={{ height: 1, backgroundColor: focused ? p.accent : p.line }} />
            </Pressable>
          );
          const input = (
            <TextInput value={b.text} multiline scrollEnabled={false} autoFocus={focused} onFocus={() => setFocus(b.id)}
              onChangeText={(t) => onText(b, t)} onKeyPress={(e) => e.nativeEvent.key === 'Backspace' && onBackspace(b)}
              placeholder={focused ? (b.type === 'text' ? 'Type, or start with # - [] > ``` ---' : blockTypes.find((x) => x[0] === b.type)?.[1]) : undefined}
              placeholderTextColor={p.inkSoft} accessibilityLabel={`${b.type} block`}
              style={[style(b.type), { textDecorationLine: b.type === 'todo' && b.checked ? 'line-through' : 'none', opacity: b.type === 'todo' && b.checked ? 0.5 : 1 }]} />
          );
          return (
            <View key={b.id}>
              {b.type === 'code' ? (
                <View style={{ backgroundColor: p.line, borderRadius: 12, padding: 12 }}>{input}</View>
              ) : b.type === 'callout' ? (
                <View style={{ flexDirection: 'row', gap: 10, backgroundColor: p.glass, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: p.glassBorder }}><T>💡</T>{input}</View>
              ) : (
                <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', paddingVertical: b.type.startsWith('h') ? 6 : 2 }}>
                  {b.type === 'bullet' && <T style={{ lineHeight: 24 }}>•</T>}
                  {b.type === 'number' && <T style={{ lineHeight: 24, minWidth: 18 }}>{nums[bi]}.</T>}
                  {b.type === 'quote' && <View style={{ width: 3, alignSelf: 'stretch', backgroundColor: p.ink, borderRadius: 2 }} />}
                  {b.type === 'todo' && (
                    <Pressable onPress={() => patch(b.id, { checked: !b.checked })} hitSlop={8} accessibilityRole="checkbox" accessibilityState={{ checked: !!b.checked }}
                      style={{ marginTop: 3, width: 18, height: 18, borderRadius: 5, borderWidth: 1.6, borderColor: b.checked ? p.accent : p.inkSoft, backgroundColor: b.checked ? p.accent : 'transparent' }} />
                  )}
                  {b.type === 'toggle' && (
                    <Pressable onPress={() => patch(b.id, { open: !b.open })} hitSlop={8} accessibilityLabel="Expand"><T style={{ lineHeight: 24 }}>{b.open ? '▾' : '▸'}</T></Pressable>
                  )}
                  {input}
                </View>
              )}
              {b.type === 'toggle' && b.open && (
                <TextInput value={b.body ?? ''} onChangeText={(t) => patch(b.id, { body: t })} multiline placeholder="Hidden content" placeholderTextColor={p.inkSoft} accessibilityLabel="Toggle content"
                  style={[style('text'), { marginLeft: 24, color: p.inkSoft }]} />
              )}
              {focused && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={{ gap: 6, paddingVertical: 8 }}>
                  {blockTypes.map(([t, l]) => <Chip key={t} label={l} on={b.type === t} onPress={() => patch(b.id, { type: t, ...(t === 'todo' ? { checked: false } : {}) })} />)}
                  <Chip label="↑" onPress={() => move(b.id, -1)} />
                  <Chip label="↓" onPress={() => move(b.id, 1)} />
                  <Chip label="Delete" onPress={() => remove(b.id)} />
                </ScrollView>
              )}
            </View>
          );
        })}
        <Pressable onPress={() => insertAfter(null)} style={{ minHeight: 44, justifyContent: 'center' }}><T v="medium" soft>+ Add a block</T></Pressable>
      </Glass>

      <Glass style={{ paddingHorizontal: 16, paddingVertical: 12, gap: 4 }}>
        <T v="semibold">Sub-pages</T>
        {subs.map((s) => (
          <Pressable key={s.id} onPress={() => router.push({ pathname: s.kind === 'database' ? '/database/[id]' : '/page/[id]', params: { id: s.id } })} style={{ minHeight: 40, justifyContent: 'center' }}>
            <T v="medium">{s.kind === 'database' ? '▦ ' : '▤ '}{s.title || 'Untitled'}</T>
          </Pressable>
        ))}
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
          <Chip label="+ Sub-page" onPress={() => newSub('page')} />
          <Chip label="+ Database" onPress={() => newSub('database')} />
        </View>
      </Glass>
    </Screen>
  );
}
