import { ReactNode, useState } from 'react';
import { Pressable, StyleProp, View, ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

const R = 5; // perforation radius
const GAP = 7; // solid paper between two perforations

/** Closed path of a rectangle whose edges are bitten by semicircles (a postage stamp). */
function stampPath(w: number, h: number) {
  const step = 2 * R + GAP;
  const edge = (len: number) => {
    const n = Math.max(1, Math.floor((len - GAP) / step));
    const pad = (len - n * step + GAP) / 2;
    return Array.from({ length: n }, (_, i) => pad + i * step + R);
  };
  const arc = (x: number, y: number) => `A ${R} ${R} 0 0 0 ${x} ${y}`;
  let d = 'M 0 0';
  for (const c of edge(w)) d += ` L ${c - R} 0 ${arc(c + R, 0)}`;
  d += ` L ${w} 0`;
  for (const c of edge(h)) d += ` L ${w} ${c - R} ${arc(w, c + R)}`;
  d += ` L ${w} ${h}`;
  for (const c of edge(w)) d += ` L ${w - c + R} ${h} ${arc(w - c - R, h)}`;
  d += ` L 0 ${h}`;
  for (const c of edge(h)) d += ` L 0 ${h - c + R} ${arc(0, h - c - R)}`;
  return d + ' Z';
}

type Props = {
  color?: string;
  gradient?: [string, string, string];
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  padding?: number;
  onPress?: () => void;
};

export function Stamp({ color, gradient, children, style, padding = 18, onPress }: Props) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const id = gradient ? `g${gradient.join('').replace(/#/g, '')}` : '';
  const body = (
    <View style={style} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {size.w > 0 && (
        <Svg width={size.w} height={size.h} style={{ position: 'absolute' }}>
          {gradient && (
            <Defs>
              <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor={gradient[0]} />
                <Stop offset="0.55" stopColor={gradient[1]} />
                <Stop offset="1" stopColor={gradient[2]} />
              </LinearGradient>
            </Defs>
          )}
          <Path d={stampPath(size.w, size.h)} fill={gradient ? `url(#${id})` : color} />
        </Svg>
      )}
      <View style={{ padding: padding + R, flex: 1 }}>{children}</View>
    </View>
  );
  return onPress ? (
    <Pressable onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
      {body}
    </Pressable>
  ) : body;
}
