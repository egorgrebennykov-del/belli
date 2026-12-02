export type HoodiePattern = 'solid' | 'aurora' | 'grid' | 'speckle' | 'acid';
export type HoodiePrintStyle = 'all-over' | 'brush-art' | 'vintage-poster' | 'minimal-emblem' | 'raw';

export type HoodieFontId =
  | 'street-bold'
  | 'modern-sans'
  | 'script-italic'
  | 'classic-serif'
  | 'cyber-mono'
  | 'luxury-wide'
  | 'hollow-outline'
  | 'neon-glow';

export interface HoodieFontDef {
  id: HoodieFontId;
  label: string;
  sample: string;
  fontFamily: string;
  fontWeight: '400' | '600' | '700' | '800' | '900';
  fontStyle: 'normal' | 'italic';
  letterSpacing: number;
  uppercase?: boolean;
  outline?: boolean;
  neon?: boolean;
}

export const HOODIE_FONTS: HoodieFontDef[] = [
  {
    id: 'street-bold',
    label: 'Street Bold',
    sample: 'STREET',
    fontFamily: 'Impact, "Arial Black", sans-serif',
    fontWeight: '900',
    fontStyle: 'normal',
    letterSpacing: 2,
    uppercase: true,
  },
  {
    id: 'modern-sans',
    label: 'Modern Sans',
    sample: 'Minimal',
    fontFamily: 'system-ui, -apple-system, sans-serif',
    fontWeight: '700',
    fontStyle: 'normal',
    letterSpacing: 0.5,
  },
  {
    id: 'script-italic',
    label: 'Script Italic',
    sample: 'Sea see you',
    fontFamily: 'Georgia, "Times New Roman", serif',
    fontWeight: '700',
    fontStyle: 'italic',
    letterSpacing: 0.6,
  },
  {
    id: 'classic-serif',
    label: 'Classic Serif',
    sample: 'ATELIER',
    fontFamily: '"Times New Roman", Georgia, serif',
    fontWeight: '700',
    fontStyle: 'normal',
    letterSpacing: 1.4,
  },
  {
    id: 'cyber-mono',
    label: 'Cyber Mono',
    sample: '01//CODE',
    fontFamily: '"Courier New", monospace',
    fontWeight: '700',
    fontStyle: 'normal',
    letterSpacing: 1.8,
  },
  {
    id: 'luxury-wide',
    label: 'Luxury Wide',
    sample: 'W A V I E',
    fontFamily: 'Palatino, Georgia, serif',
    fontWeight: '600',
    fontStyle: 'normal',
    letterSpacing: 5,
    uppercase: true,
  },
  {
    id: 'hollow-outline',
    label: 'Hollow Outline',
    sample: 'OUTLINE',
    fontFamily: 'Impact, "Arial Black", sans-serif',
    fontWeight: '900',
    fontStyle: 'normal',
    letterSpacing: 2.5,
    uppercase: true,
    outline: true,
  },
  {
    id: 'neon-glow',
    label: 'Neon Glow',
    sample: 'NEON',
    fontFamily: 'system-ui, sans-serif',
    fontWeight: '900',
    fontStyle: 'italic',
    letterSpacing: 2,
    uppercase: true,
    neon: true,
  },
];

export function getFontDef(fontId?: HoodieFontId): HoodieFontDef {
  return HOODIE_FONTS.find((f) => f.id === fontId) ?? HOODIE_FONTS[0];
}

export interface HoodieObjectLayer {
  id: string;
  kind: 'text' | 'symbol';
  content: string;
  x: number; // 0..100 (% of hoodie canvas width)
  y: number; // 0..100 (% of hoodie canvas height)
  size: number; // px font size (10..72)
  rotation: number; // degrees (-180..180)
  color: string;
  fontId?: HoodieFontId;
  fontStyle?: 'bold' | 'script' | 'editorial';
}

export interface HoodieImageLayer {
  id: string;
  uri: string;
  base64?: string;
  label?: string;
  x: number; // 0..100
  y: number; // 0..100
  scale: number; // 0.15..2.4
  rotation: number; // -180..180
  opacity: number; // 0.1..1
  maskStyle: HoodiePrintStyle;
}

export type BrushStyle = 'marker' | 'airbrush' | 'neon';

export interface DrawStroke {
  id: string;
  color: string;
  width: number; // stroke width in 0..100 SVG viewBox units (0.5..10)
  opacity: number; // 0.15..1
  style: BrushStyle;
  points: Array<{ x: number; y: number }>; // normalized 0..100 coordinates
}

export const BRUSH_ART_MASK_SVG = `url("data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" preserveAspectRatio="none">
    <path fill="black" d="M22,26 C36,12 58,19 78,12 C102,4 128,15 152,11 C172,8 186,22 184,40 C193,58 182,76 190,96 C196,114 184,132 188,150 C192,168 176,184 156,183 C136,192 114,182 94,188 C70,194 48,183 28,185 C12,186 7,168 14,150 C4,130 16,112 9,92 C3,72 17,56 12,38 C10,28 16,30 22,26 Z"/>
  </svg>`
)}")`;

export const VINTAGE_POSTER_MASK_SVG = `url("data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 260" preserveAspectRatio="none">
    <path fill="black" d="M12,10 L26,6 L38,14 L54,5 L70,12 L88,4 L108,11 L126,5 L146,12 L164,6 L184,11 L192,28 L186,46 L194,68 L187,90 L195,114 L186,138 L193,162 L185,186 L194,210 L186,234 L190,250 L172,254 L154,246 L136,255 L116,248 L96,256 L76,247 L56,254 L36,246 L16,252 L8,234 L15,212 L6,188 L14,164 L7,140 L15,116 L6,92 L14,68 L8,44 L14,24 Z"/>
  </svg>`
)}")`;
