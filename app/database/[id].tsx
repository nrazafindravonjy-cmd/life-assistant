import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, TextInput, useWindowDimensions, View } from 'react-native';
import { dayLabel, parseDay } from '../../lib/dates';
import {
  breadcrumbs, childPages, createPage, deletePage, getPage, Page, parseProps, parseSchema, Prop, propText, PropType, propTypes, Schema, uid,
  updatePage, ViewKind,
} from '../../lib/notes';
import { fonts, useTheme } from '../../lib/theme';
import { Chip } from '../../ui/Chip';
import { Glass } from '../../ui/Glass';
import { Pill } from '../../ui/Props';
import { Screen } from '../../ui/Screen';
import { T } from '../../ui/Text';

type Row = Page & { values: Record<string, unknown> };
const views: [ViewKind, string][] = [['table', 'Table'], ['board', 'Board'], ['list', 'List'], ['gallery', 'Gallery'], ['calendar', 'By date']];

function compare(prop: Prop | undefined, a: Row, b: Row) {
  if (!prop) return a.title.localeCompare(b.title);
  const x = a.values[prop.id], y = b.values[prop.id];
  if (x === undefined || x === null || x === '') return 1;
  if (y === undefined || y === null || y === '') return -1;
  if (prop.type === 'number') return Number(x) - Number(y);
  if (prop.type === 'checkbox') return Number(!!y) - Number(!!x);
  if (prop.type === 'select') return (prop.options?.findIndex((o) => o.id === x) ?? 0) - (prop.options?.findIndex((o) => o.id === y) ?? 0);
  return propText(prop, x).localeCompare(propText(prop, y));
}

export default function Database() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { p } = useTheme();
  const { width } = useWindowDimensions();
  const [page, setPage] = useState<Page | null>(null);
  const [schema, setSchema] = useState<Schema>({ props: [], view: 'table' });
  const [rows, setRows] = useState<Row[]>([]);
  const [title, setTitle] = useState('');
  const [crumbs, setCrumbs] = useState<Page[]>([]);
  const [panel, setPanel] = useState<null | 'props' | 'sort' | 'filter' | 'group'>(null);
  const [newProp, setNewProp] = useState('');
  const [newType, setNewType] = useState<PropType>('text');

  const load = useCallback(async () => {
    const pg = await getPage(db, id);
    if (!pg) return router.back();
    setPage(pg); setTitle(pg.title); setSchema(parseSchema(pg));
    const [c, r] = await Promise.all([breadcrumbs(db, id), childPages(db, id)]);
    setCrumbs(c); setRows(r.map((x) => ({ ...x, values: parseProps(x) })));
  }, [db, id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const save = async (s: Schema) => { setSchema(s); await updatePage(db, id, { schema: JSON.stringify(s) }); };
  const propById = (pid?: string) => schema.props.find((x) => x.id === pid);

  const visible = useMemo(() => {
    let r = rows;
    const f = schema.filter, fp = propById(f?.prop);
    if (f && fp) r = r.filter((x) => {
      const v = x.values[fp.id];
      if (fp.type === 'checkbox') return !!v === (f.value === 'true');
      if (fp.type === 'multi') return ((v as string[]) ?? []).includes(f.value);
      if (fp.type === 'select') return v === f.value;
      return propText(fp, v).toLowerCase().includes(f.value.toLowerCase());
    });
    if (schema.sortBy !== undefined) {
      const sp = propById(schema.sortBy);
      r = [...r].sort((a, b) => compare(sp, a, b) * (schema.sortDir === 'desc' ? -1 : 1));
    }
    return r;
  }, [rows, schema]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!page) return <Screen tabs={false}><View /></Screen>;

  const open = (r: Page) => router.push({ pathname: '/page/[id]', params: { id: r.id } });
  async function addRow(values: Record<string, unknown> = {}) {
    if (schema.filter) {
      const fp = propById(schema.filter.prop);
      if (fp?.type === 'select') values = { [fp.id]: schema.filter.value, ...values };
      if (fp?.type === 'multi') values = { [fp.id]: [schema.filter.value], ...values };
    }
    open({ id: await createPage(db, id, { props: JSON.stringify(values), blocks: JSON.stringify([{ id: uid(), type: 'text', text: '' }]) }) } as Page);
  }
  const addProp = () => {
    if (!newProp.trim()) return;
    save({ ...schema, props: [...schema.props, { id: uid(), name: newProp.trim(), type: newType, ...(newType === 'select' || newType === 'multi' ? { options: [] } : {}) }] });
    setNewProp('');
  };
  const removeProp = (pr: Prop) => Alert.alert(`Delete “${pr.name}”?`, 'Its values are lost in every entry.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: () => save({ ...schema, props: schema.props.filter((x) => x.id !== pr.id), ...(schema.groupBy === pr.id ? { groupBy: undefined } : {}), ...(schema.sortBy === pr.id ? { sortBy: undefined } : {}), ...(schema.filter?.prop === pr.id ? { filter: null } : {}) }) },
  ]);
  const del = () => Alert.alert('Delete database?', 'All its entries will be deleted.', [
    { text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { await deletePage(db, id); router.back(); } },
  ]);

  const cell = (pr: Prop, v: unknown, small = false) => {
    if (pr.type === 'select') { const o = pr.options?.find((x) => x.id === v); return o ? <Pill o={o} small={small} /> : null; }
    if (pr.type === 'multi') return <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap' }}>{((v as string[]) ?? []).map((oid) => { const o = pr.options?.find((x) => x.id === oid); return o ? <Pill key={oid} o={o} small /> : null; })}</View>;
    if (pr.type === 'date' && v) return <T v="label">{dayLabel(v as string)}</T>;
    return <T v="label" numberOfLines={1}>{propText(pr, v)}</T>;
  };

  const groupProp = propById(schema.groupBy) ?? schema.props.find((x) => x.type === 'select');
  const dateProp = schema.props.find((x) => x.type === 'date');
  const colW = 150;

  function renderView() {
    if (visible.length === 0 && schema.view !== 'board') return <Glass style={{ padding: 20 }}><T v="semibold">{rows.length ? 'No entry matches the filter.' : 'No entries yet.'}</T></Glass>;
    switch (schema.view) {
      case 'table': return (
        <Glass style={{ paddingVertical: 4 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View>
              <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderColor: p.line }}>
                <T v="label" soft style={{ width: 180, padding: 12 }}>Name</T>
                {schema.props.map((pr) => <T key={pr.id} v="label" soft style={{ width: colW, padding: 12 }} numberOfLines={1}>{pr.name}</T>)}
              </View>
              {visible.map((r) => (
                <Pressable key={r.id} onPress={() => open(r)} style={({ pressed }) => ({ flexDirection: 'row', borderBottomWidth: 1, borderColor: p.line, minHeight: 46, alignItems: 'center', opacity: pressed ? 0.6 : 1 })}>
                  <T v="medium" style={{ width: 180, paddingHorizontal: 12 }} numberOfLines={2}>{r.title || 'Untitled'}</T>
                  {schema.props.map((pr) => <View key={pr.id} style={{ width: colW, paddingHorizontal: 12 }}>{cell(pr, r.values[pr.id], true)}</View>)}
                </Pressable>
              ))}
            </View>
          </ScrollView>
        </Glass>
      );
      case 'board': {
        if (!groupProp) return <Glass style={{ padding: 20 }}><T v="semibold">Add a Select property to use the board.</T></Glass>;
        const cols = [...(groupProp.options ?? []).map((o) => ({ key: o.id, o })), { key: '', o: null }];
        return (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}>
            {cols.map(({ key, o }) => {
              const items = visible.filter((r) => (r.values[groupProp.id] ?? '') === key);
              if (!o && !items.length) return null;
              return (
                <Glass key={key || 'none'} style={{ width: Math.min(280, width * 0.72), padding: 12, gap: 8, alignSelf: 'flex-start' }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>{o ? <Pill o={o} /> : <T v="semibold" soft>No {groupProp.name}</T>}<T v="label" soft>{items.length}</T></View>
                  {items.map((r) => (
                    <Pressable key={r.id} onPress={() => open(r)} style={{ backgroundColor: p.glass, borderRadius: 14, padding: 12, gap: 6, borderWidth: 1, borderColor: p.glassBorder }}>
                      <T v="medium">{r.title || 'Untitled'}</T>
                      {schema.props.filter((x) => x.id !== groupProp.id && propText(x, r.values[x.id])).slice(0, 3).map((x) => <View key={x.id}>{cell(x, r.values[x.id], true)}</View>)}
                    </Pressable>
                  ))}
                  <Pressable onPress={() => addRow(o ? { [groupProp.id]: o.id } : {})} style={{ minHeight: 40, justifyContent: 'center' }}><T v="label" soft>+ New</T></Pressable>
                </Glass>
              );
            })}
          </ScrollView>
        );
      }
      case 'gallery': return (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {visible.map((r) => (
            <Glass key={r.id} onPress={() => open(r)} style={{ width: (width - 50) / 2, padding: 14, gap: 6, minHeight: 130 }}>
              <T v="semibold" numberOfLines={2}>{r.title || 'Untitled'}</T>
              {schema.props.filter((x) => propText(x, r.values[x.id])).slice(0, 3).map((x) => <View key={x.id}>{cell(x, r.values[x.id], true)}</View>)}
            </Glass>
          ))}
        </View>
      );
      case 'calendar': {
        if (!dateProp) return <Glass style={{ padding: 20 }}><T v="semibold">Add a Date property to group by date.</T></Glass>;
        const byMonth = new Map<string, Row[]>();
        for (const r of [...visible].sort((a, b) => compare(dateProp, a, b))) {
          const v = r.values[dateProp.id] as string | undefined;
          const k = v ? parseDay(v).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : 'No date';
          byMonth.set(k, [...(byMonth.get(k) ?? []), r]);
        }
        return [...byMonth].map(([m, rs]) => (
          <Glass key={m} style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
            <T v="semibold">{m}</T>
            {rs.map((r) => (
              <Pressable key={r.id} onPress={() => open(r)} style={{ flexDirection: 'row', minHeight: 42, alignItems: 'center', gap: 12 }}>
                <T v="label" soft style={{ width: 70 }}>{r.values[dateProp.id] ? dayLabel(r.values[dateProp.id] as string) : ''}</T>
                <T v="medium" style={{ flex: 1 }} numberOfLines={1}>{r.title || 'Untitled'}</T>
              </Pressable>
            ))}
          </Glass>
        ));
      }
      default: return (
        <Glass style={{ paddingHorizontal: 16, paddingVertical: 4 }}>
          {visible.map((r, i) => (
            <Pressable key={r.id} onPress={() => open(r)} style={{ paddingVertical: 12, gap: 6, borderBottomWidth: i < visible.length - 1 ? 1 : 0, borderColor: p.line }}>
              <T v="medium">{r.title || 'Untitled'}</T>
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>{schema.props.filter((x) => propText(x, r.values[x.id])).map((x) => <View key={x.id}>{cell(x, r.values[x.id], true)}</View>)}</View>
            </Pressable>
          ))}
        </Glass>
      );
    }
  }

  const fp = propById(schema.filter?.prop);
  return (
    <Screen tabs={false}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold">←</T></Pressable>
        <T v="label" soft numberOfLines={1} style={{ flex: 1 }}>{['Pages', ...crumbs.map((c) => c.title || 'Untitled')].join('  /  ')}</T>
        <Pressable onPress={async () => { await updatePage(db, id, { favorite: page.favorite ? 0 : 1 }); load(); }} hitSlop={10} accessibilityLabel="Favourite" style={{ minWidth: 36, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
          <T v="semibold" color={page.favorite ? p.accent : p.inkSoft}>{page.favorite ? '★' : '☆'}</T>
        </Pressable>
        <Pressable onPress={del} hitSlop={10} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold" color="#B4432E">Delete</T></Pressable>
      </View>
      <TextInput value={title} onChangeText={setTitle} onEndEditing={() => updatePage(db, id, { title })} placeholder="Untitled database" placeholderTextColor={p.inkSoft} accessibilityLabel="Database title"
        style={{ fontFamily: fonts.black, fontSize: 34, lineHeight: 40, letterSpacing: -0.8, color: p.ink, padding: 0 }} />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
        {views.map(([v, l]) => <Chip key={v} label={l} on={schema.view === v} onPress={() => save({ ...schema, view: v })} />)}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
        <Chip label="+ New entry" on color={p.accent} onPress={() => addRow()} />
        <Chip label={fp ? `Filter: ${fp.name}` : 'Filter'} on={panel === 'filter'} onPress={() => setPanel(panel === 'filter' ? null : 'filter')} />
        <Chip label={schema.sortBy !== undefined ? `Sort: ${propById(schema.sortBy)?.name ?? 'Name'} ${schema.sortDir === 'desc' ? '↓' : '↑'}` : 'Sort'} on={panel === 'sort'} onPress={() => setPanel(panel === 'sort' ? null : 'sort')} />
        {schema.view === 'board' && <Chip label={`Group: ${groupProp?.name ?? '–'}`} on={panel === 'group'} onPress={() => setPanel(panel === 'group' ? null : 'group')} />}
        <Chip label="Properties" on={panel === 'props'} onPress={() => setPanel(panel === 'props' ? null : 'props')} />
      </ScrollView>

      {panel === 'props' && (
        <Glass style={{ padding: 16, gap: 10 }}>
          {schema.props.map((pr) => (
            <View key={pr.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TextInput defaultValue={pr.name} onEndEditing={(e) => e.nativeEvent.text.trim() && save({ ...schema, props: schema.props.map((x) => (x.id === pr.id ? { ...x, name: e.nativeEvent.text.trim() } : x)) })}
                accessibilityLabel="Property name" style={{ flex: 1, fontFamily: fonts.medium, fontSize: 15, color: p.ink, minHeight: 40 }} />
              <T v="label" soft>{propTypes.find((t) => t[0] === pr.type)?.[1]}</T>
              <Pressable onPress={() => removeProp(pr)} hitSlop={8} accessibilityLabel={`Delete ${pr.name}`} style={{ minWidth: 32, minHeight: 40, alignItems: 'center', justifyContent: 'center' }}><T color="#B4432E">×</T></Pressable>
            </View>
          ))}
          <TextInput value={newProp} onChangeText={setNewProp} onSubmitEditing={addProp} placeholder="New property name" placeholderTextColor={p.inkSoft} accessibilityLabel="New property name"
            style={{ fontFamily: fonts.regular, fontSize: 15, color: p.ink, height: 40, borderBottomWidth: 1, borderColor: p.line }} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {propTypes.map(([t, l]) => <Chip key={t} label={l} on={newType === t} onPress={() => setNewType(t)} />)}
          </ScrollView>
          <Chip label="Add property" onPress={addProp} />
        </Glass>
      )}
      {panel === 'sort' && (
        <Glass style={{ padding: 16, gap: 10 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            <Chip label="None" on={schema.sortBy === undefined} onPress={() => save({ ...schema, sortBy: undefined })} />
            <Chip label="Name" on={schema.sortBy === ''} onPress={() => save({ ...schema, sortBy: '' })} />
            {schema.props.map((pr) => <Chip key={pr.id} label={pr.name} on={schema.sortBy === pr.id} onPress={() => save({ ...schema, sortBy: pr.id })} />)}
          </ScrollView>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <Chip label="Ascending" on={schema.sortDir !== 'desc'} onPress={() => save({ ...schema, sortDir: 'asc' })} />
            <Chip label="Descending" on={schema.sortDir === 'desc'} onPress={() => save({ ...schema, sortDir: 'desc' })} />
          </View>
        </Glass>
      )}
      {panel === 'group' && (
        <Glass style={{ padding: 16 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {schema.props.filter((x) => x.type === 'select').map((pr) => <Chip key={pr.id} label={pr.name} on={groupProp?.id === pr.id} onPress={() => save({ ...schema, groupBy: pr.id })} />)}
          </ScrollView>
        </Glass>
      )}
      {panel === 'filter' && (
        <Glass style={{ padding: 16, gap: 10 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            <Chip label="No filter" on={!schema.filter} onPress={() => save({ ...schema, filter: null })} />
            {schema.props.map((pr) => <Chip key={pr.id} label={pr.name} on={fp?.id === pr.id} onPress={() => save({ ...schema, filter: { prop: pr.id, value: pr.type === 'checkbox' ? 'true' : pr.options?.[0]?.id ?? '' } })} />)}
          </ScrollView>
          {fp && (fp.type === 'select' || fp.type === 'multi') && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {(fp.options ?? []).map((o) => <Chip key={o.id} label={o.name} on={schema.filter?.value === o.id} onPress={() => save({ ...schema, filter: { prop: fp.id, value: o.id } })} />)}
            </ScrollView>
          )}
          {fp?.type === 'checkbox' && (
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <Chip label="Checked" on={schema.filter?.value === 'true'} onPress={() => save({ ...schema, filter: { prop: fp.id, value: 'true' } })} />
              <Chip label="Unchecked" on={schema.filter?.value === 'false'} onPress={() => save({ ...schema, filter: { prop: fp.id, value: 'false' } })} />
            </View>
          )}
          {fp && !['select', 'multi', 'checkbox'].includes(fp.type) && (
            <TextInput defaultValue={schema.filter?.value} onEndEditing={(e) => save({ ...schema, filter: { prop: fp.id, value: e.nativeEvent.text } })} placeholder="Contains…" placeholderTextColor={p.inkSoft} accessibilityLabel="Filter text"
              style={{ fontFamily: fonts.regular, fontSize: 15, color: p.ink, height: 40, borderBottomWidth: 1, borderColor: p.line }} />
          )}
        </Glass>
      )}

      <T v="label" soft>{visible.length} of {rows.length} entries</T>
      {renderView()}
    </Screen>
  );
}
