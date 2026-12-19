import * as Haptics from 'expo-haptics';
import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '../../lib/theme';
import { T } from '../../ui/Text';

const labels: Record<string, string> = { index: 'Today', tasks: 'Tasks', notes: 'Notes', money: 'Money', more: 'More' };
const icons: Record<string, string> = {
  index: 'M12 4v2M12 18v2M4 12h2M18 12h2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M6.3 17.7l1.4-1.4M16.3 7.7l1.4-1.4M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  tasks: 'M4 6.5l2 2 3.5-3.5M4 15.5l2 2 3.5-3.5M13 7h7M13 16h7',
  notes: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5',
  money: 'M3 7h17v12H3zM3 7l13-3v3M15 13h2',
  more: 'M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z',
};

function TabBar({ state, navigateToTab, insets }: BottomTabBarProps) {
  const { p } = useTheme();
  return (
    <View style={{
      position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 12, height: 68, borderRadius: 34,
      flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center',
      backgroundColor: p.glass, borderWidth: 1, borderColor: p.glassBorder,
      shadowColor: '#28283C', shadowOpacity: 0.08, shadowRadius: 20, shadowOffset: { width: 0, height: 8 }, elevation: 3,
    }}>
      {state.routes.map((r, i) => {
        const on = i === state.index;
        return (
          <Pressable key={r.key} accessibilityRole="tab" accessibilityState={{ selected: on }}
            onPress={() => { if (!on) { Haptics.selectionAsync(); navigateToTab(r.key); } }}
            style={{ minWidth: 56, height: 60, alignItems: 'center', justifyContent: 'center', gap: 3 }}>
            <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={on ? p.accent : p.inkSoft} strokeWidth={on ? 2.1 : 1.8} strokeLinecap="round" strokeLinejoin="round">
              <Path d={icons[r.name] ?? ''} />
            </Svg>
            <T v="label" style={{ fontSize: 11 }} color={on ? p.ink : p.inkSoft}>{labels[r.name] ?? r.name}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="tasks" />
      <Tabs.Screen name="notes" />
      <Tabs.Screen name="money" />
      <Tabs.Screen name="more" />
    </Tabs>
  );
}
