import * as Haptics from 'expo-haptics';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { addDays, dayLabel } from '../lib/dates';
import { today } from '../lib/db';
import { getSetting, setSetting } from '../lib/health';
import { focusStats, logFocus } from '../lib/life';
import { cancelReminder, scheduleReminder } from '../lib/notify';
import { useTheme } from '../lib/theme';
import { Chip } from '../ui/Chip';
import { Input } from '../ui/Field';
import { Back } from '../ui/Back';
import { Glass } from '../ui/Glass';
import { Screen } from '../ui/Screen';
import { T } from '../ui/Text';

type Phase = 'focus' | 'break';

export default function Focus() {
  const db = useSQLiteContext();
  const { p } = useTheme();
  const [len, setLen] = useState(25);
  const [brk, setBrk] = useState(5);
  const [phase, setPhase] = useState<Phase>('focus');
  const [endAt, setEndAt] = useState<number | null>(null);
  const [left, setLeft] = useState(25 * 60);
  const [label, setLabel] = useState('');
  const [stats, setStats] = useState<{ day: string; m: number; n: number }[]>([]);
  const notif = useRef<string | null>(null);

  const load = useCallback(async () => setStats(await focusStats(db)), [db]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  // A running session survives leaving the screen: it is saved, then restored or logged on return.
  useEffect(() => {
    getSetting(db, 'focus.run').then(async (raw) => {
      if (!raw) return;
      const r = JSON.parse(raw) as { endAt: number; phase: Phase; len: number; brk: number; label: string; notif: string | null };
      setLen(r.len); setBrk(r.brk); setLabel(r.label); notif.current = r.notif;
      if (r.endAt > Date.now()) { setPhase(r.phase); setEndAt(r.endAt); return; }
      await setSetting(db, 'focus.run', '');
      if (r.phase === 'focus') { await logFocus(db, r.len, r.label.trim() || null); load(); }
      const next: Phase = r.phase === 'focus' ? 'break' : 'focus';
      setPhase(next); setLeft((next === 'focus' ? r.len : r.brk) * 60);
    });
  }, [db, load]);

  // The end time is absolute, so the timer stays right if the app is in the background.
  useEffect(() => {
    if (!endAt) return;
    const tick = setInterval(async () => {
      const s = Math.max(0, Math.round((endAt - Date.now()) / 1000));
      setLeft(s);
      if (s > 0) return;
      clearInterval(tick);
      await setSetting(db, 'focus.run', '');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (phase === 'focus') { await logFocus(db, len, label.trim() || null); load(); }
      const next: Phase = phase === 'focus' ? 'break' : 'focus';
      setPhase(next); setEndAt(null); setLeft((next === 'focus' ? len : brk) * 60);
    }, 500);
    return () => clearInterval(tick);
  }, [endAt, phase, db, len, brk, label, load]);

  async function start() {
    const mins = phase === 'focus' ? len : brk, end = Date.now() + left * 1000;
    if (left === 0) setLeft(mins * 60);
    setEndAt(end);
    notif.current = await scheduleReminder(phase === 'focus' ? 'Focus session done' : 'Break is over', phase === 'focus' ? 'Time for a short break.' : 'Ready for the next session?', end);
    await setSetting(db, 'focus.run', JSON.stringify({ endAt: end, phase, len, brk, label, notif: notif.current }));
  }
  async function stop() { await cancelReminder(notif.current); await setSetting(db, 'focus.run', ''); setEndAt(null); }
  async function reset() { await stop(); setPhase('focus'); setLeft(len * 60); }

  const total = (phase === 'focus' ? len : brk) * 60, frac = 1 - left / total;
  const R = 110, C = 2 * Math.PI * R;
  const todayM = stats.find((s) => s.day === today())?.m ?? 0;
  const days = Array.from({ length: 14 }, (_, i) => addDays(today(), i - 13));
  const max = Math.max(25, ...stats.map((s) => s.m));

  return (
    <Screen tabs={false}>
      <Back />
      <T v="hero">Focus</T>
      <Glass style={{ padding: 20, alignItems: 'center', gap: 16 }}>
        <T v="label" soft>{phase === 'focus' ? 'FOCUS' : 'BREAK'}</T>
        <View style={{ width: 260, height: 260, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={260} height={260} style={{ position: 'absolute' }}>
            <Circle cx={130} cy={130} r={R} stroke={p.line} strokeWidth={10} fill="none" />
            <Circle cx={130} cy={130} r={R} stroke={phase === 'focus' ? p.accent : '#4F7A63'} strokeWidth={10} fill="none" strokeLinecap="round"
              strokeDasharray={`${C}`} strokeDashoffset={C * (1 - frac)} transform="rotate(-90 130 130)" />
          </Svg>
          <T v="hero" style={{ fontSize: 56 }}>{String(Math.floor(left / 60)).padStart(2, '0')}:{String(left % 60).padStart(2, '0')}</T>
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Glass onPress={endAt ? stop : start} style={{ paddingVertical: 14, paddingHorizontal: 32, backgroundColor: p.accent, borderColor: p.accent }}><T v="semibold" color={p.onAccent}>{endAt ? 'Pause' : 'Start'}</T></Glass>
          <Glass onPress={reset} style={{ paddingVertical: 14, paddingHorizontal: 24 }}><T v="semibold">Reset</T></Glass>
        </View>
      </Glass>
      {!endAt && (
        <Glass style={{ padding: 16, gap: 10 }}>
          <Input value={label} onChangeText={setLabel} placeholder="What are you working on?" />
          <T v="semibold">Focus length</T>
          <View style={{ flexDirection: 'row', gap: 8 }}>{[15, 25, 45, 50, 90].map((m) => <Chip key={m} label={`${m}`} on={len === m} onPress={() => { setLen(m); if (phase === 'focus') setLeft(m * 60); }} />)}</View>
          <T v="semibold">Break</T>
          <View style={{ flexDirection: 'row', gap: 8 }}>{[5, 10, 15].map((m) => <Chip key={m} label={`${m}`} on={brk === m} onPress={() => { setBrk(m); if (phase === 'break') setLeft(m * 60); }} />)}</View>
        </Glass>
      )}
      <Glass style={{ padding: 16, gap: 10 }}>
        <T v="semibold">Today {todayM} min · last 14 days {stats.reduce((a, s) => a + s.m, 0)} min</T>
        <View style={{ height: 80, flexDirection: 'row', alignItems: 'flex-end', gap: 4 }}>
          {days.map((d) => { const m = stats.find((s) => s.day === d)?.m ?? 0; return <View key={d} accessibilityLabel={`${dayLabel(d)} ${m} minutes`} style={{ flex: 1, height: `${Math.max(3, (m / max) * 100)}%`, borderRadius: 3, backgroundColor: m ? p.accent : p.line }} />; })}
        </View>
      </Glass>
    </Screen>
  );
}
