export type HoodiePattern = 'solid' | 'aurora' | 'grid' | 'speckle' | 'acid';
export type HoodiePrintStyle = 'all-over' | 'brush-art' | 'vintage-poster' | 'minimal-emblem' | 'raw';

export type HoodieFontId =
  | 'street-bold'
  | 'graffiti-tag'
  | 'gothic-blackletter'
  | 'brush-script'
  | 'pacific-cursive'
  | 'cyber-orbit'
  | 'pixel-arcade'
  | 'varsity-block'
  | 'luxury-serif'
  | 'editorial-italic'
  | 'condensed-poster'
  | 'hand-marker'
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

export const GOOGLE_FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=Anton&family=Bebas+Neue&family=Caveat:wght@700&family=Cinzel:wght@700&family=Orbitron:wght@700;900&family=Pacifico&family=Permanent+Marker&family=Playfair+Display:ital,wght@0,700;1,700&family=Press+Start+2P&family=Rubik+Glitch&family=Sedgwick+Ave+Display&family=UnifrakturMaguntia&display=swap';

export function ensureStudioFontsLoaded() {
  if (process.env.EXPO_OS !== 'web' || typeof document === 'undefined') return;
  if (document.getElementById('wavie-studio-google-fonts')) return;
  const link = document.createElement('link');
  link.id = 'wavie-studio-google-fonts';
  link.rel = 'stylesheet';
  link.href = GOOGLE_FONTS_HREF;
  document.head.appendChild(link);
}

export const HOODIE_FONTS: HoodieFontDef[] = [
  {
    id: 'street-bold',
    label: 'Street Impact',
    sample: 'STREET',
    fontFamily: '"Anton", Impact, sans-serif',
    fontWeight: '900',
    fontStyle: 'normal',
    letterSpacing: 2,
    uppercase: true,
  },
  {
    id: 'graffiti-tag',
    label: 'Graffiti Tag',
    sample: 'Graffiti',
    fontFamily: '"Sedgwick Ave Display", cursive',
    fontWeight: '400',
    fontStyle: 'normal',
    letterSpacing: 1,
  },
  {
    id: 'gothic-blackletter',
    label: 'Gothic Blackletter',
    sample: 'Shadow',
    fontFamily: '"UnifrakturMaguntia", Georgia, serif',
    fontWeight: '400',
    fontStyle: 'normal',
    letterSpacing: 1.2,
  },
  {
    id: 'brush-script',
    label: 'Brush Marker',
    sample: 'Wild Wave',
    fontFamily: '"Permanent Marker", cursive',
    fontWeight: '400',
    fontStyle: 'normal',
    letterSpacing: 1,
  },
  {
    id: 'pacific-cursive',
    label: 'Retro Script',
    sample: 'Sea see you',
    fontFamily: '"Pacifico", Georgia, cursive',
    fontWeight: '400',
    fontStyle: 'normal',
    letterSpacing: 0.5,
  },
  {
    id: 'hand-marker',
    label: 'Handwritten',
    sample: 'Dreamer',
    fontFamily: '"Caveat", cursive',
    fontWeight: '700',
    fontStyle: 'normal',
    letterSpacing: 0.8,
  },
  {
    id: 'condensed-poster',
    label: 'Poster Tall',
    sample: 'ARCHIVE 26',
    fontFamily: '"Bebas Neue", Impact, sans-serif',
    fontWeight: '700',
    fontStyle: 'normal',
    letterSpacing: 2.5,
    uppercase: true,
  },
  {
    id: 'cyber-orbit',
    label: 'Cyber Futura',
    sample: 'CYBER 99',
    fontFamily: '"Orbitron", system-ui, sans-serif',
    fontWeight: '900',
    fontStyle: 'normal',
    letterSpacing: 2,
    uppercase: true,
  },
  {
    id: 'pixel-arcade',
    label: '8-Bit Pixel',
    sample: 'ARCADE',
    fontFamily: '"Press Start 2P", monospace',
    fontWeight: '400',
    fontStyle: 'normal',
    letterSpacing: 1,
    uppercase: true,
  },
  {
    id: 'varsity-block',
    label: 'Glitch Punk',
    sample: 'GLITCH',
    fontFamily: '"Rubik Glitch", Impact, sans-serif',
    fontWeight: '400',
    fontStyle: 'normal',
    letterSpacing: 1.5,
    uppercase: true,
  },
  {
    id: 'luxury-serif',
    label: 'Royal Cinzel',
    sample: 'ATELIER',
    fontFamily: '"Cinzel", Georgia, serif',
    fontWeight: '700',
    fontStyle: 'normal',
    letterSpacing: 3,
    uppercase: true,
  },
  {
    id: 'editorial-italic',
    label: 'Vogue Italic',
    sample: 'Noir Studio',
    fontFamily: '"Playfair Display", Georgia, serif',
    fontWeight: '700',
    fontStyle: 'italic',
    letterSpacing: 0.8,
  },
  {
    id: 'cyber-mono',
    label: 'Terminal Mono',
    sample: '01//CODE',
    fontFamily: '"Courier New", monospace',
    fontWeight: '700',
    fontStyle: 'normal',
    letterSpacing: 1.8,
  },
  {
    id: 'luxury-wide',
    label: 'Wide Minimal',
    sample: 'W A V I E',
    fontFamily: '"Cinzel", Palatino, serif',
    fontWeight: '700',
    fontStyle: 'normal',
    letterSpacing: 5,
    uppercase: true,
  },
  {
    id: 'hollow-outline',
    label: 'Hollow Outline',
    sample: 'OUTLINE',
    fontFamily: '"Anton", Impact, sans-serif',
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
    fontFamily: '"Orbitron", system-ui, sans-serif',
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

export type StudioLayer =
  | {
      id: string;
      kind: 'image';
      name: string;
      visible: boolean;
      data: HoodieImageLayer;
    }
  | {
      id: string;
      kind: 'draw';
      name: string;
      visible: boolean;
      strokes: DrawStroke[];
    }
  | {
      id: string;
      kind: 'text';
      name: string;
      visible: boolean;
      data: HoodieObjectLayer;
    };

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
