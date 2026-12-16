import * as Haptics from 'expo-haptics';
import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, View } from 'react-native';
import { useTheme } from '../../lib/theme';
import { T } from '../../ui/Text';

const labels: Record<string, string> = { index: 'Today', tasks: 'Tasks', notes: 'Notes', money: 'Money', more: 'More' };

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
            style={{ minWidth: 56, height: 56, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: on ? p.accent : 'transparent' }} />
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
