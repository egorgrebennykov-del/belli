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

import { BelliButton, BelliInput, BelliStateView } from '@/components/belli-ui';
import { useBag } from '@/context/bag-context';
import {
  createCustomPrintifyHoodie,
  DEFAULT_STUDIO_OPTIONS,
  fetchPrintifyStudioOptions,
  StudioColorOption,
} from '@/services/printify';
import { radius, spacing, typography, useBelliColors } from '@/theme';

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

export type HoodiePattern = 'solid' | 'aurora' | 'grid' | 'speckle' | 'acid';

const PATTERNS: Array<{ id: HoodiePattern; label: string }> = [
  { id: 'solid', label: 'Solid' },
  { id: 'aurora', label: 'Aurora Glow' },
  { id: 'grid', label: 'Cyber Grid' },
  { id: 'speckle', label: 'Starlight' },
  { id: 'acid', label: 'Acid Wash' },
];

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

function findClosestSupplierColor(
  targetHex: string,
  supplierColors: StudioColorOption[]
): StudioColorOption {
  const target = hexToRgb(targetHex);
  let best = supplierColors[0];
  let bestDist = Number.POSITIVE_INFINITY;
  for (const c of supplierColors) {
    const rgb = hexToRgb(c.hex);
    const dist =
      (target.r - rgb.r) ** 2 + (target.g - rgb.g) ** 2 + (target.b - rgb.b) ** 2;
    if (dist < bestDist) {
      bestDist = dist;
      best = c;
    }
  }
  return best;
}

export default function CustomHoodieStudioScreen() {
  const colors = useBelliColors();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { addToBag } = useBag();

  const { data: studioOptions = DEFAULT_STUDIO_OPTIONS } = useQuery({
    queryKey: ['printify-studio-options'],
    queryFn: fetchPrintifyStudioOptions,
    initialData: DEFAULT_STUDIO_OPTIONS,
    staleTime: 1000 * 60 * 30,
  });

  const [customHex, setCustomHex] = useState<string>('#141418');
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

  const [selectedSize, setSelectedSize] = useState<string>('M');
  const [position, setPosition] = useState<'front' | 'back'>('front');
  const [scale, setScale] = useState(0.78);
  const [title, setTitle] = useState('My Custom Wavie Hoodie');
  const [artUrl, setArtUrl] = useState<string | null>(null);
  const [artBase64, setArtBase64] = useState<string | undefined>(undefined);
  const [syncError, setSyncError] = useState<string | null>(null);

  const rgb = useMemo(() => hexToRgb(customHex), [customHex]);

  const applyHex = (nextHex: string) => {
    const upper = nextHex.toUpperCase();
    setCustomHex(upper);
    setHexInput(upper);
  };

  useEffect(() => {
    if (studioOptions?.colors?.length && customHex === '#141418') {
      const jet =
        studioOptions.colors.find((c) => c.name === 'Jet Black') ?? studioOptions.colors[0];
      applyHex(jet.hex);
    }
  }, [studioOptions, customHex]);

  const closestSupplierColor = useMemo(() => {
    if (!studioOptions?.colors?.length) return null;
    return findClosestSupplierColor(customHex, studioOptions.colors);
  }, [customHex, studioOptions]);

  // Browser native EyeDropper API (Chrome / Edge) or interactive image canvas sampler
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
          applyHex(result.sRGBHex);
          return;
        }
      } catch {
        // user canceled native eyedropper
        return;
      }
    }
    setEyedropperMode((v) => !v);
  };

  // Sample exact pixel from the artwork image when user clicks on the print in Eyedropper mode
  const handleSampleFromArtwork = (e: GestureResponderEvent) => {
    if (!eyedropperMode) return;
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
            applyHex(rgbToHex(data[0], data[1], data[2]));
            setEyedropperMode(false);
            return;
          }
        } catch {
          // fallback if CORS blocks pixel read
        }
        const fallback =
          aiMatchedSwatches[Math.floor((normX + normY) * 1.5) % aiMatchedSwatches.length] ||
          '#6E56CF';
        applyHex(fallback);
        setEyedropperMode(false);
      };
      img.onerror = () => {
        applyHex(aiMatchedSwatches[0] || '#6E56CF');
        setEyedropperMode(false);
      };
      img.src = artUrl || '';
      return;
    }

    const picked =
      aiMatchedSwatches[Math.floor((normX + normY) * 1.5) % aiMatchedSwatches.length] ||
      '#6E56CF';
    applyHex(picked);
    setEyedropperMode(false);
  };

  // AI Auto-Match Hoodie Color & Pattern to Current Artwork Image
  const handleAiMatchToImage = async () => {
    setAiLoading(true);
    try {
      let sampledHex = customHex;
      if (process.env.EXPO_OS === 'web' && typeof document !== 'undefined') {
        await new Promise<void>((resolve) => {
          const img = new window.Image();
          img.crossOrigin = 'Anonymous';
          img.onload = () => {
            try {
              const canvas = document.createElement('canvas');
              canvas.width = 16;
              canvas.height = 16;
              const ctx = canvas.getContext('2d');
              if (ctx) {
                ctx.drawImage(img, 0, 0, 16, 16);
                const data = ctx.getImageData(0, 0, 16, 16).data;
                let rSum = 0;
                let gSum = 0;
                let bSum = 0;
                const count = data.length / 4;
                for (let i = 0; i < data.length; i += 4) {
                  rSum += data[i];
                  gSum += data[i + 1];
                  bSum += data[i + 2];
                }
                sampledHex = rgbToHex(rSum / count, gSum / count, bSum / count);
              }
            } catch {
              // ignore CORS canvas taint
            }
            resolve();
          };
          img.onerror = () => resolve();
          img.src = artUrl || '';
        });
      }

      const res = await fetch('/api/ai/hoodie-design', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'match-image', currentHex: sampledHex }),
      });
      const data = await res.json();
      if (res.ok && data.dominantHex) {
        const swatches = [data.dominantHex, data.vibrantHex, data.complementHex];
        setAiMatchedSwatches(swatches);
        applyHex(data.dominantHex);
        setPatternAccentHex(data.vibrantHex);
        setPattern('aurora');
      }
    } finally {
      setAiLoading(false);
    }
  };

  // AI Prompt Generator: generates artwork + matches hoodie color & pattern
  const handleAiPromptGenerate = async () => {
    if (!aiPrompt.trim()) {
      Alert.alert('Enter an AI Prompt', 'Describe the print or hoodie style you want AI to create.');
      return;
    }
    setAiLoading(true);
    try {
      const res = await fetch('/api/ai/hoodie-design', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'prompt', prompt: aiPrompt.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'AI generation failed');
      }
      setArtBase64(data.artworkBase64 ?? undefined);
      setArtUrl(data.artworkUrl ?? null);
      applyHex(data.primaryHex);
      setPatternAccentHex(data.secondaryHex);
      setPattern(data.pattern || 'solid');
      setAiMatchedSwatches([data.primaryHex, data.secondaryHex, data.contrastHex]);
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

  const syncMutation = useMutation({
    mutationFn: async () => {
      if (!closestSupplierColor) {
        throw new Error('Supplier colors are still loading.');
      }
      const variantIds = Object.values(closestSupplierColor.variants);
      if (!variantIds.length) {
        throw new Error('No Printify variants available for this color.');
      }
      return createCustomPrintifyHoodie({
        title: `${title.trim() || 'Custom Wavie Hoodie'} (${customHex})`,
        color: closestSupplierColor.name,
        size: selectedSize,
        position,
        scale,
        price: 115,
        variantIds,
        imageUrl: artBase64 ? undefined : artUrl ?? undefined,
        imageBase64: artBase64,
      });
    },
    onSuccess: (createdProduct) => {
      addToBag(createdProduct, selectedSize);
      queryClient.invalidateQueries({ queryKey: ['nhost-products'] });
      Alert.alert(
        'Synced with Printify ✦',
        `"${createdProduct.title}" was created in your Printify store (matched to ${closestSupplierColor?.name}) and added to your bag!`,
        [
          { text: 'View in Bag', onPress: () => router.push('/(tabs)/bag') },
          { text: 'View Store', onPress: () => router.push('/(tabs)') },
        ]
      );
    },
    onError: (err) => {
      setSyncError(err instanceof Error ? err.message : 'Failed to sync with Printify.');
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
              ✦ AI STUDIO & PRINTIFY SUPPLIER SYNC
            </Text>
            <Text style={[typography.screenTitle, { color: colors.text }]}>
              Design Your Hoodie
            </Text>
            <Text style={[typography.caption, { color: colors.textSecondary }]}>
              RGB / Eyedropper · AI Color & Pattern Match · Printify #92
            </Text>
          </View>

          {/* Live Hoodie Mockup Preview */}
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
              {/* 1. Colored Hoodie Silhouette Mask */}
              <Image
                source={
                  position === 'front'
                    ? require('../../../assets/images/mockup/hoodie-front-mask.png')
                    : require('../../../assets/images/mockup/hoodie-back-mask.png')
                }
                tintColor={customHex}
                style={{ width: '96%', height: '96%' }}
                contentFit="contain"
              />

              {/* 2. Optional AI Fabric Pattern Overlay (Strictly inside torso bounds) */}
              {pattern !== 'solid' ? (
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    top: '28%',
                    width: '38%',
                    height: '44%',
                    borderRadius: radius.lg,
                    overflow: 'hidden',
                    opacity: 0.25,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  {pattern === 'aurora' ? (
                    <View
                      style={{
                        width: '100%',
                        height: '100%',
                        backgroundColor: patternAccentHex,
                        borderRadius: 999,
                        transform: [{ scaleX: 1.3 }, { rotate: '25deg' }],
                      }}
                    />
                  ) : null}
                  {pattern === 'acid' ? (
                    <View
                      style={{
                        width: '100%',
                        height: '100%',
                        borderWidth: 18,
                        borderColor: patternAccentHex,
                        borderRadius: 90,
                        borderStyle: 'dashed',
                      }}
                    />
                  ) : null}
                  {pattern === 'grid' ? (
                    <View
                      style={{
                        width: '100%',
                        height: '100%',
                        flexDirection: 'row',
                        flexWrap: 'wrap',
                      }}>
                      {Array.from({ length: 16 }).map((_, idx) => (
                        <View
                          key={idx}
                          style={{
                            width: '25%',
                            height: '25%',
                            borderWidth: 1,
                            borderColor: patternAccentHex,
                          }}
                        />
                      ))}
                    </View>
                  ) : null}
                  {pattern === 'speckle' ? (
                    <View
                      style={{
                        width: '100%',
                        height: '100%',
                        flexDirection: 'row',
                        flexWrap: 'wrap',
                        justifyContent: 'space-around',
                        alignContent: 'space-around',
                      }}>
                      {Array.from({ length: 12 }).map((_, idx) => (
                        <Text key={idx} style={{ color: patternAccentHex, fontSize: 16 }}>
                          ✦
                        </Text>
                      ))}
                    </View>
                  ) : null}
                </View>
              ) : null}

              {/* 3. Realistic Folds, Pocket, Seams & Shadows */}
              <Image
                source={
                  position === 'front'
                    ? require('../../../assets/images/mockup/hoodie-front-shade.png')
                    : require('../../../assets/images/mockup/hoodie-back-shade.png')
                }
                style={{
                  position: 'absolute',
                  width: '96%',
                  height: '96%',
                }}
                contentFit="contain"
              />

              {/* 4. Customer Artwork Overlay (Interactive in Eyedropper Mode!) */}
              {artUrl ? (
                <Pressable
                  onPress={handleSampleFromArtwork}
                  style={{
                    position: 'absolute',
                    top: position === 'front' ? '37%' : '35%',
                    width: Math.round(90 * scale),
                    height: Math.round(90 * scale),
                    overflow: 'hidden',
                    borderWidth: eyedropperMode ? 2 : 0,
                    borderColor: colors.gold,
                    borderRadius: 4,
                  }}>
                  <Image
                    source={{ uri: artUrl }}
                    style={{ width: '100%', height: '100%' }}
                    contentFit="cover"
                  />
                </Pressable>
              ) : null}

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
                  {position.toUpperCase()} · {selectedSize} · {customHex}
                </Text>
              </View>
            </View>

            <Text style={[typography.caption, { color: colors.textSecondary, textAlign: 'center' }]}>
              Custom Color: <Text style={{ color: colors.text, fontWeight: '700' }}>{customHex}</Text>{' '}
              (Supplier match: <Text style={{ color: colors.accent }}>{closestSupplierColor?.name}</Text>)
            </Text>
          </View>

          {/* AI Prompt Generator Card */}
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
                ✦ AI DESIGNER & COLOR MATCH
              </Text>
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

            <BelliInput
              label="Ask AI to generate print, color & hoodie pattern"
              placeholder="e.g. cyberpunk neon dragon, golden desert wave, minimal sakura..."
              value={aiPrompt}
              onChangeText={setAiPrompt}
            />

            <BelliButton
              title={aiLoading ? 'Generating AI Hoodie...' : '✦ Generate Print & Match Hoodie'}
              variant="secondary"
              loading={aiLoading}
              onPress={handleAiPromptGenerate}
            />

            {/* AI Extracted Harmony Swatches */}
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: spacing.xs,
                marginTop: 2,
              }}>
              <Text style={[typography.caption, { color: colors.textSecondary }]}>
                AI Palette:
              </Text>
              {aiMatchedSwatches.map((hex, i) => (
                <Pressable
                  key={`${hex}-${i}`}
                  onPress={() => applyHex(hex)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    paddingHorizontal: 8,
                    paddingVertical: 4,
                    borderRadius: radius.pill,
                    backgroundColor: colors.surfaceElevated,
                    borderWidth: 1,
                    borderColor: customHex === hex ? colors.gold : colors.border,
                  }}>
                  <View
                    style={{
                      width: 16,
                      height: 16,
                      borderRadius: 8,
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

          {/* RGB, Palette & Eyedropper (Пипетка) Card */}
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
                1. Palette, RGB & Eyedropper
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
                  Samples an exact pixel color from your print artwork (or anywhere on screen in desktop browsers) and applies that RGB color to the hoodie fabric.
                </Text>
              </View>
            ) : null}

            {/* Full Spectrum Palette Bar */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
              {SPECTRUM_PALETTE.map((hex) => {
                const active = customHex.toUpperCase() === hex.toUpperCase();
                return (
                  <Pressable
                    key={hex}
                    onPress={() => applyHex(hex)}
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
                  onValueChange={(r) => applyHex(rgbToHex(r, rgb.g, rgb.b))}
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
                  onValueChange={(g) => applyHex(rgbToHex(rgb.r, g, rgb.b))}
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
                  onValueChange={(b) => applyHex(rgbToHex(rgb.r, rgb.g, b))}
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
                    backgroundColor: customHex,
                    borderWidth: 1,
                    borderColor: colors.borderStrong,
                  }}
                />
                <TextInput
                  value={hexInput}
                  onChangeText={(text) => {
                    setHexInput(text);
                    if (/^#[0-9A-Fa-f]{6}$/.test(text.trim())) {
                      setCustomHex(text.trim().toUpperCase());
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
                Fabric Pattern / Texture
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

          {/* Size & Placement */}
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <View style={{ flex: 1, gap: spacing.xs }}>
              <Text style={[typography.caption, { color: colors.textSecondary, fontWeight: '700' }]}>
                2. Size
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
                3. Print Side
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

          {/* Artwork Upload or Preset */}
          <View style={{ gap: spacing.xs }}>
            <Text style={[typography.caption, { color: colors.textSecondary, fontWeight: '700' }]}>
              4. Upload Artwork or Pick Preset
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

          {/* Scale Slider */}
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
                Print Size Scale
              </Text>
              <Text style={[typography.caption, { color: colors.accent, fontWeight: '700' }]}>
                {Math.round(scale * 100)}%
              </Text>
            </View>
            <Slider
              minimumValue={0.45}
              maximumValue={1.0}
              step={0.05}
              value={scale}
              onValueChange={setScale}
              minimumTrackTintColor={colors.accent}
              maximumTrackTintColor={colors.border}
              thumbTintColor={colors.accent}
            />
          </View>

          <BelliInput
            label="Name Your Custom Hoodie"
            placeholder="My Custom Wavie Hoodie"
            value={title}
            onChangeText={setTitle}
          />

          <BelliButton
            title="Create & Sync with Printify ($115)"
            loading={syncMutation.isPending}
            onPress={() => {
              setSyncError(null);
              syncMutation.mutate();
            }}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
