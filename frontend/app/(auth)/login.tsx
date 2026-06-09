import React, { useState, useEffect } from "react";
import {
  View, Text, TextInput, Pressable, StyleSheet, KeyboardAvoidingView, Platform,
  ScrollView, ActivityIndicator, Keyboard, TouchableWithoutFeedback,
} from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import * as LocalAuthentication from "expo-local-authentication";
import { useAuth } from "@/src/auth";
import { theme, spacing, radius, fs } from "@/src/theme";

const BG = "https://images.unsplash.com/photo-1585314062340-f1a5a7c9328d?crop=entropy&cs=srgb&fm=jpg&ixid=M3w3NTY2NzF8MHwxfHNlYXJjaHwxfHwlMjJhYnN0cmFjdCUyMGRhcmslMjBncmF5JTIwdGV4dHVyZSUyMG1pbmltYWxpc3QlMjJ8ZW58MHx8fHwxNzgxMDQ3MTQ4fDA&ixlib=rb-4.1.0&q=85";

export default function Login() {
  const router = useRouter();
  const { login, biometricEnabled, user } = useAuth();
  const [email, setEmail] = useState("admin@vault.app");
  const [password, setPassword] = useState("Admin@123");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [bioAvail, setBioAvail] = useState(false);

  useEffect(() => {
    (async () => {
      if (Platform.OS === "web") return;
      const has = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      setBioAvail(has && enrolled);
    })();
  }, []);

  const doLogin = async () => {
    setBusy(true); setErr("");
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      await login(email.trim(), password);
      router.replace("/(tabs)/dashboard");
    } catch (e: any) {
      setErr(e?.message || "Login failed");
      try { await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error); } catch {}
    } finally {
      setBusy(false);
    }
  };

  const doBiometric = async () => {
    if (Platform.OS === "web") { setErr("Biometric not available on web"); return; }
    const res = await LocalAuthentication.authenticateAsync({
      promptMessage: "Unlock VaultBusiness",
      fallbackLabel: "Use password",
    });
    if (res.success) {
      if (user) router.replace("/(tabs)/dashboard");
      else doLogin();
    }
  };

  return (
    <View style={styles.root}>
      <Image source={{ uri: BG }} style={StyleSheet.absoluteFill} contentFit="cover" />
      <LinearGradient
        colors={["rgba(18,18,18,0.5)", "rgba(18,18,18,0.85)", "rgba(18,18,18,1)"]}
        style={StyleSheet.absoluteFill}
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            <View style={styles.brandRow}>
              <View style={styles.brandBadge}>
                <Ionicons name="shield-checkmark" size={22} color={theme.onBrandPrimary} />
              </View>
              <Text style={styles.brandName}>VaultBusiness</Text>
            </View>

            <Text style={styles.h1}>Welcome back</Text>
            <Text style={styles.sub}>Sign in to your secure command center</Text>

            <View style={styles.card}>
              <Text style={styles.label}>Email</Text>
              <TextInput
                testID="login-email-input"
                value={email}
                onChangeText={setEmail}
                placeholder="you@company.com"
                placeholderTextColor={theme.onSurfaceSecondary}
                autoCapitalize="none"
                keyboardType="email-address"
                style={styles.input}
              />
              <Text style={[styles.label, { marginTop: spacing.lg }]}>Password</Text>
              <TextInput
                testID="login-password-input"
                value={password}
                onChangeText={setPassword}
                placeholder="••••••••"
                placeholderTextColor={theme.onSurfaceSecondary}
                secureTextEntry
                style={styles.input}
              />
              {err ? <Text style={styles.err} testID="login-error">{err}</Text> : null}

              <Pressable
                testID="login-submit-button"
                onPress={doLogin}
                disabled={busy}
                style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.9 }]}
              >
                {busy ? <ActivityIndicator color={theme.onBrandPrimary} /> : <Text style={styles.primaryBtnText}>Sign In</Text>}
              </Pressable>

              {bioAvail && biometricEnabled && (
                <Pressable testID="login-biometric-button" onPress={doBiometric} style={styles.bioBtn}>
                  <Ionicons name="finger-print" size={18} color={theme.brandPrimary} />
                  <Text style={styles.bioText}>Unlock with Biometrics</Text>
                </Pressable>
              )}
            </View>

            <Pressable testID="go-to-register" onPress={() => router.push("/(auth)/register")} style={styles.linkRow}>
              <Text style={styles.linkText}>Don't have an account? </Text>
              <Text style={[styles.linkText, { color: theme.brandPrimary, fontWeight: "700" }]}>Sign up</Text>
            </Pressable>
          </ScrollView>
        </TouchableWithoutFeedback>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.surface },
  scroll: { padding: spacing.xl, paddingTop: spacing.xxxl + spacing.xl, paddingBottom: spacing.xxxl },
  brandRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginBottom: spacing.xxl },
  brandBadge: { width: 36, height: 36, borderRadius: radius.md, backgroundColor: theme.brandPrimary, alignItems: "center", justifyContent: "center" },
  brandName: { color: theme.onSurface, fontSize: fs.lg, fontWeight: "700", letterSpacing: 0.2 },
  h1: { color: theme.onSurface, fontSize: 32, fontWeight: "800" },
  sub: { color: theme.onSurfaceSecondary, fontSize: fs.lg, marginTop: spacing.sm, marginBottom: spacing.xl },
  card: { backgroundColor: theme.surfaceSecondary, borderRadius: radius.lg, padding: spacing.xl, borderWidth: 1, borderColor: theme.border },
  label: { color: theme.onSurfaceSecondary, fontSize: fs.sm, marginBottom: spacing.sm, textTransform: "uppercase", letterSpacing: 0.6 },
  input: {
    backgroundColor: theme.surfaceTertiary, color: theme.onSurface, borderRadius: radius.md,
    paddingHorizontal: spacing.lg, paddingVertical: 14, fontSize: fs.lg, borderWidth: 1, borderColor: theme.border,
  },
  primaryBtn: {
    marginTop: spacing.xl, backgroundColor: theme.brandPrimary, paddingVertical: 16, borderRadius: radius.md,
    alignItems: "center", justifyContent: "center", minHeight: 52,
  },
  primaryBtnText: { color: theme.onBrandPrimary, fontWeight: "800", fontSize: fs.lg },
  bioBtn: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: spacing.sm, marginTop: spacing.lg, paddingVertical: 12 },
  bioText: { color: theme.brandPrimary, fontWeight: "700" },
  err: { color: theme.error, marginTop: spacing.md, fontSize: fs.base },
  linkRow: { flexDirection: "row", justifyContent: "center", marginTop: spacing.xl },
  linkText: { color: theme.onSurfaceSecondary, fontSize: fs.base },
});
