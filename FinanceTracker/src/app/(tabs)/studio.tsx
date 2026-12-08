import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  GestureResponderEvent,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import Slider from '@react-native-community/slider';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BelliButton, BelliInput } from '@/components/belli-ui';
import { useAuth } from '@/context/auth-context';
import { useBag } from '@/context/bag-context';
import { saveHoodieToProjectStorage } from '@/services/hoodie-storage';
import { radius, spacing, typography, useBelliColors } from '@/theme';
import {
  BRUSH_ART_MASK_SVG,
  BrushStyle,
  DrawStroke,
  ensureStudioFontsLoaded,
  getFontDef,
  HOODIE_FONTS,
  HoodieFontId,
  HoodieImageLayer,
  HoodieObjectLayer,
  HoodiePattern,
  HoodiePrintStyle,
  StudioLayer,
  VINTAGE_POSTER_MASK_SVG,
} from '@/utils/ai-designer';
import { renderHoodieToPngBase64 } from '@/utils/render-hoodie-canvas';
import { validateStudioPublishForm } from '@/utils/validation';

type StudioTab = 'fabric' | 'layers' | 'draw' | 'text' | 'photos' | 'publish';
type CanvasMode = 'select' | 'draw';

const GRADIENT_PRESETS = [
  { label: 'Wavie Dusk', c1: '#1B1438', c2: '#8B72FF', angle: 135 },
  { label: 'Cyber Neon', c1: '#0F172A', c2: '#EC4899', angle: 135 },
  { label: 'Lava Ember', c1: '#2A0B12', c2: '#EA580C', angle: 180 },
  { label: 'Ocean Ice', c1: '#0C2D48', c2: '#38BDF8', angle: 90 },
  { label: 'Cream Sand', c1: '#F5F0E1', c2: '#E3D7BF', angle: 135 },
];

const SPECTRUM_PALETTE = [
  '#141418',
  '#F5F0E1',
  '#ECEEF1',
  '#231F36',
  '#4A2E8C',
  '#8B72FF',
  '#C42847',
  '#EA580C',
  '#F7B93E',
  '#10B981',
  '#0EA5E9',
  '#EC4899',
];

const BRUSH_COLORS = [
  '#FAF7F2',
  '#141418',
  '#8B72FF',
  '#F7B93E',
  '#FF4D6D',
  '#38BDF8',
  '#10B981',
  '#EC4899',
  '#EA580C',
];

const SYMBOLS = ['✦', '✧', '✴', '❖', '◈', '✕', '///', '☉', '★', '♥', '∞'] as const;

const FABRIC_PATTERNS: Array<{ id: HoodiePattern; label: string }> = [
  { id: 'solid', label: 'Solid' },
  { id: 'aurora', label: 'Aurora' },
  { id: 'grid', label: 'Grid' },
  { id: 'speckle', label: 'Starlight' },
  { id: 'acid', label: 'Acid Wash' },
];

const MASK_MODES: Array<{ id: HoodiePrintStyle; label: string }> = [
  { id: 'raw', label: 'Original' },
  { id: 'all-over', label: 'All-Over' },
  { id: 'brush-art', label: 'Brush Art' },
  { id: 'vintage-poster', label: 'Poster' },
  { id: 'minimal-emblem', label: 'Soft Circle' },
];

const STARTER_PHOTOS = [
  {
    label: 'Ocean Wave',
    url: 'https://images.unsplash.com/photo-1505118380757-91f5f5632de0?auto=format&fit=crop&w=800&q=80',
  },
  {
    label: 'Cosmic Purple',
    url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=800&q=80',
  },
  {
    label: 'Neon Abstract',
    url: 'https://images.unsplash.com/photo-1557672172-298e090bd0f1?auto=format&fit=crop&w=800&q=80',
  },
  {
    label: 'Sunset Palm',
    url: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=800&q=80',
  },
];

const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'] as const;
const GRADIENT_ANGLES = [0, 45, 90, 135, 180] as const;
const DESCRIPTION_MAX = 500;

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').trim();
  if (!/^[0-9A-Fa-f]{6}$/.test(clean)) return { r: 20, g: 20, b: 24 };
  const n = Number.parseInt(clean, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function pointsToSvgPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const p = points[0];
    return `M ${p.x.toFixed(2)} ${p.y.toFixed(2)} L ${(p.x + 0.05).toFixed(2)} ${(p.y + 0.05).toFixed(2)}`;
  }
  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 1; i < points.length; i++) {
    d += ` L ${points[i].x.toFixed(2)} ${points[i].y.toFixed(2)}`;
  }
  return d;
}

const INITIAL_DRAW_LAYER: StudioLayer = {
  id: 'draw-layer-1',
  kind: 'draw',
  name: 'Brush Layer 1',
  visible: true,
  strokes: [],
};

export default function CustomHoodieStudioScreen() {
  const colors = useBelliColors();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { width: screenWidth } = useWindowDimensions();
  const isWide = screenWidth >= 900;
  const canvasSize = isWide ? 410 : Math.min(350, screenWidth - 36);

  const { user } = useAuth();
  const { addToBag } = useBag();

  // Studio navigation & interaction mode
  const [activeTab, setActiveTab] = useState<StudioTab>('layers');
  const [canvasMode, setCanvasMode] = useState<CanvasMode>('select');
  const [position, setPosition] = useState<'front' | 'back'>('front');

  // Fabric color & pattern
  const [colorMode, setColorMode] = useState<'solid' | 'gradient'>('solid');
  const [activeStop, setActiveStop] = useState<'primary' | 'secondary'>('primary');
  const [customHex, setCustomHex] = useState<string>('#141418');
  const [gradientEndHex, setGradientEndHex] = useState<string>('#8B72FF');
  const [gradientAngle, setGradientAngle] = useState<number>(135);
  const [hexInput, setHexInput] = useState<string>('#141418');
  const [pattern, setPattern] = useState<HoodiePattern>('solid');
  const [patternAccentHex, setPatternAccentHex] = useState<string>('#8B72FF');

  // UNIFIED LAYER STACK (bottom-to-top Z-Order: photos, draw layers, text/symbols!)
  const [layers, setLayers] = useState<StudioLayer[]>([INITIAL_DRAW_LAYER]);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(INITIAL_DRAW_LAYER.id);

  // Freehand Drawing brush settings
  const [activeStroke, setActiveStroke] = useState<DrawStroke | null>(null);
  const [brushColor, setBrushColor] = useState<string>('#FAF7F2');
  const [brushWidth, setBrushWidth] = useState<number>(2.4);
  const [brushOpacity, setBrushOpacity] = useState<number>(1);
  const [brushStyle, setBrushStyle] = useState<BrushStyle>('marker');
  const isDrawingRef = useRef(false);

  // Photo URL draft & Text drafts
  const [customUrlInput, setCustomUrlInput] = useState<string>('');
  const [draftText, setDraftText] = useState<string>('WAVIE');
  const [draftFontId, setDraftFontId] = useState<HoodieFontId>('street-bold');
  const [draftTextColor, setDraftTextColor] = useState<string>('#FAF7F2');

  // Direct hand manipulation state (Move / Rotate / Resize) + Smart Alignment Guides + strict hoodie mask
  const [isCanvasInteracting, setIsCanvasInteracting] = useState(false);
  const [activeGuides, setActiveGuides] = useState<{
    v: number | null;
    h: number | null;
    rotSnap: number | null;
  }>({ v: null, h: null, rotSnap: null });
  const transformGestureRef = useRef<{
    mode: 'move' | 'rotate' | 'resize';
    layerId: string;
    offsetX: number;
    offsetY: number;
    startAngle: number;
    startRotation: number;
    startDist: number;
    startScaleOrSize: number;
  } | null>(null);
  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const canvasBoxRef = useRef<React.ComponentRef<typeof View>>(null);
  const canvasWinRectRef = useRef<{ x: number; y: number; width: number; height: number } | null>(
    null
  );
  const hoodieMaskDataRef = useRef<Uint8ClampedArray | null>(null);

  const setNativeScrollLocked = (locked: boolean) => {
    const sv = scrollViewRef.current as unknown as {
      setNativeProps?: (props: { scrollEnabled: boolean }) => void;
    } | null;
    sv?.setNativeProps?.({ scrollEnabled: !locked });
    if (process.env.EXPO_OS === 'web' && typeof document !== 'undefined') {
      document.body.style.overflow = locked ? 'hidden' : '';
      document.documentElement.style.overscrollBehavior = locked ? 'none' : '';
    }
  };

  const refreshCanvasMeasure = () => {
    const node = canvasBoxRef.current as unknown as {
      measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void;
    } | null;
    if (node && typeof node.measureInWindow === 'function') {
      node.measureInWindow((x, y, width, height) => {
        if (width > 0 && height > 0) {
          canvasWinRectRef.current = { x, y, width, height };
        }
      });
    }
  };

  // Synchronous non-passive touch blocker ONLY on the hoodie canvas itself while drawing/dragging
  useEffect(() => {
    if (process.env.EXPO_OS !== 'web') return;
    const el = canvasBoxRef.current as unknown as HTMLElement | null;
    if (!el || typeof el.addEventListener !== 'function') return;
    const preventScroll = (ev: TouchEvent) => {
      if (canvasMode === 'draw' || isDrawingRef.current || transformGestureRef.current) {
        ev.preventDefault();
      }
    };
    el.addEventListener('touchstart', preventScroll, { passive: false });
    el.addEventListener('touchmove', preventScroll, { passive: false });
    return () => {
      el.removeEventListener('touchstart', preventScroll);
      el.removeEventListener('touchmove', preventScroll);
    };
  }, [canvasMode]);

  // Lock ScrollView ONLY while the finger is actively drawing/dragging on the hoodie;
  // lifting the finger immediately restores normal page scrolling!
  useEffect(() => {
    setNativeScrollLocked(isCanvasInteracting);
    return () => setNativeScrollLocked(false);
  }, [isCanvasInteracting]);

  // Publish / Marketplace / Bag settings
  const [title, setTitle] = useState('My Custom Wavie Hoodie');
  const [selectedSize, setSelectedSize] = useState<string>('M');
  const [retailPrice, setRetailPrice] = useState<string>('35');
  const [hoodieDescription, setHoodieDescription] = useState('');
  const royaltyPercent = 10;
  const [syncError, setSyncError] = useState<string | null>(null);
  const [publishNotice, setPublishNotice] = useState<string | null>(null);
  const [publishFieldErrors, setPublishFieldErrors] = useState<{
    title?: string;
    price?: string;
  }>({});

  useEffect(() => {
    ensureStudioFontsLoaded();
  }, []);

  useEffect(() => {
    if (process.env.EXPO_OS !== 'web' || typeof document === 'undefined') return;
    const maskSrc =
      position === 'front'
        ? '/mockups/hoodie-front-mask.png'
        : '/mockups/hoodie-back-mask.png';
    const img = new window.Image();
    img.crossOrigin = 'Anonymous';
    img.onload = () => {
      try {
        const size = 200;
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const ctx = c.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, size, size);
        hoodieMaskDataRef.current = ctx.getImageData(0, 0, size, size).data;
      } catch {
        hoodieMaskDataRef.current = null;
      }
    };
    img.src = maskSrc;
  }, [position]);

  const isPointInsideHoodie = (xPct: number, yPct: number): boolean => {
    const mask = hoodieMaskDataRef.current;
    if (mask) {
      const size = 200;
      const px = Math.max(0, Math.min(size - 1, Math.round((xPct / 100) * (size - 1))));
      const py = Math.max(0, Math.min(size - 1, Math.round((yPct / 100) * (size - 1))));
      const alpha = mask[(py * size + px) * 4 + 3];
      return alpha > 40;
    }
    return xPct >= 14 && xPct <= 86 && yPct >= 10 && yPct <= 88;
  };

  const editingHex =
    colorMode === 'gradient' && activeStop === 'secondary' ? gradientEndHex : customHex;
  const rgb = useMemo(() => hexToRgb(editingHex), [editingHex]);

  const selectedLayer = useMemo(
    () => layers.find((l) => l.id === selectedLayerId) ?? null,
    [layers, selectedLayerId]
  );

  // Active target draw layer (selected draw layer, or top-most draw layer)
  const activeDrawLayer = useMemo(() => {
    if (selectedLayer?.kind === 'draw') return selectedLayer;
    for (let i = layers.length - 1; i >= 0; i--) {
      if (layers[i].kind === 'draw') return layers[i];
    }
    return null;
  }, [layers, selectedLayer]);

  const selectedImage = selectedLayer?.kind === 'image' ? selectedLayer.data : null;
  const selectedObject = selectedLayer?.kind === 'text' ? selectedLayer.data : null;

  const totalStrokesCount = useMemo(
    () => layers.reduce((sum, l) => sum + (l.kind === 'draw' ? l.strokes.length : 0), 0),
    [layers]
  );
  const imageCount = useMemo(() => layers.filter((l) => l.kind === 'image').length, [layers]);
  const textCount = useMemo(() => layers.filter((l) => l.kind === 'text').length, [layers]);

  const applyActiveColor = (nextHex: string) => {
    const upper = nextHex.toUpperCase();
    setHexInput(upper);
    if (colorMode === 'gradient' && activeStop === 'secondary') {
      setGradientEndHex(upper);
    } else {
      setCustomHex(upper);
    }
  };

  // Layer Stack Management Helpers
  const createDrawLayer = () => {
    const count = layers.filter((l) => l.kind === 'draw').length + 1;
    const next: StudioLayer = {
      id: `draw-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      kind: 'draw',
      name: `Brush Layer ${count}`,
      visible: true,
      strokes: [],
    };
    setLayers((prev) => [...prev, next]);
    setSelectedLayerId(next.id);
    setCanvasMode('draw');
  };

  const moveLayer = (id: string, direction: 'up' | 'down') => {
    setLayers((prev) => {
      const idx = prev.findIndex((l) => l.id === id);
      if (idx < 0) return prev;
      // In z-order array, higher index = closer to front (UP)
      const targetIdx = direction === 'up' ? idx + 1 : idx - 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, item);
      return copy;
    });
  };

  const toggleLayerVisibility = (id: string) => {
    setLayers((prev) =>
      prev.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l))
    );
  };

  const duplicateLayer = (id: string) => {
    const src = layers.find((l) => l.id === id);
    if (!src) return;
    const newId = `${src.kind}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    let clone: StudioLayer;
    if (src.kind === 'image') {
      clone = {
        ...src,
        id: newId,
        name: `${src.name} copy`,
        data: {
          ...src.data,
          id: newId,
          x: Math.min(82, src.data.x + 5),
          y: Math.min(82, src.data.y + 5),
        },
      };
    } else if (src.kind === 'text') {
      clone = {
        ...src,
        id: newId,
        name: `${src.name} copy`,
        data: {
          ...src.data,
          id: newId,
          x: Math.min(82, src.data.x + 5),
          y: Math.min(82, src.data.y + 5),
        },
      };
    } else {
      clone = {
        ...src,
        id: newId,
        name: `${src.name} copy`,
        strokes: src.strokes.map((s) => ({
          ...s,
          id: `${s.id}-c`,
          points: s.points.map((p) => ({ ...p })),
        })),
      };
    }
    setLayers((prev) => [...prev, clone]);
    setSelectedLayerId(clone.id);
  };

  const deleteLayer = (id: string) => {
    setLayers((prev) => prev.filter((l) => l.id !== id));
    if (selectedLayerId === id) setSelectedLayerId(null);
  };

  const commitStrokeToActiveDrawLayer = (stroke: DrawStroke) => {
    if (stroke.points.length === 0) return;
    setLayers((prev) => {
      // Find selected draw layer or top-most draw layer
      let targetIdx = prev.findIndex((l) => l.id === selectedLayerId && l.kind === 'draw');
      if (targetIdx < 0) {
        for (let i = prev.length - 1; i >= 0; i--) {
          if (prev[i].kind === 'draw') {
            targetIdx = i;
            break;
          }
        }
      }
      if (targetIdx < 0) {
        const newLayer: StudioLayer = {
          id: `draw-${Date.now()}`,
          kind: 'draw',
          name: 'Brush Layer 1',
          visible: true,
          strokes: [stroke],
        };
        setSelectedLayerId(newLayer.id);
        return [...prev, newLayer];
      }
      return prev.map((l, i) =>
        i === targetIdx && l.kind === 'draw' ? { ...l, strokes: [...l.strokes, stroke] } : l
      );
    });
  };

  const undoLastStroke = () => {
    if (!activeDrawLayer || activeDrawLayer.kind !== 'draw') return;
    setLayers((prev) =>
      prev.map((l) =>
        l.id === activeDrawLayer.id && l.kind === 'draw'
          ? { ...l, strokes: l.strokes.slice(0, -1) }
          : l
      )
    );
  };

  const clearActiveDrawLayer = () => {
    if (!activeDrawLayer || activeDrawLayer.kind !== 'draw') return;
    setLayers((prev) =>
      prev.map((l) =>
        l.id === activeDrawLayer.id && l.kind === 'draw' ? { ...l, strokes: [] } : l
      )
    );
  };

  // Convert raw clientX/clientY into 0..100 normalized canvas coordinates
  const clientToNormalized = (clientX: number, clientY: number): { x: number; y: number } | null => {
    if (process.env.EXPO_OS !== 'web' || !canvasBoxRef.current) return null;
    const el = canvasBoxRef.current as unknown as HTMLElement;
    if (typeof el.getBoundingClientRect !== 'function') return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100)),
      y: Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100)),
    };
  };

  // Convert pointer/touch event to 0..100 coordinates (works on Desktop Mouse, Mobile Web Touch, AND Native iOS/Android!)
  const getNormalizedPoint = (e: GestureResponderEvent): { x: number; y: number } | null => {
    const ne = e.nativeEvent as unknown as {
      locationX?: number;
      locationY?: number;
      pageX?: number;
      pageY?: number;
      clientX?: number;
      clientY?: number;
      touches?: Array<{ clientX?: number; clientY?: number; pageX?: number; pageY?: number }>;
      changedTouches?: Array<{ clientX?: number; clientY?: number; pageX?: number; pageY?: number }>;
    };

    // 1. Mobile Web / Desktop Web: check touches[0] / changedTouches[0] / clientX
    const touch = ne.touches?.[0] || ne.changedTouches?.[0];
    const cx = touch?.clientX ?? ne.clientX;
    const cy = touch?.clientY ?? ne.clientY;
    if (cx != null && cy != null) {
      const pt = clientToNormalized(cx, cy);
      if (pt) return pt;
    }

    // 2. Native iOS / Android: use pageX/pageY against measured canvas window rect (zero child-view jumps!)
    const px = touch?.pageX ?? ne.pageX;
    const py = touch?.pageY ?? ne.pageY;
    const winRect = canvasWinRectRef.current;
    if (px != null && py != null && winRect && winRect.width > 0 && winRect.height > 0) {
      return {
        x: Math.max(0, Math.min(100, ((px - winRect.x) / winRect.width) * 100)),
        y: Math.max(0, Math.min(100, ((py - winRect.y) / winRect.height) * 100)),
      };
    }

    // 3. Fallback: locationX/locationY
    if (ne.locationX != null && ne.locationY != null && canvasSize > 0) {
      return {
        x: Math.max(0, Math.min(100, (ne.locationX / canvasSize) * 100)),
        y: Math.max(0, Math.min(100, (ne.locationY / canvasSize) * 100)),
      };
    }
    return null;
  };

  // Apply an active Move / Rotate / Resize gesture at normalized point (pt.x, pt.y) with Smart Alignment Guides!
  const applyTransformAtPoint = (pt: { x: number; y: number }) => {
    const g = transformGestureRef.current;
    if (!g) return;

    let snappedV: number | null = null;
    let snappedH: number | null = null;
    let snappedRot: number | null = null;

    setLayers((prev) => {
      // Collect other visible layers' centers for sibling alignment guides
      const otherXs = [50];
      const otherYs = [46, 50];
      for (const other of prev) {
        if (other.id === g.layerId || !other.visible || other.kind === 'draw') continue;
        if (other.kind === 'image' && other.data.maskStyle === 'all-over') continue;
        otherXs.push(other.data.x);
        otherYs.push(other.data.y);
      }

      return prev.map((l) => {
        if (l.id !== g.layerId || l.kind === 'draw') return l;
        const cx = l.data.x;
        const cy = l.data.y;

        if (g.mode === 'move') {
          let nextX = Math.max(0, Math.min(100, pt.x - g.offsetX));
          let nextY = Math.max(0, Math.min(100, pt.y - g.offsetY));

          // Magnetic snap to vertical center (50%) or sibling X
          for (const targetX of otherXs) {
            if (Math.abs(nextX - targetX) <= 2.4) {
              nextX = targetX;
              snappedV = targetX;
              break;
            }
          }
          // Magnetic snap to chest center (46%), canvas center (50%), or sibling Y
          for (const targetY of otherYs) {
            if (Math.abs(nextY - targetY) <= 2.4) {
              nextY = targetY;
              snappedH = targetY;
              break;
            }
          }

          if (!isPointInsideHoodie(nextX, nextY)) return l;
          return {
            ...l,
            data: { ...l.data, x: Math.round(nextX), y: Math.round(nextY) },
          } as StudioLayer;
        }

        if (g.mode === 'rotate') {
          const curAngle = (Math.atan2(pt.y - cy, pt.x - cx) * 180) / Math.PI;
          let nextRot = Math.round(g.startRotation + (curAngle - g.startAngle));
          while (nextRot > 180) nextRot -= 360;
          while (nextRot < -180) nextRot += 360;

          // Magnetic snap to clean angles (0°, ±45°, ±90°, ±180°)
          const angleTargets = [0, 45, -45, 90, -90, 180, -180];
          for (const a of angleTargets) {
            if (Math.abs(nextRot - a) <= 4) {
              nextRot = a;
              snappedRot = a;
              break;
            }
          }

          return {
            ...l,
            data: { ...l.data, rotation: nextRot },
          } as StudioLayer;
        }

        if (g.mode === 'resize') {
          const curDist = Math.max(4, Math.hypot(pt.x - cx, pt.y - cy));
          const ratio = curDist / Math.max(4, g.startDist);
          if (l.kind === 'image') {
            const nextScale = Math.max(0.15, Math.min(2.4, Number((g.startScaleOrSize * ratio).toFixed(2))));
            return { ...l, data: { ...l.data, scale: nextScale } };
          }
          const nextSize = Math.max(10, Math.min(72, Math.round(g.startScaleOrSize * ratio)));
          return { ...l, data: { ...l.data, size: nextSize } };
        }

        return l;
      });
    });

    setActiveGuides({ v: snappedV, h: snappedH, rotSnap: snappedRot });
  };

  // Start direct Move / Rotate / Resize from a canvas handle or layer body
  const startLayerGesture = (
    mode: 'move' | 'rotate' | 'resize',
    layer: Extract<StudioLayer, { kind: 'image' | 'text' }>,
    pt: { x: number; y: number }
  ) => {
    setSelectedLayerId(layer.id);
    setCanvasMode('select');
    setIsCanvasInteracting(true);
    refreshCanvasMeasure();
    const cx = layer.data.x;
    const cy = layer.data.y;
    transformGestureRef.current = {
      mode,
      layerId: layer.id,
      offsetX: pt.x - cx,
      offsetY: pt.y - cy,
      startAngle: (Math.atan2(pt.y - cy, pt.x - cx) * 180) / Math.PI,
      startRotation: layer.data.rotation,
      startDist: Math.max(4, Math.hypot(pt.x - cx, pt.y - cy)),
      startScaleOrSize: layer.kind === 'image' ? layer.data.scale : layer.data.size,
    };

    // On Web (desktop & mobile browsers), track smoothly on window so rotating/resizing never drops!
    if (process.env.EXPO_OS === 'web' && typeof window !== 'undefined') {
      const onPointerMove = (ev: PointerEvent) => {
        const nextPt = clientToNormalized(ev.clientX, ev.clientY);
        if (nextPt) applyTransformAtPoint(nextPt);
      };
      const onTouchMove = (ev: TouchEvent) => {
        const t = ev.touches?.[0];
        if (!t) return;
        const nextPt = clientToNormalized(t.clientX, t.clientY);
        if (nextPt) applyTransformAtPoint(nextPt);
      };
      const onEnd = () => {
        transformGestureRef.current = null;
        setIsCanvasInteracting(false);
        setActiveGuides({ v: null, h: null, rotSnap: null });
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onEnd);
        window.removeEventListener('touchmove', onTouchMove);
        window.removeEventListener('touchend', onEnd);
      };
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onEnd);
      window.addEventListener('touchmove', onTouchMove, { passive: true });
      window.addEventListener('touchend', onEnd);
    }
  };

  // Canvas pointer handlers (STRICTLY ON HOODIE ONLY!)
  const handleCanvasGrant = (e: GestureResponderEvent) => {
    setNativeScrollLocked(true);
    refreshCanvasMeasure();
    const pt = getNormalizedPoint(e);
    if (!pt) return;

    if (canvasMode === 'draw') {
      setIsCanvasInteracting(true);
      if (!isPointInsideHoodie(pt.x, pt.y)) {
        isDrawingRef.current = true;
        setActiveStroke(null);
        return;
      }
      isDrawingRef.current = true;
      setActiveStroke({
        id: `stk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        color: brushColor,
        width: brushWidth,
        opacity: brushOpacity,
        style: brushStyle,
        points: [pt],
      });
      return;
    }

    // If a handle already started a gesture, don't override it
    if (transformGestureRef.current) return;

    // Hit-test top-most movable layer directly under the user's hand (1-step select + drag!)
    for (let i = layers.length - 1; i >= 0; i--) {
      const l = layers[i];
      if (!l.visible || l.kind === 'draw') continue;
      if (l.kind === 'image' && l.data.maskStyle === 'all-over') continue;

      const hitW = l.kind === 'image' ? 20 * l.data.scale : Math.max(14, l.data.content.length * (l.data.size * 0.18));
      const hitH = l.kind === 'image' ? 22 * l.data.scale : Math.max(9, l.data.size * 0.45);
      if (Math.abs(pt.x - l.data.x) <= hitW && Math.abs(pt.y - l.data.y) <= hitH) {
        setActiveTab(l.kind === 'image' ? 'photos' : 'text');
        startLayerGesture('move', l, pt);
        return;
      }
    }
  };

  const handleCanvasMove = (e: GestureResponderEvent) => {
    const pt = getNormalizedPoint(e);
    if (!pt) return;

    if (canvasMode === 'draw' && isDrawingRef.current) {
      if (!isPointInsideHoodie(pt.x, pt.y)) {
        setActiveStroke((current) => {
          if (current && current.points.length > 0) commitStrokeToActiveDrawLayer(current);
          return null;
        });
        return;
      }
      setActiveStroke((prev) => {
        if (!prev) {
          return {
            id: `stk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            color: brushColor,
            width: brushWidth,
            opacity: brushOpacity,
            style: brushStyle,
            points: [pt],
          };
        }
        const last = prev.points[prev.points.length - 1];
        if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 0.45) return prev;
        return { ...prev, points: [...prev.points, pt] };
      });
      return;
    }

    if (transformGestureRef.current) {
      applyTransformAtPoint(pt);
    }
  };

  const handleCanvasRelease = () => {
    if (canvasMode === 'draw' && isDrawingRef.current) {
      isDrawingRef.current = false;
      setActiveStroke((current) => {
        if (current && current.points.length > 0) commitStrokeToActiveDrawLayer(current);
        return null;
      });
    }
    transformGestureRef.current = null;
    setIsCanvasInteracting(false);
    setActiveGuides({ v: null, h: null, rotSnap: null });
    setNativeScrollLocked(false);
  };

  // Add / Edit Photo Layer
  const addImageLayer = (uri: string, label: string, base64?: string) => {
    const id = `img-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const nextLayer: StudioLayer = {
      id,
      kind: 'image',
      name: label,
      visible: true,
      data: {
        id,
        uri,
        base64,
        label,
        x: 50,
        y: 48,
        scale: 0.85,
        rotation: 0,
        opacity: 1,
        maskStyle: 'raw',
      },
    };
    setLayers((prev) => [...prev, nextLayer]);
    setSelectedLayerId(id);
    setCanvasMode('select');
  };

  const handleUploadPhoto = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission Required', 'Allow photo library access to upload your image.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: false,
      quality: 0.85,
      base64: true,
    });
    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      addImageLayer(asset.uri, `Photo ${imageCount + 1}`, asset.base64 ?? undefined);
    }
  };

  const updateSelectedImage = (patch: Partial<HoodieImageLayer>) => {
    if (!selectedLayerId) return;
    setLayers((prev) =>
      prev.map((l) => {
        if (l.id !== selectedLayerId || l.kind !== 'image') return l;
        const nextX = patch.x ?? l.data.x;
        const nextY = patch.y ?? l.data.y;
        if ((patch.x !== undefined || patch.y !== undefined) && !isPointInsideHoodie(nextX, nextY)) {
          return l;
        }
        return { ...l, data: { ...l.data, ...patch } };
      })
    );
  };

  // Add / Edit Text & Symbol Layer
  const addTextLayer = () => {
    const text = draftText.trim() || 'WAVIE';
    const id = `txt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const nextLayer: StudioLayer = {
      id,
      kind: 'text',
      name: text.slice(0, 18),
      visible: true,
      data: {
        id,
        kind: 'text',
        content: text,
        x: 50,
        y: 44 + ((textCount * 7) % 28),
        size: 22,
        rotation: 0,
        color: draftTextColor,
        fontId: draftFontId,
      },
    };
    setLayers((prev) => [...prev, nextLayer]);
    setSelectedLayerId(id);
    setCanvasMode('select');
  };

  const addSymbolLayer = (sym: string) => {
    const id = `sym-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const nextLayer: StudioLayer = {
      id,
      kind: 'text',
      name: `Symbol ${sym}`,
      visible: true,
      data: {
        id,
        kind: 'symbol',
        content: sym,
        x: textCount % 2 === 0 ? 22 : 78,
        y: 52,
        size: 24,
        rotation: 0,
        color: draftTextColor,
        fontId: 'street-bold',
      },
    };
    setLayers((prev) => [...prev, nextLayer]);
    setSelectedLayerId(id);
    setCanvasMode('select');
  };

  const updateSelectedObject = (patch: Partial<HoodieObjectLayer>) => {
    if (!selectedLayerId) return;
    setLayers((prev) =>
      prev.map((l) => {
        if (l.id !== selectedLayerId || l.kind !== 'text') return l;
        const nextX = patch.x ?? l.data.x;
        const nextY = patch.y ?? l.data.y;
        if ((patch.x !== undefined || patch.y !== undefined) && !isPointInsideHoodie(nextX, nextY)) {
          return l;
        }
        const nextContent = patch.content ?? l.data.content;
        return {
          ...l,
          name: l.data.kind === 'text' ? nextContent.slice(0, 18) || 'Text' : l.name,
          data: { ...l.data, ...patch },
        };
      })
    );
  };

  // Save / Publish / Add to Bag
  const syncMutation = useMutation({
    mutationFn: async (mode: 'bag' | 'publish') => {
      const check = validateStudioPublishForm({ title, price: retailPrice });
      if (!check.isValid) {
        setPublishFieldErrors(check.errors);
        throw new Error(check.errors.title || check.errors.price || 'Please fix the highlighted fields.');
      }
      const parsedPrice = Number(retailPrice.trim().replace(',', '.'));
      if (mode === 'publish' && !user) {
        throw new Error('Sign in to publish your hoodie design and earn royalties on your account.');
      }

      const pRgb = hexToRgb(customHex);
      const sRgb = colorMode === 'gradient' ? hexToRgb(gradientEndHex) : null;

      const hoodieImageBase64 = await renderHoodieToPngBase64({
        position,
        colorMode,
        primaryHex: customHex,
        secondaryHex: gradientEndHex,
        gradientAngle,
        pattern,
        patternAccentHex,
        layers,
      });

      const firstPhoto = layers.find((l) => l.kind === 'image' && l.visible);
      const firstPhotoData = firstPhoto?.kind === 'image' ? firstPhoto.data : null;
      const textObjects = layers
        .filter((l): l is Extract<StudioLayer, { kind: 'text' }> => l.kind === 'text' && l.visible)
        .map((l) => l.data);

      const creatorUsername = user?.email?.split('@')[0] || user?.displayName || 'creator';
      const colorSummary =
        colorMode === 'gradient'
          ? `Gradient ${customHex} → ${gradientEndHex} (${gradientAngle}°)`
          : `Solid ${customHex} RGB(${pRgb.r},${pRgb.g},${pRgb.b})`;

      const designSummary =
        mode === 'publish'
          ? `Creator Hoodie by @${creatorUsername} (${royaltyPercent}% royalty). All sizes (XS–XXL), ${position}, ${colorSummary}. ${layers.length} custom layer(s).`
          : `Personal Custom Hoodie (${position}, ${colorSummary}). ${layers.length} custom layer(s).`;
      const customDescription = hoodieDescription.trim();
      const description = customDescription
        ? `${customDescription}\n\n${designSummary}`
        : designSummary;

      const saved = await saveHoodieToProjectStorage({
        title: title.trim() || 'Custom Wavie Hoodie',
        brand: mode === 'publish' ? `by @${creatorUsername}` : 'My Personal Custom',
        category: 'Graphic',
        price: parsedPrice,
        description,
        color_mode: colorMode,
        primary_hex: customHex,
        primary_r: pRgb.r,
        primary_g: pRgb.g,
        primary_b: pRgb.b,
        secondary_hex: colorMode === 'gradient' ? gradientEndHex : null,
        secondary_r: sRgb?.r ?? null,
        secondary_g: sRgb?.g ?? null,
        secondary_b: sRgb?.b ?? null,
        gradient_angle: gradientAngle,
        fabric_pattern: pattern,
        print_side: position,
        artwork_x: firstPhotoData?.x ?? 50,
        artwork_y: firstPhotoData?.y ?? 46,
        artwork_scale: firstPhotoData?.scale ?? 1,
        selected_size: mode === 'publish' ? 'ALL' : 'M',
        objects_json: textObjects,
        layers,
        hoodieImageBase64,
        artworkBase64: firstPhotoData?.base64,
        artworkUrl: firstPhotoData?.base64 ? undefined : firstPhotoData?.uri ?? null,
        creator_id: user?.id ?? null,
        creator_username: creatorUsername,
        creator_name: user?.displayName ?? 'Wavie Creator',
        royalty_percent: mode === 'publish' ? royaltyPercent : 0,
        is_community_design: mode === 'publish',
      });

      return { ...saved, mode };
    },
    onSuccess: ({ product, mode }) => {
      queryClient.invalidateQueries({ queryKey: ['nhost-products'] });
      if (mode === 'bag') {
        addToBag(product, selectedSize);
        setPublishNotice(`"${product.title}" saved and added to your bag!`);
        router.push({
          pathname: '/success',
          params: { kind: 'bag', title: product.title, productId: product.id, size: selectedSize },
        });
      } else {
        const earnedEach = ((Number(product.price) * royaltyPercent) / 100).toFixed(2);
        setPublishNotice(
          `Published "${product.title}" to Marketplace! You earn +${earnedEach} € (${royaltyPercent}%) per sale.`
        );
        router.push({
          pathname: '/success',
          params: {
            kind: 'published',
            title: product.title,
            productId: product.id,
            earned: earnedEach,
            royalty: String(royaltyPercent),
          },
        });
      }
    },
    onError: (err) => {
      setSyncError(err instanceof Error ? err.message : 'Failed to save hoodie.');
    },
  });

  const gradientBackgroundStyle =
    colorMode === 'gradient' && process.env.EXPO_OS === 'web'
      ? ({
          backgroundImage: `linear-gradient(${gradientAngle}deg, ${customHex}, ${gradientEndHex})`,
        } as Record<string, unknown>)
      : { backgroundColor: customHex };

  const cardStyle = {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  } as const;

  const renderSvgStrokes = (strokeList: DrawStroke[]) => {
    if (strokeList.length === 0) return null;

    // Native iOS / Android renderer (pure View segments so freehand drawing works on EVERY phone!)
    if (process.env.EXPO_OS !== 'web') {
      return (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
          {strokeList.map((stk) => {
            const thickness = Math.max(2, (stk.width / 100) * canvasSize);
            const pts = stk.points;
            if (pts.length === 0) return null;
            return (
              <React.Fragment key={stk.id}>
                {pts.length === 1 ? (
                  <View
                    style={{
                      position: 'absolute',
                      left: (pts[0].x / 100) * canvasSize - thickness / 2,
                      top: (pts[0].y / 100) * canvasSize - thickness / 2,
                      width: thickness,
                      height: thickness,
                      borderRadius: thickness / 2,
                      backgroundColor: stk.color,
                      opacity: stk.opacity,
                    }}
                  />
                ) : (
                  pts.slice(1).map((p2, idx) => {
                    const p1 = pts[idx];
                    const x1 = (p1.x / 100) * canvasSize;
                    const y1 = (p1.y / 100) * canvasSize;
                    const x2 = (p2.x / 100) * canvasSize;
                    const y2 = (p2.y / 100) * canvasSize;
                    const dx = x2 - x1;
                    const dy = y2 - y1;
                    const len = Math.max(1, Math.hypot(dx, dy));
                    const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
                    const midX = (x1 + x2) / 2;
                    const midY = (y1 + y2) / 2;
                    return (
                      <View
                        key={`${stk.id}-${idx}`}
                        style={{
                          position: 'absolute',
                          left: midX - (len + thickness) / 2,
                          top: midY - thickness / 2,
                          width: len + thickness,
                          height: thickness,
                          borderRadius: thickness / 2,
                          backgroundColor: stk.style === 'neon' ? '#FFFFFF' : stk.color,
                          borderWidth: stk.style === 'neon' ? Math.max(1.5, thickness * 0.28) : 0,
                          borderColor: stk.color,
                          opacity: stk.opacity,
                          transform: [{ rotate: `${angle}deg` }],
                          shadowColor: stk.style !== 'marker' ? stk.color : 'transparent',
                          shadowOpacity: stk.style !== 'marker' ? 0.9 : 0,
                          shadowRadius: stk.style === 'neon' ? 10 : stk.style === 'airbrush' ? 6 : 0,
                        }}
                      />
                    );
                  })
                )}
              </React.Fragment>
            );
          })}
        </View>
      );
    }

    return (
      <View
        pointerEvents="none"
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
        {React.createElement(
          'svg',
          {
            viewBox: '0 0 100 100',
            preserveAspectRatio: 'none',
            style: { width: '100%', height: '100%', display: 'block' },
          },
          strokeList.map((stk) => {
            const d = pointsToSvgPath(stk.points);
            const filterStyle =
              stk.style === 'airbrush'
                ? `drop-shadow(0 0 ${stk.width * 0.9}px ${stk.color})`
                : stk.style === 'neon'
                  ? `drop-shadow(0 0 ${stk.width * 1.4}px ${stk.color})`
                  : undefined;
            return React.createElement(
              'g',
              { key: stk.id, style: filterStyle ? { filter: filterStyle } : undefined },
              React.createElement('path', {
                d,
                fill: 'none',
                stroke: stk.color,
                strokeWidth: stk.width,
                strokeOpacity: stk.opacity,
                strokeLinecap: 'round',
                strokeLinejoin: 'round',
              }),
              stk.style === 'neon'
                ? React.createElement('path', {
                    d,
                    fill: 'none',
                    stroke: '#FFFFFF',
                    strokeWidth: Math.max(0.4, stk.width * 0.36),
                    strokeOpacity: stk.opacity,
                    strokeLinecap: 'round',
                    strokeLinejoin: 'round',
                  })
                : null
            );
          })
        )}
      </View>
    );
  };

  // Interactive Hoodie Canvas Column
  const canvasColumn = (
    <View style={{ alignItems: 'center', gap: spacing.sm, width: isWide ? canvasSize + 24 : '100%' }}>
      {/* Sleek Single-Row Segmented Toolbar (Zero emojis, zero wrapping) */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: colors.surface,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: colors.border,
          padding: 4,
          gap: 4,
          width: canvasSize,
        }}>
        <Pressable
          onPress={() => setCanvasMode('select')}
          style={{
            flex: 1,
            height: 34,
            borderRadius: radius.sm,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: canvasMode === 'select' ? colors.accent : 'transparent',
          }}>
          <Text
            numberOfLines={1}
            style={{
              fontSize: 13,
              fontWeight: '600',
              color: canvasMode === 'select' ? colors.onAccent : colors.textSecondary,
            }}>
            Select
          </Text>
        </Pressable>

        <Pressable
          onPress={() => {
            setCanvasMode('draw');
            setActiveTab('draw');
          }}
          style={{
            flex: 1,
            height: 34,
            borderRadius: radius.sm,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: canvasMode === 'draw' ? colors.accent : 'transparent',
          }}>
          <Text
            numberOfLines={1}
            style={{
              fontSize: 13,
              fontWeight: '600',
              color: canvasMode === 'draw' ? colors.onAccent : colors.textSecondary,
            }}>
            Draw
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setPosition((p) => (p === 'front' ? 'back' : 'front'))}
          style={{
            flex: 1,
            height: 34,
            borderRadius: radius.sm,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.surfaceElevated,
          }}>
          <Text
            numberOfLines={1}
            style={{ fontSize: 13, fontWeight: '600', color: colors.text }}>
            {position === 'front' ? 'Front' : 'Back'}
          </Text>
        </Pressable>

        <Pressable
          onPress={undoLastStroke}
          disabled={totalStrokesCount === 0}
          style={{
            paddingHorizontal: 12,
            height: 34,
            borderRadius: radius.sm,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: totalStrokesCount === 0 ? 0.35 : 1,
          }}>
          <Text
            numberOfLines={1}
            style={{ fontSize: 13, fontWeight: '600', color: colors.textSecondary }}>
            Undo
          </Text>
        </Pressable>
      </View>

      {/* Live Interactive Hoodie Stage */}
      <View
        ref={canvasBoxRef}
        onLayout={refreshCanvasMeasure}
        onTouchStart={() => {
          setNativeScrollLocked(true);
          setIsCanvasInteracting(true);
        }}
        onTouchEnd={handleCanvasRelease}
        onTouchCancel={handleCanvasRelease}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={handleCanvasGrant}
        onResponderMove={handleCanvasMove}
        onResponderRelease={handleCanvasRelease}
        onResponderTerminate={handleCanvasRelease}
        style={[
          {
            width: canvasSize,
            height: canvasSize,
            borderRadius: radius.lg,
            backgroundColor: '#F3F4F6',
            overflow: 'hidden',
            position: 'relative',
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: 1.5,
            borderColor: canvasMode === 'draw' ? colors.accent : colors.border,
          },
          process.env.EXPO_OS === 'web'
            ? ({
                cursor: canvasMode === 'draw' ? 'crosshair' : 'grab',
                userSelect: 'none',
                touchAction: 'none',
              } as Record<string, unknown>)
            : null,
        ]}>
        {/* Base Solid / Gradient Fabric */}
        <View
          pointerEvents="none"
          style={[
            { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
            gradientBackgroundStyle,
          ]}
        />

        {/* Fabric Pattern Overlay */}
        {pattern !== 'solid' ? (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            {pattern === 'aurora' || pattern === 'acid' ? (
              <View
                style={[
                  { width: '100%', height: '100%', opacity: 0.34 },
                  process.env.EXPO_OS === 'web'
                    ? ({
                        backgroundImage: `radial-gradient(circle at 28% 35%, ${patternAccentHex}, transparent 55%), radial-gradient(circle at 72% 68%, ${patternAccentHex}, transparent 50%)`,
                      } as Record<string, unknown>)
                    : { backgroundColor: patternAccentHex, opacity: 0.16 },
                ]}
              />
            ) : null}
            {pattern === 'grid' ? (
              <View
                style={{
                  width: '100%',
                  height: '100%',
                  opacity: 0.16,
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                }}>
                {Array.from({ length: 64 }).map((_, idx) => (
                  <View
                    key={idx}
                    style={{
                      width: '12.5%',
                      height: '12.5%',
                      borderWidth: 0.5,
                      borderColor: patternAccentHex,
                    }}
                  />
                ))}
              </View>
            ) : null}
            {pattern === 'speckle' ? (
              <View
                style={{
                  width: '86%',
                  height: '86%',
                  opacity: 0.35,
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  justifyContent: 'space-around',
                  alignContent: 'space-around',
                }}>
                {Array.from({ length: 24 }).map((_, idx) => (
                  <Text key={idx} style={{ color: patternAccentHex, fontSize: 10 }}>
                    ✦
                  </Text>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Realistic Cotton Folds, Seams & Drawstrings (underneath user prints/text/drawings) */}
        <View pointerEvents="none" style={{ position: 'absolute', width: '100%', height: '100%' }}>
          <Image
            source={
              position === 'front'
                ? require('../../../assets/images/mockup/hoodie-front-shade.png')
                : require('../../../assets/images/mockup/hoodie-back-shade.png')
            }
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
          />
        </View>

        {/* UNIFIED LAYER STACK — Rendered in EXACT bottom-to-top Z-Order ON TOP of drawstrings! */}
        {layers.map((layer) => {
          if (!layer.visible) return null;

          if (layer.kind === 'draw') {
            const isTargetDraw = activeDrawLayer?.id === layer.id;
            const list =
              isTargetDraw && activeStroke ? [...layer.strokes, activeStroke] : layer.strokes;
            return <React.Fragment key={layer.id}>{renderSvgStrokes(list)}</React.Fragment>;
          }

          if (layer.kind === 'image') {
            const img = layer.data;
            const isSelected = canvasMode === 'select' && layer.id === selectedLayerId;
            if (img.maskStyle === 'all-over') {
              return (
                <Pressable
                  key={layer.id}
                  pointerEvents={canvasMode === 'draw' ? 'none' : 'auto'}
                  onPress={() => {
                    setSelectedLayerId(layer.id);
                    setActiveTab('photos');
                  }}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    opacity: img.opacity,
                  }}>
                  <Image source={{ uri: img.uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
                </Pressable>
              );
            }

            const baseW =
              img.maskStyle === 'vintage-poster'
                ? 112
                : img.maskStyle === 'brush-art'
                  ? 128
                  : 120;
            const baseH = img.maskStyle === 'vintage-poster' ? 156 : baseW;
            const w = Math.round(baseW * img.scale);
            const h = Math.round(baseH * img.scale);

            return (
              <Pressable
                key={layer.id}
                pointerEvents={canvasMode === 'draw' ? 'none' : 'auto'}
                onPress={() => {
                  setSelectedLayerId(layer.id);
                  setActiveTab('photos');
                }}
                style={[
                  {
                    position: 'absolute',
                    left: `${img.x}%`,
                    top: `${img.y}%`,
                    width: w,
                    height: h,
                    marginLeft: -w / 2,
                    marginTop: -h / 2,
                    transform: [{ rotate: `${img.rotation}deg` }],
                    opacity: img.opacity,
                    overflow: 'hidden',
                    borderWidth: isSelected ? 2 : 0,
                    borderColor: colors.gold,
                  },
                  process.env.EXPO_OS === 'web' && img.maskStyle !== 'raw'
                    ? ({
                        maskImage:
                          img.maskStyle === 'brush-art'
                            ? BRUSH_ART_MASK_SVG
                            : img.maskStyle === 'vintage-poster'
                              ? VINTAGE_POSTER_MASK_SVG
                              : 'radial-gradient(ellipse 68% 68% at 50% 50%, black 52%, transparent 96%)',
                        WebkitMaskImage:
                          img.maskStyle === 'brush-art'
                            ? BRUSH_ART_MASK_SVG
                            : img.maskStyle === 'vintage-poster'
                              ? VINTAGE_POSTER_MASK_SVG
                              : 'radial-gradient(ellipse 68% 68% at 50% 50%, black 52%, transparent 96%)',
                        maskSize: '100% 100%',
                        WebkitMaskSize: '100% 100%',
                      } as Record<string, unknown>)
                    : { borderRadius: img.maskStyle === 'raw' ? 4 : 20 },
                ]}>
                <Image source={{ uri: img.uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
              </Pressable>
            );
          }

          // Text / Symbol layer
          const obj = layer.data;
          const isSelected = canvasMode === 'select' && layer.id === selectedLayerId;
          const fontDef = getFontDef(obj.fontId);
          const displayText =
            fontDef.uppercase && obj.kind === 'text' ? obj.content.toUpperCase() : obj.content;

          return (
            <Pressable
              key={layer.id}
              pointerEvents={canvasMode === 'draw' ? 'none' : 'auto'}
              onPress={() => {
                setSelectedLayerId(layer.id);
                setActiveTab('text');
              }}
              style={{
                position: 'absolute',
                left: `${obj.x}%`,
                top: `${obj.y}%`,
                transform: [
                  { translateX: '-50%' as unknown as number },
                  { translateY: '-50%' as unknown as number },
                  { rotate: `${obj.rotation}deg` },
                ],
                paddingHorizontal: 6,
                paddingVertical: 2,
                borderRadius: 6,
                borderWidth: isSelected ? 1.5 : 0,
                borderColor: colors.gold,
                backgroundColor: isSelected ? 'rgba(11,10,16,0.35)' : 'transparent',
              }}>
              <Text
                style={[
                  {
                    color: fontDef.outline ? 'transparent' : fontDef.neon ? '#FFFFFF' : obj.color,
                    fontSize: obj.size,
                    fontWeight: fontDef.fontWeight,
                    fontStyle: fontDef.fontStyle,
                    fontFamily: fontDef.fontFamily,
                    letterSpacing: fontDef.letterSpacing,
                    textAlign: 'center',
                    textShadowColor: fontDef.neon
                      ? obj.color
                      : fontDef.id === 'editorial-italic' || fontDef.id === 'pacific-cursive'
                        ? 'rgba(0,0,0,0.45)'
                        : 'transparent',
                    textShadowOffset: fontDef.neon
                      ? { width: 0, height: 0 }
                      : { width: 0, height: 2 },
                    textShadowRadius: fontDef.neon
                      ? 12
                      : fontDef.id === 'editorial-italic' || fontDef.id === 'pacific-cursive'
                        ? 5
                        : 0,
                  },
                  process.env.EXPO_OS === 'web' && fontDef.outline
                    ? ({ WebkitTextStroke: `1.5px ${obj.color}` } as Record<string, unknown>)
                    : null,
                ]}>
                {displayText}
              </Text>
            </Pressable>
          );
        })}

        {/* If user has no draw layer yet and is actively drawing, preview activeStroke on top */}
        {!activeDrawLayer && activeStroke ? renderSvgStrokes([activeStroke]) : null}

        {/* Inverted Hoodie Silhouette Cutout (Edge-to-edge 100%, zero dark border gap!) */}
        <View pointerEvents="none" style={{ position: 'absolute', width: '100%', height: '100%' }}>
          <Image
            source={
              position === 'front'
                ? require('../../../assets/images/mockup/hoodie-front-cutout.png')
                : require('../../../assets/images/mockup/hoodie-back-cutout.png')
            }
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
          />
        </View>

        {/* SMART ALIGNMENT & CENTERING GUIDES (Figma / Canva style snapping lines) */}
        {activeGuides.v !== null ? (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: `${activeGuides.v}%`,
              width: 1.5,
              backgroundColor: '#EC4899',
              opacity: 0.9,
            }}
          />
        ) : null}

        {activeGuides.h !== null ? (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: `${activeGuides.h}%`,
              height: 1.5,
              backgroundColor: '#EC4899',
              opacity: 0.9,
            }}
          />
        ) : null}

        {activeGuides.rotSnap !== null ? (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 10,
              alignSelf: 'center',
              backgroundColor: '#EC4899',
              paddingHorizontal: 10,
              paddingVertical: 3,
              borderRadius: radius.pill,
            }}>
            <Text style={{ fontSize: 11, fontWeight: '700', color: '#FFFFFF' }}>
              {activeGuides.rotSnap}°
            </Text>
          </View>
        ) : null}

        {/* FLOATING ON-CANVAS TRANSFORM GIZMO (Direct Hand Move, Rotate ↻, Resize ⤢, Delete ✕) */}
        {canvasMode === 'select' &&
        selectedLayer &&
        selectedLayer.visible &&
        selectedLayer.kind !== 'draw' &&
        !(selectedLayer.kind === 'image' && selectedLayer.data.maskStyle === 'all-over')
          ? (() => {
              const cx = selectedLayer.data.x;
              const cy = selectedLayer.data.y;
              const rot = selectedLayer.data.rotation;
              let boxW = 110;
              let boxH = 44;
              if (selectedLayer.kind === 'image') {
                const baseW =
                  selectedLayer.data.maskStyle === 'vintage-poster'
                    ? 112
                    : selectedLayer.data.maskStyle === 'brush-art'
                      ? 128
                      : 120;
                const baseH =
                  selectedLayer.data.maskStyle === 'vintage-poster' ? 156 : baseW;
                boxW = Math.round(baseW * selectedLayer.data.scale);
                boxH = Math.round(baseH * selectedLayer.data.scale);
              } else {
                const len = Math.max(3, selectedLayer.data.content.length);
                boxW = Math.max(64, Math.min(240, Math.round(len * selectedLayer.data.size * 0.72 + 24)));
                boxH = Math.max(34, Math.round(selectedLayer.data.size * 1.55 + 12));
              }

              return (
                <View
                  pointerEvents="box-none"
                  style={{
                    position: 'absolute',
                    left: `${cx}%`,
                    top: `${cy}%`,
                    width: boxW,
                    height: boxH,
                    marginLeft: -boxW / 2,
                    marginTop: -boxH / 2,
                    transform: [{ rotate: `${rot}deg` }],
                    borderWidth: 1.5,
                    borderColor: colors.gold,
                    borderStyle: 'dashed',
                    borderRadius: 6,
                  }}>
                  {/* Center Drag Area */}
                  <View
                    onStartShouldSetResponder={() => true}
                    onMoveShouldSetResponder={() => true}
                    onResponderTerminationRequest={() => false}
                    onResponderGrant={(e) => {
                      const pt = getNormalizedPoint(e);
                      if (pt) startLayerGesture('move', selectedLayer, pt);
                    }}
                    onResponderMove={handleCanvasMove}
                    onResponderRelease={handleCanvasRelease}
                    onResponderTerminate={handleCanvasRelease}
                    style={[
                      { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
                      process.env.EXPO_OS === 'web'
                        ? ({ cursor: 'move' } as Record<string, unknown>)
                        : null,
                    ]}
                  />

                  {/* Top-Center Rotate Stem + ↻ Handle */}
                  <View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      top: -22,
                      left: '50%',
                      marginLeft: -1,
                      width: 2,
                      height: 22,
                      backgroundColor: colors.gold,
                    }}
                  />
                  <View
                    onStartShouldSetResponder={() => true}
                    onMoveShouldSetResponder={() => true}
                    onResponderTerminationRequest={() => false}
                    onResponderGrant={(e) => {
                      const pt = getNormalizedPoint(e);
                      if (pt) startLayerGesture('rotate', selectedLayer, pt);
                    }}
                    onResponderMove={handleCanvasMove}
                    onResponderRelease={handleCanvasRelease}
                    onResponderTerminate={handleCanvasRelease}
                    style={[
                      {
                        position: 'absolute',
                        top: -40,
                        left: '50%',
                        marginLeft: -17,
                        width: 34,
                        height: 34,
                        borderRadius: 17,
                        backgroundColor: colors.gold,
                        borderWidth: 2,
                        borderColor: '#141418',
                        alignItems: 'center',
                        justifyContent: 'center',
                      },
                      process.env.EXPO_OS === 'web'
                        ? ({ cursor: 'grab' } as Record<string, unknown>)
                        : null,
                    ]}>
                    <Text style={{ color: '#141418', fontSize: 16, fontWeight: '900' }}>↻</Text>
                  </View>

                  {/* Bottom-Right ⤢ Resize Handle */}
                  <View
                    onStartShouldSetResponder={() => true}
                    onMoveShouldSetResponder={() => true}
                    onResponderTerminationRequest={() => false}
                    onResponderGrant={(e) => {
                      const pt = getNormalizedPoint(e);
                      if (pt) startLayerGesture('resize', selectedLayer, pt);
                    }}
                    onResponderMove={handleCanvasMove}
                    onResponderRelease={handleCanvasRelease}
                    onResponderTerminate={handleCanvasRelease}
                    style={[
                      {
                        position: 'absolute',
                        bottom: -16,
                        right: -16,
                        width: 32,
                        height: 32,
                        borderRadius: 16,
                        backgroundColor: colors.accent,
                        borderWidth: 2,
                        borderColor: '#FAF7F2',
                        alignItems: 'center',
                        justifyContent: 'center',
                      },
                      process.env.EXPO_OS === 'web'
                        ? ({ cursor: 'nwse-resize' } as Record<string, unknown>)
                        : null,
                    ]}>
                    <Text style={{ color: '#FAF7F2', fontSize: 15, fontWeight: '900' }}>⤢</Text>
                  </View>

                  {/* Top-Right ✕ Quick Delete Handle */}
                  <Pressable
                    onPress={() => deleteLayer(selectedLayer.id)}
                    style={{
                      position: 'absolute',
                      top: -12,
                      right: -12,
                      width: 24,
                      height: 24,
                      borderRadius: 12,
                      backgroundColor: colors.danger,
                      borderWidth: 2,
                      borderColor: '#FAF7F2',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '900' }}>✕</Text>
                  </Pressable>

                  {/* Top-Left ✓ Confirm Handle (finish editing / deselect) */}
                  <Pressable
                    onPress={() => setSelectedLayerId(null)}
                    accessibilityLabel="Done editing"
                    hitSlop={8}
                    style={{
                      position: 'absolute',
                      top: -12,
                      left: -12,
                      width: 24,
                      height: 24,
                      borderRadius: 12,
                      backgroundColor: '#22C55E',
                      borderWidth: 2,
                      borderColor: '#FAF7F2',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '900' }}>✓</Text>
                  </Pressable>
                </View>
              );
            })()
          : null}

        {/* Minimal Corner Badge */}
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            bottom: 10,
            right: 10,
            backgroundColor: 'rgba(11,10,16,0.72)',
            paddingHorizontal: 10,
            paddingVertical: 4,
            borderRadius: radius.sm,
          }}>
          <Text style={{ fontSize: 11, fontWeight: '600', color: '#FAF7F2' }}>
            {canvasMode === 'draw'
              ? activeDrawLayer?.name || 'Drawing'
              : `${position === 'front' ? 'Front' : 'Back'} · ${selectedSize}`}
          </Text>
        </View>
      </View>
    </View>
  );

  // Clean 6-Tab Studio Tool Dock (Minimalist, Zero Emojis)
  const toolsColumn = (
    <View style={{ flex: 1, gap: spacing.sm }}>
      <View
        style={{
          flexDirection: 'row',
          backgroundColor: colors.surface,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: colors.border,
          padding: 4,
          gap: 2,
        }}>
        {(
          [
            { id: 'layers', label: 'Layers' },
            { id: 'fabric', label: 'Color' },
            { id: 'draw', label: 'Draw' },
            { id: 'text', label: 'Text' },
            { id: 'photos', label: 'Photo' },
            { id: 'publish', label: 'Save' },
          ] as Array<{ id: StudioTab; label: string }>
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => {
                setActiveTab(tab.id);
                if (tab.id === 'draw') setCanvasMode('draw');
                else if (canvasMode === 'draw') setCanvasMode('select');
              }}
              style={{
                flex: 1,
                height: 36,
                borderRadius: radius.sm,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: active ? colors.accent : 'transparent',
              }}>
              <Text
                numberOfLines={1}
                style={{
                  fontSize: 12,
                  fontWeight: '600',
                  color: active ? colors.onAccent : colors.textSecondary,
                }}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* TAB 0: UNIFIED LAYERS MANAGER */}
      {activeTab === 'layers' ? (
        <View style={cardStyle}>
          <Text style={[typography.cardTitle, { color: colors.text }]}>
            Layers ({layers.length})
          </Text>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            Create new drawing, text, or photo layers and move them ↑ Up / ↓ Down to place anything
            above or behind other layers.
          </Text>

          {/* Create New Layer Buttons */}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            <Pressable
              onPress={createDrawLayer}
              style={{
                flex: 1,
                minWidth: 110,
                paddingVertical: 9,
                paddingHorizontal: 10,
                borderRadius: radius.md,
                backgroundColor: colors.warningTint,
                borderWidth: 1,
                borderColor: colors.gold,
                alignItems: 'center',
              }}>
              <Text style={[typography.caption, { color: colors.gold, fontWeight: '700' }]}>
                + Brush Layer
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                addTextLayer();
                setActiveTab('text');
              }}
              style={{
                flex: 1,
                minWidth: 110,
                paddingVertical: 9,
                paddingHorizontal: 10,
                borderRadius: radius.md,
                backgroundColor: colors.accentTint,
                borderWidth: 1,
                borderColor: colors.accent,
                alignItems: 'center',
              }}>
              <Text style={[typography.caption, { color: colors.accent, fontWeight: '700' }]}>
                + Text Layer
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                handleUploadPhoto();
                setActiveTab('photos');
              }}
              style={{
                flex: 1,
                minWidth: 110,
                paddingVertical: 9,
                paddingHorizontal: 10,
                borderRadius: radius.md,
                backgroundColor: colors.surfaceElevated,
                borderWidth: 1,
                borderColor: colors.borderStrong,
                alignItems: 'center',
              }}>
              <Text style={[typography.caption, { color: colors.text, fontWeight: '700' }]}>
                + Photo Layer
              </Text>
            </Pressable>
          </View>

          {/* Reorderable Layers List (Top-most rendered first like Photoshop/Figma) */}
          {layers.length === 0 ? (
            <Text style={[typography.caption, { color: colors.textMuted, textAlign: 'center', paddingVertical: 16 }]}>
              No layers yet. Add a Brush, Text, or Photo layer above.
            </Text>
          ) : (
            <View style={{ gap: 6 }}>
              {[...layers].reverse().map((layer, revIdx) => {
                const actualIdx = layers.length - 1 - revIdx;
                const isTop = actualIdx === layers.length - 1;
                const isBottom = actualIdx === 0;
                const isSelected = layer.id === selectedLayerId;

                const icon =
                  layer.kind === 'draw' ? '✏️' : layer.kind === 'image' ? '🖼' : 'Aa';
                const subtitle =
                  layer.kind === 'draw'
                    ? `${layer.strokes.length} stroke(s)`
                    : layer.kind === 'image'
                      ? `${layer.data.maskStyle} · ${Math.round(layer.data.scale * 100)}%`
                      : getFontDef(layer.data.fontId).label;

                return (
                  <Pressable
                    key={layer.id}
                    onPress={() => {
                      setSelectedLayerId(layer.id);
                      if (layer.kind === 'draw') setCanvasMode('draw');
                      else setCanvasMode('select');
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                      padding: 10,
                      borderRadius: radius.md,
                      backgroundColor: isSelected ? colors.accentTint : colors.surfaceElevated,
                      borderWidth: 1,
                      borderColor: isSelected ? colors.gold : colors.border,
                      opacity: layer.visible ? 1 : 0.5,
                    }}>
                    {layer.kind === 'image' ? (
                      <Image
                        source={{ uri: layer.data.uri }}
                        style={{ width: 32, height: 32, borderRadius: 6 }}
                        contentFit="cover"
                      />
                    ) : (
                      <View
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: 6,
                          backgroundColor: colors.surface,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}>
                        <Text style={{ fontSize: 14, color: colors.text, fontWeight: '700' }}>
                          {icon}
                        </Text>
                      </View>
                    )}

                    <View style={{ flex: 1 }}>
                      <Text
                        numberOfLines={1}
                        style={[typography.caption, { color: colors.text, fontWeight: '700' }]}>
                        {layer.name}
                      </Text>
                      <Text style={[typography.micro, { color: colors.textSecondary }]}>
                        {subtitle}
                      </Text>
                    </View>

                    {/* Reorder ↑ / ↓ */}
                    <View style={{ flexDirection: 'row', gap: 4 }}>
                      <Pressable
                        onPress={() => moveLayer(layer.id, 'up')}
                        disabled={isTop}
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: 6,
                          backgroundColor: colors.surface,
                          borderWidth: 1,
                          borderColor: colors.border,
                          alignItems: 'center',
                          justifyContent: 'center',
                          opacity: isTop ? 0.3 : 1,
                        }}>
                        <Text style={{ color: colors.text, fontWeight: '700' }}>↑</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => moveLayer(layer.id, 'down')}
                        disabled={isBottom}
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: 6,
                          backgroundColor: colors.surface,
                          borderWidth: 1,
                          borderColor: colors.border,
                          alignItems: 'center',
                          justifyContent: 'center',
                          opacity: isBottom ? 0.3 : 1,
                        }}>
                        <Text style={{ color: colors.text, fontWeight: '700' }}>↓</Text>
                      </Pressable>

                      {/* Visibility Toggle */}
                      <Pressable
                        onPress={() => toggleLayerVisibility(layer.id)}
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: 6,
                          backgroundColor: colors.surface,
                          borderWidth: 1,
                          borderColor: colors.border,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}>
                        <Text style={{ fontSize: 12 }}>{layer.visible ? '👁' : '🚫'}</Text>
                      </Pressable>

                      {/* Duplicate */}
                      <Pressable
                        onPress={() => duplicateLayer(layer.id)}
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: 6,
                          backgroundColor: colors.surface,
                          borderWidth: 1,
                          borderColor: colors.border,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}>
                        <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 12 }}>
                          ⧉
                        </Text>
                      </Pressable>

                      {/* Delete */}
                      <Pressable
                        onPress={() => deleteLayer(layer.id)}
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: 6,
                          backgroundColor: colors.dangerTint,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}>
                        <Text style={{ color: colors.danger, fontWeight: '700', fontSize: 12 }}>
                          ✕
                        </Text>
                      </Pressable>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      ) : null}

      {/* TAB 1: FABRIC COLOR, GRADIENT & TEXTURE */}
      {activeTab === 'fabric' ? (
        <View style={cardStyle}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={[typography.cardTitle, { color: colors.text }]}>Hoodie Fabric Color</Text>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {(['solid', 'gradient'] as const).map((m) => (
                <Pressable
                  key={m}
                  onPress={() => setColorMode(m)}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 5,
                    borderRadius: radius.pill,
                    backgroundColor: colorMode === m ? colors.accent : colors.surfaceElevated,
                    borderWidth: 1,
                    borderColor: colorMode === m ? colors.accent : colors.border,
                  }}>
                  <Text
                    style={[
                      typography.micro,
                      { color: colorMode === m ? colors.onAccent : colors.textSecondary },
                    ]}>
                    {m === 'solid' ? 'Solid' : 'Gradient'}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          {colorMode === 'gradient' ? (
            <View style={{ gap: spacing.xs }}>
              <View style={{ flexDirection: 'row', gap: spacing.xs }}>
                {(
                  [
                    { id: 'primary', label: 'Color 1', hex: customHex },
                    { id: 'secondary', label: 'Color 2', hex: gradientEndHex },
                  ] as const
                ).map((stop) => (
                  <Pressable
                    key={stop.id}
                    onPress={() => {
                      setActiveStop(stop.id);
                      setHexInput(stop.hex);
                    }}
                    style={{
                      flex: 1,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      paddingVertical: 8,
                      borderRadius: radius.md,
                      backgroundColor: colors.surfaceElevated,
                      borderWidth: activeStop === stop.id ? 2 : 1,
                      borderColor: activeStop === stop.id ? colors.gold : colors.border,
                    }}>
                    <View
                      style={{
                        width: 16,
                        height: 16,
                        borderRadius: 8,
                        backgroundColor: stop.hex,
                        borderWidth: 1,
                        borderColor: colors.borderStrong,
                      }}
                    />
                    <Text style={[typography.caption, { color: colors.text, fontWeight: '700' }]}>
                      {stop.label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                {GRADIENT_PRESETS.map((gp) => (
                  <Pressable
                    key={gp.label}
                    onPress={() => {
                      setCustomHex(gp.c1);
                      setGradientEndHex(gp.c2);
                      setGradientAngle(gp.angle);
                    }}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: radius.pill,
                      backgroundColor: colors.surfaceElevated,
                      borderWidth: 1,
                      borderColor: colors.border,
                    }}>
                    <Text style={[typography.micro, { color: colors.textSecondary }]}>{gp.label}</Text>
                  </Pressable>
                ))}
              </ScrollView>

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={[typography.micro, { color: colors.textSecondary }]}>Angle:</Text>
                {GRADIENT_ANGLES.map((ang) => (
                  <Pressable
                    key={ang}
                    onPress={() => setGradientAngle(ang)}
                    style={{
                      paddingHorizontal: 9,
                      paddingVertical: 4,
                      borderRadius: radius.pill,
                      backgroundColor: gradientAngle === ang ? colors.accent : colors.surfaceElevated,
                    }}>
                    <Text
                      style={[
                        typography.micro,
                        { color: gradientAngle === ang ? colors.onAccent : colors.textSecondary },
                      ]}>
                      {ang}°
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {SPECTRUM_PALETTE.map((hex) => (
              <Pressable
                key={hex}
                onPress={() => applyActiveColor(hex)}
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 15,
                  backgroundColor: hex,
                  borderWidth: editingHex === hex ? 3 : 1,
                  borderColor: editingHex === hex ? colors.gold : colors.borderStrong,
                }}
              />
            ))}
          </View>

          <View style={{ gap: 4 }}>
            {(
              [
                { label: `R ${rgb.r}`, val: rgb.r, tint: '#FF6B7F', set: (r: number) => applyActiveColor(rgbToHex(r, rgb.g, rgb.b)) },
                { label: `G ${rgb.g}`, val: rgb.g, tint: '#4ADEA8', set: (g: number) => applyActiveColor(rgbToHex(rgb.r, g, rgb.b)) },
                { label: `B ${rgb.b}`, val: rgb.b, tint: '#60A5FA', set: (b: number) => applyActiveColor(rgbToHex(rgb.r, rgb.g, b)) },
              ] as const
            ).map((ch) => (
              <View key={ch.tint} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={[typography.micro, { color: ch.tint, width: 42 }]}>{ch.label}</Text>
                <Slider
                  style={{ flex: 1 }}
                  minimumValue={0}
                  maximumValue={255}
                  step={1}
                  value={ch.val}
                  onValueChange={ch.set}
                  minimumTrackTintColor={ch.tint}
                  maximumTrackTintColor={colors.border}
                  thumbTintColor={ch.tint}
                />
              </View>
            ))}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
              <View
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: radius.sm,
                  backgroundColor: editingHex,
                  borderWidth: 1,
                  borderColor: colors.borderStrong,
                }}
              />
              <TextInput
                value={hexInput}
                onChangeText={(t) => {
                  setHexInput(t);
                  if (/^#[0-9A-Fa-f]{6}$/.test(t.trim())) applyActiveColor(t.trim());
                }}
                placeholder="#141418"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="characters"
                style={{
                  flex: 1,
                  height: 36,
                  borderRadius: radius.sm,
                  backgroundColor: colors.surfaceElevated,
                  borderWidth: 1,
                  borderColor: colors.border,
                  paddingHorizontal: 10,
                  color: colors.text,
                  fontWeight: '700',
                }}
              />
            </View>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={[typography.micro, { color: colors.textSecondary }]}>FABRIC TEXTURE</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {FABRIC_PATTERNS.map((fp) => (
                <Pressable
                  key={fp.id}
                  onPress={() => setPattern(fp.id)}
                  style={{
                    paddingHorizontal: 11,
                    paddingVertical: 6,
                    borderRadius: radius.pill,
                    backgroundColor: pattern === fp.id ? colors.accent : colors.surfaceElevated,
                    borderWidth: 1,
                    borderColor: pattern === fp.id ? colors.accent : colors.border,
                  }}>
                  <Text
                    style={[
                      typography.micro,
                      { color: pattern === fp.id ? colors.onAccent : colors.textSecondary },
                    ]}>
                    {fp.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        </View>
      ) : null}

      {/* TAB 2: FREEHAND DRAWING STUDIO */}
      {activeTab === 'draw' ? (
        <View style={cardStyle}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <Text style={[typography.cardTitle, { color: colors.text }]}>
              {activeDrawLayer?.name || 'Brush'}
            </Text>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <Pressable
                onPress={createDrawLayer}
                style={{
                  paddingHorizontal: 10,
                  height: 30,
                  borderRadius: radius.sm,
                  backgroundColor: colors.surfaceElevated,
                  borderWidth: 1,
                  borderColor: colors.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: colors.text }}>+ Layer</Text>
              </Pressable>
              <Pressable
                onPress={undoLastStroke}
                style={{
                  paddingHorizontal: 10,
                  height: 30,
                  borderRadius: radius.sm,
                  backgroundColor: colors.surfaceElevated,
                  borderWidth: 1,
                  borderColor: colors.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: colors.textSecondary }}>
                  Undo
                </Text>
              </Pressable>
              <Pressable
                onPress={clearActiveDrawLayer}
                style={{
                  paddingHorizontal: 10,
                  height: 30,
                  borderRadius: radius.sm,
                  backgroundColor: colors.dangerTint,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: colors.danger }}>Clear</Text>
              </Pressable>
            </View>
          </View>

          {/* Clean Single-Line Segmented Brush Picker */}
          <View
            style={{
              flexDirection: 'row',
              backgroundColor: colors.surfaceElevated,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: colors.border,
              padding: 3,
              gap: 3,
            }}>
            {(
              [
                { id: 'marker', label: 'Marker' },
                { id: 'airbrush', label: 'Airbrush' },
                { id: 'neon', label: 'Neon' },
              ] as Array<{ id: BrushStyle; label: string }>
            ).map((bs) => {
              const active = brushStyle === bs.id;
              return (
                <Pressable
                  key={bs.id}
                  onPress={() => setBrushStyle(bs.id)}
                  style={{
                    flex: 1,
                    height: 34,
                    borderRadius: radius.sm,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: active ? colors.accent : 'transparent',
                  }}>
                  <Text
                    numberOfLines={1}
                    style={{
                      fontSize: 13,
                      fontWeight: '600',
                      color: active ? colors.onAccent : colors.textSecondary,
                    }}>
                    {bs.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {BRUSH_COLORS.map((hex) => (
              <Pressable
                key={hex}
                onPress={() => setBrushColor(hex)}
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 15,
                  backgroundColor: hex,
                  borderWidth: brushColor === hex ? 3 : 1,
                  borderColor: brushColor === hex ? colors.gold : colors.borderStrong,
                }}
              />
            ))}
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={[typography.micro, { color: colors.textSecondary, width: 64 }]}>
              Size: {brushWidth.toFixed(1)}
            </Text>
            <Slider
              style={{ flex: 1 }}
              minimumValue={0.6}
              maximumValue={9}
              step={0.2}
              value={brushWidth}
              onValueChange={setBrushWidth}
              minimumTrackTintColor={colors.gold}
              maximumTrackTintColor={colors.border}
              thumbTintColor={colors.gold}
            />
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={[typography.micro, { color: colors.textSecondary, width: 64 }]}>
              Opac: {Math.round(brushOpacity * 100)}%
            </Text>
            <Slider
              style={{ flex: 1 }}
              minimumValue={0.15}
              maximumValue={1}
              step={0.05}
              value={brushOpacity}
              onValueChange={setBrushOpacity}
              minimumTrackTintColor={colors.accent}
              maximumTrackTintColor={colors.border}
              thumbTintColor={colors.accent}
            />
          </View>
        </View>
      ) : null}

      {/* TAB 3: TYPOGRAPHY (16 FONTS) & SYMBOLS */}
      {activeTab === 'text' ? (
        <View style={cardStyle}>
          <Text style={[typography.cardTitle, { color: colors.text }]}>
            Typography ({HOODIE_FONTS.length} Fonts)
          </Text>

          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <TextInput
              value={selectedObject?.kind === 'text' ? selectedObject.content : draftText}
              onChangeText={(val) => {
                if (selectedObject?.kind === 'text') {
                  updateSelectedObject({ content: val });
                } else {
                  setDraftText(val);
                }
              }}
              placeholder="Write anything on your hoodie..."
              placeholderTextColor={colors.textMuted}
              style={{
                flex: 1,
                height: 40,
                borderRadius: radius.sm,
                backgroundColor: colors.surfaceElevated,
                borderWidth: 1,
                borderColor: colors.border,
                paddingHorizontal: 12,
                color: colors.text,
                fontWeight: '700',
              }}
            />
            <Pressable
              onPress={addTextLayer}
              style={{
                height: 40,
                paddingHorizontal: 14,
                borderRadius: radius.sm,
                backgroundColor: colors.accent,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Text style={[typography.caption, { color: colors.onAccent, fontWeight: '700' }]}>
                + Add Text
              </Text>
            </Pressable>
          </View>

          <Text style={[typography.micro, { color: colors.textSecondary }]}>CHOOSE FONT STYLE</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {HOODIE_FONTS.map((f) => {
              const activeFont = (selectedObject?.fontId ?? draftFontId) === f.id;
              return (
                <Pressable
                  key={f.id}
                  onPress={() => {
                    setDraftFontId(f.id);
                    if (selectedObject) updateSelectedObject({ fontId: f.id });
                  }}
                  style={{
                    minWidth: '47%',
                    flex: 1,
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                    borderRadius: radius.md,
                    backgroundColor: activeFont ? colors.accentTint : colors.surfaceElevated,
                    borderWidth: 1,
                    borderColor: activeFont ? colors.accent : colors.border,
                    gap: 2,
                  }}>
                  <Text
                    numberOfLines={1}
                    style={{
                      color: activeFont ? colors.accent : colors.text,
                      fontSize: 15,
                      fontWeight: f.fontWeight,
                      fontStyle: f.fontStyle,
                      fontFamily: f.fontFamily,
                      letterSpacing: Math.min(2.5, f.letterSpacing),
                    }}>
                    {f.sample}
                  </Text>
                  <Text style={[typography.micro, { color: colors.textMuted }]}>{f.label}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <Text style={[typography.micro, { color: colors.textSecondary }]}>COLOR:</Text>
            {BRUSH_COLORS.map((hex) => {
              const cur = selectedObject?.color ?? draftTextColor;
              return (
                <Pressable
                  key={hex}
                  onPress={() => {
                    setDraftTextColor(hex);
                    if (selectedObject) updateSelectedObject({ color: hex });
                  }}
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 12,
                    backgroundColor: hex,
                    borderWidth: cur === hex ? 2.5 : 1,
                    borderColor: cur === hex ? colors.gold : colors.borderStrong,
                  }}
                />
              );
            })}
          </View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {SYMBOLS.map((sym) => (
              <Pressable
                key={sym}
                onPress={() => addSymbolLayer(sym)}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: radius.sm,
                  backgroundColor: colors.surfaceElevated,
                  borderWidth: 1,
                  borderColor: colors.border,
                }}>
                <Text style={{ color: colors.text, fontWeight: '700' }}>{sym}</Text>
              </Pressable>
            ))}
          </View>

          {selectedObject && selectedLayer ? (
            <View
              style={{
                backgroundColor: colors.surfaceElevated,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: colors.gold,
                padding: spacing.sm,
                gap: 6,
              }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={[typography.micro, { color: colors.gold }]}>
                  SELECTED: &quot;{selectedObject.content}&quot;
                </Text>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Pressable onPress={() => duplicateLayer(selectedLayer.id)}>
                    <Text style={[typography.micro, { color: colors.accent }]}>DUPLICATE</Text>
                  </Pressable>
                  <Pressable onPress={() => deleteLayer(selectedLayer.id)}>
                    <Text style={[typography.micro, { color: colors.danger }]}>DELETE</Text>
                  </Pressable>
                </View>
              </View>

              {(
                [
                  { label: `Size ${selectedObject.size}`, min: 10, max: 72, step: 1, val: selectedObject.size, set: (size: number) => updateSelectedObject({ size }) },
                  { label: `Rot ${selectedObject.rotation}°`, min: -180, max: 180, step: 2, val: selectedObject.rotation, set: (rotation: number) => updateSelectedObject({ rotation }) },
                  { label: `X ${selectedObject.x}%`, min: 0, max: 100, step: 1, val: selectedObject.x, set: (x: number) => updateSelectedObject({ x }) },
                  { label: `Y ${selectedObject.y}%`, min: 0, max: 100, step: 1, val: selectedObject.y, set: (y: number) => updateSelectedObject({ y }) },
                ] as const
              ).map((sl) => (
                <View key={sl.label.split(' ')[0]} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={[typography.micro, { color: colors.textSecondary, width: 58 }]}>
                    {sl.label}
                  </Text>
                  <Slider
                    style={{ flex: 1 }}
                    minimumValue={sl.min}
                    maximumValue={sl.max}
                    step={sl.step}
                    value={sl.val}
                    onValueChange={sl.set}
                    minimumTrackTintColor={colors.accent}
                    maximumTrackTintColor={colors.border}
                    thumbTintColor={colors.accent}
                  />
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

      {/* TAB 4: MULTI-PHOTO UPLOAD */}
      {activeTab === 'photos' ? (
        <View style={cardStyle}>
          <Text style={[typography.cardTitle, { color: colors.text }]}>
            Photos ({imageCount})
          </Text>

          <BelliButton title="+ Upload Photo from Device" onPress={handleUploadPhoto} />

          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
            <TextInput
              value={customUrlInput}
              onChangeText={setCustomUrlInput}
              placeholder="Or paste image URL (https://...)"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              style={{
                flex: 1,
                height: 38,
                borderRadius: radius.sm,
                backgroundColor: colors.surfaceElevated,
                borderWidth: 1,
                borderColor: colors.border,
                paddingHorizontal: 10,
                color: colors.text,
                fontSize: 13,
              }}
            />
            <Pressable
              onPress={() => {
                const u = customUrlInput.trim();
                if (!u) return;
                addImageLayer(u, `URL ${imageCount + 1}`);
                setCustomUrlInput('');
              }}
              style={{
                height: 38,
                paddingHorizontal: 12,
                borderRadius: radius.sm,
                backgroundColor: colors.accentTint,
                borderWidth: 1,
                borderColor: colors.accent,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Text style={[typography.caption, { color: colors.accent, fontWeight: '700' }]}>
                + Add URL
              </Text>
            </Pressable>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {STARTER_PHOTOS.map((sp) => (
              <Pressable
                key={sp.label}
                onPress={() => addImageLayer(sp.url, sp.label)}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: radius.pill,
                  backgroundColor: colors.surfaceElevated,
                  borderWidth: 1,
                  borderColor: colors.border,
                }}>
                <Text style={[typography.micro, { color: colors.textSecondary }]}>+ {sp.label}</Text>
              </Pressable>
            ))}
          </ScrollView>

          {selectedImage && selectedLayer ? (
            <View
              style={{
                backgroundColor: colors.surfaceElevated,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: colors.gold,
                padding: spacing.sm,
                gap: 6,
              }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={[typography.micro, { color: colors.gold }]}>
                  EDIT PHOTO: {selectedLayer.name}
                </Text>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Pressable onPress={() => duplicateLayer(selectedLayer.id)}>
                    <Text style={[typography.micro, { color: colors.accent }]}>DUPLICATE</Text>
                  </Pressable>
                  <Pressable onPress={() => deleteLayer(selectedLayer.id)}>
                    <Text style={[typography.micro, { color: colors.danger }]}>DELETE</Text>
                  </Pressable>
                </View>
              </View>

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {MASK_MODES.map((m) => (
                  <Pressable
                    key={m.id}
                    onPress={() => updateSelectedImage({ maskStyle: m.id })}
                    style={{
                      paddingHorizontal: 9,
                      paddingVertical: 4,
                      borderRadius: radius.pill,
                      backgroundColor:
                        selectedImage.maskStyle === m.id ? colors.accent : colors.surface,
                      borderWidth: 1,
                      borderColor:
                        selectedImage.maskStyle === m.id ? colors.accent : colors.border,
                    }}>
                    <Text
                      style={[
                        typography.micro,
                        {
                          color:
                            selectedImage.maskStyle === m.id
                              ? colors.onAccent
                              : colors.textSecondary,
                        },
                      ]}>
                      {m.label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {(
                [
                  { label: `Scale ${Math.round(selectedImage.scale * 100)}%`, min: 0.15, max: 2.4, step: 0.05, val: selectedImage.scale, set: (s: number) => updateSelectedImage({ scale: s }) },
                  { label: `X ${selectedImage.x}%`, min: 0, max: 100, step: 1, val: selectedImage.x, set: (x: number) => updateSelectedImage({ x }) },
                  { label: `Y ${selectedImage.y}%`, min: 0, max: 100, step: 1, val: selectedImage.y, set: (y: number) => updateSelectedImage({ y }) },
                  { label: `Rot ${selectedImage.rotation}°`, min: -180, max: 180, step: 2, val: selectedImage.rotation, set: (rotation: number) => updateSelectedImage({ rotation }) },
                  { label: `Opac ${Math.round(selectedImage.opacity * 100)}%`, min: 0.1, max: 1, step: 0.05, val: selectedImage.opacity, set: (opacity: number) => updateSelectedImage({ opacity }) },
                ] as const
              ).map((sl) => (
                <View key={sl.label.split(' ')[0]} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={[typography.micro, { color: colors.textSecondary, width: 64 }]}>
                    {sl.label}
                  </Text>
                  <Slider
                    style={{ flex: 1 }}
                    minimumValue={sl.min}
                    maximumValue={sl.max}
                    step={sl.step}
                    value={sl.val}
                    onValueChange={sl.set}
                    minimumTrackTintColor={colors.accent}
                    maximumTrackTintColor={colors.border}
                    thumbTintColor={colors.accent}
                  />
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

      {/* TAB 5: PUBLISH TO MARKETPLACE / ORDER FOR MYSELF */}
      {activeTab === 'publish' ? (
        <View style={cardStyle}>
          <Text style={[typography.cardTitle, { color: colors.text }]}>
            Publish or Order
          </Text>

          <BelliInput
            label="Hoodie Name"
            placeholder="Midnight Wave Custom"
            value={title}
            onChangeText={(text) => {
              setTitle(text);
              if (publishFieldErrors.title) {
                setPublishFieldErrors((prev) => ({ ...prev, title: undefined }));
              }
            }}
            error={publishFieldErrors.title}
          />

          <View style={{ gap: 4 }}>
            <BelliInput
              label="Description (optional)"
              placeholder="Tell buyers about your design: inspiration, vibe, fit..."
              value={hoodieDescription}
              onChangeText={setHoodieDescription}
              multiline
              numberOfLines={4}
              maxLength={DESCRIPTION_MAX}
              textAlignVertical="top"
              style={{ minHeight: 96, paddingTop: 12 }}
            />
            <Text
              style={[
                typography.caption,
                { color: colors.textMuted, alignSelf: 'flex-end', fontVariant: ['tabular-nums'] },
              ]}>
              {hoodieDescription.length}/{DESCRIPTION_MAX}
            </Text>
          </View>

          <View
            style={{
              backgroundColor: colors.surfaceElevated,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: colors.border,
              paddingHorizontal: spacing.sm + 2,
              paddingVertical: spacing.sm,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}>
            <Text style={[typography.micro, { color: colors.textSecondary }]}>AVAILABLE SIZES</Text>
            <Text style={[typography.caption, { color: colors.text, fontWeight: '700' }]}>
              All Sizes (XS – XXL) · Auto
            </Text>
          </View>

          <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-end' }}>
            <View style={{ flex: 1 }}>
              <BelliInput
                label="Retail Price (€)"
                placeholder="35"
                keyboardType="decimal-pad"
                value={retailPrice}
                onChangeText={(text) => {
                  setRetailPrice(text);
                  if (publishFieldErrors.price) {
                    setPublishFieldErrors((prev) => ({ ...prev, price: undefined }));
                  }
                }}
                error={publishFieldErrors.price}
              />
            </View>
            <View style={{ flex: 1.4, gap: 6 }}>
              <Text style={[typography.micro, { color: colors.gold }]}>CREATOR ROYALTY (FIXED)</Text>
              <View
                style={{
                  height: 44,
                  borderRadius: radius.md,
                  paddingHorizontal: spacing.sm,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: colors.warningTint,
                  borderWidth: 1,
                  borderColor: colors.gold,
                }}>
                <Text
                  style={[
                    typography.caption,
                    { color: colors.gold, fontWeight: '700' },
                  ]}>
                  10% (+{(((Number(retailPrice.replace(',', '.')) || 35) * 10) / 100).toFixed(2)} € / sale)
                </Text>
              </View>
            </View>
          </View>

          {syncError ? (
            <View
              style={{
                backgroundColor: colors.dangerTint,
                borderRadius: radius.md,
                padding: spacing.sm,
                borderWidth: 1,
                borderColor: colors.danger,
              }}>
              <Text style={[typography.caption, { color: colors.danger }]}>{syncError}</Text>
            </View>
          ) : null}

          {publishNotice ? (
            <View
              style={{
                backgroundColor: colors.accentTint,
                borderRadius: radius.md,
                padding: spacing.sm,
                borderWidth: 1,
                borderColor: colors.accent,
                gap: 6,
              }}>
              <Text style={[typography.caption, { color: colors.accent, fontWeight: '700' }]}>
                ✦ {publishNotice}
              </Text>
              <View style={{ flexDirection: 'row', gap: spacing.md }}>
                <Pressable onPress={() => router.push('/(tabs)')}>
                  <Text style={[typography.micro, { color: colors.gold }]}>OPEN STORE →</Text>
                </Pressable>
                <Pressable onPress={() => router.push('/(tabs)/bag')}>
                  <Text style={[typography.micro, { color: colors.text }]}>OPEN BAG →</Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          <View style={{ gap: spacing.xs }}>
            <BelliButton
              title={
                Number.isFinite(Number(retailPrice.trim().replace(',', '.'))) &&
                Number(retailPrice.trim().replace(',', '.')) > 0
                  ? `Publish to Store & Earn ${royaltyPercent}% (${Number(retailPrice.trim().replace(',', '.')).toFixed(2)} €)`
                  : `Publish to Store & Earn ${royaltyPercent}%`
              }
              loading={syncMutation.isPending}
              onPress={() => {
                setSyncError(null);
                setPublishNotice(null);
                const check = validateStudioPublishForm({ title, price: retailPrice });
                setPublishFieldErrors(check.errors);
                if (!check.isValid) return;
                syncMutation.mutate('publish');
              }}
            />
            <BelliButton
              title={
                Number.isFinite(Number(retailPrice.trim().replace(',', '.'))) &&
                Number(retailPrice.trim().replace(',', '.')) > 0
                  ? `Order for Myself — Add to Bag (${Number(retailPrice.trim().replace(',', '.')).toFixed(2)} €)`
                  : 'Order for Myself — Add to Bag'
              }
              variant="secondary"
              loading={syncMutation.isPending}
              onPress={() => {
                setSyncError(null);
                setPublishNotice(null);
                const check = validateStudioPublishForm({ title, price: retailPrice });
                setPublishFieldErrors(check.errors);
                if (!check.isValid) return;
                syncMutation.mutate('bag');
              }}
            />
          </View>
        </View>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={process.env.EXPO_OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          ref={scrollViewRef}
          scrollEnabled={!isCanvasInteracting}
          keyboardShouldPersistTaps="handled"
          onScrollEndDrag={refreshCanvasMeasure}
          onMomentumScrollEnd={refreshCanvasMeasure}
          contentContainerStyle={{
            padding: spacing.md,
            gap: spacing.md,
            maxWidth: 1120,
            width: '100%',
            alignSelf: 'center',
          }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View>
              <Text style={[typography.micro, { color: colors.gold }]}>✦ WAVIE CREATOR STUDIO</Text>
              <Text style={[typography.screenTitle, { color: colors.text }]}>
                Design Your Hoodie
              </Text>
            </View>
            <Pressable
              onPress={() => {
                setLayers([INITIAL_DRAW_LAYER]);
                setSelectedLayerId(INITIAL_DRAW_LAYER.id);
                setPattern('solid');
                setColorMode('solid');
                setCustomHex('#141418');
              }}
              style={{
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: radius.pill,
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.border,
              }}>
              <Text style={[typography.micro, { color: colors.textSecondary }]}>Reset Canvas</Text>
            </Pressable>
          </View>

          <View
            style={{
              flexDirection: isWide ? 'row' : 'column',
              alignItems: isWide ? 'flex-start' : 'stretch',
              gap: spacing.lg,
            }}>
            {canvasColumn}
            {toolsColumn}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
