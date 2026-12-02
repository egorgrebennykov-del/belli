export type HoodiePattern = 'solid' | 'aurora' | 'grid' | 'speckle' | 'acid';
export type HoodiePrintStyle = 'all-over' | 'brush-art' | 'vintage-poster' | 'minimal-emblem' | 'raw';

export interface HoodieObjectLayer {
  id: string;
  kind: 'text' | 'symbol';
  content: string;
  x: number; // 0..100 (% of hoodie canvas width)
  y: number; // 0..100 (% of hoodie canvas height)
  size: number; // px font size (10..64)
  rotation: number; // degrees (-180..180)
  color: string;
  fontStyle?: 'bold' | 'script' | 'editorial';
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
