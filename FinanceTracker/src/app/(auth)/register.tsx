import React, { useRef, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Link, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BelliButton, BelliInput, BelliPasswordInput, type TextInputHandle } from '@/components/belli-ui';
import { useAuth } from '@/context/auth-context';
import { radius, spacing, typography, useBelliColors } from '@/theme';
import { getPasswordStrength, validateRegisterForm } from '@/utils/validation';

type FieldKey = 'firstName' | 'lastName' | 'email' | 'password' | 'confirmPassword';

export default function RegisterScreen() {
  const colors = useBelliColors();
  const router = useRouter();
  const { register } = useAuth();

  const lastNameRef = useRef<TextInputHandle>(null);
  const emailRef = useRef<TextInputHandle>(null);
  const passwordRef = useRef<TextInputHandle>(null);
  const confirmRef = useRef<TextInputHandle>(null);

  const [values, setValues] = useState<Record<FieldKey, string>>({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [verifyEmail, setVerifyEmail] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const strength = getPasswordStrength(values.password);
  const strengthColors = [colors.danger, colors.danger, colors.warning, colors.success];

  const update = (key: FieldKey) => (text: string) => {
    setValues((v) => ({ ...v, [key]: text }));
    if (fieldErrors[key]) setFieldErrors((p) => ({ ...p, [key]: undefined }));
  };

  const handleRegister = async () => {
    if (submitting) return;
    setServerError(null);
    const result = validateRegisterForm(values);
    setFieldErrors(result.errors);
    if (!result.isValid) return;

    setSubmitting(true);
    try {
      const res = await register(values);
      if (res.verificationRequired) {
        setVerifyEmail(values.email.trim().toLowerCase());
      } else {
        router.replace('/(tabs)');
      }
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Registration failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const cardStyle = {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderCurve: 'continuous' as const,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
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
              style={{ width: 130, height: 124 }}
              contentFit="contain"
            />
            <Text style={[typography.micro, { color: colors.accent }]}>✦ JOIN THE WAVIE CLUB ✦</Text>
          </View>

          {verifyEmail ? (
            <View style={[cardStyle, { alignItems: 'center' }]}>
              <Text style={{ fontSize: 34 }}>✉️</Text>
              <Text style={[typography.screenTitle, { color: colors.text, textAlign: 'center' }]}>
                Check your inbox
              </Text>
              <Text style={[typography.body, { color: colors.textSecondary, textAlign: 'center' }]}>
                We sent a confirmation link to{' '}
                <Text style={{ color: colors.text, fontWeight: '700' }}>{verifyEmail}</Text>. Open it,
                then sign in.
              </Text>
              <BelliButton
                title="Go to Sign In"
                onPress={() => router.replace('/(auth)/login')}
                style={{ alignSelf: 'stretch' }}
              />
            </View>
          ) : (
            <View style={cardStyle}>
              <View style={{ gap: 2 }}>
                <Text style={[typography.screenTitle, { color: colors.text }]}>Create account</Text>
                <Text style={[typography.caption, { color: colors.textSecondary }]}>
                  Save custom designs, track orders and unlock drops early.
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

              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <BelliInput
                    label="First name"
                    placeholder="Alex"
                    autoComplete="given-name"
                    textContentType="givenName"
                    returnKeyType="next"
                    onSubmitEditing={() => lastNameRef.current?.focus()}
                    value={values.firstName}
                    onChangeText={update('firstName')}
                    error={fieldErrors.firstName}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <BelliInput
                    ref={lastNameRef}
                    label="Last name"
                    placeholder="Wave"
                    autoComplete="family-name"
                    textContentType="familyName"
                    returnKeyType="next"
                    onSubmitEditing={() => emailRef.current?.focus()}
                    value={values.lastName}
                    onChangeText={update('lastName')}
                    error={fieldErrors.lastName}
                  />
                </View>
              </View>

              <BelliInput
                ref={emailRef}
                label="Email"
                placeholder="you@example.com"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                returnKeyType="next"
                onSubmitEditing={() => passwordRef.current?.focus()}
                value={values.email}
                onChangeText={update('email')}
                error={fieldErrors.email}
              />

              <View style={{ gap: spacing.xs }}>
                <BelliPasswordInput
                  ref={passwordRef}
                  label="Password"
                  placeholder="9+ characters, letters and numbers"
                  autoComplete="new-password"
                  textContentType="newPassword"
                  returnKeyType="next"
                  onSubmitEditing={() => confirmRef.current?.focus()}
                  value={values.password}
                  onChangeText={update('password')}
                  error={fieldErrors.password}
                />
                {values.password ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <View style={{ flex: 1, flexDirection: 'row', gap: 4 }}>
                      {[1, 2, 3].map((i) => (
                        <View
                          key={i}
                          style={{
                            flex: 1,
                            height: 4,
                            borderRadius: 2,
                            backgroundColor:
                              strength.score >= i ? strengthColors[strength.score] : colors.border,
                          }}
                        />
                      ))}
                    </View>
                    <Text
                      style={[
                        typography.micro,
                        { color: strengthColors[strength.score], minWidth: 64, textAlign: 'right' },
                      ]}>
                      {strength.label}
                    </Text>
                  </View>
                ) : null}
              </View>

              <BelliPasswordInput
                ref={confirmRef}
                label="Repeat password"
                placeholder="Type it again"
                autoComplete="new-password"
                textContentType="newPassword"
                returnKeyType="go"
                onSubmitEditing={handleRegister}
                value={values.confirmPassword}
                onChangeText={update('confirmPassword')}
                error={fieldErrors.confirmPassword}
              />

              <BelliButton title="Create Account" onPress={handleRegister} loading={submitting} />

              <Text style={[typography.caption, { color: colors.textMuted, textAlign: 'center' }]}>
                By signing up you agree to Wavie&apos;s terms and privacy policy.
              </Text>
            </View>
          )}

          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: spacing.xs }}>
            <Text style={[typography.body, { color: colors.textSecondary }]}>Already a member?</Text>
            <Link href="/(auth)/login" replace asChild>
              <Pressable hitSlop={8}>
                <Text style={[typography.body, { color: colors.accent, fontWeight: '700' }]}>
                  Sign in
                </Text>
              </Pressable>
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
