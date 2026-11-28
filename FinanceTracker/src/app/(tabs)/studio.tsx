import React, { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  Text,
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
  fetchPrintifyStudioOptions,
  StudioColorOption,
} from '@/services/printify';
import { radius, spacing, typography, useBelliColors } from '@/theme';

const ARTWORK_PRESETS = [
  {
    label: 'Cosmic Purple',
    url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=600&q=80',
  },
  {
    label: 'Starlight Wave',
    url: 'https://images.unsplash.com/photo-1579783902614-a3fb3927b6a5?auto=format&fit=crop&w=600&q=80',
  },
  {
    label: 'Neon Gradient',
    url: 'https://images.unsplash.com/photo-1557672172-298e090bd0f1?auto=format&fit=crop&w=600&q=80',
  },
];

const SIZES = ['XS', 'S', 'M', 'L', 'XL'] as const;

export default function CustomHoodieStudioScreen() {
  const colors = useBelliColors();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { addToBag } = useBag();

  const {
    data: studioOptions,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ['printify-studio-options'],
    queryFn: fetchPrintifyStudioOptions,
  });

  const [selectedColor, setSelectedColor] = useState<StudioColorOption | null>(null);
  const [selectedSize, setSelectedSize] = useState<string>('M');
  const [position, setPosition] = useState<'front' | 'back'>('front');
  const [scale, setScale] = useState(0.75);
  const [title, setTitle] = useState('My Custom Wavie Hoodie');
  const [artUrl, setArtUrl] = useState(ARTWORK_PRESETS[0].url);
  const [artBase64, setArtBase64] = useState<string | undefined>(undefined);
  const [syncError, setSyncError] = useState<string | null>(null);

  useEffect(() => {
    if (studioOptions?.colors?.length && !selectedColor) {
      setSelectedColor(
        studioOptions.colors.find((c) => c.name === 'Jet Black') ?? studioOptions.colors[0]
      );
    }
  }, [studioOptions, selectedColor]);

  const syncMutation = useMutation({
    mutationFn: async () => {
      if (!selectedColor) {
        throw new Error('Select a hoodie color first.');
      }
      const variantIds = Object.values(selectedColor.variants);
      if (!variantIds.length) {
        throw new Error('No Printify variants available for this color.');
      }
      return createCustomPrintifyHoodie({
        title: title.trim() || `Custom Wavie Hoodie (${selectedColor.name})`,
        color: selectedColor.name,
        size: selectedSize,
        position,
        scale,
        price: 115,
        variantIds,
        imageUrl: artBase64 ? undefined : artUrl,
        imageBase64: artBase64,
      });
    },
    onSuccess: (createdProduct) => {
      addToBag(createdProduct, selectedSize);
      queryClient.invalidateQueries({ queryKey: ['nhost-products'] });
      Alert.alert(
        'Synced with Printify ✦',
        `"${createdProduct.title}" was created in your Printify store and added to your bag!`,
        [
          {
            text: 'View in Bag',
            onPress: () => router.push('/(tabs)/bag'),
          },
          {
            text: 'View Store',
            onPress: () => router.push('/(tabs)'),
          },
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

  if (isLoading) {
    return (
      <BelliStateView
        mode="loading"
        title="Connecting Printify Studio"
        message="Loading live hoodie colors and sizes from supplier..."
      />
    );
  }

  if (error || !studioOptions?.colors?.length) {
    return (
      <BelliStateView
        mode="error"
        title="Supplier Studio Unavailable"
        message={
          error instanceof Error
            ? error.message
            : 'Could not load Printify hoodie variants. Make sure the Expo server is running.'
        }
        actionLabel="Retry"
        onAction={() => refetch()}
      />
    );
  }

  const activeHex = selectedColor?.hex ?? '#141418';
  const isLightHoodie = activeHex.toUpperCase() === '#F7F5F0' || activeHex.toUpperCase() === '#F7C948';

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
              ✦ PRINTIFY LIVE SUPPLIER SYNC
            </Text>
            <Text style={[typography.screenTitle, { color: colors.text }]}>
              Design Your Hoodie
            </Text>
            <Text style={[typography.caption, { color: colors.textSecondary }]}>
              Unisex College Hoodie · Blueprint #92 · $115.00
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
                width: 220,
                height: 240,
                borderRadius: radius.xl,
                backgroundColor: activeHex,
                borderWidth: 2,
                borderColor: colors.borderStrong,
                alignItems: 'center',
                justifyContent: 'center',
                position: 'relative',
                overflow: 'hidden',
              }}>
              {/* Stylized Hood + Drawcords */}
              <View
                style={{
                  position: 'absolute',
                  top: 0,
                  width: 96,
                  height: 36,
                  borderBottomLeftRadius: 48,
                  borderBottomRightRadius: 48,
                  backgroundColor: isLightHoodie ? '#E2DFD7' : '#0A090F',
                  borderWidth: 1,
                  borderColor: 'rgba(255,255,255,0.12)',
                }}
              />
              <View
                style={{
                  position: 'absolute',
                  top: 34,
                  flexDirection: 'row',
                  gap: 18,
                }}>
                <View style={{ width: 4, height: 28, borderRadius: 2, backgroundColor: colors.accent }} />
                <View style={{ width: 4, height: 28, borderRadius: 2, backgroundColor: colors.accent }} />
              </View>

              {/* Customer Artwork Overlay */}
              <View
                style={{
                  marginTop: 28,
                  width: Math.round(118 * scale),
                  height: Math.round(118 * scale),
                  borderRadius: radius.md,
                  overflow: 'hidden',
                  borderWidth: 1,
                  borderColor: 'rgba(255,255,255,0.22)',
                }}>
                <Image
                  source={{ uri: artUrl }}
                  style={{ width: '100%', height: '100%' }}
                  contentFit="cover"
                />
              </View>

              <View
                style={{
                  position: 'absolute',
                  bottom: 10,
                  right: 12,
                  backgroundColor: 'rgba(11,10,16,0.72)',
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                  borderRadius: radius.pill,
                }}>
                <Text style={[typography.micro, { color: '#FAF7F2' }]}>
                  {position.toUpperCase()} · {selectedSize}
                </Text>
              </View>
            </View>

            <Text style={[typography.caption, { color: colors.textSecondary }]}>
              Color: <Text style={{ color: colors.text, fontWeight: '700' }}>{selectedColor?.name}</Text> · Print Scale: {Math.round(scale * 100)}%
            </Text>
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

          {/* Color Swatches */}
          <View style={{ gap: spacing.xs }}>
            <Text style={[typography.caption, { color: colors.textSecondary, fontWeight: '700' }]}>
              1. Choose Supplier Color ({studioOptions.colors.length} in stock)
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: spacing.sm, paddingVertical: 4 }}>
              {studioOptions.colors.map((c) => {
                const active = selectedColor?.name === c.name;
                return (
                  <Pressable
                    key={c.name}
                    onPress={() => setSelectedColor(c)}
                    style={{
                      alignItems: 'center',
                      gap: 4,
                      padding: 6,
                      borderRadius: radius.md,
                      borderWidth: 1.5,
                      borderColor: active ? colors.accent : 'transparent',
                      backgroundColor: active ? colors.accentTint : 'transparent',
                    }}>
                    <View
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: radius.pill,
                        backgroundColor: c.hex,
                        borderWidth: 1,
                        borderColor: colors.borderStrong,
                      }}
                    />
                    <Text style={[typography.micro, { color: colors.textSecondary }]}>
                      {c.name.split(' ')[0]}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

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
              4. Your Artwork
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
                      setArtBase64(undefined);
                      setArtUrl(preset.url);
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
