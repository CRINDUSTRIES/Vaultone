import React, { useState } from "react";
import {
  View, Text, TextInput, Pressable, StyleSheet, KeyboardAvoidingView, Platform,
  ScrollView, ActivityIndicator, Keyboard, TouchableWithoutFeedback,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useAuth } from "@/src/auth";
import { theme, spacing, radius, fs } from "@/src/theme";

export default function Register() {
  const router = useRouter();
  const { register } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const doRegister = async () => {
    setBusy(true); setErr("");
    try {
      if (password.length < 6) throw new Error("Password must be at least 6 characters");
      await register(email.trim(), password, name.trim() || email.split("@")[0]);
      router.replace("/(tabs)/dashboard");
    } catch (e: any) {
      setErr(e?.message || "Registration failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.root}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            <Pressable testID="register-back" onPress={() => router.back()} style={styles.back}>
              <Ionicons name="chevron-back" size={22} color={theme.onSurface} />
            </Pressable>

            <Text style={styles.h1}>Create your vault</Text>
            <Text style={styles.sub}>Encrypted finance + legal + business in one place</Text>

            <View style={styles.card}>
              <Text style={styles.label}>Full Name</Text>
              <TextInput testID="register-name-input" value={name} onChangeText={setName} placeholder="Alex Morgan" placeholderTextColor={theme.onSurfaceSecondary} style={styles.input} />
              <Text style={[styles.label, { marginTop: spacing.lg }]}>Email</Text>
              <TextInput testID="register-email-input" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="you@company.com" placeholderTextColor={theme.onSurfaceSecondary} style={styles.input} />
              <Text style={[styles.label, { marginTop: spacing.lg }]}>Password</Text>
              <TextInput testID="register-password-input" value={password} onChangeText={setPassword} secureTextEntry placeholder="At least 6 chars" placeholderTextColor={theme.onSurfaceSecondary} style={styles.input} />
              {err ? <Text style={styles.err}>{err}</Text> : null}
              <Pressable testID="register-submit-button" onPress={doRegister} disabled={busy} style={styles.primaryBtn}>
                {busy ? <ActivityIndicator color={theme.onBrandPrimary} /> : <Text style={styles.primaryBtnText}>Create Account</Text>}
              </Pressable>
            </View>

            <Pressable testID="go-to-login" onPress={() => router.replace("/(auth)/login")} style={styles.linkRow}>
              <Text style={styles.linkText}>Already have an account? </Text>
              <Text style={[styles.linkText, { color: theme.brandPrimary, fontWeight: "700" }]}>Sign in</Text>
            </Pressable>
          </ScrollView>
        </TouchableWithoutFeedback>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.surface },
  scroll: { padding: spacing.xl, paddingTop: spacing.xxxl + spacing.lg, paddingBottom: spacing.xxxl },
  back: { width: 40, height: 40, borderRadius: radius.md, backgroundColor: theme.surfaceSecondary, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: theme.border, marginBottom: spacing.xl },
  h1: { color: theme.onSurface, fontSize: 30, fontWeight: "800" },
  sub: { color: theme.onSurfaceSecondary, fontSize: fs.lg, marginTop: spacing.sm, marginBottom: spacing.xl },
  card: { backgroundColor: theme.surfaceSecondary, borderRadius: radius.lg, padding: spacing.xl, borderWidth: 1, borderColor: theme.border },
  label: { color: theme.onSurfaceSecondary, fontSize: fs.sm, marginBottom: spacing.sm, textTransform: "uppercase", letterSpacing: 0.6 },
  input: { backgroundColor: theme.surfaceTertiary, color: theme.onSurface, borderRadius: radius.md, paddingHorizontal: spacing.lg, paddingVertical: 14, fontSize: fs.lg, borderWidth: 1, borderColor: theme.border },
  primaryBtn: { marginTop: spacing.xl, backgroundColor: theme.brandPrimary, paddingVertical: 16, borderRadius: radius.md, alignItems: "center", minHeight: 52 },
  primaryBtnText: { color: theme.onBrandPrimary, fontWeight: "800", fontSize: fs.lg },
  err: { color: theme.error, marginTop: spacing.md },
  linkRow: { flexDirection: "row", justifyContent: "center", marginTop: spacing.xl },
  linkText: { color: theme.onSurfaceSecondary, fontSize: fs.base },
});
