import React, { useRef, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Link, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BelliButton, BelliInput, BelliPasswordInput, type TextInputHandle } from '@/components/belli-ui';
import { useAuth } from '@/context/auth-context';
import { radius, spacing, typography, useBelliColors } from '@/theme';
import { validateLoginForm } from '@/utils/validation';

export default function LoginScreen() {
  const colors = useBelliColors();
  const router = useRouter();
  const { login } = useAuth();
  const passwordRef = useRef<TextInputHandle>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleLogin = async () => {
    if (submitting) return;
    setServerError(null);
    const result = validateLoginForm({ email, password });
    setFieldErrors(result.errors);
    if (!result.isValid) return;

    setSubmitting(true);
    try {
      await login(email, password);
      router.replace('/(tabs)');
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : 'Unable to sign in. Please check your credentials.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const devDemoEmail =
    __DEV__ && process.env.EXPO_PUBLIC_ENABLE_DEV_DEMO === 'true'
      ? process.env.EXPO_PUBLIC_DEV_DEMO_EMAIL?.trim() || ''
      : '';
  const devDemoPassword =
    __DEV__ && process.env.EXPO_PUBLIC_ENABLE_DEV_DEMO === 'true'
      ? process.env.EXPO_PUBLIC_DEV_DEMO_PASSWORD || ''
      : '';

  const fillDevDemo = () => {
    if (!devDemoEmail) return;
    setEmail(devDemoEmail);
    setPassword(devDemoPassword);
    setFieldErrors({});
    setServerError(null);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={process.env.EXPO_OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: 'center',
            padding: spacing.lg,
            gap: spacing.lg,
            width: '100%',
            maxWidth: 460,
            alignSelf: 'center',
          }}
          keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: 'center', gap: spacing.xs }}>
            <Image
              source={require('../../../assets/images/wavie-logo.png')}
              style={{ width: 200, height: 190 }}
              contentFit="contain"
            />
            <Text style={[typography.micro, { color: colors.accent }]}>✦ HOODIE STORE ✦</Text>
          </View>

          <View
            style={{
              backgroundColor: colors.surface,
              borderRadius: radius.xl,
              borderCurve: 'continuous',
              borderWidth: 1,
              borderColor: colors.border,
              padding: spacing.lg,
              gap: spacing.md,
            }}>
            <View style={{ gap: 2 }}>
              <Text style={[typography.screenTitle, { color: colors.text }]}>Welcome back</Text>
              <Text style={[typography.caption, { color: colors.textSecondary }]}>
                Sign in to track orders, save designs and get member perks.
              </Text>
            </View>

            {serverError ? (
              <View
                style={{
                  backgroundColor: colors.dangerTint,
                  borderRadius: radius.md,
                  padding: spacing.sm + 4,
                  borderWidth: 1,
                  borderColor: colors.danger,
                }}>
                <Text style={[typography.caption, { color: colors.danger }]}>{serverError}</Text>
              </View>
            ) : null}

            <BelliInput
              label="Email"
              placeholder="name@wavie.store"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
              returnKeyType="next"
              onSubmitEditing={() => passwordRef.current?.focus()}
              value={email}
              onChangeText={(text) => {
                setEmail(text);
                if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
              }}
              error={fieldErrors.email}
            />

            <BelliPasswordInput
              ref={passwordRef}
              label="Password"
              placeholder="At least 9 characters"
              autoComplete="current-password"
              textContentType="password"
              returnKeyType="go"
              onSubmitEditing={handleLogin}
              value={password}
              onChangeText={(text) => {
                setPassword(text);
                if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
              }}
              error={fieldErrors.password}
            />

            <BelliButton title="Sign In" onPress={handleLogin} loading={submitting} />

            {devDemoEmail ? (
              <Pressable
                onPress={fillDevDemo}
                style={{
                  alignSelf: 'center',
                  paddingVertical: spacing.xs + 2,
                  paddingHorizontal: spacing.md,
                  borderRadius: radius.pill,
                  backgroundColor: colors.accentTint,
                }}>
                <Text style={[typography.caption, { color: colors.gold, fontWeight: '700' }]}>
                  ★ Dev Demo Credentials
                </Text>
              </Pressable>
            ) : null}
          </View>

          <View style={{ gap: spacing.sm, alignItems: 'center' }}>
            <View style={{ flexDirection: 'row', gap: spacing.xs }}>
              <Text style={[typography.body, { color: colors.textSecondary }]}>New to Wavie?</Text>
              <Link href="/(auth)/register" replace asChild>
                <Pressable hitSlop={8}>
                  <Text style={[typography.body, { color: colors.accent, fontWeight: '700' }]}>
                    Create account
                  </Text>
                </Pressable>
              </Link>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
