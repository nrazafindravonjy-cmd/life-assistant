import { ReactNode } from 'react';
import { Pressable, StyleProp, View, ViewStyle } from 'react-native';
import { useTheme } from '../lib/theme';

type Props = { children?: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; radius?: number };

/** Frosted card: translucent white over the ocean background, hairline border, soft shadow. */
export function Glass({ children, style, onPress, radius = 24 }: Props) {
  const { p, dark } = useTheme();
  const base: ViewStyle = {
    backgroundColor: p.glass, borderColor: p.glassBorder, borderWidth: 1, borderRadius: radius,
    shadowColor: '#28283C', shadowOpacity: dark ? 0 : 0.06, shadowRadius: 20, shadowOffset: { width: 0, height: 8 },
    elevation: dark ? 0 : 1,
  };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [base, style, { opacity: pressed ? 0.8 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
      {children}
    </Pressable>
  );
}
