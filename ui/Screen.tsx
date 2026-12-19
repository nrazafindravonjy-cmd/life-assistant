import { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../lib/theme';
import { ScreenWaves } from './Waves';

/** Page shell: ocean background, safe areas, room for the floating tab bar. */
export function Screen({ children, tabs = true, overlay }: { children: ReactNode; tabs?: boolean; overlay?: ReactNode }) {
  const { p } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: p.bg }}>
      <ScreenWaves />
      <ScrollView showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: insets.top + 16, paddingBottom: insets.bottom + (tabs ? 120 : 40) + (overlay ? 70 : 0), gap: 16 }}>
        {children}
      </ScrollView>
      {overlay}
    </View>
  );
}
