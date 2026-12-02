import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  GestureResponderEvent,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import Slider from '@react-native-community/slider';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BelliButton, BelliInput } from '@/components/belli-ui';
import { useAuth } from '@/context/auth-context';
import { useBag } from '@/context/bag-context';
import { saveHoodieToProjectStorage } from '@/services/hoodie-storage';
import { createNhostProduct } from '@/services/nhost';
import { radius, spacing, typography, useBelliColors } from '@/theme';
import {
  BRUSH_ART_MASK_SVG,
  generateAiHoodieDesign,
  HoodieObjectLayer,
  HoodiePattern,
  HoodiePrintStyle,
  VINTAGE_POSTER_MASK_SVG,
} from '@/utils/ai-designer';
import { renderHoodieToPngBase64 } from '@/utils/render-hoodie-canvas';

export type { HoodiePattern };

const ARTWORK_PRESETS = [
  {
    label: 'Cosmic Purple',
    url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=600&q=80',
    palette: ['#2A164D', '#7A42F4', '#F472B6'],
  },
  {
    label: 'Starlight Wave',
    url: 'https://images.unsplash.com/photo-1579783902614-a3fb3927b6a5?auto=format&fit=crop&w=600&q=80',
    palette: ['#182238', '#D97706', '#38BDF8'],
  },
  {
    label: 'Neon Gradient',
    url: 'https://images.unsplash.com/photo-1557672172-298e090bd0f1?auto=format&fit=crop&w=600&q=80',
    palette: ['#3B123C', '#EC4899', '#F59E0B'],
  },
];

const GRADIENT_PRESETS = [
  { label: 'Wavie Dusk', c1: '#1B1438', c2: '#8B72FF', angle: 135 },
  { label: 'Cyber Neon', c1: '#0F172A', c2: '#EC4899', angle: 135 },
  { label: 'Lava Ember', c1: '#2A0B12', c2: '#EA580C', angle: 180 },
  { label: 'Ocean Ice', c1: '#0C2D48', c2: '#38BDF8', angle: 90 },
  { label: 'Emerald Night', c1: '#0A2E20', c2: '#10B981', angle: 135 },
];

const SPECTRUM_PALETTE = [
  '#141418',
  '#2D2A3E',
  '#F7F5F0',
  '#9EA1A8',
  '#6E56CF',
  '#8B72FF',
  '#4F46E5',
  '#1D2942',
  '#0284C7',
  '#38BDF8',
  '#0D9488',
  '#1E4631',
  '#16A34A',
  '#84CC16',
  '#F7C948',
  '#F59E0B',
  '#EA580C',
  '#C62828',
  '#E11D48',
  '#E44B8D',
  '#C026D3',
  '#7E22CE',
  '#4E342E',
  '#78350F',
];

const PATTERNS: Array<{ id: HoodiePattern; label: string }> = [
  { id: 'solid', label: 'Solid' },
  { id: 'aurora', label: 'Aurora Glow' },
  { id: 'grid', label: 'Cyber Grid' },
  { id: 'speckle', label: 'Starlight' },
  { id: 'acid', label: 'Acid Wash' },
];

const OBJECT_SYMBOLS = ['✦', '✧', '✴', '❖', '◈', '✕', '///', '☉'] as const;
const OBJECT_ZONES = [
  { label: 'Hood', x: 50, y: 18 },
  { label: 'Left Sleeve', x: 20, y: 52 },
  { label: 'Right Sleeve', x: 80, y: 52 },
  { label: 'Chest', x: 50, y: 42 },
  { label: 'Pocket', x: 50, y: 74 },
] as const;

const OBJECT_COLORS = ['#FAF7F2', '#141418', '#8B72FF', '#F7B93E', '#FF6B7F', '#38BDF8'] as const;
const GRADIENT_ANGLES = [0, 45, 90, 135, 180] as const;
const SIZES = ['XS', 'S', 'M', 'L', 'XL'] as const;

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

export default function CustomHoodieStudioScreen() {
  const colors = useBelliColors();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { accessToken, user } = useAuth();
  const { addToBag } = useBag();

  // Creator Marketplace pricing & royalty settings
  const [printStyle, setPrintStyle] = useState<HoodiePrintStyle>('brush-art');
  const [retailPrice, setRetailPrice] = useState<string>('35');
  const [royaltyPercent, setRoyaltyPercent] = useState<number>(15);
  const [publishNotice, setPublishNotice] = useState<string | null>(null);
  const [showAiKeyInput, setShowAiKeyInput] = useState(false);
  const [aiApiKey, setAiApiKey] = useState<string>(() => {
    if (process.env.EXPO_OS === 'web' && typeof window !== 'undefined') {
      return window.localStorage.getItem('wavie_ai_key') || '';
    }
    return '';
  });
  const [aiStatusNote, setAiStatusNote] = useState<{
    isWarning?: boolean;
    text: string;
  } | null>(null);

  // Solid & Gradient hoodie colors
  const [colorMode, setColorMode] = useState<'solid' | 'gradient'>('solid');
  const [activeStop, setActiveStop] = useState<'primary' | 'secondary'>('primary');
  const [customHex, setCustomHex] = useState<string>('#141418');
  const [gradientEndHex, setGradientEndHex] = useState<string>('#8B72FF');
  const [gradientAngle, setGradientAngle] = useState<number>(135);
  const [hexInput, setHexInput] = useState<string>('#141418');

  const [pattern, setPattern] = useState<HoodiePattern>('solid');
  const [patternAccentHex, setPatternAccentHex] = useState<string>('#8B72FF');
  const [eyedropperMode, setEyedropperMode] = useState<boolean>(false);
  const [showEyedropperInfo, setShowEyedropperInfo] = useState<boolean>(false);
  const [aiMatchedSwatches, setAiMatchedSwatches] = useState<string[]>(
    ARTWORK_PRESETS[0].palette
  );
  const [aiPrompt, setAiPrompt] = useState<string>('');
  const [aiLoading, setAiLoading] = useState<boolean>(false);

  // All-over hoodie objects (text, patches, icons across hood, sleeves, torso, pocket)
  const [objects, setObjects] = useState<HoodieObjectLayer[]>([]);
  const [selectedObjectId, setSelectedObjectId] = useState<string | null>(null);
  const [newTextValue, setNewTextValue] = useState<string>('WAVIE');

  // Artwork photo placement across entire hoodie
  const [selectedSize, setSelectedSize] = useState<string>('M');
  const [position, setPosition] = useState<'front' | 'back'>('front');
  const [scale, setScale] = useState(0.78);
  const [artX, setArtX] = useState(50);
  const [artY, setArtY] = useState(46);
  const [title, setTitle] = useState('My Custom Wavie Hoodie');
  const [artUrl, setArtUrl] = useState<string | null>(null);
  const [artBase64, setArtBase64] = useState<string | undefined>(undefined);
  const [syncError, setSyncError] = useState<string | null>(null);

  const editingHex = colorMode === 'gradient' && activeStop === 'secondary' ? gradientEndHex : customHex;
  const rgb = useMemo(() => hexToRgb(editingHex), [editingHex]);
  const selectedObject = useMemo(
    () => objects.find((o) => o.id === selectedObjectId) ?? null,
    [objects, selectedObjectId]
  );

  const applyActiveColor = (nextHex: string) => {
    const upper = nextHex.toUpperCase();
    if (colorMode === 'gradient' && activeStop === 'secondary') {
      setGradientEndHex(upper);
    } else {
      setCustomHex(upper);
    }
    setHexInput(upper);
  };

  useEffect(() => {
    setHexInput(editingHex);
  }, [editingHex]);

  // Screen EyeDropper or artwork pixel sampler
  const handleScreenEyedropper = async () => {
    if (
      process.env.EXPO_OS === 'web' &&
      typeof window !== 'undefined' &&
      'EyeDropper' in window
    ) {
      try {
        const EyeDropperCtor = (
          window as unknown as {
            EyeDropper: new () => { open: () => Promise<{ sRGBHex: string }> };
          }
        ).EyeDropper;
        const dropper = new EyeDropperCtor();
        const result = await dropper.open();
        if (result?.sRGBHex) {
          applyActiveColor(result.sRGBHex);
          return;
        }
      } catch {
        return;
      }
    }
    setEyedropperMode((v) => !v);
  };

  const handleSampleFromArtwork = (e: GestureResponderEvent) => {
    if (!eyedropperMode || !artUrl) return;
    const { locationX, locationY } = e.nativeEvent;
    const boxSize = Math.round(92 * scale);
    const normX = Math.max(0, Math.min(1, (locationX || boxSize / 2) / boxSize));
    const normY = Math.max(0, Math.min(1, (locationY || boxSize / 2) / boxSize));

    if (process.env.EXPO_OS === 'web' && typeof document !== 'undefined') {
      const img = new window.Image();
      img.crossOrigin = 'Anonymous';
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = 64;
          canvas.height = 64;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, 64, 64);
            const px = Math.min(63, Math.floor(normX * 64));
            const py = Math.min(63, Math.floor(normY * 64));
            const data = ctx.getImageData(px, py, 1, 1).data;
            applyActiveColor(rgbToHex(data[0], data[1], data[2]));
            setEyedropperMode(false);
            return;
          }
        } catch {
          // CORS fallback
        }
        applyActiveColor(aiMatchedSwatches[0] || '#6E56CF');
        setEyedropperMode(false);
      };
      img.onerror = () => {
        applyActiveColor(aiMatchedSwatches[0] || '#6E56CF');
        setEyedropperMode(false);
      };
      img.src = artUrl;
      return;
    }

    applyActiveColor(aiMatchedSwatches[0] || '#6E56CF');
    setEyedropperMode(false);
  };

  // AI Auto-Match Hoodie Color (and gradient) to Artwork Image
  const handleAiMatchToImage = async () => {
    if (!artUrl) {
      Alert.alert('No Image Selected', 'Select or upload a print image first to match its color.');
      return;
    }
    setAiLoading(true);
    try {
      let edgeHex = customHex;
      let centerHex = gradientEndHex;
      let contrastHex = '#8B72FF';

      if (process.env.EXPO_OS === 'web' && typeof document !== 'undefined') {
        await new Promise<void>((resolve) => {
          const img = new window.Image();
          img.crossOrigin = 'Anonymous';
          img.onload = () => {
            try {
              const size = 32;
              const canvas = document.createElement('canvas');
              canvas.width = size;
              canvas.height = size;
              const ctx = canvas.getContext('2d');
              if (ctx) {
                ctx.drawImage(img, 0, 0, size, size);
                const data = ctx.getImageData(0, 0, size, size).data;
                let rEdge = 0;
                let gEdge = 0;
                let bEdge = 0;
                let edgeCount = 0;
                let rCenter = 0;
                let gCenter = 0;
                let bCenter = 0;
                let centerCount = 0;

                for (let y = 0; y < size; y++) {
                  for (let x = 0; x < size; x++) {
                    const idx = (y * size + x) * 4;
                    const isEdge = x <= 2 || x >= size - 3 || y <= 2 || y >= size - 3;
                    if (isEdge) {
                      rEdge += data[idx];
                      gEdge += data[idx + 1];
                      bEdge += data[idx + 2];
                      edgeCount++;
                    } else if (x >= 10 && x <= 22 && y >= 10 && y <= 22) {
                      rCenter += data[idx];
                      gCenter += data[idx + 1];
                      bCenter += data[idx + 2];
                      centerCount++;
                    }
                  }
                }

                if (edgeCount > 0) {
                  edgeHex = rgbToHex(
                    Math.min(255, (rEdge / edgeCount) * 1.06),
                    Math.min(255, (gEdge / edgeCount) * 1.06),
                    Math.min(255, (bEdge / edgeCount) * 1.06)
                  );
                }
                if (centerCount > 0) {
                  centerHex = rgbToHex(
                    rCenter / centerCount,
                    gCenter / centerCount,
                    bCenter / centerCount
                  );
                }
                const eRgb = hexToRgb(edgeHex);
                contrastHex = rgbToHex(255 - eRgb.r, 255 - eRgb.g, 255 - eRgb.b);
              }
            } catch {
              // ignore CORS taint
            }
            resolve();
          };
          img.onerror = () => resolve();
          img.src = artUrl;
        });
      }

      setAiMatchedSwatches([edgeHex, centerHex, contrastHex]);
      setColorMode('gradient');
      setCustomHex(edgeHex);
      setGradientEndHex(centerHex);
      setGradientAngle(135);
      setPatternAccentHex(contrastHex);
      setPattern('aurora');
    } finally {
      setAiLoading(false);
    }
  };

  // Helper: sample edge (background) & center (accent) colors directly from an image URL
  const sampleImageColors = async (
    url: string
  ): Promise<{ edgeHex: string; accentHex: string; contrastHex: string } | null> => {
    if (process.env.EXPO_OS !== 'web' || typeof document === 'undefined') return null;
    return new Promise((resolve) => {
      const img = new window.Image();
      img.crossOrigin = 'Anonymous';
      img.onload = () => {
        try {
          const size = 32;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (!ctx) return resolve(null);
          ctx.drawImage(img, 0, 0, size, size);
          const data = ctx.getImageData(0, 0, size, size).data;

          let rEdge = 0,
            gEdge = 0,
            bEdge = 0,
            edgeCount = 0;
          let rCenter = 0,
            gCenter = 0,
            bCenter = 0,
            centerCount = 0;

          for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
              const idx = (y * size + x) * 4;
              const isEdge = x <= 2 || x >= size - 3 || y <= 2 || y >= size - 3;
              if (isEdge) {
                rEdge += data[idx];
                gEdge += data[idx + 1];
                bEdge += data[idx + 2];
                edgeCount++;
              } else if (x >= 10 && x <= 22 && y >= 10 && y <= 22) {
                rCenter += data[idx];
                gCenter += data[idx + 1];
                bCenter += data[idx + 2];
                centerCount++;
              }
            }
          }

          if (!edgeCount) return resolve(null);
          const rE = rEdge / edgeCount;
          const gE = gEdge / edgeCount;
          const bE = bEdge / edgeCount;
          const edgeHex = rgbToHex(rE, gE, bE);
          const accentHex = centerCount
            ? rgbToHex(rCenter / centerCount, gCenter / centerCount, bCenter / centerCount)
            : rgbToHex(Math.min(255, rE + 40), Math.min(255, gE + 40), Math.min(255, bE + 40));
          const luma = 0.299 * rE + 0.587 * gE + 0.114 * bE;
          const contrastHex = luma > 145 ? '#141418' : '#FAF7F2';
          resolve({ edgeHex, accentHex, contrastHex });
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = url;
    });
  };

  // AI Full-Hoodie Generator: fetches artwork, samples its REAL colors, and styles the entire hoodie to match!
  const handleAiPromptGenerate = async () => {
    if (!aiPrompt.trim()) {
      Alert.alert('Enter an AI Prompt', 'Describe the hoodie theme you want AI to design.');
      return;
    }
    setAiLoading(true);
    try {
      const data = await generateAiHoodieDesign(aiPrompt.trim(), aiApiKey.trim() || undefined);
      setArtBase64(undefined);
      setArtUrl(data.artworkUrl);
      setPrintStyle(data.printStyle);
      setPosition(data.position);

      if (data.needsApiKey) {
        setAiStatusNote({
          isWarning: true,
          text: 'Real Generative AI key not set — showing fallback preview. Tap "⚙ AI Key" above and paste a free Gemini (AIza...) or HuggingFace (hf_...) key so AI invents & draws 100% original hoodie designs from scratch.',
        });
      } else if (data.provider && data.provider !== 'Fallback Stock Preview') {
        setAiStatusNote({
          isWarning: false,
          text: `✦ ${data.provider}: ${data.artDirectionNote || 'Generated original hoodie artwork from scratch.'}`,
        });
      } else {
        setAiStatusNote(null);
      }

      // Keep crisp editorial cream/heather base for brush-art & vintage-poster (like studio streetwear!),
      // and sample artwork colors for minimal-emblem / all-over harmony.
      const sampled = data.artworkUrl ? await sampleImageColors(data.artworkUrl) : null;
      const useSampledBase = data.printStyle === 'minimal-emblem' || data.printStyle === 'all-over';
      const finalPrimary = useSampledBase && sampled ? sampled.edgeHex : data.primaryHex;
      const finalSecondary = useSampledBase && sampled ? sampled.accentHex : data.secondaryHex;
      const finalContrast = useSampledBase && sampled ? sampled.contrastHex : data.contrastHex;

      setColorMode(data.useGradient ? 'gradient' : 'solid');
      setCustomHex(finalPrimary);
      setGradientEndHex(finalSecondary);
      setGradientAngle(data.gradientAngle);
      setPatternAccentHex(finalContrast);
      setPattern(data.pattern);
      setArtX(50);
      setArtY(data.printStyle === 'vintage-poster' ? 50 : 46);
      setScale(data.printStyle === 'vintage-poster' ? 1.0 : 0.96);
      setObjects(
        data.objects.map((o) => ({
          ...o,
          color: o.fontStyle === 'script' ? '#FAF7F0' : finalContrast,
        }))
      );
      setSelectedObjectId(null);
      setAiMatchedSwatches(
        sampled
          ? [sampled.edgeHex, sampled.accentHex, finalPrimary]
          : [finalPrimary, finalSecondary, finalContrast]
      );
      if (data.suggestedTitle) {
        setTitle(data.suggestedTitle);
      }
    } catch (err) {
      Alert.alert(
        'AI Studio Error',
        err instanceof Error ? err.message : 'Could not generate AI design.'
      );
    } finally {
      setAiLoading(false);
    }
  };

  // All-Over Object helpers
  const addTextObject = () => {
    const clean = newTextValue.trim() || 'WAVIE';
    const next: HoodieObjectLayer = {
      id: `obj-${Date.now()}`,
      kind: 'text',
      content: clean.slice(0, 18),
      x: 50,
      y: 74,
      size: 16,
      rotation: 0,
      color: '#FAF7F2',
    };
    setObjects((prev) => [...prev, next]);
    setSelectedObjectId(next.id);
  };

  const addSymbolObject = (symbol: string) => {
    const next: HoodieObjectLayer = {
      id: `obj-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      kind: 'symbol',
      content: symbol,
      x: objects.length % 2 === 0 ? 20 : 80,
      y: 52,
      size: 22,
      rotation: 0,
      color: '#F7B93E',
    };
    setObjects((prev) => [...prev, next]);
    setSelectedObjectId(next.id);
  };

  const updateSelectedObject = (patch: Partial<HoodieObjectLayer>) => {
    if (!selectedObjectId) return;
    setObjects((prev) =>
      prev.map((item) => (item.id === selectedObjectId ? { ...item, ...patch } : item))
    );
  };

  const removeSelectedObject = () => {
    if (!selectedObjectId) return;
    setObjects((prev) => prev.filter((item) => item.id !== selectedObjectId));
    setSelectedObjectId(null);
  };

  const syncMutation = useMutation({
    mutationFn: async (mode: 'bag' | 'publish') => {
      const parsedPrice = Math.max(15, Number(retailPrice.replace(',', '.')) || 35);
      if (mode === 'publish' && !user) {
        throw new Error('Sign in to publish your hoodie design and earn royalties on your account.');
      }

      const pRgb = hexToRgb(customHex);
      const sRgb = colorMode === 'gradient' ? hexToRgb(gradientEndHex) : null;

      // 1. Render complete hoodie preview PNG (color/gradient + pattern + artwork + objects + folds)
      const hoodieImageBase64 = await renderHoodieToPngBase64({
        position,
        printStyle,
        colorMode,
        primaryHex: customHex,
        secondaryHex: gradientEndHex,
        gradientAngle,
        pattern,
        patternAccentHex,
        artUrl,
        artX,
        artY,
        artScale: scale,
        objects,
      });

      const colorSummary =
        colorMode === 'gradient'
          ? `Gradient ${customHex} RGB(${pRgb.r},${pRgb.g},${pRgb.b}) → ${gradientEndHex} RGB(${sRgb?.r},${sRgb?.g},${sRgb?.b}) at ${gradientAngle}°`
          : `Solid ${customHex} RGB(${pRgb.r},${pRgb.g},${pRgb.b})`;

      const creatorUsername = user?.email?.split('@')[0] || user?.displayName || 'creator';
      const description =
        mode === 'publish'
          ? `Community Creator Hoodie by @${creatorUsername} (${royaltyPercent}% creator royalty). ${selectedSize}, ${position} print, pattern: ${pattern}. ${colorSummary}.`
          : `Personal Custom Hoodie (${selectedSize}, ${position} print, pattern: ${pattern}). ${colorSummary}. ${objects.length} custom layer(s).`;

      // 2. Save hoodie PNG + artwork PNG + metadata.json in public/storage/hoodies/<id>/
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
        artwork_x: artX,
        artwork_y: artY,
        artwork_scale: scale,
        selected_size: selectedSize,
        objects_json: objects,
        hoodieImageBase64,
        artworkBase64: artBase64,
        artworkUrl: artBase64 ? undefined : artUrl,
        creator_id: user?.id ?? null,
        creator_username: creatorUsername,
        creator_name: user?.displayName ?? 'Wavie Creator',
        royalty_percent: mode === 'publish' ? royaltyPercent : 0,
        is_community_design: mode === 'publish',
      });

      // 3. Also persist full RGB + design metadata into Nhost Postgres if signed in
      if (accessToken && !accessToken.startsWith('wavie-vip-token-')) {
        await createNhostProduct(accessToken, {
          title: saved.product.title,
          brand: saved.product.brand,
          category: saved.product.category,
          price: saved.product.price,
          stock: saved.product.stock,
          description: saved.product.description,
          image: saved.product.image,
          artwork_image: saved.product.artwork_image,
          featured: true,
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
          artwork_x: artX,
          artwork_y: artY,
          artwork_scale: scale,
          selected_size: selectedSize,
          objects_json: objects,
        }).catch(() => {});
      }

      return { ...saved, mode };
    },
    onSuccess: ({ product, mode }) => {
      queryClient.invalidateQueries({ queryKey: ['nhost-products'] });
      if (mode === 'bag') {
        addToBag(product, selectedSize);
        setPublishNotice(`"${product.title}" saved and added to your bag!`);
        if (process.env.EXPO_OS !== 'web') {
          Alert.alert('Added to Bag ✦', `"${product.title}" was saved and added to your bag.`, [
            { text: 'View Bag', onPress: () => router.push('/(tabs)/bag') },
            { text: 'Stay Here', style: 'cancel' },
          ]);
        }
      } else {
        const earnedEach = ((Number(product.price) * royaltyPercent) / 100).toFixed(2);
        setPublishNotice(
          `Published "${product.title}" to Marketplace! You earn +${earnedEach} € (${royaltyPercent}%) on every sale.`
        );
        if (process.env.EXPO_OS !== 'web') {
          Alert.alert(
            'Published to Wavie Store ✦',
            `"${product.title}" is now live! You will earn +${earnedEach} € (${royaltyPercent}%) per sale.`,
            [{ text: 'View Store', onPress: () => router.push('/(tabs)') }]
          );
        }
      }
    },
    onError: (err) => {
      setSyncError(err instanceof Error ? err.message : 'Failed to save custom hoodie.');
    },
  });

  const handleUploadArt = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission Required', 'Allow photo library access to upload your print.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.75,
      base64: true,
    });

    if (!result.canceled && result.assets[0]) {
      setArtUrl(result.assets[0].uri);
      setArtBase64(result.assets[0].base64 ?? undefined);
    }
  };

  const gradientBackgroundStyle =
    colorMode === 'gradient'
      ? ({
          backgroundColor: customHex,
          experimental_backgroundImage: `linear-gradient(${gradientAngle}deg, ${customHex} 0%, ${gradientEndHex} 100%)`,
          ...(process.env.EXPO_OS === 'web'
            ? {
                backgroundImage: `linear-gradient(${gradientAngle}deg, ${customHex} 0%, ${gradientEndHex} 100%)`,
              }
            : {}),
        } as Record<string, unknown>)
      : { backgroundColor: customHex };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={process.env.EXPO_OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          contentContainerStyle={{ padding: spacing.md, gap: spacing.lg, paddingBottom: spacing.xxl }}
          keyboardShouldPersistTaps="handled">
          <View style={{ gap: 2 }}>
            <Text style={[typography.micro, { color: colors.accent }]}>
              ✦ WAVIE FULL-HOODIE AI STUDIO
            </Text>
            <Text style={[typography.screenTitle, { color: colors.text }]}>
              Design Your Hoodie
            </Text>
            <Text style={[typography.caption, { color: colors.textSecondary }]}>
              Solid & Gradient · All-Over Objects · Saved to Project Storage & DB
            </Text>
          </View>

          {/* Live Full-Hoodie Mockup Canvas (Everything inside is clipped to the exact hoodie silhouette!) */}
          <View
            style={{
              backgroundColor: colors.surface,
              borderRadius: radius.xl,
              borderWidth: 1,
              borderColor: colors.border,
              padding: spacing.lg,
              alignItems: 'center',
              gap: spacing.md,
            }}>
            <View
              style={{
                width: '100%',
                maxWidth: 310,
                aspectRatio: 1,
                borderRadius: radius.xl,
                backgroundColor: '#F4F3F8',
                borderWidth: 1,
                borderColor: eyedropperMode ? colors.gold : colors.borderStrong,
                alignItems: 'center',
                justifyContent: 'center',
                position: 'relative',
                overflow: 'hidden',
              }}>
              {/* Layer 1: Full-Hoodie Base Fill (Solid OR Linear Gradient!) */}
              <View
                style={[
                  {
                    position: 'absolute',
                    width: '96%',
                    height: '96%',
                  },
                  gradientBackgroundStyle,
                ]}
              />

              {/* Layer 2: Smooth All-Over Fabric Texture (Clipped cleanly inside hoodie by cutout) */}
              {pattern !== 'solid' ? (
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    width: '96%',
                    height: '96%',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  {pattern === 'aurora' ? (
                    <View
                      style={
                        {
                          width: '100%',
                          height: '100%',
                          opacity: 0.32,
                          ...(process.env.EXPO_OS === 'web'
                            ? {
                                backgroundImage: `radial-gradient(circle at 30% 30%, ${patternAccentHex} 0%, transparent 55%), radial-gradient(circle at 75% 70%, ${patternAccentHex} 0%, transparent 50%)`,
                              }
                            : { backgroundColor: patternAccentHex, opacity: 0.14 }),
                        } as Record<string, unknown>
                      }
                    />
                  ) : null}
                  {pattern === 'acid' ? (
                    <View
                      style={
                        {
                          width: '100%',
                          height: '100%',
                          opacity: 0.28,
                          ...(process.env.EXPO_OS === 'web'
                            ? {
                                backgroundImage: `radial-gradient(ellipse at 25% 40%, ${patternAccentHex} 0%, transparent 45%), radial-gradient(ellipse at 70% 35%, rgba(255,255,255,0.35) 0%, transparent 40%), radial-gradient(ellipse at 50% 78%, ${patternAccentHex} 0%, transparent 48%)`,
                              }
                            : { backgroundColor: patternAccentHex, opacity: 0.12 }),
                        } as Record<string, unknown>
                      }
                    />
                  ) : null}
                  {pattern === 'grid' ? (
                    <View
                      style={{
                        width: '100%',
                        height: '100%',
                        opacity: 0.14,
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

              {/* Layer 3: Creative Print Artwork (All-Over / Brush Art / Vintage Poster / Minimal) */}
              {artUrl ? (
                printStyle === 'all-over' ? (
                  <Pressable
                    onPress={handleSampleFromArtwork}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      right: 0,
                      bottom: 0,
                      overflow: 'hidden',
                    }}>
                    <Image
                      source={{ uri: artUrl }}
                      style={{ width: '100%', height: '100%', opacity: 0.98 }}
                      contentFit="cover"
                    />
                  </Pressable>
                ) : (
                  <Pressable
                    onPress={handleSampleFromArtwork}
                    style={[
                      {
                        position: 'absolute',
                        left: `${artX}%`,
                        top: `${artY}%`,
                        width: Math.round(
                          (printStyle === 'vintage-poster'
                            ? 106
                            : printStyle === 'brush-art'
                              ? 122
                              : 96) * scale
                        ),
                        height: Math.round(
                          (printStyle === 'vintage-poster'
                            ? 148
                            : printStyle === 'brush-art'
                              ? 122
                              : 96) * scale
                        ),
                        marginLeft: -Math.round(
                          ((printStyle === 'vintage-poster'
                            ? 106
                            : printStyle === 'brush-art'
                              ? 122
                              : 96) *
                            scale) /
                            2
                        ),
                        marginTop: -Math.round(
                          ((printStyle === 'vintage-poster'
                            ? 148
                            : printStyle === 'brush-art'
                              ? 122
                              : 96) *
                            scale) /
                            2
                        ),
                        overflow: 'hidden',
                        borderWidth: eyedropperMode ? 2 : 0,
                        borderColor: colors.gold,
                      },
                      process.env.EXPO_OS === 'web' && !eyedropperMode
                        ? ({
                            maskImage:
                              printStyle === 'brush-art'
                                ? BRUSH_ART_MASK_SVG
                                : printStyle === 'vintage-poster'
                                  ? VINTAGE_POSTER_MASK_SVG
                                  : 'radial-gradient(ellipse 68% 68% at 50% 50%, black 52%, transparent 96%)',
                            WebkitMaskImage:
                              printStyle === 'brush-art'
                                ? BRUSH_ART_MASK_SVG
                                : printStyle === 'vintage-poster'
                                  ? VINTAGE_POSTER_MASK_SVG
                                  : 'radial-gradient(ellipse 68% 68% at 50% 50%, black 52%, transparent 96%)',
                            maskSize: '100% 100%',
                            WebkitMaskSize: '100% 100%',
                            maskRepeat: 'no-repeat',
                            WebkitMaskRepeat: 'no-repeat',
                          } as Record<string, unknown>)
                        : { borderRadius: printStyle === 'vintage-poster' ? 8 : 26 },
                    ]}>
                    <Image
                      source={{ uri: artUrl }}
                      style={{ width: '100%', height: '100%', opacity: 0.96 }}
                      contentFit="cover"
                    />
                  </Pressable>
                )
              ) : null}

              {/* Layer 4: All-Over Custom Objects & Expressive Typography */}
              {objects.map((obj) => {
                const isSelected = obj.id === selectedObjectId;
                const isScript = obj.fontStyle === 'script';
                return (
                  <Pressable
                    key={obj.id}
                    onPress={() => setSelectedObjectId(isSelected ? null : obj.id)}
                    style={{
                      position: 'absolute',
                      left: `${obj.x}%`,
                      top: `${obj.y}%`,
                      transform: [
                        { translateX: '-50%' as unknown as number },
                        { translateY: '-50%' as unknown as number },
                        { rotate: `${obj.rotation}deg` },
                      ],
                      paddingHorizontal: 5,
                      paddingVertical: 2,
                      borderRadius: 6,
                      borderWidth: isSelected ? 1.5 : 0,
                      borderColor: colors.gold,
                      backgroundColor: isSelected ? 'rgba(11,10,16,0.4)' : 'transparent',
                    }}>
                    <Text
                      style={{
                        color: obj.color,
                        fontSize: obj.size,
                        fontWeight: isScript ? '700' : obj.kind === 'text' ? '900' : '700',
                        fontStyle: isScript ? 'italic' : 'normal',
                        fontFamily: isScript ? 'Georgia' : undefined,
                        letterSpacing: isScript ? 0.5 : obj.kind === 'text' ? 1.5 : 0,
                        textAlign: 'center',
                        textShadowColor: isScript ? 'rgba(0,0,0,0.48)' : 'transparent',
                        textShadowOffset: isScript ? { width: 0, height: 2 } : { width: 0, height: 0 },
                        textShadowRadius: isScript ? 5 : 0,
                      }}>
                      {obj.content}
                    </Text>
                  </Pressable>
                );
              })}

              {/* Layer 5: Inverted Cutout Mask (Clips Gradient, Pattern & All Objects strictly inside Hoodie!) */}
              <View
                pointerEvents="none"
                style={{ position: 'absolute', width: '96%', height: '96%' }}>
                <Image
                  source={
                    position === 'front'
                      ? require('../../../assets/images/mockup/hoodie-front-cutout.png')
                      : require('../../../assets/images/mockup/hoodie-back-cutout.png')
                  }
                  style={{ width: '100%', height: '100%' }}
                  contentFit="contain"
                />
              </View>

              {/* Layer 6: Realistic Folds, Pocket, Seams & Studio Shadows ON TOP */}
              <View
                pointerEvents="none"
                style={{ position: 'absolute', width: '96%', height: '96%' }}>
                <Image
                  source={
                    position === 'front'
                      ? require('../../../assets/images/mockup/hoodie-front-shade.png')
                      : require('../../../assets/images/mockup/hoodie-back-shade.png')
                  }
                  style={{ width: '100%', height: '100%' }}
                  contentFit="contain"
                />
              </View>

              {eyedropperMode ? (
                <View
                  style={{
                    position: 'absolute',
                    top: 10,
                    backgroundColor: colors.warningTint,
                    borderWidth: 1,
                    borderColor: colors.gold,
                    paddingHorizontal: 12,
                    paddingVertical: 4,
                    borderRadius: radius.pill,
                  }}>
                  <Text style={[typography.micro, { color: colors.gold }]}>
                    💧 TAP ON THE PRINT TO PICK PIXEL COLOR
                  </Text>
                </View>
              ) : null}

              <View
                style={{
                  position: 'absolute',
                  bottom: 10,
                  right: 12,
                  backgroundColor: 'rgba(11,10,16,0.78)',
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                  borderRadius: radius.pill,
                }}>
                <Text style={[typography.micro, { color: '#FAF7F2' }]}>
                  {position.toUpperCase()} · {selectedSize} ·{' '}
                  {colorMode === 'gradient' ? 'GRADIENT' : customHex}
                </Text>
              </View>
            </View>

            <Text style={[typography.caption, { color: colors.textSecondary, textAlign: 'center' }]}>
              {colorMode === 'gradient' ? (
                <>
                  Gradient: <Text style={{ color: colors.text, fontWeight: '700' }}>{customHex}</Text> →{' '}
                  <Text style={{ color: colors.text, fontWeight: '700' }}>{gradientEndHex}</Text> ({gradientAngle}°)
                </>
              ) : (
                <>
                  Color: <Text style={{ color: colors.text, fontWeight: '700' }}>{customHex}</Text> · RGB({rgb.r}, {rgb.g}, {rgb.b})
                </>
              )}
            </Text>

            {/* 1-Tap Creative Print Style Switcher */}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 }}>
              {(
                [
                  { id: 'all-over', label: 'Full All-Over' },
                  { id: 'brush-art', label: 'Brush Art' },
                  { id: 'vintage-poster', label: 'Vintage Poster' },
                  { id: 'minimal-emblem', label: 'Minimal' },
                ] as { id: HoodiePrintStyle; label: string }[]
              ).map((st) => {
                const active = printStyle === st.id;
                return (
                  <Pressable
                    key={st.id}
                    onPress={() => setPrintStyle(st.id)}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 6,
                      borderRadius: radius.pill,
                      backgroundColor: active ? colors.accent : colors.surface,
                      borderWidth: 1,
                      borderColor: active ? colors.accent : colors.border,
                    }}>
                    <Text
                      style={[
                        typography.micro,
                        { color: active ? colors.onAccent : colors.textSecondary },
                      ]}>
                      {st.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* AI Full-Hoodie Designer Card */}
          <View
            style={{
              backgroundColor: colors.surface,
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: colors.borderStrong,
              padding: spacing.md,
              gap: spacing.sm,
            }}>
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: spacing.xs,
              }}>
              <Text style={[typography.micro, { color: colors.gold }]}>
                ✦ AI FULL-HOODIE DESIGNER
              </Text>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <Pressable
                  onPress={() => setShowAiKeyInput((v) => !v)}
                  style={{
                    paddingHorizontal: spacing.sm + 2,
                    paddingVertical: 5,
                    borderRadius: radius.pill,
                    backgroundColor: aiApiKey ? colors.warningTint : colors.surfaceElevated,
                    borderWidth: 1,
                    borderColor: aiApiKey ? colors.gold : colors.border,
                  }}>
                  <Text
                    style={[
                      typography.caption,
                      { color: aiApiKey ? colors.gold : colors.textSecondary, fontWeight: '700' },
                    ]}>
                    {aiApiKey ? '⚙ AI Key ✓' : '⚙ AI Key'}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={handleAiMatchToImage}
                  disabled={aiLoading}
                  style={{
                    paddingHorizontal: spacing.sm + 4,
                    paddingVertical: 5,
                    borderRadius: radius.pill,
                    backgroundColor: colors.accentTint,
                    borderWidth: 1,
                    borderColor: colors.accent,
                  }}>
                  <Text style={[typography.caption, { color: colors.accent, fontWeight: '700' }]}>
                    {aiLoading ? 'Analyzing...' : '✦ Auto-Match to Image'}
                  </Text>
                </Pressable>
              </View>
            </View>

            {showAiKeyInput ? (
              <View
                style={{
                  backgroundColor: colors.surfaceElevated,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: colors.border,
                  padding: spacing.sm,
                  gap: 6,
                }}>
                <Text style={[typography.micro, { color: colors.textSecondary }]}>
                  PASTE GEMINI (AIza...), HUGGINGFACE FLUX (hf_...), OR OPENAI (sk-...) KEY
                </Text>
                <TextInput
                  value={aiApiKey}
                  onChangeText={(val) => {
                    setAiApiKey(val);
                    if (process.env.EXPO_OS === 'web' && typeof window !== 'undefined') {
                      window.localStorage.setItem('wavie_ai_key', val.trim());
                    }
                  }}
                  placeholder="AIza... / hf_... / sk-..."
                  placeholderTextColor={colors.textMuted}
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={{
                    height: 38,
                    borderRadius: radius.sm,
                    backgroundColor: colors.surface,
                    borderWidth: 1,
                    borderColor: colors.border,
                    paddingHorizontal: 10,
                    color: colors.text,
                    fontSize: 13,
                  }}
                />
                <Text style={[typography.micro, { color: colors.textMuted }]}>
                  Free Gemini key: aistudio.google.com · Free FLUX key: huggingface.co/settings/tokens
                </Text>
              </View>
            ) : null}

            <BelliInput
              label="Prompt AI to invent & draw a unique hoodie design"
              placeholder="e.g. ocean wave sunset, cyberpunk samurai, floral vintage..."
              value={aiPrompt}
              onChangeText={setAiPrompt}
            />

            <BelliButton
              title={aiLoading ? 'AI Inventing Hoodie Design...' : '✦ Generate Original Hoodie with AI'}
              variant="secondary"
              loading={aiLoading}
              onPress={handleAiPromptGenerate}
            />

            {aiStatusNote ? (
              <View
                style={{
                  padding: spacing.sm,
                  borderRadius: radius.sm,
                  backgroundColor: aiStatusNote.isWarning ? colors.warningTint : colors.accentTint,
                  borderWidth: 1,
                  borderColor: aiStatusNote.isWarning ? colors.gold : colors.accent,
                }}>
                <Text
                  style={[
                    typography.micro,
                    { color: aiStatusNote.isWarning ? colors.gold : colors.accent },
                  ]}>
                  {aiStatusNote.text}
                </Text>
              </View>
            ) : null}

            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: spacing.xs,
                marginTop: 2,
              }}>
              <Text style={[typography.caption, { color: colors.textSecondary }]}>AI Palette:</Text>
              {aiMatchedSwatches.map((hex, i) => (
                <Pressable
                  key={`${hex}-${i}`}
                  onPress={() => applyActiveColor(hex)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    paddingHorizontal: 8,
                    paddingVertical: 4,
                    borderRadius: radius.pill,
                    backgroundColor: colors.surfaceElevated,
                    borderWidth: 1,
                    borderColor: editingHex === hex ? colors.gold : colors.border,
                  }}>
                  <View
                    style={{
                      width: 14,
                      height: 14,
                      borderRadius: 7,
                      backgroundColor: hex,
                      borderWidth: 1,
                      borderColor: 'rgba(255,255,255,0.25)',
                    }}
                  />
                  <Text style={[typography.micro, { color: colors.text }]}>{hex}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          {/* 1. Solid / Gradient, RGB, Palette & Eyedropper Card */}
          <View
            style={{
              backgroundColor: colors.surface,
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: colors.border,
              padding: spacing.md,
              gap: spacing.md,
            }}>
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: spacing.xs,
              }}>
              <Text style={[typography.cardTitle, { color: colors.text }]}>
                1. Hoodie Color & Gradient
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Pressable
                  onPress={handleScreenEyedropper}
                  style={{
                    paddingHorizontal: spacing.sm + 4,
                    paddingVertical: 6,
                    borderRadius: radius.pill,
                    backgroundColor: eyedropperMode ? colors.warningTint : colors.accentTint,
                    borderWidth: 1,
                    borderColor: eyedropperMode ? colors.gold : colors.accent,
                  }}>
                  <Text
                    style={[
                      typography.caption,
                      { color: eyedropperMode ? colors.gold : colors.accent, fontWeight: '700' },
                    ]}>
                    💧 {eyedropperMode ? 'Tap Print Active' : 'Eyedropper'}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setShowEyedropperInfo((v) => !v)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Eyedropper info"
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: radius.pill,
                    backgroundColor: showEyedropperInfo ? colors.accent : colors.surfaceElevated,
                    borderWidth: 1,
                    borderColor: showEyedropperInfo ? colors.accent : colors.borderStrong,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Text
                    style={{
                      color: showEyedropperInfo ? colors.onAccent : colors.textSecondary,
                      fontSize: 13,
                      fontWeight: '800',
                    }}>
                    i
                  </Text>
                </Pressable>
              </View>
            </View>

            {showEyedropperInfo ? (
              <View
                style={{
                  backgroundColor: colors.surfaceElevated,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: colors.borderStrong,
                  padding: spacing.sm + 4,
                  gap: 4,
                }}>
                <Text style={[typography.caption, { color: colors.text, fontWeight: '700' }]}>
                  How Eyedropper works
                </Text>
                <Text style={[typography.caption, { color: colors.textSecondary }]}>
                  Samples an exact pixel color from your print artwork (or anywhere on screen in desktop browsers) and applies that RGB color to the active hoodie color stop.
                </Text>
              </View>
            ) : null}

            {/* Solid vs Gradient Switcher */}
            <View style={{ flexDirection: 'row', gap: spacing.xs }}>
              {(['solid', 'gradient'] as const).map((mode) => {
                const active = colorMode === mode;
                return (
                  <Pressable
                    key={mode}
                    onPress={() => setColorMode(mode)}
                    style={{
                      flex: 1,
                      paddingVertical: 8,
                      borderRadius: radius.pill,
                      alignItems: 'center',
                      backgroundColor: active ? colors.accent : colors.surfaceElevated,
                      borderWidth: 1,
                      borderColor: active ? colors.accent : colors.border,
                    }}>
                    <Text
                      style={[
                        typography.caption,
                        { color: active ? colors.onAccent : colors.textSecondary, fontWeight: '700' },
                      ]}>
                      {mode === 'solid' ? 'Solid Color' : '✦ Gradient Hoodie'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Gradient Controls (Color 1 / Color 2 / Angle / Presets) */}
            {colorMode === 'gradient' ? (
              <View style={{ gap: spacing.sm }}>
                <View style={{ flexDirection: 'row', gap: spacing.xs }}>
                  <Pressable
                    onPress={() => setActiveStop('primary')}
                    style={{
                      flex: 1,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      paddingVertical: 8,
                      borderRadius: radius.md,
                      backgroundColor: colors.surfaceElevated,
                      borderWidth: activeStop === 'primary' ? 2 : 1,
                      borderColor: activeStop === 'primary' ? colors.gold : colors.border,
                    }}>
                    <View
                      style={{
                        width: 18,
                        height: 18,
                        borderRadius: 9,
                        backgroundColor: customHex,
                        borderWidth: 1,
                        borderColor: colors.borderStrong,
                      }}
                    />
                    <Text style={[typography.caption, { color: colors.text, fontWeight: '700' }]}>
                      Color 1
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => setActiveStop('secondary')}
                    style={{
                      flex: 1,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      paddingVertical: 8,
                      borderRadius: radius.md,
                      backgroundColor: colors.surfaceElevated,
                      borderWidth: activeStop === 'secondary' ? 2 : 1,
                      borderColor: activeStop === 'secondary' ? colors.gold : colors.border,
                    }}>
                    <View
                      style={{
                        width: 18,
                        height: 18,
                        borderRadius: 9,
                        backgroundColor: gradientEndHex,
                        borderWidth: 1,
                        borderColor: colors.borderStrong,
                      }}
                    />
                    <Text style={[typography.caption, { color: colors.text, fontWeight: '700' }]}>
                      Color 2
                    </Text>
                  </Pressable>
                </View>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: spacing.xs }}>
                  {GRADIENT_PRESETS.map((gp) => (
                    <Pressable
                      key={gp.label}
                      onPress={() => {
                        setCustomHex(gp.c1);
                        setGradientEndHex(gp.c2);
                        setGradientAngle(gp.angle);
                      }}
                      style={{
                        paddingHorizontal: spacing.sm + 4,
                        paddingVertical: 6,
                        borderRadius: radius.pill,
                        backgroundColor: colors.surfaceElevated,
                        borderWidth: 1,
                        borderColor: colors.border,
                      }}>
                      <Text style={[typography.caption, { color: colors.textSecondary, fontWeight: '600' }]}>
                        {gp.label}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <Text style={[typography.caption, { color: colors.textSecondary }]}>Angle:</Text>
                  {GRADIENT_ANGLES.map((ang) => {
                    const active = gradientAngle === ang;
                    return (
                      <Pressable
                        key={ang}
                        onPress={() => setGradientAngle(ang)}
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 4,
                          borderRadius: radius.pill,
                          backgroundColor: active ? colors.accent : colors.surfaceElevated,
                          borderWidth: 1,
                          borderColor: active ? colors.accent : colors.border,
                        }}>
                        <Text
                          style={[
                            typography.micro,
                            { color: active ? colors.onAccent : colors.textSecondary },
                          ]}>
                          {ang}°
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {/* Spectrum Palette Bar */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
              {SPECTRUM_PALETTE.map((hex) => {
                const active = editingHex.toUpperCase() === hex.toUpperCase();
                return (
                  <Pressable
                    key={hex}
                    onPress={() => applyActiveColor(hex)}
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: radius.pill,
                      backgroundColor: hex,
                      borderWidth: active ? 3 : 1,
                      borderColor: active ? colors.gold : colors.borderStrong,
                    }}
                  />
                );
              })}
            </ScrollView>

            {/* RGB Sliders + HEX Input */}
            <View style={{ gap: spacing.xs }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <Text style={[typography.caption, { color: '#FF6B7F', width: 48, fontWeight: '700' }]}>
                  R: {rgb.r}
                </Text>
                <Slider
                  style={{ flex: 1 }}
                  minimumValue={0}
                  maximumValue={255}
                  step={1}
                  value={rgb.r}
                  onValueChange={(r) => applyActiveColor(rgbToHex(r, rgb.g, rgb.b))}
                  minimumTrackTintColor="#FF6B7F"
                  maximumTrackTintColor={colors.border}
                  thumbTintColor="#FF6B7F"
                />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <Text style={[typography.caption, { color: '#4ADEA8', width: 48, fontWeight: '700' }]}>
                  G: {rgb.g}
                </Text>
                <Slider
                  style={{ flex: 1 }}
                  minimumValue={0}
                  maximumValue={255}
                  step={1}
                  value={rgb.g}
                  onValueChange={(g) => applyActiveColor(rgbToHex(rgb.r, g, rgb.b))}
                  minimumTrackTintColor="#4ADEA8"
                  maximumTrackTintColor={colors.border}
                  thumbTintColor="#4ADEA8"
                />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <Text style={[typography.caption, { color: '#60A5FA', width: 48, fontWeight: '700' }]}>
                  B: {rgb.b}
                </Text>
                <Slider
                  style={{ flex: 1 }}
                  minimumValue={0}
                  maximumValue={255}
                  step={1}
                  value={rgb.b}
                  onValueChange={(b) => applyActiveColor(rgbToHex(rgb.r, rgb.g, b))}
                  minimumTrackTintColor="#60A5FA"
                  maximumTrackTintColor={colors.border}
                  thumbTintColor="#60A5FA"
                />
              </View>

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: 4 }}>
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: radius.sm,
                    backgroundColor: editingHex,
                    borderWidth: 1,
                    borderColor: colors.borderStrong,
                  }}
                />
                <TextInput
                  value={hexInput}
                  onChangeText={(text) => {
                    setHexInput(text);
                    if (/^#[0-9A-Fa-f]{6}$/.test(text.trim())) {
                      applyActiveColor(text.trim());
                    }
                  }}
                  placeholder="#141418"
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="characters"
                  maxLength={7}
                  style={{
                    flex: 1,
                    height: 38,
                    borderRadius: radius.sm,
                    backgroundColor: colors.surfaceElevated,
                    borderWidth: 1,
                    borderColor: colors.border,
                    paddingHorizontal: spacing.sm + 2,
                    color: colors.text,
                    fontWeight: '700',
                  }}
                />
              </View>
            </View>

            {/* Hoodie Fabric Pattern Selector */}
            <View style={{ gap: spacing.xs }}>
              <Text style={[typography.caption, { color: colors.textSecondary, fontWeight: '700' }]}>
                All-Over Fabric Pattern
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: spacing.xs }}>
                {PATTERNS.map((p) => {
                  const active = pattern === p.id;
                  return (
                    <Pressable
                      key={p.id}
                      onPress={() => setPattern(active ? 'solid' : p.id)}
                      style={{
                        paddingHorizontal: spacing.md,
                        paddingVertical: 6,
                        borderRadius: radius.pill,
                        backgroundColor: active ? colors.accent : colors.surfaceElevated,
                        borderWidth: 1,
                        borderColor: active ? colors.accent : colors.border,
                      }}>
                      <Text
                        style={[
                          typography.caption,
                          { color: active ? colors.onAccent : colors.textSecondary, fontWeight: '700' },
                        ]}>
                        {p.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          </View>

          {/* 2. All-Over Objects & Layers Editor (Hood, Sleeves, Chest, Pocket) */}
          <View
            style={{
              backgroundColor: colors.surface,
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: colors.border,
              padding: spacing.md,
              gap: spacing.md,
            }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={[typography.cardTitle, { color: colors.text }]}>
                2. All-Over Objects ({objects.length})
              </Text>
              {objects.length > 0 ? (
                <Pressable
                  onPress={() => {
                    setObjects([]);
                    setSelectedObjectId(null);
                  }}>
                  <Text style={[typography.caption, { color: colors.danger, fontWeight: '700' }]}>
                    Clear All
                  </Text>
                </Pressable>
              ) : null}
            </View>

            {/* Add Text */}
            <View style={{ flexDirection: 'row', gap: spacing.xs, alignItems: 'center' }}>
              <TextInput
                value={newTextValue}
                onChangeText={setNewTextValue}
                placeholder="WAVIE / 2026"
                placeholderTextColor={colors.textMuted}
                style={{
                  flex: 1,
                  height: 40,
                  borderRadius: radius.sm,
                  backgroundColor: colors.surfaceElevated,
                  borderWidth: 1,
                  borderColor: colors.border,
                  paddingHorizontal: spacing.sm + 2,
                  color: colors.text,
                  fontWeight: '700',
                }}
              />
              <Pressable
                onPress={addTextObject}
                style={{
                  paddingHorizontal: spacing.md,
                  height: 40,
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

            {/* Add Symbol Patches */}
            <View style={{ gap: spacing.xs }}>
              <Text style={[typography.caption, { color: colors.textSecondary }]}>
                Tap to place patch/icon on hoodie:
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {OBJECT_SYMBOLS.map((sym) => (
                  <Pressable
                    key={sym}
                    onPress={() => addSymbolObject(sym)}
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: radius.md,
                      backgroundColor: colors.surfaceElevated,
                      borderWidth: 1,
                      borderColor: colors.border,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Text style={{ fontSize: 18, color: colors.text }}>{sym}</Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {/* Active Layers List */}
            {objects.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: spacing.xs }}>
                {objects.map((obj) => {
                  const active = obj.id === selectedObjectId;
                  return (
                    <Pressable
                      key={obj.id}
                      onPress={() => setSelectedObjectId(active ? null : obj.id)}
                      style={{
                        paddingHorizontal: spacing.sm + 4,
                        paddingVertical: 6,
                        borderRadius: radius.pill,
                        backgroundColor: active ? colors.accentTint : colors.surfaceElevated,
                        borderWidth: 1,
                        borderColor: active ? colors.gold : colors.border,
                      }}>
                      <Text style={[typography.caption, { color: colors.text, fontWeight: '700' }]}>
                        {obj.content}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}

            {/* Selected Object Controls (Move anywhere on Hoodie: Hood, Sleeves, Chest, Pocket) */}
            {selectedObject ? (
              <View
                style={{
                  backgroundColor: colors.surfaceElevated,
                  borderRadius: radius.md,
                  padding: spacing.sm + 4,
                  gap: spacing.sm,
                  borderWidth: 1,
                  borderColor: colors.borderStrong,
                }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={[typography.caption, { color: colors.gold, fontWeight: '700' }]}>
                    Editing: “{selectedObject.content}”
                  </Text>
                  <Pressable onPress={removeSelectedObject}>
                    <Text style={[typography.caption, { color: colors.danger, fontWeight: '700' }]}>
                      Remove
                    </Text>
                  </Pressable>
                </View>

                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {OBJECT_ZONES.map((z) => (
                    <Pressable
                      key={z.label}
                      onPress={() => updateSelectedObject({ x: z.x, y: z.y })}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: radius.pill,
                        backgroundColor: colors.surface,
                        borderWidth: 1,
                        borderColor: colors.border,
                      }}>
                      <Text style={[typography.micro, { color: colors.textSecondary }]}>
                        {z.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <Text style={[typography.caption, { color: colors.textSecondary, width: 52 }]}>
                    X: {selectedObject.x}%
                  </Text>
                  <Slider
                    style={{ flex: 1 }}
                    minimumValue={8}
                    maximumValue={92}
                    step={1}
                    value={selectedObject.x}
                    onValueChange={(x) => updateSelectedObject({ x })}
                    minimumTrackTintColor={colors.accent}
                    maximumTrackTintColor={colors.border}
                    thumbTintColor={colors.accent}
                  />
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <Text style={[typography.caption, { color: colors.textSecondary, width: 52 }]}>
                    Y: {selectedObject.y}%
                  </Text>
                  <Slider
                    style={{ flex: 1 }}
                    minimumValue={10}
                    maximumValue={86}
                    step={1}
                    value={selectedObject.y}
                    onValueChange={(y) => updateSelectedObject({ y })}
                    minimumTrackTintColor={colors.accent}
                    maximumTrackTintColor={colors.border}
                    thumbTintColor={colors.accent}
                  />
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <Text style={[typography.caption, { color: colors.textSecondary, width: 52 }]}>
                    Size: {selectedObject.size}
                  </Text>
                  <Slider
                    style={{ flex: 1 }}
                    minimumValue={12}
                    maximumValue={44}
                    step={1}
                    value={selectedObject.size}
                    onValueChange={(size) => updateSelectedObject({ size })}
                    minimumTrackTintColor={colors.accent}
                    maximumTrackTintColor={colors.border}
                    thumbTintColor={colors.accent}
                  />
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <Text style={[typography.caption, { color: colors.textSecondary, width: 52 }]}>
                    Rot: {selectedObject.rotation}°
                  </Text>
                  <Slider
                    style={{ flex: 1 }}
                    minimumValue={-45}
                    maximumValue={45}
                    step={3}
                    value={selectedObject.rotation}
                    onValueChange={(rotation) => updateSelectedObject({ rotation })}
                    minimumTrackTintColor={colors.accent}
                    maximumTrackTintColor={colors.border}
                    thumbTintColor={colors.accent}
                  />
                </View>

                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  <Text style={[typography.caption, { color: colors.textSecondary }]}>Color:</Text>
                  {OBJECT_COLORS.map((hex) => (
                    <Pressable
                      key={hex}
                      onPress={() => updateSelectedObject({ color: hex })}
                      style={{
                        width: 24,
                        height: 24,
                        borderRadius: 12,
                        backgroundColor: hex,
                        borderWidth: selectedObject.color === hex ? 2.5 : 1,
                        borderColor: selectedObject.color === hex ? colors.gold : colors.borderStrong,
                      }}
                    />
                  ))}
                </View>
              </View>
            ) : null}
          </View>

          {syncError ? (
            <View
              style={{
                backgroundColor: colors.dangerTint,
                borderRadius: radius.md,
                padding: spacing.md,
                borderWidth: 1,
                borderColor: colors.danger,
              }}>
              <Text style={[typography.caption, { color: colors.danger }]}>{syncError}</Text>
            </View>
          ) : null}

          {/* 3. Size & Print Side */}
          <View style={{ flexDirection: 'row', gap: spacing.md, flexWrap: 'wrap' }}>
            <View style={{ flex: 1, minWidth: 180, gap: spacing.xs }}>
              <Text style={[typography.caption, { color: colors.textSecondary, fontWeight: '700' }]}>
                3. Size
              </Text>
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                {SIZES.map((s) => {
                  const active = selectedSize === s;
                  return (
                    <Pressable
                      key={s}
                      onPress={() => setSelectedSize(s)}
                      style={{
                        minWidth: 38,
                        height: 36,
                        borderRadius: radius.sm,
                        borderWidth: 1,
                        borderColor: active ? colors.accent : colors.border,
                        backgroundColor: active ? colors.accent : colors.surface,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}>
                      <Text
                        style={[
                          typography.caption,
                          { color: active ? colors.onAccent : colors.text, fontWeight: '700' },
                        ]}>
                        {s}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={{ gap: spacing.xs }}>
              <Text style={[typography.caption, { color: colors.textSecondary, fontWeight: '700' }]}>
                4. Side
              </Text>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {(['front', 'back'] as const).map((pos) => {
                  const active = position === pos;
                  return (
                    <Pressable
                      key={pos}
                      onPress={() => setPosition(pos)}
                      style={{
                        paddingHorizontal: spacing.md,
                        height: 36,
                        borderRadius: radius.sm,
                        borderWidth: 1,
                        borderColor: active ? colors.accent : colors.border,
                        backgroundColor: active ? colors.accent : colors.surface,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}>
                      <Text
                        style={[
                          typography.caption,
                          { color: active ? colors.onAccent : colors.text, fontWeight: '700' },
                        ]}>
                        {pos === 'front' ? 'Front' : 'Back'}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>

          {/* 5. Print Image Upload / Presets + Position */}
          <View style={{ gap: spacing.xs }}>
            <Text style={[typography.caption, { color: colors.textSecondary, fontWeight: '700' }]}>
              5. Upload Photo Print or Pick Preset (tap again to clear)
            </Text>
            <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
              <Pressable
                onPress={handleUploadArt}
                style={{
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.sm,
                  borderRadius: radius.pill,
                  backgroundColor: colors.accentTint,
                  borderWidth: 1,
                  borderColor: colors.accent,
                }}>
                <Text style={[typography.caption, { color: colors.accent, fontWeight: '700' }]}>
                  + Upload Image
                </Text>
              </Pressable>
              {ARTWORK_PRESETS.map((preset) => {
                const active = !artBase64 && artUrl === preset.url;
                return (
                  <Pressable
                    key={preset.label}
                    onPress={() => {
                      if (active) {
                        setArtUrl(null);
                        setArtBase64(undefined);
                        return;
                      }
                      setArtBase64(undefined);
                      setArtUrl(preset.url);
                      setAiMatchedSwatches(preset.palette);
                    }}
                    style={{
                      paddingHorizontal: spacing.md,
                      paddingVertical: spacing.sm,
                      borderRadius: radius.pill,
                      backgroundColor: active ? colors.accent : colors.surface,
                      borderWidth: 1,
                      borderColor: active ? colors.accent : colors.border,
                    }}>
                    <Text
                      style={[
                        typography.caption,
                        { color: active ? colors.onAccent : colors.textSecondary, fontWeight: '600' },
                      ]}>
                      {preset.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {artUrl ? (
            <View
              style={{
                backgroundColor: colors.surface,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: colors.border,
                padding: spacing.md,
                gap: spacing.xs,
              }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={[typography.caption, { color: colors.textSecondary, fontWeight: '600' }]}>
                  Photo Print Scale & Position
                </Text>
                <Text style={[typography.caption, { color: colors.accent, fontWeight: '700' }]}>
                  {Math.round(scale * 100)}%
                </Text>
              </View>
              <Slider
                minimumValue={0.45}
                maximumValue={1.15}
                step={0.05}
                value={scale}
                onValueChange={setScale}
                minimumTrackTintColor={colors.accent}
                maximumTrackTintColor={colors.border}
                thumbTintColor={colors.accent}
              />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <Text style={[typography.caption, { color: colors.textSecondary, width: 46 }]}>
                  X: {artX}%
                </Text>
                <Slider
                  style={{ flex: 1 }}
                  minimumValue={20}
                  maximumValue={80}
                  step={1}
                  value={artX}
                  onValueChange={setArtX}
                  minimumTrackTintColor={colors.accent}
                  maximumTrackTintColor={colors.border}
                  thumbTintColor={colors.accent}
                />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <Text style={[typography.caption, { color: colors.textSecondary, width: 46 }]}>
                  Y: {artY}%
                </Text>
                <Slider
                  style={{ flex: 1 }}
                  minimumValue={20}
                  maximumValue={76}
                  step={1}
                  value={artY}
                  onValueChange={setArtY}
                  minimumTrackTintColor={colors.accent}
                  maximumTrackTintColor={colors.border}
                  thumbTintColor={colors.accent}
                />
              </View>
            </View>
          ) : null}

          <BelliInput
            label="Name Your Custom Hoodie"
            placeholder="My Custom Wavie Hoodie"
            value={title}
            onChangeText={setTitle}
          />

          {/* Creator Marketplace Pricing & Royalty Card */}
          <View
            style={{
              backgroundColor: colors.surface,
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: colors.border,
              padding: spacing.md,
              gap: spacing.sm,
            }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={[typography.cardTitle, { color: colors.text }]}>
                ✦ Sell Your Design & Earn Royalties
              </Text>
              <Text style={[typography.caption, { color: colors.gold, fontWeight: '700' }]}>
                +{(((Number(retailPrice.replace(',', '.')) || 35) * royaltyPercent) / 100).toFixed(2)} € / sale
              </Text>
            </View>
            <Text style={[typography.caption, { color: colors.textSecondary }]}>
              Order this hoodie just for yourself, or publish it to the Wavie Marketplace so anyone
              can buy your design and royalties go straight to your account balance.
            </Text>

            <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-end' }}>
              <View style={{ flex: 1 }}>
                <BelliInput
                  label="Retail Price (€)"
                  placeholder="35"
                  keyboardType="decimal-pad"
                  value={retailPrice}
                  onChangeText={setRetailPrice}
                />
              </View>
              <View style={{ flex: 2, gap: 6 }}>
                <Text style={[typography.caption, { color: colors.textSecondary, fontWeight: '600' }]}>
                  Creator Royalty %
                </Text>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {[10, 15, 20, 25].map((pct) => {
                    const active = royaltyPercent === pct;
                    return (
                      <Pressable
                        key={pct}
                        onPress={() => setRoyaltyPercent(pct)}
                        style={{
                          flex: 1,
                          minHeight: 44,
                          borderRadius: radius.md,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: active ? colors.warningTint : colors.surfaceElevated,
                          borderWidth: 1,
                          borderColor: active ? colors.gold : colors.border,
                        }}>
                        <Text
                          style={[
                            typography.caption,
                            { color: active ? colors.gold : colors.textSecondary, fontWeight: '700' },
                          ]}>
                          {pct}%
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>
          </View>

          {publishNotice ? (
            <View
              style={{
                backgroundColor: colors.accentTint,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: colors.accent,
                padding: spacing.sm + 4,
                gap: 6,
              }}>
              <Text style={[typography.caption, { color: colors.accent, fontWeight: '700' }]}>
                ✦ {publishNotice}
              </Text>
              <View style={{ flexDirection: 'row', gap: spacing.md }}>
                <Pressable onPress={() => router.push('/(tabs)')}>
                  <Text style={[typography.micro, { color: colors.gold }]}>OPEN MARKETPLACE →</Text>
                </Pressable>
                <Pressable onPress={() => router.push('/(tabs)/bag')}>
                  <Text style={[typography.micro, { color: colors.text }]}>OPEN BAG →</Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          <View style={{ gap: spacing.xs }}>
            <BelliButton
              title={`Publish to Store & Earn ${royaltyPercent}% (€${(Number(retailPrice.replace(',', '.')) || 35).toFixed(2)})`}
              loading={syncMutation.isPending}
              onPress={() => {
                setSyncError(null);
                setPublishNotice(null);
                syncMutation.mutate('publish');
              }}
            />
            <BelliButton
              title={`Order for Myself — Add to Bag (€${(Number(retailPrice.replace(',', '.')) || 35).toFixed(2)})`}
              variant="secondary"
              loading={syncMutation.isPending}
              onPress={() => {
                setSyncError(null);
                setPublishNotice(null);
                syncMutation.mutate('bag');
              }}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
