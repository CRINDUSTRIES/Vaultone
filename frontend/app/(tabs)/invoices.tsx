import React, { useCallback, useEffect, useState } from "react";
import {
  View, Text, StyleSheet, FlatList, Pressable, ActivityIndicator, RefreshControl,
  Modal, TextInput, KeyboardAvoidingView, Platform, ScrollView,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { api } from "@/src/api";
import { theme, spacing, radius, fs, formatCurrency } from "@/src/theme";

type Invoice = {
  id: string; client_name: string; client_email?: string;
  items: { description: string; quantity: number; unit_price: number }[];
  total: number; status: "pending" | "paid" | "overdue"; due_date?: string; created_at: string;
};

const STATUS_COLOR: Record<string, { bg: string; fg: string }> = {
  paid: { bg: theme.brandTertiary, fg: theme.brandSecondary },
  pending: { bg: "rgba(245,158,11,0.12)", fg: theme.warning },
  overdue: { bg: "rgba(239,68,68,0.12)", fg: theme.error },
};

export default function Invoices() {
  const [items, setItems] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<"all" | "pending" | "paid" | "overdue">("all");
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    try { setItems(await api.listInvoices()); } catch (e) { console.warn(e); }
    setLoading(false); setRefreshing(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = filter === "all" ? items : items.filter(i => i.status === filter);
  const totalPending = items.filter(i => i.status === "pending").reduce((s, i) => s + i.total, 0);

  return (
    <SafeAreaView style={styles.root} edges={["top"]}>
      <View style={styles.header}>
        <Text style={styles.h1}>Invoices</Text>
        <View style={styles.summary}>
          <Text style={styles.sumLabel}>Outstanding</Text>
          <Text style={styles.sumVal}>{formatCurrency(totalPending)}</Text>
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow} style={styles.chipScroll}>
        {(["all", "pending", "paid", "overdue"] as const).map(s => (
          <Pressable
            key={s}
            testID={`invoice-filter-${s}`}
            onPress={() => setFilter(s)}
            style={[styles.chip, filter === s && styles.chipActive]}
          >
            <Text style={[styles.chipText, filter === s && styles.chipTextActive]}>{s.charAt(0).toUpperCase() + s.slice(1)}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {loading ? (
        <ActivityIndicator color={theme.brandPrimary} style={{ marginTop: 60 }} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(i) => i.id}
          contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={theme.brandPrimary} />}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="receipt-outline" size={42} color={theme.onSurfaceSecondary} />
              <Text style={styles.emptyTitle}>No invoices yet</Text>
              <Text style={styles.emptySub}>Tap the + button to create your first invoice</Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.card} testID={`invoice-${item.id}`}>
              <View style={styles.cardTop}>
                <View>
                  <Text style={styles.client}>{item.client_name}</Text>
                  <Text style={styles.meta}>{(item.items || []).length} item{(item.items?.length || 0) === 1 ? "" : "s"}</Text>
                </View>
                <View style={[styles.badge, { backgroundColor: STATUS_COLOR[item.status].bg }]}>
                  <Text style={[styles.badgeText, { color: STATUS_COLOR[item.status].fg }]}>{item.status.toUpperCase()}</Text>
                </View>
              </View>
              <View style={styles.divider} />
              <View style={styles.cardBottom}>
                <Text style={styles.total}>{formatCurrency(item.total)}</Text>
                <View style={{ flexDirection: "row", gap: spacing.sm }}>
                  {item.status !== "paid" && (
                    <Pressable
                      testID={`mark-paid-${item.id}`}
                      onPress={async () => { await api.updateInvoiceStatus(item.id, "paid"); load(); }}
                      style={styles.actionBtn}
                    >
                      <Ionicons name="checkmark" size={14} color={theme.brandPrimary} />
                      <Text style={styles.actionText}>Mark Paid</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            </View>
          )}
        />
      )}

      <Pressable testID="add-invoice-fab" onPress={() => setOpen(true)} style={styles.fab}>
        <Ionicons name="add" size={28} color={theme.onBrandPrimary} />
      </Pressable>

      <NewInvoiceModal visible={open} onClose={() => setOpen(false)} onCreated={load} />
    </SafeAreaView>
  );
}

function NewInvoiceModal({ visible, onClose, onCreated }: any) {
  const [client, setClient] = useState("");
  const [email, setEmail] = useState("");
  const [desc, setDesc] = useState("");
  const [price, setPrice] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const p = parseFloat(price);
    if (!client.trim() || !desc.trim() || isNaN(p)) return;
    setBusy(true);
    try {
      await api.createInvoice({
        client_name: client.trim(), client_email: email.trim(),
        items: [{ description: desc.trim(), quantity: 1, unit_price: p }],
        status: "pending",
      });
      setClient(""); setEmail(""); setDesc(""); setPrice("");
      onClose(); onCreated && onCreated();
    } catch (e) { console.warn(e); }
    setBusy(false);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={mStyles.root}>
        <Pressable style={mStyles.backdrop} onPress={onClose} />
        <View style={mStyles.sheet}>
          <View style={mStyles.handle} />
          <Text style={mStyles.title}>New Invoice</Text>
          <Text style={mStyles.label}>Client Name</Text>
          <TextInput testID="inv-client" value={client} onChangeText={setClient} placeholder="Acme Corp" placeholderTextColor={theme.onSurfaceSecondary} style={mStyles.input} />
          <Text style={mStyles.label}>Client Email</Text>
          <TextInput testID="inv-email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" placeholder="billing@acme.com" placeholderTextColor={theme.onSurfaceSecondary} style={mStyles.input} />
          <Text style={mStyles.label}>Description</Text>
          <TextInput testID="inv-desc" value={desc} onChangeText={setDesc} placeholder="Q1 Consulting" placeholderTextColor={theme.onSurfaceSecondary} style={mStyles.input} />
          <Text style={mStyles.label}>Amount (USD)</Text>
          <TextInput testID="inv-price" value={price} onChangeText={setPrice} keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor={theme.onSurfaceSecondary} style={mStyles.input} />
          <Pressable testID="save-inv-btn" onPress={save} disabled={busy} style={mStyles.btn}>
            {busy ? <ActivityIndicator color={theme.onBrandPrimary} /> : <Text style={mStyles.btnText}>Create Invoice</Text>}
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
  header: { padding: spacing.lg, paddingBottom: spacing.md },
  h1: { color: theme.onSurface, fontSize: fs.xxl, fontWeight: "800" },
  summary: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: spacing.md, backgroundColor: theme.surfaceSecondary, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: theme.border },
  sumLabel: { color: theme.onSurfaceSecondary, fontSize: fs.sm, textTransform: "uppercase", letterSpacing: 0.6 },
  sumVal: { color: theme.onSurface, fontWeight: "800", fontSize: fs.xl },

  chipScroll: { maxHeight: 56 },
  chipRow: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, gap: spacing.sm, alignItems: "center" },
  chip: { flexShrink: 0, height: 36, paddingHorizontal: spacing.lg, borderRadius: radius.pill, backgroundColor: theme.surfaceSecondary, borderWidth: 1, borderColor: theme.border, justifyContent: "center" },
  chipActive: { backgroundColor: theme.brandTertiary, borderColor: theme.brandPrimary },
  chipText: { color: theme.onSurfaceSecondary, fontWeight: "600", fontSize: fs.sm },
  chipTextActive: { color: theme.brandSecondary },

  card: { backgroundColor: theme.surfaceSecondary, borderRadius: radius.lg, padding: spacing.lg, marginBottom: spacing.md, borderWidth: 1, borderColor: theme.border },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  client: { color: theme.onSurface, fontSize: fs.lg, fontWeight: "700" },
  meta: { color: theme.onSurfaceSecondary, fontSize: fs.sm, marginTop: 2 },
  badge: { paddingHorizontal: spacing.md, paddingVertical: 4, borderRadius: radius.pill },
  badgeText: { fontSize: 10, fontWeight: "800", letterSpacing: 0.6 },
  divider: { height: 1, backgroundColor: theme.divider, marginVertical: spacing.md },
  cardBottom: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  total: { color: theme.onSurface, fontSize: fs.xl, fontWeight: "800" },
  actionBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: spacing.md, paddingVertical: 8, borderRadius: radius.md, backgroundColor: theme.surfaceTertiary, borderWidth: 1, borderColor: theme.brandPrimary },
  actionText: { color: theme.brandPrimary, fontWeight: "700", fontSize: fs.sm },

  empty: { alignItems: "center", paddingVertical: spacing.xxxl, gap: spacing.sm },
  emptyTitle: { color: theme.onSurface, fontWeight: "700", fontSize: fs.lg, marginTop: spacing.md },
  emptySub: { color: theme.onSurfaceSecondary, fontSize: fs.base, textAlign: "center", paddingHorizontal: spacing.xl },

  fab: { position: "absolute", right: spacing.lg, bottom: 96, width: 56, height: 56, borderRadius: radius.pill, backgroundColor: theme.brandPrimary, alignItems: "center", justifyContent: "center", shadowColor: "#000", shadowOpacity: 0.4, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
});

const mStyles = StyleSheet.create({
  root: { flex: 1, justifyContent: "flex-end" },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.6)" },
  sheet: { backgroundColor: theme.surfaceSecondary, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: spacing.xl, borderTopWidth: 1, borderColor: theme.border },
  handle: { width: 44, height: 4, backgroundColor: theme.surfaceTertiary, borderRadius: 4, alignSelf: "center", marginBottom: spacing.md },
  title: { color: theme.onSurface, fontSize: fs.xl, fontWeight: "800", marginBottom: spacing.md },
  label: { color: theme.onSurfaceSecondary, fontSize: fs.sm, marginBottom: spacing.sm, textTransform: "uppercase", letterSpacing: 0.6, marginTop: spacing.md },
  input: { backgroundColor: theme.surfaceTertiary, color: theme.onSurface, borderRadius: radius.md, paddingHorizontal: spacing.lg, paddingVertical: 12, fontSize: fs.lg, borderWidth: 1, borderColor: theme.border },
  btn: { marginTop: spacing.lg, backgroundColor: theme.brandPrimary, paddingVertical: 14, borderRadius: radius.md, alignItems: "center", minHeight: 48 },
  btnText: { color: theme.onBrandPrimary, fontWeight: "800", fontSize: fs.lg },
});
