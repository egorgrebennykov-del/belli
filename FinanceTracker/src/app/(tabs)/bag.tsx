import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { Link } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BelliButton, BelliStateView } from '@/components/belli-ui';
import { useAuth } from '@/context/auth-context';
import { useBag } from '@/context/bag-context';
import { fetchCoupons, PanelCoupon, submitOrderRecord } from '@/services/privileged-api';
import { radius, spacing, typography, useBelliColors } from '@/theme';
import { validateCouponForCart } from '@/utils/coupons';

const BASE_SHIPPING = 12;
const FREE_SHIPPING_THRESHOLD = 200;

export default function BagScreen() {
  const colors = useBelliColors();
  const queryClient = useQueryClient();
  const { user, hasRole } = useAuth();
  const { bag, bagSubtotal, updateBagQuantity, clearBag, favoriteIds } = useBag();

  const [orderPlaced, setOrderPlaced] = useState(false);
  const [lastOrderSummary, setLastOrderSummary] = useState<string | null>(null);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<PanelCoupon | null>(null);
  const [couponFeedback, setCouponFeedback] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const checkoutIdempotencyKeyRef = useRef<string>(`idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);

  // Refresh checkout idempotency key whenever bag contents or coupon selection change
  useEffect(() => {
    checkoutIdempotencyKeyRef.current = `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }, [bag, appliedCoupon?.id]);

  const isVip = hasRole('VIP');
  const baseShipping =
    bagSubtotal <= 0 || bagSubtotal >= FREE_SHIPPING_THRESHOLD ? 0 : BASE_SHIPPING;

  const couponEval = useMemo(() => {
    if (!appliedCoupon) return null;
    return validateCouponForCart({
      coupon: appliedCoupon,
      itemsSubtotal: bagSubtotal,
      shippingCost: baseShipping,
      userId: user?.id ?? null,
    });
  }, [appliedCoupon, bagSubtotal, baseShipping, user?.id]);

  const effectiveShipping =
    couponEval?.valid && couponEval.isFreeShipping ? 0 : baseShipping;

  const vipFallbackDeduction =
    isVip && (!appliedCoupon || !couponEval?.valid)
      ? Number(((bagSubtotal * 15) / 100).toFixed(2))
      : 0;

  const couponDeduction =
    couponEval?.valid && !couponEval.isFreeShipping ? couponEval.deduction : 0;

  const totalDiscount =
    couponEval?.valid && couponEval.isFreeShipping
      ? baseShipping
      : couponEval?.valid
        ? couponDeduction
        : vipFallbackDeduction;

  const finalTotal = Math.max(
    0,
    Number((bagSubtotal + effectiveShipping - (couponEval?.valid ? couponDeduction : vipFallbackDeduction)).toFixed(2))
  );

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) return;

    setApplyingCoupon(true);
    setCouponFeedback(null);
    try {
      const coupons = await fetchCoupons();
      const found = coupons.find((c) => c.code.toUpperCase() === code);
      const check = validateCouponForCart({
        coupon: found,
        itemsSubtotal: bagSubtotal,
        shippingCost: baseShipping,
        userId: user?.id ?? null,
      });

      if (!check.valid || !found) {
        setCouponFeedback({
          type: 'error',
          text: check.error || `Promo code "${code}" is not valid.`,
        });
        return;
      }

      setAppliedCoupon(found);
      setCouponInput('');
      setCouponFeedback({
        type: 'success',
        text: `${found.code}: ${check.discountDescription || 'Applied'}`,
      });
    } catch {
      setCouponFeedback({
        type: 'error',
        text: 'Could not verify promo code right now.',
      });
    } finally {
      setApplyingCoupon(false);
    }
  };

  const executeOrderPlacement = async () => {
    if (placing || bag.length === 0) return;
    setPlacing(true);
    setOrderError(null);
    try {
      const validCoupon = couponEval?.valid ? appliedCoupon : null;
      const createdOrder = await submitOrderRecord({
        customerEmail: user?.email || 'guest@wavie.store',
        customerName: user?.displayName || 'Guest Customer',
        total: finalTotal,
        shippingCost: effectiveShipping,
        discountAmount: totalDiscount,
        couponId: validCoupon?.id ?? null,
        couponCode: validCoupon?.code ?? null,
        giftName: couponEval?.valid ? couponEval.giftName ?? null : null,
        userId: user?.id ?? null,
        idempotencyKey: checkoutIdempotencyKeyRef.current,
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
          creatorId: b.product.creator_id ?? null,
          creatorUsername: b.product.creator_username ?? null,
          creatorName: b.product.creator_name ?? null,
          royaltyPercent: b.product.royalty_percent ?? 0,
        })),
      });
      queryClient.invalidateQueries({ queryKey: ['creator-wallet'] });
      queryClient.invalidateQueries({ queryKey: ['nhost-products'] });

      const giftNote = createdOrder.giftName ? ` + Bonus: ${createdOrder.giftName}` : '';
      setLastOrderSummary(
        `Order #${createdOrder.id} submitted (${Number(createdOrder.total).toFixed(2)} €${giftNote}). Order status: ${createdOrder.status} · Payment: Unpaid.`
      );
      clearBag();
      setAppliedCoupon(null);
      setCouponFeedback(null);
      setOrderPlaced(true);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not submit your order. Please check your connection and try again.';
      setOrderError(msg);
      if (process.env.EXPO_OS !== 'web') {
        Alert.alert('Order Failed', msg);
      }
    } finally {
      setPlacing(false);
    }
  };

  const handleCheckout = () => {
    const summaryText = `Place hoodie order for $${finalTotal.toFixed(2)}${
      totalDiscount > 0 ? ` (saving $${totalDiscount.toFixed(2)})` : ''
    }${couponEval?.valid && couponEval.giftName ? ` + 🎁 ${couponEval.giftName}` : ''}?`;

    if (process.env.EXPO_OS === 'web') {
      if (typeof window !== 'undefined' && !window.confirm(summaryText)) {
        return;
      }
      executeOrderPlacement();
      return;
    }

    Alert.alert('Confirm Wavie Order', summaryText, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Place Order', onPress: executeOrderPlacement },
    ]);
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
              ? lastOrderSummary || 'Your hoodies are being packed at the Wavie studio.'
              : 'Explore the hoodie drops and select your size to add pieces to your bag.'
          }
        />
      ) : (
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={process.env.EXPO_OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView
            contentContainerStyle={{ padding: spacing.md, gap: spacing.md }}
            keyboardShouldPersistTaps="handled">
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
              gap: spacing.xs + 2,
            }}>
            {/* Promo Coupon Input */}
            <View style={{ flexDirection: 'row', gap: spacing.xs, alignItems: 'center' }}>
              <TextInput
                value={couponInput}
                onChangeText={(t) => {
                  setCouponInput(t);
                  if (couponFeedback?.type === 'error') setCouponFeedback(null);
                }}
                placeholder="Promo code (WAVIE15, DROP25, FREESHIP, VIPGIFT)"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="characters"
                onSubmitEditing={handleApplyCoupon}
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
                disabled={applyingCoupon}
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
                  {applyingCoupon ? '...' : 'Apply'}
                </Text>
              </Pressable>
            </View>

            {/* Applied Coupon / Validation Feedback */}
            {couponFeedback ? (
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  paddingHorizontal: spacing.sm,
                  paddingVertical: 6,
                  borderRadius: radius.sm,
                  backgroundColor:
                    couponFeedback.type === 'error' ? colors.dangerTint : colors.accentTint,
                  borderWidth: 1,
                  borderColor: couponFeedback.type === 'error' ? colors.danger : colors.accent,
                }}>
                <Text
                  style={[
                    typography.caption,
                    {
                      color: couponFeedback.type === 'error' ? colors.danger : colors.accent,
                      fontWeight: '700',
                      flex: 1,
                    },
                  ]}>
                  {couponFeedback.text}
                </Text>
                {appliedCoupon ? (
                  <Pressable
                    onPress={() => {
                      setAppliedCoupon(null);
                      setCouponFeedback(null);
                    }}>
                    <Text style={[typography.micro, { color: colors.danger, fontWeight: '700' }]}>
                      REMOVE
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            {/* Live re-validation warning if bag subtotal drops below minAmount */}
            {appliedCoupon && couponEval && !couponEval.valid ? (
              <Text style={[typography.caption, { color: colors.danger, fontWeight: '700' }]}>
                ⚠ {appliedCoupon.code}: {couponEval.error}
              </Text>
            ) : null}

            {/* Order Totals Breakdown */}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={[typography.caption, { color: colors.textSecondary }]}>Subtotal</Text>
              <Text style={[typography.caption, { color: colors.text }]}>
                ${bagSubtotal.toFixed(2)}
              </Text>
            </View>

            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={[typography.caption, { color: colors.textSecondary }]}>
                Shipping {bagSubtotal >= FREE_SHIPPING_THRESHOLD ? '(Free over $200)' : ''}
              </Text>
              <Text
                style={[
                  typography.caption,
                  { color: effectiveShipping === 0 ? colors.success : colors.text, fontWeight: '700' },
                ]}>
                {effectiveShipping === 0 ? 'FREE' : `$${effectiveShipping.toFixed(2)}`}
              </Text>
            </View>

            {couponEval?.valid && couponEval.giftName ? (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={[typography.caption, { color: colors.gold, fontWeight: '700' }]}>
                  🎁 Bonus Gift ({appliedCoupon?.code})
                </Text>
                <Text style={[typography.caption, { color: colors.gold, fontWeight: '700' }]}>
                  {couponEval.giftName}
                </Text>
              </View>
            ) : null}

            {totalDiscount > 0 ? (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={[typography.caption, { color: colors.gold, fontWeight: '700' }]}>
                  ★ {couponEval?.valid && appliedCoupon ? `Coupon ${appliedCoupon.code}` : 'VIP 15% Perk'}
                </Text>
                <Text style={[typography.caption, { color: colors.gold, fontWeight: '700' }]}>
                  −${totalDiscount.toFixed(2)}
                </Text>
              </View>
            ) : null}

            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                paddingTop: 4,
                borderTopWidth: 1,
                borderTopColor: colors.border,
              }}>
              <Text style={[typography.body, { color: colors.textSecondary, fontWeight: '700' }]}>
                Total
              </Text>
              <Text style={[typography.sectionTitle, { color: colors.text }]}>
                ${finalTotal.toFixed(2)}
              </Text>
            </View>

            {orderError ? (
              <View
                style={{
                  backgroundColor: colors.dangerTint,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: colors.danger,
                  padding: spacing.sm,
                }}>
                <Text style={[typography.caption, { color: colors.danger }]}>{orderError}</Text>
              </View>
            ) : null}

            <BelliButton
              title="Submit Hoodie Order"
              loading={placing}
              disabled={placing}
              onPress={handleCheckout}
            />
          </View>
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}
