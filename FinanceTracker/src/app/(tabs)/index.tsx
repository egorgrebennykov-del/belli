import React, { useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { Link, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BelliStateView } from '@/components/belli-ui';
import { ProductCard } from '@/components/product-card';
import { useAuth } from '@/context/auth-context';
import { useBag } from '@/context/bag-context';
import { BELLI_CATEGORIES, fetchNhostProducts } from '@/services/nhost';
import { radius, spacing, typography, useBelliColors } from '@/theme';

export default function BoutiqueScreen() {
  const colors = useBelliColors();
  const router = useRouter();
  const { accessToken } = useAuth();
  const { favoriteIds, toggleFavorite } = useBag();

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const {
    data: products = [],
    isLoading,
    isRefetching,
    error,
    refetch,
  } = useQuery({
    queryKey: ['nhost-products', selectedCategory, searchQuery.trim()],
    queryFn: () => fetchNhostProducts(accessToken, selectedCategory, searchQuery),
  });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <View
        style={{
          paddingHorizontal: spacing.md,
          paddingTop: spacing.xs,
          paddingBottom: spacing.sm,
          gap: spacing.sm,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
          backgroundColor: colors.background,
        }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}>
          <Image
            source={require('../../../assets/images/wavie-logo.png')}
            style={{ width: 132, height: 84 }}
            contentFit="contain"
          />

          <Pressable
            onPress={() => router.push('/(tabs)/studio')}
            style={({ pressed }) => ({
              backgroundColor: colors.accent,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm,
              borderRadius: radius.pill,
              opacity: pressed ? 0.85 : 1,
            })}>
            <Text style={[typography.caption, { color: colors.onAccent, fontWeight: '700' }]}>
              ✦ Design & Earn
            </Text>
          </Pressable>
        </View>

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: colors.surface,
            borderRadius: radius.pill,
            borderWidth: 1,
            borderColor: colors.border,
            paddingHorizontal: spacing.md,
            minHeight: 42,
            gap: spacing.sm,
          }}>
          <Text style={{ color: colors.textMuted, fontSize: 15 }}>⌕</Text>
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search oversized, zip-up, fleece hoodies..."
            placeholderTextColor={colors.textMuted}
            returnKeyType="search"
            style={{ flex: 1, color: colors.text, fontSize: 15, paddingVertical: spacing.xs }}
          />
          {searchQuery.length > 0 ? (
            <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
              <Text style={[typography.caption, { color: colors.accent, fontWeight: '700' }]}>
                Clear
              </Text>
            </Pressable>
          ) : null}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: spacing.xs + 2, paddingVertical: 2 }}>
          {BELLI_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <Pressable
                key={cat}
                onPress={() => setSelectedCategory(cat)}
                style={{
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.xs + 3,
                  borderRadius: radius.pill,
                  backgroundColor: active ? colors.accent : colors.surface,
                  borderWidth: 1,
                  borderColor: active ? colors.accent : colors.border,
                }}>
                <Text
                  style={[
                    typography.caption,
                    {
                      color: active ? colors.onAccent : colors.textSecondary,
                      fontWeight: active ? '700' : '500',
                    },
                  ]}>
                  {cat}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {isLoading ? (
        <BelliStateView
          mode="loading"
          title="Loading Belli Boutique"
          message="Fetching curated pieces from your Nhost database..."
        />
      ) : error ? (
        <BelliStateView
          mode="error"
          title="Database Connection Error"
          message={error instanceof Error ? error.message : 'Unable to reach Nhost GraphQL.'}
          actionLabel="Try Again"
          onAction={() => refetch()}
        />
      ) : (
        <FlatList
          data={products}
          keyExtractor={(item) => item.id}
          numColumns={2}
          contentContainerStyle={{
            padding: spacing.md,
            gap: spacing.md,
            flexGrow: 1,
          }}
          columnWrapperStyle={{ gap: spacing.md }}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => {
                refetch();
              }}
              tintColor={colors.accent}
              colors={[colors.accent]}
            />
          }
          ListHeaderComponent={
            <View style={{ gap: spacing.sm }}>
              <Pressable
                onPress={() => router.push('/(tabs)/studio')}
                style={{
                  backgroundColor: colors.surface,
                  borderRadius: radius.lg,
                  borderWidth: 1,
                  borderColor: colors.gold,
                  padding: spacing.md,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: spacing.sm,
                }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[typography.micro, { color: colors.gold }]}>
                    ✦ 100% CREATOR-DESIGNED HOODIE MARKETPLACE
                  </Text>
                  <Text style={[typography.cardTitle, { color: colors.text }]}>
                    Design Your Own or Shop Community Drops
                  </Text>
                  <Text style={[typography.caption, { color: colors.textSecondary }]}>
                    Publish your custom hoodie in Studio and earn 10–25% royalty straight to your
                    account on every sale.
                  </Text>
                </View>
                <Text style={{ color: colors.gold, fontSize: 20, fontWeight: '700' }}>→</Text>
              </Pressable>
              {selectedCategory !== 'All' ? (
                <Link
                  href={{
                    pathname: '/collection/[slug]',
                    params: { slug: selectedCategory },
                  }}
                  asChild>
                  <Pressable
                    style={{
                      backgroundColor: colors.accentTint,
                      borderRadius: radius.lg,
                      borderCurve: 'continuous',
                      borderWidth: 1,
                      borderColor: colors.borderStrong,
                      padding: spacing.md,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}>
                    <View style={{ gap: 2 }}>
                      <Text style={[typography.micro, { color: colors.accent }]}>
                        ✦ EDITORIAL SPOTLIGHT
                      </Text>
                      <Text style={[typography.cardTitle, { color: colors.text }]}>
                        Open {selectedCategory} Lookbook
                      </Text>
                    </View>
                    <Text style={{ color: colors.accent, fontSize: 18, fontWeight: '700' }}>→</Text>
                  </Pressable>
                </Link>
              ) : null}
            </View>
          }
          renderItem={({ item }) => (
            <ProductCard
              product={item}
              isFavorite={favoriteIds.includes(item.id)}
              onToggleFavorite={toggleFavorite}
            />
          )}
          ListEmptyComponent={
            <BelliStateView
              mode="empty"
              title="No community hoodies published yet"
              message="Every hoodie on Wavie is designed by you or the community. Open Custom Studio to create and publish the first drop and earn royalties!"
              actionLabel="Open Hoodie Studio"
              onAction={() => router.push('/(tabs)/studio')}
            />
          }
        />
      )}
    </SafeAreaView>
  );
}
