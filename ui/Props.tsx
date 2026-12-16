import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Pressable, ScrollView, Switch, TextInput, View } from 'react-native';
import { dayLabel, parseDay } from '../lib/dates';
import { today } from '../lib/db';
import { Option, optionColors, Prop, uid } from '../lib/notes';
import { fonts, useTheme } from '../lib/theme';
import { Chip } from './Chip';
import { T } from './Text';

/** A coloured option pill (select / multi-select values). */
export function Pill({ o, small }: { o: Option; small?: boolean }) {
  return (
    <View style={{ backgroundColor: o.color, borderRadius: 8, paddingHorizontal: small ? 6 : 10, paddingVertical: small ? 2 : 4, alignSelf: 'flex-start' }}>
      <T v="label" color="#141414" numberOfLines={1}>{o.name}</T>
    </View>
  );
}

type Props = {
  prop: Prop; value: unknown;
  onChange: (v: unknown) => void;
  /** Called when a new option is created, so the schema can be saved. */
  onAddOption: (o: Option) => void;
};

/** Editor for one database property value. */
export function PropValue({ prop, value, onChange, onAddOption }: Props) {
  const { p } = useTheme();
  const [draft, setDraft] = useState('');
  const input = { flex: 1, fontFamily: fonts.regular, fontSize: 15, color: p.ink, minHeight: 36, paddingVertical: 4 };

  if (prop.type === 'checkbox') return <Switch value={!!value} onValueChange={onChange} trackColor={{ true: p.accent }} />;
  if (prop.type === 'date') {
    const v = value as string | undefined;
    return (
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip label={v ? dayLabel(v) : 'Pick date…'} onPress={() => DateTimePickerAndroid.open({
          value: v ? parseDay(v) : new Date(), mode: 'date', onChange: (e, d) => e.type === 'set' && d && onChange(today(d)),
        })} />
        {v && <Chip label="Clear" onPress={() => onChange(null)} />}
      </View>
    );
  }
  if (prop.type === 'select' || prop.type === 'multi') {
    const sel: string[] = prop.type === 'multi' ? ((value as string[]) ?? []) : value ? [value as string] : [];
    const toggle = (id: string) => onChange(prop.type === 'multi' ? (sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]) : sel[0] === id ? null : id);
    const add = () => {
      const name = draft.trim();
      if (!name) return;
      const o = prop.options?.find((x) => x.name.toLowerCase() === name.toLowerCase()) ?? { id: uid(), name, color: optionColors[(prop.options?.length ?? 0) % optionColors.length] };
      if (!prop.options?.some((x) => x.id === o.id)) onAddOption(o);
      if (!sel.includes(o.id)) toggle(o.id);
      setDraft('');
    };
    return (
      <View style={{ flex: 1, gap: 6 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {(prop.options ?? []).map((o) => (
            <Pressable key={o.id} onPress={() => toggle(o.id)} style={{ opacity: sel.includes(o.id) ? 1 : 0.45, borderWidth: sel.includes(o.id) ? 1.5 : 0, borderColor: p.ink, borderRadius: 9 }}>
              <Pill o={o} />
            </Pressable>
          ))}
        </ScrollView>
        <TextInput value={draft} onChangeText={setDraft} onSubmitEditing={add} placeholder="+ New option" placeholderTextColor={p.inkSoft} accessibilityLabel="New option" style={input} />
      </View>
    );
  }
  return (
    <TextInput value={value === undefined || value === null ? '' : String(value)} accessibilityLabel={prop.name}
      onChangeText={(t) => onChange(prop.type === 'number' ? (t === '' || t === '-' ? t : Number.isNaN(Number(t.replace(',', '.'))) ? value : t.replace(',', '.')) : t)}
      onEndEditing={() => prop.type === 'number' && value !== '' && value !== null && value !== undefined && onChange(Number(value))}
      keyboardType={prop.type === 'number' ? 'decimal-pad' : prop.type === 'url' ? 'url' : 'default'} autoCapitalize={prop.type === 'url' ? 'none' : 'sentences'}
      placeholder="Empty" placeholderTextColor={p.inkSoft} style={input} />
  );
}
