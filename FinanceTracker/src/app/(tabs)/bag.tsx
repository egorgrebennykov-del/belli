import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { Link } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BelliButton, BelliStateView } from '@/components/belli-ui';
import { useAuth } from '@/context/auth-context';
import { useBag } from '@/context/bag-context';
import { fetchPrivilegedDashboard, submitOrderRecord } from '@/services/privileged-api';
import { radius, spacing, typography, useBelliColors } from '@/theme';

export default function BagScreen() {
  const colors = useBelliColors();
  const { user, hasRole } = useAuth();
  const { bag, bagSubtotal, updateBagQuantity, clearBag, favoriteIds } = useBag();
  const [orderPlaced, setOrderPlaced] = useState(false);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; percent: number } | null>(null);
  const [placing, setPlacing] = useState(false);

  const isVip = hasRole('VIP');
  const discountPercent = Math.max(isVip ? 15 : 0, appliedCoupon?.percent ?? 0);
  const finalTotal = bagSubtotal * (1 - discountPercent / 100);

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    try {
      const data = await fetchPrivilegedDashboard();
      const found = data.coupons.find((c) => c.code.toUpperCase() === code && c.active);
      if (!found) {
        Alert.alert('Invalid Coupon', `Promo code "${code}" was not found.`);
        return;
      }
      setAppliedCoupon({ code: found.code, percent: found.discountPercent });
      setCouponInput('');
    } catch {
      Alert.alert('Coupon Error', 'Could not verify promo code right now.');
    }
  };

  const handleCheckout = () => {
    Alert.alert(
      'Confirm Wavie Order',
      `Place hoodie order for $${finalTotal.toFixed(2)}${discountPercent > 0 ? ` (${discountPercent}% off applied)` : ''}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Place Order',
          onPress: async () => {
            setPlacing(true);
            try {
              if (process.env.EXPO_OS === 'web') {
                await submitOrderRecord({
                  customerEmail: user?.email || 'guest@wavie.store',
                  customerName: user?.displayName || 'Guest Customer',
                  total: Number(finalTotal.toFixed(2)),
                  couponCode: appliedCoupon?.code ?? (isVip ? 'VIP15' : null),
                  items: bag.map((b) => ({
                    id: b.product.id,
                    title: b.product.title,
                    image: b.product.image,
                    size: b.size,
                    quantity: b.quantity,
                    price: Number(b.product.price),
                    primary_hex: b.product.primary_hex,
                    primary_r: b.product.primary_r,
                    primary_g: b.product.primary_g,
                    primary_b: b.product.primary_b,
                  })),
                }).catch(() => {});
              }
              clearBag();
              setAppliedCoupon(null);
              setOrderPlaced(true);
            } finally {
              setPlacing(false);
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <View
        style={{
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm + 4,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}>
        <View>
          <Text style={[typography.screenTitle, { color: colors.text }]}>Shopping Bag</Text>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            {favoriteIds.length} saved in wishlist
          </Text>
        </View>
        {bag.length > 0 ? (
          <Pressable onPress={clearBag}>
            <Text style={[typography.caption, { color: colors.danger, fontWeight: '600' }]}>
              Clear Bag
            </Text>
          </Pressable>
        ) : null}
      </View>

      {bag.length === 0 ? (
        <BelliStateView
          mode="empty"
          title={orderPlaced ? 'Drop secured ✦' : 'Your Wavie bag is empty'}
          message={
            orderPlaced
              ? 'Your hoodies are being packed at the Wavie studio.'
              : 'Explore the hoodie drops and select your size to add pieces to your bag.'
          }
        />
      ) : (
        <>
          <ScrollView contentContainerStyle={{ padding: spacing.md, gap: spacing.md }}>
            {bag.map((entry) => (
              <View
                key={`${entry.product.id}-${entry.size}`}
                style={{
                  flexDirection: 'row',
                  backgroundColor: colors.surface,
                  borderRadius: radius.lg,
                  borderCurve: 'continuous',
                  borderWidth: 1,
                  borderColor: colors.border,
                  padding: spacing.sm + 4,
                  gap: spacing.md,
                  alignItems: 'center',
                }}>
                <Link
                  href={{
                    pathname: '/product/[id]',
                    params: { id: entry.product.id },
                  }}
                  asChild>
                  <Pressable>
                    <Image
                      source={{ uri: entry.product.image }}
                      style={{
                        width: 78,
                        height: 92,
                        borderRadius: radius.md,
                        backgroundColor: colors.surfaceElevated,
                      }}
                      contentFit="cover"
                    />
                  </Pressable>
                </Link>

                <View style={{ flex: 1, gap: spacing.xs }}>
                  <Text numberOfLines={2} style={[typography.cardTitle, { color: colors.text }]}>
                    {entry.product.title}
                  </Text>
                  <Text style={[typography.caption, { color: colors.textSecondary }]}>
                    Size: {entry.size}
                    {entry.product.print_side ? ` · ${entry.product.print_side.toUpperCase()}` : ''}
                    {entry.product.fabric_pattern && entry.product.fabric_pattern !== 'solid'
                      ? ` · ${entry.product.fabric_pattern}`
                      : ''}
                  </Text>
                  {entry.product.primary_hex ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <View
                        style={{
                          width: 14,
                          height: 14,
                          borderRadius: 7,
                          backgroundColor: entry.product.primary_hex,
                          borderWidth: 1,
                          borderColor: colors.borderStrong,
                        }}
                      />
                      {entry.product.secondary_hex ? (
                        <View
                          style={{
                            width: 14,
                            height: 14,
                            borderRadius: 7,
                            backgroundColor: entry.product.secondary_hex,
                            borderWidth: 1,
                            borderColor: colors.borderStrong,
                          }}
                        />
                      ) : null}
                      <Text style={[typography.micro, { color: colors.textMuted }]}>
                        {entry.product.primary_r !== undefined
                          ? `RGB(${entry.product.primary_r},${entry.product.primary_g},${entry.product.primary_b})`
                          : entry.product.primary_hex}
                      </Text>
                    </View>
                  ) : null}
                  <Text style={[typography.price, { color: colors.accent }]}>
                    ${(Number(entry.product.price) * entry.quantity).toFixed(2)}
                  </Text>
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <Pressable
                    onPress={() => updateBagQuantity(entry.product.id, entry.size, -1)}
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: radius.pill,
                      backgroundColor: colors.surfaceMuted,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Text style={{ color: colors.text, fontWeight: '700' }}>−</Text>
                  </Pressable>
                  <Text style={[typography.cardTitle, { color: colors.text }]}>
                    {entry.quantity}
                  </Text>
                  <Pressable
                    onPress={() => updateBagQuantity(entry.product.id, entry.size, 1)}
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: radius.pill,
                      backgroundColor: colors.accentTint,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Text style={{ color: colors.accent, fontWeight: '700' }}>+</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </ScrollView>

          <View
            style={{
              padding: spacing.md,
              backgroundColor: colors.surface,
              borderTopWidth: 1,
              borderTopColor: colors.border,
              gap: spacing.sm,
            }}>
            <View style={{ flexDirection: 'row', gap: spacing.xs, alignItems: 'center' }}>
              <TextInput
                value={couponInput}
                onChangeText={setCouponInput}
                placeholder="Promo code (e.g. WAVIE15)"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="characters"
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
              <Pressable
                onPress={handleApplyCoupon}
                style={{
                  paddingHorizontal: spacing.md,
                  height: 38,
                  borderRadius: radius.sm,
                  backgroundColor: colors.accentTint,
                  borderWidth: 1,
                  borderColor: colors.accent,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Text style={[typography.caption, { color: colors.accent, fontWeight: '700' }]}>
                  Apply
                </Text>
              </Pressable>
            </View>

            {discountPercent > 0 ? (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={[typography.caption, { color: colors.gold, fontWeight: '700' }]}>
                  ★ {appliedCoupon ? `Coupon ${appliedCoupon.code}` : 'VIP Status'} Discount ({discountPercent}%)
                </Text>
                <Text style={[typography.caption, { color: colors.gold, fontWeight: '700' }]}>
                  −${((bagSubtotal * discountPercent) / 100).toFixed(2)}
                </Text>
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={[typography.body, { color: colors.textSecondary }]}>Total</Text>
              <Text style={[typography.sectionTitle, { color: colors.text }]}>
                ${finalTotal.toFixed(2)}
              </Text>
            </View>
            <BelliButton title="Complete Hoodie Order" loading={placing} onPress={handleCheckout} />
          </View>
        </>
      )}
    </SafeAreaView>
  );
}
