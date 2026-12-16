import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Line, Polygon, Text as SvgText } from 'react-native-svg';
import { dayLabel } from '../lib/dates';
import { bandOf, listReviews, openReview, Result, results, Review, reviewKinds, saveResult, tests, wheelAreas } from '../lib/self';
import { fonts, useTheme } from '../lib/theme';
import { Chip } from '../ui/Chip';
import { Glass } from '../ui/Glass';
import { Screen } from '../ui/Screen';
import { T } from '../ui/Text';

export default function Self() {
  const db = useSQLiteContext();
  const { p } = useTheme();
  const [tab, setTab] = useState<'tests' | 'wheel' | 'reviews'>('tests');
  const [res, setRes] = useState<Result[]>([]);
  const [revs, setRevs] = useState<Review[]>([]);
  const [wheel, setWheel] = useState<Record<string, number> | null>(null);

  const load = useCallback(async () => {
    const [r, v] = await Promise.all([results(db), listReviews(db)]);
    setRes(r); setRevs(v);
    setWheel((w) => w ?? r.find((x) => x.test === 'wheel')?.scores ?? Object.fromEntries(wheelAreas.map((a) => [a, 5])));
  }, [db]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const testsTab = (
    <>
      <T soft>Validated, free questionnaires. Retake them every few weeks or months to see how you change.</T>
      {tests.map((t) => {
        const mine = res.filter((r) => r.test === t.id), last = mine[0];
        const v = last?.scores[t.main];
        return (
          <Glass key={t.id} onPress={() => router.push({ pathname: '/test/[id]', params: { id: t.id } })} style={{ padding: 16, gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T v="h2">{t.name}</T><T v="label" soft>{t.minutes} min</T>
            </View>
            <T v="label" soft>{t.short}{t.screening ? ' · screening, not a diagnosis' : ''}</T>
            {last ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <T v="semibold" color={p.accent}>{t.id === 'bigfive' ? 'Profile saved' : `${+v.toFixed(1)}${bandOf(t, v) ? ` · ${bandOf(t, v)}` : ''}`}</T>
                <T v="label" soft>{dayLabel(last.day)}{mine.length > 1 ? ` · ${mine.length} times` : ''}</T>
              </View>
            ) : <T v="label" color={p.accent}>Take it</T>}
          </Glass>
        );
      })}
    </>
  );

  const renderWheel = () => {
    if (!wheel) return null;
    const S = 300, c = S / 2, R = 110, n = wheelAreas.length;
    const pt = (i: number, r: number) => { const a = (Math.PI * 2 * i) / n - Math.PI / 2; return [c + r * Math.cos(a), c + r * Math.sin(a)]; };
    const poly = wheelAreas.map((a, i) => pt(i, (wheel[a] / 10) * R).join(',')).join(' ');
    const hist = res.filter((r) => r.test === 'wheel');
    const avg = wheelAreas.reduce((s, a) => s + wheel[a], 0) / n;
    const low = [...wheelAreas].sort((a, b) => wheel[a] - wheel[b]).slice(0, 2);
    return (
      <>
        <T soft>Rate how satisfied you are with each area of life, from 1 to 10. The lowest areas are where change will help most.</T>
        <Glass style={{ padding: 12, alignItems: 'center' }}>
          <Svg width={S} height={S}>
            {[2, 4, 6, 8, 10].map((k) => <Circle key={k} cx={c} cy={c} r={(k / 10) * R} stroke={p.line} fill="none" />)}
            {wheelAreas.map((a, i) => { const [x, y] = pt(i, R); const [lx, ly] = pt(i, R + 22); return [
              <Line key={a} x1={c} y1={c} x2={x} y2={y} stroke={p.line} />,
              <SvgText key={a + 't'} x={lx} y={ly + 4} fontSize={11} fontFamily={fonts.semibold} fill={p.ink} textAnchor="middle">{a}</SvgText>,
            ]; })}
            <Polygon points={poly} fill={p.accent} fillOpacity={0.3} stroke={p.accent} strokeWidth={2} />
          </Svg>
          <T v="label" soft>Average {avg.toFixed(1)} · focus on {low.join(' and ')}</T>
        </Glass>
        <Glass style={{ padding: 16, gap: 10 }}>
          {wheelAreas.map((a) => (
            <View key={a} style={{ gap: 6 }}>
              <T v="medium">{a} · {wheel[a]}</T>
              <View style={{ flexDirection: 'row', gap: 4 }}>
                {Array.from({ length: 10 }, (_, i) => i + 1).map((k) => (
                  <Pressable key={k} onPress={() => setWheel({ ...wheel, [a]: k })} accessibilityLabel={`${a} ${k}`}
                    style={{ flex: 1, height: 28, borderRadius: 8, backgroundColor: k <= wheel[a] ? p.accent : p.line }} />
                ))}
              </View>
            </View>
          ))}
          <Chip label="Save this wheel" on onPress={async () => { await saveResult(db, 'wheel', wheel, null); load(); }} />
        </Glass>
        {hist.length > 0 && (
          <Glass style={{ padding: 16, gap: 6 }}>
            <T v="semibold">History</T>
            {hist.map((h) => <T key={h.id} v="label" soft>{dayLabel(h.day)} · average {(wheelAreas.reduce((s, a) => s + (h.scores[a] ?? 0), 0) / n).toFixed(1)}</T>)}
          </Glass>
        )}
      </>
    );
  };

  const reviewsTab = (
    <>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {Object.entries(reviewKinds).map(([k, r]) => (
          <Glass key={k} onPress={async () => router.push({ pathname: '/review/[id]', params: { id: await openReview(db, k) } })} style={{ flex: 1, padding: 14, gap: 2 }}>
            <T v="semibold">{r.name.split(' ')[0]}</T><T v="label" soft>{r.questions.length} questions</T>
          </Glass>
        ))}
      </View>
      {revs.map((r) => {
        const filled = Object.values(JSON.parse(r.answers) as Record<string, string>).filter((x) => x.trim()).length;
        return (
          <Glass key={r.id} onPress={() => router.push({ pathname: '/review/[id]', params: { id: r.id } })} style={{ padding: 16, gap: 4 }}>
            <T v="semibold">{reviewKinds[r.kind]?.name} · {r.kind === 'week' ? `week of ${dayLabel(r.period)}` : r.period}</T>
            <T v="label" soft>{filled}/{reviewKinds[r.kind]?.questions.length} answered{r.rating ? ` · rated ${r.rating}/10` : ''}</T>
          </Glass>
        );
      })}
      {revs.length === 0 && <T soft>A short weekly review keeps your goals, habits and money on track.</T>}
    </>
  );

  return (
    <Screen tabs={false}>
      <Pressable onPress={() => router.back()} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold">← Back</T></Pressable>
      <T v="hero">Self</T>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {(['tests', 'wheel', 'reviews'] as const).map((t) => <Chip key={t} label={t === 'wheel' ? 'Wheel of life' : t[0].toUpperCase() + t.slice(1)} on={tab === t} onPress={() => setTab(t)} />)}
      </View>
      {tab === 'tests' && testsTab}
      {tab === 'wheel' && renderWheel()}
      {tab === 'reviews' && reviewsTab}
    </Screen>
  );
}
