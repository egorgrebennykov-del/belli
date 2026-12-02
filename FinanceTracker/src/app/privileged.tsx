import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { Link, Stack, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BelliButton, BelliInput, BelliStateView } from '@/components/belli-ui';
import { useAuth } from '@/context/auth-context';
import { deleteStoredHoodie } from '@/services/hoodie-storage';
import { fetchNhostProducts, UserRole } from '@/services/nhost';
import {
  createPromoCoupon,
  createUserByAdmin,
  deletePromoCoupon,
  deleteUserByAdmin,
  fetchPrivilegedDashboard,
  OrderStatus,
  PanelUser,
  updateOrderStatusByAdmin,
  updateUserStatusAndRoles,
} from '@/services/privileged-api';
import { radius, spacing, typography, useBelliColors } from '@/theme';

type PanelTab = 'users' | 'privileged' | 'products' | 'orders' | 'coupons';

const ORDER_STATUSES: OrderStatus[] = [
  'Pending',
  'Processing',
  'Shipped',
  'Delivered',
  'Cancelled',
];

const PRIVILEGED_ROLES: UserRole[] = ['VIP', 'Admin', 'Developer'];

export default function PrivilegedPanelScreen() {
  const colors = useBelliColors();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, accessToken, isPrivileged } = useAuth();

  const [activeTab, setActiveTab] = useState<PanelTab>('users');
  const [userSearch, setUserSearch] = useState('');

  // Create user form state
  const [newFirst, setNewFirst] = useState('');
  const [newLast, setNewLast] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newStatus, setNewStatus] = useState<'user' | 'privileged'>('privileged');
  const [newRoles, setNewRoles] = useState<UserRole[]>(['VIP']);

  // Create coupon form state
  const [couponCode, setCouponCode] = useState('');
  const [couponDiscount, setCouponDiscount] = useState('20');

  const {
    data: dashboard,
    isLoading,
    isRefetching,
    error,
    refetch,
  } = useQuery({
    queryKey: ['privileged-dashboard'],
    queryFn: fetchPrivilegedDashboard,
    enabled: isPrivileged,
  });

  const { data: products = [], refetch: refetchProducts } = useQuery({
    queryKey: ['nhost-products', 'All', ''],
    queryFn: () => fetchNhostProducts(accessToken, 'All', ''),
    enabled: isPrivileged,
  });

  const createUserMut = useMutation({
    mutationFn: () =>
      createUserByAdmin({
        firstName: newFirst.trim() || 'Wavie',
        lastName: newLast.trim() || 'Member',
        email: newEmail.trim(),
        status: newStatus,
        roles: newStatus === 'privileged' ? newRoles : ['User'],
      }),
    onSuccess: () => {
      setNewFirst('');
      setNewLast('');
      setNewEmail('');
      queryClient.invalidateQueries({ queryKey: ['privileged-dashboard'] });
    },
    onError: (err) => Alert.alert('Error', err instanceof Error ? err.message : 'Failed'),
  });

  const updateUserMut = useMutation({
    mutationFn: (vars: { id: string; status: 'user' | 'privileged'; roles: UserRole[] }) =>
      updateUserStatusAndRoles(vars.id, vars.status, vars.roles),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['privileged-dashboard'] }),
  });

  const deleteUserMut = useMutation({
    mutationFn: (id: string) => deleteUserByAdmin(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['privileged-dashboard'] }),
  });

  const updateOrderMut = useMutation({
    mutationFn: (vars: { id: string; status: OrderStatus }) =>
      updateOrderStatusByAdmin(vars.id, vars.status),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['privileged-dashboard'] }),
  });

  const createCouponMut = useMutation({
    mutationFn: () => createPromoCoupon(couponCode, Number(couponDiscount) || 15),
    onSuccess: () => {
      setCouponCode('');
      queryClient.invalidateQueries({ queryKey: ['privileged-dashboard'] });
    },
    onError: (err) => Alert.alert('Error', err instanceof Error ? err.message : 'Failed'),
  });

  const deleteCouponMut = useMutation({
    mutationFn: (id: string) => deletePromoCoupon(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['privileged-dashboard'] }),
  });

  const users = dashboard?.users ?? [];
  const orders = dashboard?.orders ?? [];
  const coupons = dashboard?.coupons ?? [];

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.email.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        `${u.firstName} ${u.lastName}`.toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  const privilegedUsers = useMemo(
    () => users.filter((u) => u.status === 'privileged'),
    [users]
  );

  if (!isPrivileged) {
    return (
      <BelliStateView
        mode="error"
        title="Access Restricted"
        message="Only Privileged accounts (VIP, Admin, Developer) can access the Wavie Control Panel."
      />
    );
  }

  const toggleRoleForUser = (target: PanelUser, role: UserRole) => {
    if (role === 'VIP') return; // In Al-Warda, every privileged user always keeps VIP
    const has = target.roles.includes(role);
    const nextRoles: UserRole[] = has
      ? target.roles.filter((r) => r !== role)
      : [...target.roles, role];
    updateUserMut.mutate({ id: target.id, status: 'privileged', roles: nextRoles });
  };

  const tabs: Array<{ key: PanelTab; label: string; count: number }> = [
    { key: 'users', label: 'Users', count: users.length },
    { key: 'privileged', label: 'Privileged', count: privilegedUsers.length },
    { key: 'products', label: 'Products', count: products.length },
    { key: 'orders', label: 'Orders', count: orders.length },
    { key: 'coupons', label: 'Coupons', count: coupons.length },
  ];

  return (
    <>
      <Stack.Screen options={{ title: 'Privileged Panel' }} />
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['bottom']}>
        {/* Top Summary Banner */}
        <View
          style={{
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.sm + 2,
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
            gap: spacing.sm,
            backgroundColor: colors.surface,
          }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View>
              <Text style={[typography.micro, { color: colors.gold }]}>
                ✦ WAVIE PRIVILEGED CONTROL
              </Text>
              <Text style={[typography.cardTitle, { color: colors.text }]}>
                Signed in as {user?.displayName} ({(user?.roles ?? []).join(' · ')})
              </Text>
            </View>
          </View>

          {/* Horizontal Section Tabs (Mirrors Al-Warda Privileged Navigation) */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: spacing.xs }}>
            {tabs.map((tab) => {
              const active = activeTab === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => setActiveTab(tab.key)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    paddingHorizontal: spacing.md,
                    paddingVertical: 7,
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
                    {tab.label}
                  </Text>
                  <View
                    style={{
                      paddingHorizontal: 6,
                      paddingVertical: 1,
                      borderRadius: radius.pill,
                      backgroundColor: active ? 'rgba(255,255,255,0.22)' : colors.surface,
                    }}>
                    <Text
                      style={[
                        typography.micro,
                        { color: active ? colors.onAccent : colors.textMuted },
                      ]}>
                      {tab.count}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {isLoading && !dashboard ? (
          <BelliStateView
            mode="loading"
            title="Loading Privileged Panel"
            message="Fetching users, orders, coupons, and products..."
          />
        ) : error && !dashboard ? (
          <BelliStateView
            mode="error"
            title="Panel Error"
            message={error instanceof Error ? error.message : 'Unable to load dashboard.'}
            actionLabel="Retry"
            onAction={() => refetch()}
          />
        ) : (
          <ScrollView
            contentContainerStyle={{ padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xxl }}
            refreshControl={
              <RefreshControl
                refreshing={isRefetching}
                onRefresh={() => {
                  refetch();
                  refetchProducts();
                }}
                tintColor={colors.accent}
              />
            }>
            {/* TAB 1: USERS */}
            {activeTab === 'users' ? (
              <>
                <View
                  style={{
                    backgroundColor: colors.surface,
                    borderRadius: radius.lg,
                    borderWidth: 1,
                    borderColor: colors.border,
                    padding: spacing.md,
                    gap: spacing.sm,
                  }}>
                  <Text style={[typography.sectionTitle, { color: colors.text }]}>
                    + Create User (Admin)
                  </Text>
                  <View style={{ flexDirection: 'row', gap: spacing.xs }}>
                    <View style={{ flex: 1 }}>
                      <BelliInput
                        label="First Name"
                        placeholder="Alex"
                        value={newFirst}
                        onChangeText={setNewFirst}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <BelliInput
                        label="Last Name"
                        placeholder="Wave"
                        value={newLast}
                        onChangeText={setNewLast}
                      />
                    </View>
                  </View>
                  <BelliInput
                    label="Email"
                    placeholder="member@wavie.store"
                    autoCapitalize="none"
                    value={newEmail}
                    onChangeText={setNewEmail}
                  />
                  <View style={{ flexDirection: 'row', gap: spacing.xs }}>
                    {(['user', 'privileged'] as const).map((st) => (
                      <Pressable
                        key={st}
                        onPress={() => setNewStatus(st)}
                        style={{
                          flex: 1,
                          paddingVertical: 8,
                          borderRadius: radius.pill,
                          alignItems: 'center',
                          backgroundColor:
                            newStatus === st ? colors.accent : colors.surfaceElevated,
                          borderWidth: 1,
                          borderColor: newStatus === st ? colors.accent : colors.border,
                        }}>
                        <Text
                          style={[
                            typography.caption,
                            {
                              color: newStatus === st ? colors.onAccent : colors.textSecondary,
                              fontWeight: '700',
                            },
                          ]}>
                          {st === 'privileged' ? '★ Privileged' : 'Standard User'}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  {newStatus === 'privileged' ? (
                    <View style={{ flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' }}>
                      {PRIVILEGED_ROLES.map((r) => {
                        const active = newRoles.includes(r);
                        return (
                          <Pressable
                            key={r}
                            onPress={() => {
                              if (r === 'VIP') return;
                              setNewRoles((prev) =>
                                prev.includes(r) ? prev.filter((x) => x !== r) : [...prev, r]
                              );
                            }}
                            style={{
                              paddingHorizontal: spacing.md,
                              paddingVertical: 5,
                              borderRadius: radius.pill,
                              backgroundColor: active ? colors.warningTint : colors.surfaceElevated,
                              borderWidth: 1,
                              borderColor: active ? colors.gold : colors.border,
                            }}>
                            <Text
                              style={[
                                typography.caption,
                                { color: active ? colors.gold : colors.textMuted, fontWeight: '700' },
                              ]}>
                              {active ? `✓ ${r}` : r}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : null}
                  <BelliButton
                    title="Create Account"
                    loading={createUserMut.isPending}
                    onPress={() => {
                      if (!newEmail.trim()) {
                        Alert.alert('Email Required', 'Enter an email address.');
                        return;
                      }
                      createUserMut.mutate();
                    }}
                  />
                </View>

                <TextInput
                  value={userSearch}
                  onChangeText={setUserSearch}
                  placeholder="Search users by name or email..."
                  placeholderTextColor={colors.textMuted}
                  style={{
                    height: 42,
                    borderRadius: radius.pill,
                    backgroundColor: colors.surface,
                    borderWidth: 1,
                    borderColor: colors.border,
                    paddingHorizontal: spacing.md,
                    color: colors.text,
                  }}
                />

                {filteredUsers.map((u) => {
                  const isPriv = u.status === 'privileged';
                  return (
                    <View
                      key={u.id}
                      style={{
                        backgroundColor: colors.surface,
                        borderRadius: radius.lg,
                        borderWidth: 1,
                        borderColor: isPriv ? colors.borderStrong : colors.border,
                        padding: spacing.md,
                        gap: spacing.xs,
                      }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <View style={{ flex: 1 }}>
                          <Text style={[typography.cardTitle, { color: colors.text }]}>
                            {u.firstName} {u.lastName}
                          </Text>
                          <Text style={[typography.caption, { color: colors.textSecondary }]}>
                            {u.email}
                          </Text>
                        </View>
                        <View
                          style={{
                            paddingHorizontal: 10,
                            paddingVertical: 4,
                            borderRadius: radius.pill,
                            backgroundColor: isPriv ? colors.warningTint : colors.surfaceMuted,
                            borderWidth: 1,
                            borderColor: isPriv ? colors.gold : colors.border,
                          }}>
                          <Text
                            style={[
                              typography.micro,
                              { color: isPriv ? colors.gold : colors.textSecondary },
                            ]}>
                            {isPriv ? '★ PRIVILEGED' : 'USER'}
                          </Text>
                        </View>
                      </View>

                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                        {u.roles.map((r) => (
                          <View
                            key={r}
                            style={{
                              paddingHorizontal: 8,
                              paddingVertical: 3,
                              borderRadius: radius.pill,
                              backgroundColor: colors.accentTint,
                            }}>
                            <Text style={[typography.micro, { color: colors.accent }]}>{r}</Text>
                          </View>
                        ))}
                      </View>

                      <View style={{ flexDirection: 'row', gap: spacing.xs, marginTop: spacing.xs }}>
                        <Pressable
                          onPress={() =>
                            updateUserMut.mutate({
                              id: u.id,
                              status: isPriv ? 'user' : 'privileged',
                              roles: isPriv ? ['User'] : ['VIP'],
                            })
                          }
                          style={{
                            flex: 1,
                            paddingVertical: 8,
                            borderRadius: radius.md,
                            backgroundColor: isPriv ? colors.surfaceElevated : colors.accentTint,
                            borderWidth: 1,
                            borderColor: isPriv ? colors.border : colors.accent,
                            alignItems: 'center',
                          }}>
                          <Text
                            style={[
                              typography.caption,
                              { color: isPriv ? colors.textSecondary : colors.accent, fontWeight: '700' },
                            ]}>
                            {isPriv ? 'Demote to User' : '★ Promote to Privileged'}
                          </Text>
                        </Pressable>
                        {u.id !== 'test_vip_1' ? (
                          <Pressable
                            onPress={() => deleteUserMut.mutate(u.id)}
                            style={{
                              paddingHorizontal: spacing.md,
                              paddingVertical: 8,
                              borderRadius: radius.md,
                              backgroundColor: colors.dangerTint,
                              borderWidth: 1,
                              borderColor: colors.danger,
                              alignItems: 'center',
                            }}>
                            <Text style={[typography.caption, { color: colors.danger, fontWeight: '700' }]}>
                              Delete
                            </Text>
                          </Pressable>
                        ) : null}
                      </View>
                    </View>
                  );
                })}
              </>
            ) : null}

            {/* TAB 2: PRIVILEGED ROLES */}
            {activeTab === 'privileged' ? (
              <>
                <Text style={[typography.caption, { color: colors.textSecondary }]}>
                  Every privileged user automatically holds VIP status. Toggle Admin or Developer permissions below:
                </Text>
                {privilegedUsers.map((u) => (
                  <View
                    key={u.id}
                    style={{
                      backgroundColor: colors.surface,
                      borderRadius: radius.lg,
                      borderWidth: 1,
                      borderColor: colors.borderStrong,
                      padding: spacing.md,
                      gap: spacing.sm,
                    }}>
                    <View>
                      <Text style={[typography.cardTitle, { color: colors.text }]}>
                        {u.firstName} {u.lastName} ({u.username})
                      </Text>
                      <Text style={[typography.caption, { color: colors.textSecondary }]}>
                        {u.email}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' }}>
                      {PRIVILEGED_ROLES.map((role) => {
                        const active = u.roles.includes(role);
                        return (
                          <Pressable
                            key={role}
                            onPress={() => toggleRoleForUser(u, role)}
                            style={{
                              paddingHorizontal: spacing.md,
                              paddingVertical: 6,
                              borderRadius: radius.pill,
                              backgroundColor: active ? colors.warningTint : colors.surfaceElevated,
                              borderWidth: 1,
                              borderColor: active ? colors.gold : colors.border,
                            }}>
                            <Text
                              style={[
                                typography.caption,
                                { color: active ? colors.gold : colors.textMuted, fontWeight: '700' },
                              ]}>
                              {active ? `✓ ${role}` : role}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                ))}
              </>
            ) : null}

            {/* TAB 3: PRODUCTS */}
            {activeTab === 'products' ? (
              <>
                <BelliButton
                  title="+ Publish New Hoodie"
                  onPress={() => router.push('/product/manage')}
                />
                {products.map((item) => (
                  <View
                    key={item.id}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: spacing.md,
                      backgroundColor: colors.surface,
                      borderRadius: radius.lg,
                      borderWidth: 1,
                      borderColor: colors.border,
                      padding: spacing.sm + 4,
                    }}>
                    <Image
                      source={{ uri: item.image }}
                      style={{ width: 64, height: 64, borderRadius: radius.md }}
                      contentFit="cover"
                    />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text numberOfLines={1} style={[typography.cardTitle, { color: colors.text }]}>
                        {item.title}
                      </Text>
                      <Text style={[typography.caption, { color: colors.textSecondary }]}>
                        ${Number(item.price).toFixed(2)} · {item.category}
                        {item.primary_hex ? ` · ${item.primary_hex}` : ''}
                      </Text>
                    </View>
                    <Link
                      href={{ pathname: '/product/[id]', params: { id: item.id } }}
                      asChild>
                      <Pressable
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 6,
                          borderRadius: radius.sm,
                          backgroundColor: colors.accentTint,
                        }}>
                        <Text style={[typography.caption, { color: colors.accent, fontWeight: '700' }]}>
                          Open
                        </Text>
                      </Pressable>
                    </Link>
                    {item.id.startsWith('custom-') ? (
                      <Pressable
                        onPress={async () => {
                          await deleteStoredHoodie(item.id);
                          refetchProducts();
                        }}
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 6,
                          borderRadius: radius.sm,
                          backgroundColor: colors.dangerTint,
                        }}>
                        <Text style={[typography.caption, { color: colors.danger, fontWeight: '700' }]}>
                          ×
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                ))}
              </>
            ) : null}

            {/* TAB 4: ORDERS */}
            {activeTab === 'orders' ? (
              orders.length === 0 ? (
                <BelliStateView
                  mode="empty"
                  title="No orders yet"
                  message="Orders placed from the Shopping Bag will appear here with custom hoodie photos and RGB specs."
                />
              ) : (
                orders.map((ord) => (
                  <View
                    key={ord.id}
                    style={{
                      backgroundColor: colors.surface,
                      borderRadius: radius.lg,
                      borderWidth: 1,
                      borderColor: colors.border,
                      padding: spacing.md,
                      gap: spacing.sm,
                    }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={[typography.cardTitle, { color: colors.text }]}>
                        {ord.id} · ${ord.total.toFixed(2)}
                      </Text>
                      <Text style={[typography.micro, { color: colors.gold }]}>{ord.status}</Text>
                    </View>
                    <Text style={[typography.caption, { color: colors.textSecondary }]}>
                      {ord.customerName} ({ord.customerEmail})
                      {ord.couponCode ? ` · Promo: ${ord.couponCode}` : ''}
                    </Text>

                    {ord.items.map((it, idx) => (
                      <View key={`${ord.id}-${idx}`} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                        <Image
                          source={{ uri: it.image }}
                          style={{ width: 42, height: 42, borderRadius: radius.sm }}
                          contentFit="cover"
                        />
                        <View style={{ flex: 1 }}>
                          <Text numberOfLines={1} style={[typography.caption, { color: colors.text, fontWeight: '700' }]}>
                            {it.title} ({it.size}) × {it.quantity}
                          </Text>
                          {it.primary_hex ? (
                            <Text style={[typography.micro, { color: colors.textMuted }]}>
                              {it.primary_hex}
                              {it.primary_r !== undefined
                                ? ` · RGB(${it.primary_r},${it.primary_g},${it.primary_b})`
                                : ''}
                            </Text>
                          ) : null}
                        </View>
                      </View>
                    ))}

                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={{ gap: 6 }}>
                      {ORDER_STATUSES.map((st) => {
                        const active = ord.status === st;
                        return (
                          <Pressable
                            key={st}
                            onPress={() => updateOrderMut.mutate({ id: ord.id, status: st })}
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
                              {st}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  </View>
                ))
              )
            ) : null}

            {/* TAB 5: COUPONS */}
            {activeTab === 'coupons' ? (
              <>
                <View
                  style={{
                    backgroundColor: colors.surface,
                    borderRadius: radius.lg,
                    borderWidth: 1,
                    borderColor: colors.border,
                    padding: spacing.md,
                    gap: spacing.sm,
                  }}>
                  <Text style={[typography.sectionTitle, { color: colors.text }]}>
                    + Create Promo Coupon
                  </Text>
                  <View style={{ flexDirection: 'row', gap: spacing.xs }}>
                    <View style={{ flex: 2 }}>
                      <BelliInput
                        label="Code"
                        placeholder="WAVIE30"
                        autoCapitalize="characters"
                        value={couponCode}
                        onChangeText={setCouponCode}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <BelliInput
                        label="Discount %"
                        placeholder="20"
                        keyboardType="number-pad"
                        value={couponDiscount}
                        onChangeText={setCouponDiscount}
                      />
                    </View>
                  </View>
                  <BelliButton
                    title="Add Coupon"
                    loading={createCouponMut.isPending}
                    onPress={() => createCouponMut.mutate()}
                  />
                </View>

                {coupons.map((cpn) => (
                  <View
                    key={cpn.id}
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      backgroundColor: colors.surface,
                      borderRadius: radius.lg,
                      borderWidth: 1,
                      borderColor: colors.border,
                      padding: spacing.md,
                    }}>
                    <View>
                      <Text style={[typography.cardTitle, { color: colors.gold }]}>{cpn.code}</Text>
                      <Text style={[typography.caption, { color: colors.textSecondary }]}>
                        {cpn.discountPercent}% off hoodie orders
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => deleteCouponMut.mutate(cpn.id)}
                      style={{
                        paddingHorizontal: spacing.md,
                        paddingVertical: 6,
                        borderRadius: radius.sm,
                        backgroundColor: colors.dangerTint,
                      }}>
                      <Text style={[typography.caption, { color: colors.danger, fontWeight: '700' }]}>
                        Delete
                      </Text>
                    </Pressable>
                  </View>
                ))}
              </>
            ) : null}
          </ScrollView>
        )}
      </SafeAreaView>
    </>
  );
}
