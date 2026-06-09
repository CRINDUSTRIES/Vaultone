import React, { useCallback, useEffect, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, RefreshControl, Pressable, ActivityIndicator, Modal,
  TextInput, KeyboardAvoidingView, Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/src/auth";
import { api } from "@/src/api";
import { theme, spacing, radius, fs, formatCurrency } from "@/src/theme";

type DashData = {
  balance: number; income: number; expense: number;
  breakdown: { category: string; amount: number }[];
  recent_transactions: any[];
  invoices: { total: number; pending: number; paid: number };
  documents: number; open_tasks: number;
};

export default function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState<DashData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await api.dashboard();
      setData(d);
    } catch (e) {
      console.warn("dashboard error", e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const onRefresh = () => { setRefreshing(true); load(); };

  if (loading) {
    return (
      <SafeAreaView style={styles.root}>
        <ActivityIndicator color={theme.brandPrimary} style={{ marginTop: 80 }} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.brandPrimary} />}
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.hello}>Hello, {user?.name?.split(" ")[0] || "there"}</Text>
            <Text style={styles.sub}>Your business at a glance</Text>
          </View>
          <View style={styles.avatar}><Ionicons name="person" size={20} color={theme.onBrandPrimary} /></View>
        </View>

        {/* Balance hero */}
        <LinearGradient
          colors={[theme.brandTertiary, theme.surfaceSecondary]}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
          style={styles.hero}
        >
          <Text style={styles.heroLabel}>Total Balance</Text>
          <Text style={styles.heroAmount} testID="dashboard-balance">{formatCurrency(data?.balance || 0)}</Text>
          <View style={styles.heroRow}>
            <View style={styles.heroChip}>
              <Ionicons name="arrow-down" size={14} color={theme.success} />
              <Text style={styles.heroChipLabel}>Income</Text>
              <Text style={styles.heroChipAmt}>{formatCurrency(data?.income || 0)}</Text>
            </View>
            <View style={styles.heroChip}>
              <Ionicons name="arrow-up" size={14} color={theme.error} />
              <Text style={styles.heroChipLabel}>Expense</Text>
              <Text style={styles.heroChipAmt}>{formatCurrency(data?.expense || 0)}</Text>
            </View>
          </View>
        </LinearGradient>

        {/* Stat cards */}
        <View style={styles.statRow}>
          <StatCard icon="receipt" label="Invoices" value={`${data?.invoices.total || 0}`} hint={`${data?.invoices.pending || 0} pending`} />
          <StatCard icon="lock-closed" label="Documents" value={`${data?.documents || 0}`} hint="Secured" />
          <StatCard icon="checkbox" label="Tasks" value={`${data?.open_tasks || 0}`} hint="Open" />
        </View>

        {/* Breakdown */}
        <Text style={styles.section}>Spending Breakdown</Text>
        <View style={styles.card}>
          {(data?.breakdown || []).slice(0, 5).map((b, i) => {
            const total = (data?.breakdown || []).reduce((s, x) => s + x.amount, 0) || 1;
            const pct = Math.round((b.amount / total) * 100);
            return (
              <View key={b.category} style={[styles.breakRow, i > 0 && styles.divider]}>
                <View style={{ flex: 1 }}>
                  <View style={styles.breakHeader}>
                    <Text style={styles.breakCat}>{b.category}</Text>
                    <Text style={styles.breakAmt}>{formatCurrency(b.amount)}</Text>
                  </View>
                  <View style={styles.barBg}>
                    <View style={[styles.barFg, { width: `${pct}%` }]} />
                  </View>
                </View>
              </View>
            );
          })}
          {(!data?.breakdown || data.breakdown.length === 0) && (
            <Text style={styles.emptyText}>No expenses yet — tap + to add one</Text>
          )}
        </View>

        {/* Recent */}
        <Text style={styles.section}>Recent Activity</Text>
        <View style={styles.card}>
          {(data?.recent_transactions || []).length === 0 && (
            <Text style={styles.emptyText}>Nothing yet. Add a transaction to start tracking.</Text>
          )}
          {(data?.recent_transactions || []).map((t, i) => (
            <View key={t.id} style={[styles.txRow, i > 0 && styles.divider]} testID={`tx-row-${t.id}`}>
              <View style={[styles.txIcon, { backgroundColor: t.type === "income" ? theme.brandTertiary : theme.surfaceTertiary }]}>
                <Ionicons name={t.type === "income" ? "arrow-down" : "arrow-up"} size={16} color={t.type === "income" ? theme.brandSecondary : theme.onSurfaceSecondary} />
              </View>
              <View style={{ flex: 1, marginLeft: spacing.md }}>
                <Text style={styles.txTitle} numberOfLines={1}>{t.title}</Text>
                <Text style={styles.txMeta}>{t.category}</Text>
              </View>
              <Text style={[styles.txAmt, { color: t.type === "income" ? theme.success : theme.onSurface }]}>
                {t.type === "income" ? "+" : "-"}{formatCurrency(Math.abs(t.amount))}
              </Text>
            </View>
          ))}
        </View>

        <View style={{ height: 80 }} />
      </ScrollView>

      <Pressable testID="add-tx-fab" onPress={() => setAddOpen(true)} style={styles.fab}>
        <Ionicons name="add" size={28} color={theme.onBrandPrimary} />
      </Pressable>

      <AddTransactionModal visible={addOpen} onClose={() => setAddOpen(false)} onCreated={load} />
    </SafeAreaView>
  );
}

function StatCard({ icon, label, value, hint }: any) {
  return (
    <View style={styles.statCard}>
      <Ionicons name={icon} size={18} color={theme.brandPrimary} />
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statHint}>{hint}</Text>
    </View>
  );
}

function AddTransactionModal({ visible, onClose, onCreated }: any) {
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("Other");
  const [type, setType] = useState<"income" | "expense">("expense");
  const [busy, setBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);

  const reset = () => { setTitle(""); setAmount(""); setCategory("Other"); setType("expense"); };

  const doAI = async () => {
    if (!title.trim()) return;
    setAiBusy(true);
    try {
      const r = await api.aiCategorize(title);
      if (r?.category) setCategory(r.category);
    } catch {}
    setAiBusy(false);
  };

  const doSave = async () => {
    const n = parseFloat(amount);
    if (!title.trim() || isNaN(n)) return;
    setBusy(true);
    try {
      await api.createTransaction({
        title: title.trim(),
        amount: type === "expense" ? -Math.abs(n) : Math.abs(n),
        category, type, note: "",
      });
      reset();
      onClose();
      onCreated && onCreated();
    } catch (e) {
      console.warn(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.modalRoot}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.sheetHandle} />
          <Text style={styles.sheetTitle}>New Transaction</Text>

          <View style={styles.segRow}>
            <Pressable testID="seg-expense" onPress={() => setType("expense")} style={[styles.seg, type === "expense" && styles.segActive]}>
              <Text style={[styles.segText, type === "expense" && styles.segTextActive]}>Expense</Text>
            </Pressable>
            <Pressable testID="seg-income" onPress={() => setType("income")} style={[styles.seg, type === "income" && styles.segActive]}>
              <Text style={[styles.segText, type === "income" && styles.segTextActive]}>Income</Text>
            </Pressable>
          </View>

          <Text style={styles.label}>Title</Text>
          <TextInput testID="tx-title" value={title} onChangeText={setTitle} placeholder="e.g. AWS Hosting" placeholderTextColor={theme.onSurfaceSecondary} style={styles.input} />

          <Text style={styles.label}>Amount (USD)</Text>
          <TextInput testID="tx-amount" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor={theme.onSurfaceSecondary} style={styles.input} />

          <Text style={styles.label}>Category</Text>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <TextInput testID="tx-category" value={category} onChangeText={setCategory} style={[styles.input, { flex: 1 }]} placeholderTextColor={theme.onSurfaceSecondary} />
            <Pressable testID="ai-categorize-btn" onPress={doAI} disabled={aiBusy || !title} style={styles.aiBtn}>
              {aiBusy ? <ActivityIndicator color={theme.brandPrimary} /> : <><Ionicons name="sparkles" size={14} color={theme.brandPrimary} /><Text style={{ color: theme.brandPrimary, fontWeight: "700", marginLeft: 6 }}>AI</Text></>}
            </Pressable>
          </View>

          <Pressable testID="save-tx-btn" onPress={doSave} disabled={busy} style={styles.primaryBtn}>
            {busy ? <ActivityIndicator color={theme.onBrandPrimary} /> : <Text style={styles.primaryBtnText}>Save</Text>}
          </Pressable>
          <Pressable onPress={onClose} style={{ alignItems: "center", paddingVertical: 12 }}>
            <Text style={{ color: theme.onSurfaceSecondary }}>Cancel</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.surface },
  scroll: { padding: spacing.lg, paddingBottom: spacing.xxxl },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.lg },
  hello: { color: theme.onSurface, fontSize: fs.xxl, fontWeight: "800" },
  sub: { color: theme.onSurfaceSecondary, fontSize: fs.base, marginTop: 2 },
  avatar: { width: 40, height: 40, borderRadius: radius.pill, backgroundColor: theme.brandPrimary, alignItems: "center", justifyContent: "center" },

  hero: { padding: spacing.xl, borderRadius: radius.lg, borderWidth: 1, borderColor: theme.border },
  heroLabel: { color: theme.onSurfaceSecondary, fontSize: fs.sm, textTransform: "uppercase", letterSpacing: 0.6 },
  heroAmount: { color: theme.onSurface, fontSize: 38, fontWeight: "800", marginTop: spacing.sm },
  heroRow: { flexDirection: "row", gap: spacing.md, marginTop: spacing.lg },
  heroChip: { flex: 1, backgroundColor: "rgba(0,0,0,0.25)", padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: theme.border },
  heroChipLabel: { color: theme.onSurfaceSecondary, fontSize: fs.sm, marginTop: 4 },
  heroChipAmt: { color: theme.onSurface, fontWeight: "700", fontSize: fs.lg, marginTop: 2 },

  statRow: { flexDirection: "row", gap: spacing.md, marginTop: spacing.lg },
  statCard: { flex: 1, backgroundColor: theme.surfaceSecondary, borderRadius: radius.md, padding: spacing.md, borderWidth: 1, borderColor: theme.border },
  statValue: { color: theme.onSurface, fontSize: fs.xl, fontWeight: "800", marginTop: spacing.sm },
  statLabel: { color: theme.onSurfaceSecondary, fontSize: fs.sm, marginTop: 2 },
  statHint: { color: theme.brandSecondary, fontSize: 11, marginTop: 4 },

  section: { color: theme.onSurface, fontSize: fs.lg, fontWeight: "700", marginTop: spacing.xl, marginBottom: spacing.md },
  card: { backgroundColor: theme.surfaceSecondary, borderRadius: radius.lg, padding: spacing.md, borderWidth: 1, borderColor: theme.border },
  divider: { borderTopWidth: 1, borderTopColor: theme.divider },

  breakRow: { paddingVertical: spacing.md, paddingHorizontal: spacing.sm },
  breakHeader: { flexDirection: "row", justifyContent: "space-between", marginBottom: 6 },
  breakCat: { color: theme.onSurface, fontWeight: "600" },
  breakAmt: { color: theme.onSurface, fontWeight: "700" },
  barBg: { height: 6, backgroundColor: theme.surfaceTertiary, borderRadius: 4, overflow: "hidden" },
  barFg: { height: 6, backgroundColor: theme.brandPrimary, borderRadius: 4 },

  txRow: { flexDirection: "row", alignItems: "center", paddingVertical: spacing.md, paddingHorizontal: spacing.sm },
  txIcon: { width: 36, height: 36, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  txTitle: { color: theme.onSurface, fontWeight: "600" },
  txMeta: { color: theme.onSurfaceSecondary, fontSize: fs.sm, marginTop: 2 },
  txAmt: { fontWeight: "700", fontSize: fs.lg },
  emptyText: { color: theme.onSurfaceSecondary, padding: spacing.lg, textAlign: "center" },

  fab: {
    position: "absolute", right: spacing.lg, bottom: 96, width: 56, height: 56, borderRadius: radius.pill,
    backgroundColor: theme.brandPrimary, alignItems: "center", justifyContent: "center",
    shadowColor: "#000", shadowOpacity: 0.4, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 6,
  },

  modalRoot: { flex: 1, justifyContent: "flex-end" },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.6)" },
  sheet: { backgroundColor: theme.surfaceSecondary, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: spacing.xl, borderTopWidth: 1, borderColor: theme.border },
  sheetHandle: { width: 44, height: 4, backgroundColor: theme.surfaceTertiary, borderRadius: 4, alignSelf: "center", marginBottom: spacing.md },
  sheetTitle: { color: theme.onSurface, fontSize: fs.xl, fontWeight: "800", marginBottom: spacing.lg },
  segRow: { flexDirection: "row", backgroundColor: theme.surfaceTertiary, borderRadius: radius.md, padding: 4, marginBottom: spacing.lg },
  seg: { flex: 1, paddingVertical: 10, alignItems: "center", borderRadius: radius.sm },
  segActive: { backgroundColor: theme.brandPrimary },
  segText: { color: theme.onSurfaceSecondary, fontWeight: "700" },
  segTextActive: { color: theme.onBrandPrimary },
  label: { color: theme.onSurfaceSecondary, fontSize: fs.sm, marginBottom: spacing.sm, textTransform: "uppercase", letterSpacing: 0.6, marginTop: spacing.md },
  input: { backgroundColor: theme.surfaceTertiary, color: theme.onSurface, borderRadius: radius.md, paddingHorizontal: spacing.lg, paddingVertical: 12, fontSize: fs.lg, borderWidth: 1, borderColor: theme.border },
  aiBtn: { backgroundColor: theme.brandTertiary, paddingHorizontal: spacing.md, borderRadius: radius.md, justifyContent: "center", flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: theme.brandPrimary },
  primaryBtn: { marginTop: spacing.lg, backgroundColor: theme.brandPrimary, paddingVertical: 14, borderRadius: radius.md, alignItems: "center", minHeight: 48 },
  primaryBtnText: { color: theme.onBrandPrimary, fontWeight: "800", fontSize: fs.lg },
});
