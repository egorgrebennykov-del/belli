import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BelliButton } from '@/components/belli-ui';
import { useAuth } from '@/context/auth-context';
import { fetchNhostProductById } from '@/services/nhost';
import { radius, spacing, typography, useBelliColors } from '@/theme';

type SuccessKind = 'published' | 'bag';

const SUCCESS_GREEN = '#22C55E';

export default function SuccessScreen() {
  const params = useLocalSearchParams<{
    kind?: string;
    title?: string;
    productId?: string;
    size?: string;
    earned?: string;
    royalty?: string;
  }>();
  const kind: SuccessKind = params.kind === 'published' ? 'published' : 'bag';
  const colors = useBelliColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { accessToken } = useAuth();

  const { data: product } = useQuery({
    queryKey: ['nhost-product', params.productId],
    queryFn: () => fetchNhostProductById(accessToken, String(params.productId)),
    enabled: Boolean(params.productId),
  });

  const scale = useRef(new Animated.Value(0.4)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (process.env.EXPO_OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [scale, opacity]);

  const name = params.title || product?.title || 'Your hoodie';

  const heading = kind === 'published' ? 'Published!' : 'Added to Bag!';
  const message =
    kind === 'published'
      ? `"${name}" is now live on the Wavie Marketplace in all sizes (XS–XXL).`
      : `"${name}"${params.size ? ` (size ${params.size})` : ''} is waiting in your bag.`;

  const goHome = () => router.dismissTo('/');

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.background,
        paddingTop: insets.top + spacing.xl,
        paddingBottom: insets.bottom + spacing.lg,
        paddingHorizontal: spacing.lg,
        justifyContent: 'center',
        alignItems: 'center',
        gap: spacing.lg,
      }}>
      <Stack.Screen options={{ headerShown: false, gestureEnabled: true }} />

      <Animated.View
        style={{
          width: 96,
          height: 96,
          borderRadius: 48,
          backgroundColor: SUCCESS_GREEN,
          alignItems: 'center',
          justifyContent: 'center',
          transform: [{ scale }],
          opacity,
          boxShadow: '0 10px 30px rgba(34,197,94,0.35)',
        }}>
        <Text style={{ color: '#FFFFFF', fontSize: 48, fontWeight: '900', lineHeight: 56 }}>✓</Text>
      </Animated.View>

      <Animated.View style={{ alignItems: 'center', gap: spacing.sm, opacity, maxWidth: 420 }}>
        <Text style={[typography.screenTitle, { color: colors.text, textAlign: 'center' }]}>
          {heading}
        </Text>
        <Text
          selectable
          style={[typography.body, { color: colors.textSecondary, textAlign: 'center' }]}>
          {message}
        </Text>
      </Animated.View>

      {product?.image ? (
        <View
          style={{
            width: 180,
            height: 180,
            borderRadius: radius.lg,
            borderCurve: 'continuous',
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
            overflow: 'hidden',
          }}>
          <Image
            source={{ uri: product.image }}
            contentFit="contain"
            style={{ width: '100%', height: '100%' }}
          />
        </View>
      ) : null}

      {kind === 'published' && params.earned ? (
        <View
          style={{
            backgroundColor: colors.surface,
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: colors.border,
            paddingVertical: spacing.sm,
            paddingHorizontal: spacing.md,
          }}>
          <Text style={[typography.caption, { color: colors.text, textAlign: 'center' }]}>
            You earn{' '}
            <Text style={{ fontWeight: '800', color: SUCCESS_GREEN }}>+{params.earned} €</Text> (
            {params.royalty || '10'}%) per sale
          </Text>
        </View>
      ) : null}

      <View style={{ width: '100%', maxWidth: 420, gap: spacing.sm, marginTop: spacing.md }}>
        {kind === 'bag' ? (
          <>
            <BelliButton title="Go to Bag" onPress={() => router.dismissTo('/bag')} />
            <BelliButton title="Continue Shopping" variant="secondary" onPress={goHome} />
          </>
        ) : (
          <>
            {params.productId ? (
              <BelliButton
                title="View My Hoodie"
                onPress={() => router.replace(`/product/${params.productId}`)}
              />
            ) : null}
            <BelliButton title="Back to Marketplace" variant="secondary" onPress={goHome} />
            <BelliButton title="Design Another" variant="ghost" onPress={() => router.back()} />
          </>
        )}
      </View>
    </View>
  );
}
