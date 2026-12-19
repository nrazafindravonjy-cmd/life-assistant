import { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../lib/theme';
import { ScreenWaves } from './Waves';

/** Page shell: ocean background, safe areas, room for the floating tab bar. */
export function Screen({ children, tabs = true, overlay, fill }: { children: ReactNode; tabs?: boolean; overlay?: ReactNode; fill?: boolean }) {
  const { p } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: p.bg }}>
      <ScreenWaves />
      <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: insets.top + 16, paddingBottom: insets.bottom + (tabs ? 104 : 40) + (overlay ? 70 : 0), gap: 16,
          // fill: the page spreads its blocks over the whole screen with equal gaps, so nothing piles at the top.
          ...(fill ? { flexGrow: 1, justifyContent: 'space-between' as const } : null) }}>
        {children}
      </ScrollView>
      {overlay}
    </View>
  );
}
