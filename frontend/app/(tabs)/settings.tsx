import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, Pressable, Switch, ScrollView, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as LocalAuthentication from "expo-local-authentication";
import { useRouter } from "expo-router";
import { useAuth } from "@/src/auth";
import { theme, spacing, radius, fs } from "@/src/theme";

export default function Settings() {
  const { user, logout, biometricEnabled, setBiometricEnabled } = useAuth();
  const router = useRouter();
  const [twoFA, setTwoFA] = useState(false);
  const [notifications, setNotifications] = useState(true);
  const [bioAvail, setBioAvail] = useState(false);

  useEffect(() => {
    (async () => {
      if (Platform.OS === "web") return;
      const has = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      setBioAvail(has && enrolled);
    })();
  }, []);

  const toggleBio = async (v: boolean) => {
    if (v && Platform.OS !== "web") {
      const res = await LocalAuthentication.authenticateAsync({ promptMessage: "Enable biometric unlock" });
      if (!res.success) return;
    }
    await setBiometricEnabled(v);
  };

  const doLogout = async () => {
    await logout();
    router.replace("/(auth)/login");
  };

  return (
    <SafeAreaView style={styles.root} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120 }}>
        <Text style={styles.h1}>Profile</Text>

        <View style={styles.profile}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{(user?.name || "U").charAt(0).toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1, marginLeft: spacing.md }}>
            <Text style={styles.name} testID="settings-user-name">{user?.name || "User"}</Text>
            <Text style={styles.email}>{user?.email}</Text>
          </View>
          <View style={styles.proBadge}>
            <Ionicons name="diamond" size={12} color={theme.brandSecondary} />
            <Text style={styles.proBadgeText}>PRO</Text>
          </View>
        </View>

        <Text style={styles.section}>Security</Text>
        <View style={styles.card}>
          <SettingRow
            icon="finger-print"
            label="Biometric Unlock"
            hint={Platform.OS === "web" ? "Not available on web" : (bioAvail ? "Face ID / Fingerprint" : "No biometrics enrolled on device")}
          >
            <Switch
              testID="bio-switch"
              value={biometricEnabled}
              onValueChange={toggleBio}
              disabled={Platform.OS === "web" || !bioAvail}
              thumbColor={biometricEnabled ? theme.brandPrimary : "#666"}
              trackColor={{ false: theme.surfaceTertiary, true: theme.brandTertiary }}
            />
          </SettingRow>
          <View style={styles.divider} />
          <SettingRow icon="shield-checkmark" label="Two-Factor Auth" hint="Authenticator app">
            <Switch testID="2fa-switch" value={twoFA} onValueChange={setTwoFA} thumbColor={twoFA ? theme.brandPrimary : "#666"} trackColor={{ false: theme.surfaceTertiary, true: theme.brandTertiary }} />
          </SettingRow>
          <View style={styles.divider} />
          <SettingRow icon="key" label="Change Password" hint="Update your secret" chevron />
        </View>

        <Text style={styles.section}>Preferences</Text>
        <View style={styles.card}>
          <SettingRow icon="notifications" label="Notifications" hint="Real-time alerts">
            <Switch testID="notif-switch" value={notifications} onValueChange={setNotifications} thumbColor={notifications ? theme.brandPrimary : "#666"} trackColor={{ false: theme.surfaceTertiary, true: theme.brandTertiary }} />
          </SettingRow>
          <View style={styles.divider} />
          <SettingRow icon="cash" label="Currency" hint={user?.currency || "USD"} chevron />
          <View style={styles.divider} />
          <SettingRow icon="cloud-done" label="Cloud Sync" hint="All data backed up" />
        </View>

        <Text style={styles.section}>About</Text>
        <View style={styles.card}>
          <SettingRow icon="help-circle" label="Help & Support" chevron />
          <View style={styles.divider} />
          <SettingRow icon="document-text" label="Terms & Privacy" chevron />
        </View>

        <Pressable testID="logout-btn" onPress={doLogout} style={styles.logout}>
          <Ionicons name="log-out" size={18} color={theme.error} />
          <Text style={styles.logoutText}>Log Out</Text>
        </Pressable>

        <Text style={styles.version}>VaultBusiness v1.0 • Encrypted</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function SettingRow({ icon, label, hint, children, chevron }: any) {
  return (
    <View style={styles.row}>
      <View style={styles.rowIcon}><Ionicons name={icon} size={18} color={theme.brandPrimary} /></View>
      <View style={{ flex: 1, marginLeft: spacing.md }}>
        <Text style={styles.rowLabel}>{label}</Text>
        {hint ? <Text style={styles.rowHint}>{hint}</Text> : null}
      </View>
      {children}
      {chevron && <Ionicons name="chevron-forward" size={18} color={theme.onSurfaceSecondary} />}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.surface },
  h1: { color: theme.onSurface, fontSize: fs.xxl, fontWeight: "800", marginBottom: spacing.lg },

  profile: { flexDirection: "row", alignItems: "center", backgroundColor: theme.surfaceSecondary, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: theme.border },
  avatar: { width: 56, height: 56, borderRadius: radius.pill, backgroundColor: theme.brandPrimary, alignItems: "center", justifyContent: "center" },
  avatarText: { color: theme.onBrandPrimary, fontWeight: "800", fontSize: fs.xl },
  name: { color: theme.onSurface, fontSize: fs.lg, fontWeight: "800" },
  email: { color: theme.onSurfaceSecondary, fontSize: fs.sm, marginTop: 2 },
  proBadge: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: theme.brandTertiary, paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.sm, borderWidth: 1, borderColor: theme.brandPrimary },
  proBadgeText: { color: theme.brandSecondary, fontWeight: "800", fontSize: 10, letterSpacing: 0.6 },

  section: { color: theme.onSurfaceSecondary, fontSize: fs.sm, fontWeight: "700", letterSpacing: 0.8, textTransform: "uppercase", marginTop: spacing.xl, marginBottom: spacing.sm },
  card: { backgroundColor: theme.surfaceSecondary, borderRadius: radius.lg, borderWidth: 1, borderColor: theme.border, overflow: "hidden" },
  divider: { height: 1, backgroundColor: theme.divider, marginLeft: 60 },

  row: { flexDirection: "row", alignItems: "center", padding: spacing.lg },
  rowIcon: { width: 32, height: 32, borderRadius: radius.sm, backgroundColor: theme.brandTertiary, alignItems: "center", justifyContent: "center" },
  rowLabel: { color: theme.onSurface, fontWeight: "600", fontSize: fs.base },
  rowHint: { color: theme.onSurfaceSecondary, fontSize: fs.sm, marginTop: 2 },

  logout: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: spacing.sm, marginTop: spacing.xl, padding: spacing.md, borderRadius: radius.md, backgroundColor: theme.surfaceSecondary, borderWidth: 1, borderColor: theme.error },
  logoutText: { color: theme.error, fontWeight: "700", fontSize: fs.lg },

  version: { color: theme.onSurfaceSecondary, textAlign: "center", marginTop: spacing.xl, fontSize: fs.sm },
});
