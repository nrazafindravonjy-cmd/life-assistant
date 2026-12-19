import { G, Path } from 'react-native-svg';

/** One simple line icon per module, drawn on its gradient tile (recognition over recall). */
const glyphs: Record<string, string> = {
  tasks: 'M4.5 12.5l4.5 4.5L19.5 6.5',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  notes: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5',
  habits: 'M4 18l5-5 4 4 7-8M15 9h5v5',
  journal: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11',
  finance: 'M3 7h17v12H3zM3 7l13-3v3M15 13h2',
  health: 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z',
  self: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 21a7.5 7.5 0 0 1 15 0',
  lists: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  ai: 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z',
};

/** Centred white glyph for a square tile of the given size. */
export function ModuleGlyph({ id, size }: { id: string; size: number }) {
  const s = (size * 0.46) / 24, o = (size - 24 * s) / 2;
  return (
    <G transform={`translate(${o} ${o}) scale(${s})`}>
      <Path d={glyphs[id] ?? ''} fill="none" stroke="#fff" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </G>
  );
}
