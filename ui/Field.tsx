import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { ReactNode } from 'react';
import { ScrollView, TextInput, TextInputProps, View } from 'react-native';
import { dayLabel, parseDay } from '../lib/dates';
import { today } from '../lib/db';
import { fonts, useTheme } from '../lib/theme';
import { Chip } from './Chip';
import { T } from './Text';

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <View style={{ gap: 8 }}><T v="semibold">{label}</T>{children}</View>;
}
export function Input(props: TextInputProps) {
  const { p } = useTheme();
  return <TextInput placeholderTextColor={p.inkSoft} {...props}
    style={[{ minHeight: 44, fontFamily: fonts.regular, fontSize: 16, color: p.ink, borderBottomWidth: 1, borderColor: p.line, paddingVertical: 6 }, props.style]} />;
}
/** Horizontal row of chips for picking one option. */
export function Pick<V extends string | null>({ options, value, onChange }: { options: { value: V; label: string; color?: string }[]; value: V; onChange: (v: V) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {options.map((o) => <Chip key={String(o.value)} label={o.label} color={o.color} on={o.value === value} onPress={() => onChange(o.value)} />)}
    </ScrollView>
  );
}
export function DayField({ value, onChange, clearable }: { value: string | null; onChange: (d: string | null) => void; clearable?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      <Chip label={value ? dayLabel(value) : 'Pick date'} on={!!value}
        onPress={() => DateTimePickerAndroid.open({ value: value ? parseDay(value) : new Date(), mode: 'date', onChange: (e, d) => e.type === 'set' && d && onChange(today(d)) })} />
      {clearable && value ? <Chip label="Clear" onPress={() => onChange(null)} /> : null}
    </View>
  );
}
