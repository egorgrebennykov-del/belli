import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Href, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BelliButton, BelliInput } from '@/components/belli-ui';
import { useAuth } from '@/context/auth-context';
import { useBag } from '@/context/bag-context';
import { UserRole } from '@/services/nhost';
import { fetchCreatorWallet } from '@/services/privileged-api';
import { radius, spacing, typography, useBelliColors } from '@/theme';

function getRoleBadgeColor(role: UserRole, colors: ReturnType<typeof useBelliColors>) {
  switch (role) {
    case 'VIP':
      return { bg: colors.warningTint, text: colors.gold, border: colors.gold };
    case 'Admin':
      return { bg: colors.dangerTint, text: colors.danger, border: colors.danger };
    case 'Developer':
      return { bg: colors.accentTint, text: colors.accent, border: colors.accent };
    default:
      return { bg: colors.surfaceMuted, text: colors.textSecondary, border: colors.border };
  }
}

export default function ProfileScreen() {
  const colors = useBelliColors();
  const router = useRouter();
  const {
    user,
    isAuthenticated,
    isPrivileged,
    biometricsEnabled,
    biometricsAvailable,
    toggleBiometrics,
    logout,
    updateDisplayName,
    updateAvatar,
  } = useAuth();
  const { favoriteIds, bagCount } = useBag();
  const [updatingPhoto, setUpdatingPhoto] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [draftDisplayName, setDraftDisplayName] = useState(user?.displayName ?? '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const { data: wallet } = useQuery({
    queryKey: ['creator-wallet', user?.id, user?.email],
    queryFn: () => fetchCreatorWallet(user?.id, user?.email),
    enabled: Boolean(isAuthenticated && user),
  });

  if (!isAuthenticated) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: 'center',
            padding: spacing.lg,
            gap: spacing.lg,
          }}>
          <View style={{ alignItems: 'center', gap: spacing.sm }}>
            <View
              style={{
                width: 96,
                height: 96,
                borderRadius: radius.pill,
                backgroundColor: colors.accentTint,
                borderWidth: 2,
                borderColor: colors.accent,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Text style={[typography.brandTitle, { color: colors.accent }]}>W</Text>
            </View>
            <Text style={[typography.screenTitle, { color: colors.text }]}>
              Wavie Club
            </Text>
            <Text
              style={[
                typography.body,
                { color: colors.textSecondary, textAlign: 'center', maxWidth: 290 },
              ]}>
              Sign in to publish new hoodies, edit drop items, and sync your profile.
            </Text>
          </View>

          <View style={{ gap: spacing.sm }}>
            <BelliButton title="Sign In" onPress={() => router.push('/(auth)/login')} />
            <BelliButton
              title="Create Account"
              variant="secondary"
              onPress={() => router.push('/(auth)/register')}
            />
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const pickProfileImage = async (useCamera: boolean) => {
    setUpdatingPhoto(true);
    try {
      const permission = useCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          'Permission Required',
          `Please allow ${useCamera ? 'camera' : 'photo library'} access to update your Belli avatar.`
        );
        return;
      }

      const result = useCamera
        ? await ImagePicker.launchCameraAsync({
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.75,
          })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.75,
          });

      if (!result.canceled && result.assets[0]?.uri) {
        await updateAvatar(result.assets[0].uri);
      }
    } finally {
      setUpdatingPhoto(false);
    }
  };

  const handleAvatarPress = () => {
    Alert.alert('Update Atelier Avatar', 'Choose a photo source', [
      { text: 'Take Photo', onPress: () => pickProfileImage(true) },
      { text: 'Choose from Library', onPress: () => pickProfileImage(false) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const handleSaveProfile = async () => {
    const cleanName = draftDisplayName.trim();
    if (!cleanName) {
      setProfileError('Please enter your name.');
      return;
    }

    setSavingProfile(true);
    setProfileError(null);
    try {
      await updateDisplayName(cleanName);
      setEditingProfile(false);
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : 'Could not update your profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }}>
        <View style={{ alignItems: 'center', gap: spacing.sm }}>
          <Pressable
            onPress={handleAvatarPress}
            disabled={updatingPhoto}
            style={{
              width: 108,
              height: 108,
              borderRadius: radius.pill,
              borderWidth: 2,
              borderColor: colors.accent,
              backgroundColor: colors.accentTint,
              overflow: 'hidden',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            {user?.avatarUrl ? (
              <Image
                source={{ uri: user.avatarUrl }}
                style={{ width: '100%', height: '100%' }}
                contentFit="cover"
              />
            ) : (
              <Text style={[typography.brandTitle, { color: colors.accent }]}>
                {(user?.displayName?.[0] ?? 'B').toUpperCase()}
              </Text>
            )}
          </Pressable>

          <Pressable onPress={handleAvatarPress}>
            <Text style={[typography.caption, { color: colors.accent, fontWeight: '700' }]}>
              {updatingPhoto ? 'Updating...' : '✦ Change Profile Photo'}
            </Text>
          </Pressable>

          <View style={{ width: '100%', gap: spacing.sm }}>
            {editingProfile ? (
              <>
                <BelliInput
                  label="Full Name"
                  value={draftDisplayName}
                  onChangeText={setDraftDisplayName}
                  autoCapitalize="words"
                  returnKeyType="done"
                  onSubmitEditing={handleSaveProfile}
                  editable={!savingProfile}
                />
                {profileError ? (
                  <Text style={[typography.caption, { color: colors.danger }]}>{profileError}</Text>
                ) : null}
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                  <BelliButton
                    title="Cancel"
                    variant="secondary"
                    disabled={savingProfile}
                    onPress={() => {
                      setDraftDisplayName(user?.displayName ?? '');
                      setProfileError(null);
                      setEditingProfile(false);
                    }}
                    style={{ flex: 1 }}
                  />
                  <BelliButton
                    title="Save"
                    loading={savingProfile}
                    onPress={handleSaveProfile}
                    style={{ flex: 1 }}
                  />
                </View>
              </>
            ) : (
              <>
                <Text style={[typography.screenTitle, { color: colors.text, textAlign: 'center' }]}>
                  {user?.displayName || 'Wavie Member'}
                </Text>
                <BelliButton
                  title="Edit Profile"
                  variant="secondary"
                  onPress={() => {
                    setDraftDisplayName(user?.displayName ?? '');
                    setProfileError(null);
                    setEditingProfile(true);
                  }}
                  style={{ alignSelf: 'center', minHeight: 40 }}
                />
              </>
            )}
          </View>
          <Text selectable style={[typography.body, { color: colors.textSecondary }]}>
            {user?.email}
          </Text>

          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              justifyContent: 'center',
              gap: spacing.xs,
              marginTop: 4,
            }}>
            {(user?.roles ?? ['User']).map((role) => {
              const badge = getRoleBadgeColor(role, colors);
              return (
                <View
                  key={role}
                  style={{
                    paddingHorizontal: spacing.sm + 4,
                    paddingVertical: 4,
                    borderRadius: radius.pill,
                    backgroundColor: badge.bg,
                    borderWidth: 1,
                    borderColor: badge.border,
                  }}>
                  <Text style={[typography.micro, { color: badge.text }]}>
                    {role === 'VIP' ? '★ VIP' : role}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <View
            style={{
              flex: 1,
              backgroundColor: colors.surface,
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: colors.border,
              padding: spacing.md,
              alignItems: 'center',
              gap: 4,
            }}>
            <Text style={[typography.screenTitle, { color: colors.accent }]}>
              {favoriteIds.length}
            </Text>
            <Text style={[typography.caption, { color: colors.textSecondary }]}>Saved Looks</Text>
          </View>
          <View
            style={{
              flex: 1,
              backgroundColor: colors.surface,
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: colors.border,
              padding: spacing.md,
              alignItems: 'center',
              gap: 4,
            }}>
            <Text style={[typography.screenTitle, { color: colors.accent }]}>{bagCount}</Text>
            <Text style={[typography.caption, { color: colors.textSecondary }]}>In Bag</Text>
          </View>
        </View>

        {/* Creator Royalties & Account Balance Card */}
        <View
          style={{
            backgroundColor: colors.surface,
            borderRadius: radius.lg,
            borderWidth: 1,
            borderColor: colors.gold,
            padding: spacing.md,
            gap: spacing.sm,
          }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View>
              <Text style={[typography.micro, { color: colors.gold }]}>✦ CREATOR ACCOUNT BALANCE</Text>
              <Text style={[typography.screenTitle, { color: colors.text }]}>
                {(wallet?.balance ?? 0).toFixed(2)} €
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={[typography.caption, { color: colors.success, fontWeight: '700' }]}>
                {wallet?.designsSold ?? 0} hoodies sold
              </Text>
              <Text style={[typography.micro, { color: colors.textSecondary }]}>
                Total earned: {(wallet?.totalEarned ?? 0).toFixed(2)} €
              </Text>
            </View>
          </View>

          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            Publish your custom hoodie designs in Studio — every time someone buys your design, your
            royalty percentage is credited automatically to this balance.
          </Text>

          {wallet && wallet.payouts.length > 0 ? (
            <View
              style={{
                borderTopWidth: 1,
                borderTopColor: colors.border,
                paddingTop: spacing.xs,
                gap: 6,
              }}>
              <Text style={[typography.micro, { color: colors.textMuted }]}>RECENT ROYALTY PAYOUTS</Text>
              {wallet.payouts.slice(0, 5).map((p) => (
                <View
                  key={p.id}
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}>
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={[typography.caption, { color: colors.text, fontWeight: '600' }]}>
                      {p.hoodieTitle} ({p.quantity}×)
                    </Text>
                    <Text style={[typography.micro, { color: colors.textSecondary }]}>
                      Buyer: {p.buyerName} · {p.royaltyPercent}% royalty
                    </Text>
                  </View>
                  <Text style={[typography.caption, { color: colors.success, fontWeight: '700' }]}>
                    +{Number(p.earnedAmount).toFixed(2)} €
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          <BelliButton
            title="✦ Design & Publish Hoodie to Earn"
            variant="secondary"
            onPress={() => router.push('/(tabs)/studio')}
          />
        </View>

        {isPrivileged ? (
          <BelliButton
            title="✦ Open Privileged Panel (Admin / VIP)"
            onPress={() => router.push('/privileged' as Href)}
          />
        ) : null}

        {/* Biometric Security Card (Native Face ID / Fingerprint) */}
        <View
          style={{
            backgroundColor: colors.surface,
            borderRadius: radius.lg,
            borderWidth: 1,
            borderColor: colors.border,
            padding: spacing.md,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: spacing.md,
          }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[typography.cardTitle, { color: colors.text }]}>
              Biometric Action Lock
            </Text>
            <Text style={[typography.caption, { color: colors.textSecondary }]}>
              {biometricsAvailable
                ? 'Require Face ID or Fingerprint before deleting published hoodies.'
                : 'Biometric hardware is unavailable or not enrolled on this device.'}
            </Text>
          </View>
          <Switch
            value={biometricsEnabled}
            disabled={!biometricsAvailable}
            onValueChange={async (next) => {
              const ok = await toggleBiometrics(next);
              if (next && !ok) {
                Alert.alert(
                  'Biometric Verification Cancelled',
                  'Could not verify Face ID / Fingerprint. Biometric lock remains off.'
                );
              }
            }}
            trackColor={{ false: colors.border, true: colors.accentSoft }}
            thumbColor={biometricsEnabled ? colors.accent : colors.surface}
          />
        </View>

        <BelliButton title="Sign Out" variant="danger" onPress={logout} />
      </ScrollView>
    </SafeAreaView>
  );
}
