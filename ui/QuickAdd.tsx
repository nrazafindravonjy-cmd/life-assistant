import * as Haptics from 'expo-haptics';
import { useSQLiteContext } from 'expo-sqlite';
import { useRef, useState } from 'react';
import { Pressable, TextInput, type TextInputInstance, View } from 'react-native';
import { projectColors, createProject, createTask, listProjects, NewTask, parseQuickAdd } from '../lib/tasks';
import { fonts, useTheme } from '../lib/theme';
import { T } from './Text';

type Props = { defaults?: Partial<NewTask>; onAdded: () => void; placeholder?: string; hint?: boolean };

/** Single-line task entry that understands dates, #project, @tags, !priority and "every …". */
export function QuickAdd({ defaults, onAdded, placeholder = 'Add a task…', hint }: Props) {
  const db = useSQLiteContext();
  const { p } = useTheme();
  const [text, setText] = useState('');
  const input = useRef<TextInputInstance>(null);

  async function add() {
    // An empty + opens the keyboard instead of doing nothing.
    if (!text.trim()) return input.current?.focus();
    const parsed = parseQuickAdd(text, await listProjects(db));
    if (!parsed.title) return;
    if (parsed.projectName) parsed.project_id = await createProject(db, parsed.projectName, projectColors[0]);
    await createTask(db, { ...defaults, ...Object.fromEntries(Object.entries(parsed).filter(([, v]) => v !== undefined)), title: parsed.title });
    setText('');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onAdded();
  }

  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TextInput ref={input} value={text} onChangeText={setText} onSubmitEditing={add} returnKeyType="done" blurOnSubmit={false}
          placeholder={placeholder} placeholderTextColor={p.inkSoft} accessibilityLabel="New task"
          style={{ flex: 1, height: 46, borderRadius: 16, paddingHorizontal: 14, backgroundColor: p.glass, borderWidth: 1, borderColor: p.glassBorder, fontFamily: fonts.regular, fontSize: 15, color: p.ink }} />
        <Pressable onPress={add} accessibilityLabel="Add task"
          style={({ pressed }) => ({ width: 46, height: 46, borderRadius: 16, backgroundColor: p.ink, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
          <T color={p.bg} style={{ fontFamily: fonts.bold, fontSize: 24, lineHeight: 28 }}>+</T>
        </Pressable>
      </View>
      {hint && <T v="label" soft>Try “Pay rent tomorrow !3 #home @money every month”</T>}
    </View>
  );
}
