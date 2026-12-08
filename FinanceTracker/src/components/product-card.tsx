import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';

import { BoutiqueProduct } from '@/services/nhost';
import { radius, spacing, typography, useBelliColors } from '@/theme';

export function ProductCard({
  product,
  isFavorite,
  onToggleFavorite,
  onAddToBag,
}: {
  product: BoutiqueProduct;
  isFavorite: boolean;
  onToggleFavorite: (id: string) => void;
  onAddToBag: (product: BoutiqueProduct, size: string) => void;
}) {
  const colors = useBelliColors();
  const router = useRouter();

  const openProduct = () => {
    if (process.env.EXPO_OS === 'ios') {
      Haptics.selectionAsync().catch(() => {});
    }
    router.push({ pathname: '/product/[id]', params: { id: String(product.id) } });
  };

  return (
      <Pressable
        onPress={openProduct}
        accessibilityRole="button"
        accessibilityLabel={`Open ${product.title}`}
        style={({ pressed }) => ({
          width: '100%',
          backgroundColor: colors.surface,
          borderRadius: radius.lg,
          borderCurve: 'continuous',
          borderWidth: 1,
          borderColor: colors.border,
          overflow: 'hidden',
          opacity: pressed ? 0.92 : 1,
          shadowColor: colors.shadow,
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: 0.08,
          shadowRadius: 14,
          elevation: 2,
        })}>
        <View style={{ position: 'relative', backgroundColor: '#F4F4F6' }}>
          <Image
            source={{ uri: product.image }}
            style={{ width: '100%', aspectRatio: 1 }}
            contentFit="contain"
            transition={200}
          />
          {product.royalty_percent ? (
            <View
              style={{
                position: 'absolute',
                bottom: spacing.sm,
                left: spacing.sm,
                backgroundColor: colors.warningTint,
                borderRadius: radius.pill,
                borderWidth: 1,
                borderColor: colors.gold,
                paddingHorizontal: spacing.sm,
                paddingVertical: 3,
              }}>
              <Text style={[typography.micro, { color: colors.gold }]}>
                ✦ {product.royalty_percent}% Creator Royalty
              </Text>
            </View>
          ) : product.featured ? (
            <View
              style={{
                position: 'absolute',
                bottom: spacing.sm,
                left: spacing.sm,
                backgroundColor: colors.accentTint,
                borderRadius: radius.pill,
                paddingHorizontal: spacing.sm,
                paddingVertical: 3,
              }}>
              <Text style={[typography.micro, { color: colors.accent }]}>✦ Community Drop</Text>
            </View>
          ) : null}
        </View>

        <View style={{ padding: spacing.sm + 4, gap: spacing.xs }}>
          <Text numberOfLines={1} style={[typography.micro, { color: colors.textMuted }]}>
            {product.creator_username ? `by @${product.creator_username}` : product.brand}
          </Text>
          <Text
            numberOfLines={2}
            style={[typography.cardTitle, { color: colors.text, minHeight: 40 }]}>
            {product.title}
          </Text>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginTop: 2,
            }}>
            <Text style={[typography.price, { color: colors.accent }]}>
              {Number(product.price).toFixed(2)} €
            </Text>
            <Text style={[typography.caption, { color: colors.textSecondary }]}>
              {product.sales_count ? `${product.sales_count} sold` : `★ ${Number(product.rating).toFixed(1)}`}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: spacing.xs, marginTop: spacing.xs }}>
            <Pressable
              onPress={(event) => {
                event.stopPropagation();
                if (process.env.EXPO_OS === 'ios') {
                  Haptics.selectionAsync().catch(() => {});
                }
                onToggleFavorite(product.id);
              }}
              accessibilityRole="button"
              accessibilityLabel={
                isFavorite
                  ? `Remove ${product.title} from favorites`
                  : `Add ${product.title} to favorites`
              }
              style={{
                minWidth: 42,
                minHeight: 40,
                borderRadius: radius.pill,
                borderWidth: 1,
                borderColor: isFavorite ? colors.accent : colors.border,
                backgroundColor: isFavorite ? colors.accentTint : colors.surface,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Text style={{ fontSize: 17, color: isFavorite ? colors.accent : colors.textMuted }}>
                {isFavorite ? '♥' : '♡'}
              </Text>
            </Pressable>
            <Pressable
              onPress={(event) => {
                event.stopPropagation();
                if (process.env.EXPO_OS === 'ios') {
                  Haptics.selectionAsync().catch(() => {});
                }
                const size =
                  product.selected_size && product.selected_size !== 'ALL'
                    ? product.selected_size
                    : 'M';
                onAddToBag(product, size);
              }}
              disabled={product.stock <= 0}
              accessibilityRole="button"
              accessibilityLabel={`Add ${product.title} to bag, size ${
                product.selected_size && product.selected_size !== 'ALL'
                  ? product.selected_size
                  : 'M'
              }`}
              style={({ pressed }) => ({
                flex: 1,
                minHeight: 40,
                borderRadius: radius.pill,
                backgroundColor: colors.accent,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: product.stock <= 0 ? 0.5 : pressed ? 0.82 : 1,
              })}>
              <Text style={[typography.caption, { color: colors.onAccent, fontWeight: '700' }]}>
                {product.stock <= 0
                  ? 'Sold out'
                  : `Add · ${
                      product.selected_size && product.selected_size !== 'ALL'
                        ? product.selected_size
                        : 'M'
                    }`}
              </Text>
            </Pressable>
          </View>
        </View>
      </Pressable>
  );
}
