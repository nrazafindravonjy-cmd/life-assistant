import { FlexWidget, TextWidget } from 'react-native-android-widget';
import type { WidgetData } from './data';

const INK = '#141414', SOFT = '#55575E', ACCENT = '#2F5D7C', RED = '#B4432E';
const shortAr = (n: number) => (n >= 1_000_000 ? `${+(n / 1_000_000).toFixed(1)}M Ar` : n >= 1000 ? `${Math.round(n / 1000)}k Ar` : `${n} Ar`);

/** Home screen "Today" widget: date, next events, due tasks, habits and spending. */
export function TodayWidget({ d }: { d: WidgetData | null }) {
  if (!d) {
    return (
      <FlexWidget clickAction="OPEN_APP" style={{ height: 'match_parent', width: 'match_parent', backgroundColor: '#EEF2F5F0', borderRadius: 24, padding: 16, justifyContent: 'center' }}>
        <TextWidget text="Open The Life Assistant once to set it up." style={{ fontSize: 14, color: INK }} />
      </FlexWidget>
    );
  }
  return (
    <FlexWidget clickAction="OPEN_URI" clickActionData={{ uri: 'lifeassistant://' }}
      style={{ height: 'match_parent', width: 'match_parent', borderRadius: 24, padding: 16, flexDirection: 'column', flexGap: 6,
        backgroundGradient: { from: '#F4F7FAF2', to: '#DCE6EEF2', orientation: 'TOP_BOTTOM' } }}>
      <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', width: 'match_parent' }}>
        <TextWidget text={d.date} style={{ fontSize: 15, fontWeight: '800', color: INK }} />
        <TextWidget text={`${d.habitsDone}/${d.habitsTotal} habits · ${shortAr(d.spent)}`} style={{ fontSize: 12, color: SOFT }} />
      </FlexWidget>
      {d.events.map((e, i) => (
        <TextWidget key={`e${i}`} text={`${e.time}  ${e.title}`} maxLines={1} truncate="END" style={{ fontSize: 13, fontWeight: '700', color: ACCENT }} />
      ))}
      {d.tasks.length === 0 ? <TextWidget text="Nothing due. Enjoy your day." style={{ fontSize: 13, color: SOFT }} /> : null}
      {d.tasks.slice(0, 4).map((t, i) => (
        <TextWidget key={`t${i}`} text={`○  ${t.title}`} maxLines={1} truncate="END" clickAction="OPEN_URI" clickActionData={{ uri: 'lifeassistant://tasks' }}
          style={{ fontSize: 13, color: t.overdue ? RED : INK }} />
      ))}
      {d.open > 4 ? <TextWidget text={`+ ${d.open - 4} more`} style={{ fontSize: 12, color: SOFT }} /> : null}
    </FlexWidget>
  );
}

const btn = (label: string, uri: string) => (
  <FlexWidget key={label} clickAction="OPEN_URI" clickActionData={{ uri }}
    style={{ flex: 1, height: 'match_parent', borderRadius: 18, backgroundColor: ACCENT, justifyContent: 'center', alignItems: 'center' }}>
    <TextWidget text={label} style={{ fontSize: 13, fontWeight: '700', color: '#FFFFFF' }} />
  </FlexWidget>
);

/** Home screen quick-add bar. */
export function QuickWidget() {
  return (
    <FlexWidget style={{ height: 'match_parent', width: 'match_parent', borderRadius: 24, padding: 8, flexDirection: 'row', flexGap: 8, backgroundColor: '#EEF2F5F0' }}>
      {btn('+ Task', 'lifeassistant://tasks')}
      {btn('− Spent', 'lifeassistant://txn/new?kind=expense')}
      {btn('Journal', 'lifeassistant://journal')}
      {btn('Ask', 'lifeassistant://assistant')}
    </FlexWidget>
  );
}
