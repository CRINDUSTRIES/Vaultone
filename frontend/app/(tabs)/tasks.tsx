import React, { useCallback, useEffect, useState } from "react";
import {
  View, Text, StyleSheet, FlatList, Pressable, ActivityIndicator, RefreshControl,
  Modal, TextInput, KeyboardAvoidingView, Platform, ScrollView,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { api } from "@/src/api";
import { theme, spacing, radius, fs } from "@/src/theme";

type Task = { id: string; title: string; description?: string; priority: "low" | "medium" | "high"; done: boolean; due_date?: string };

const PRIO_COLOR: Record<string, string> = { high: theme.error, medium: theme.warning, low: theme.brandSecondary };

export default function Tasks() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<"all" | "open" | "done">("open");
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    try { setTasks(await api.listTasks()); } catch (e) { console.warn(e); }
    setLoading(false); setRefreshing(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const filtered = tasks.filter(t => filter === "all" ? true : filter === "done" ? t.done : !t.done);
  const openCount = tasks.filter(t => !t.done).length;

  return (
    <SafeAreaView style={styles.root} edges={["top"]}>
      <View style={styles.header}>
        <Text style={styles.h1}>Tasks</Text>
        <Text style={styles.sub}>{openCount} open • {tasks.length - openCount} done</Text>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow} style={styles.chipScroll}>
        {(["open", "all", "done"] as const).map(s => (
          <Pressable key={s} testID={`task-filter-${s}`} onPress={() => setFilter(s)} style={[styles.chip, filter === s && styles.chipActive]}>
            <Text style={[styles.chipText, filter === s && styles.chipTextActive]}>{s.charAt(0).toUpperCase() + s.slice(1)}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {loading ? (
        <ActivityIndicator color={theme.brandPrimary} style={{ marginTop: 60 }} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(t) => t.id}
          contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={theme.brandPrimary} />}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="checkmark-done-outline" size={42} color={theme.onSurfaceSecondary} />
              <Text style={styles.emptyTitle}>No tasks here</Text>
              <Text style={styles.emptySub}>Stay on top of business — add one now</Text>
            </View>
          }
          renderItem={({ item }) => (
            <Pressable
              testID={`task-${item.id}`}
              onPress={async () => { await api.toggleTask(item.id); load(); }}
              style={styles.row}
            >
              <View style={[styles.checkbox, item.done && styles.checkboxOn]}>
                {item.done && <Ionicons name="checkmark" size={14} color={theme.onBrandPrimary} />}
              </View>
              <View style={{ flex: 1, marginLeft: spacing.md }}>
                <Text style={[styles.taskTitle, item.done && { textDecorationLine: "line-through", color: theme.onSurfaceSecondary }]}>{item.title}</Text>
                {item.description ? <Text style={styles.taskDesc} numberOfLines={1}>{item.description}</Text> : null}
              </View>
              <View style={[styles.prio, { backgroundColor: PRIO_COLOR[item.priority] + "22", borderColor: PRIO_COLOR[item.priority] }]}>
                <Text style={[styles.prioText, { color: PRIO_COLOR[item.priority] }]}>{item.priority.toUpperCase()}</Text>
              </View>
            </Pressable>
          )}
        />
      )}

      <Pressable testID="add-task-fab" onPress={() => setOpen(true)} style={styles.fab}>
        <Ionicons name="add" size={28} color={theme.onBrandPrimary} />
      </Pressable>

      <NewTaskModal visible={open} onClose={() => setOpen(false)} onCreated={load} />
    </SafeAreaView>
  );
}

function NewTaskModal({ visible, onClose, onCreated }: any) {
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [priority, setPriority] = useState<"low" | "medium" | "high">("medium");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!title.trim()) return;
    setBusy(true);
    try {
      await api.createTask({ title: title.trim(), description: desc, priority, done: false });
      setTitle(""); setDesc(""); setPriority("medium");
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
          <Text style={mStyles.title}>New Task</Text>
          <Text style={mStyles.label}>Title</Text>
          <TextInput testID="task-title" value={title} onChangeText={setTitle} placeholder="Send Q1 report" placeholderTextColor={theme.onSurfaceSecondary} style={mStyles.input} />
          <Text style={mStyles.label}>Description</Text>
          <TextInput testID="task-desc" value={desc} onChangeText={setDesc} multiline placeholder="Optional notes…" placeholderTextColor={theme.onSurfaceSecondary} style={[mStyles.input, { height: 80, textAlignVertical: "top", paddingTop: 12 }]} />
          <Text style={mStyles.label}>Priority</Text>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            {(["low", "medium", "high"] as const).map(p => (
              <Pressable key={p} testID={`task-prio-${p}`} onPress={() => setPriority(p)} style={[mStyles.prio, priority === p && { backgroundColor: PRIO_COLOR[p] + "33", borderColor: PRIO_COLOR[p] }]}>
                <Text style={[mStyles.prioText, priority === p && { color: PRIO_COLOR[p], fontWeight: "800" }]}>{p.toUpperCase()}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable testID="save-task-btn" onPress={save} disabled={busy} style={mStyles.btn}>
            {busy ? <ActivityIndicator color={theme.onBrandPrimary} /> : <Text style={mStyles.btnText}>Create Task</Text>}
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
  header: { padding: spacing.lg, paddingBottom: spacing.sm },
  h1: { color: theme.onSurface, fontSize: fs.xxl, fontWeight: "800" },
  sub: { color: theme.onSurfaceSecondary, fontSize: fs.base, marginTop: 2 },

  chipScroll: { maxHeight: 56 },
  chipRow: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, gap: spacing.sm, alignItems: "center" },
  chip: { flexShrink: 0, height: 36, paddingHorizontal: spacing.lg, borderRadius: radius.pill, backgroundColor: theme.surfaceSecondary, borderWidth: 1, borderColor: theme.border, justifyContent: "center" },
  chipActive: { backgroundColor: theme.brandTertiary, borderColor: theme.brandPrimary },
  chipText: { color: theme.onSurfaceSecondary, fontWeight: "600", fontSize: fs.sm },
  chipTextActive: { color: theme.brandSecondary },

  row: { flexDirection: "row", alignItems: "center", backgroundColor: theme.surfaceSecondary, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: theme.border, marginBottom: spacing.sm },
  checkbox: { width: 24, height: 24, borderRadius: radius.sm, borderWidth: 2, borderColor: theme.borderStrong, alignItems: "center", justifyContent: "center" },
  checkboxOn: { backgroundColor: theme.brandPrimary, borderColor: theme.brandPrimary },
  taskTitle: { color: theme.onSurface, fontWeight: "600", fontSize: fs.base },
  taskDesc: { color: theme.onSurfaceSecondary, fontSize: fs.sm, marginTop: 2 },
  prio: { paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.sm, borderWidth: 1 },
  prioText: { fontSize: 10, fontWeight: "800", letterSpacing: 0.6 },

  empty: { alignItems: "center", paddingVertical: spacing.xxxl, gap: spacing.sm },
  emptyTitle: { color: theme.onSurface, fontWeight: "700", fontSize: fs.lg, marginTop: spacing.md },
  emptySub: { color: theme.onSurfaceSecondary, fontSize: fs.base },

  fab: { position: "absolute", right: spacing.lg, bottom: 96, width: 56, height: 56, borderRadius: radius.pill, backgroundColor: theme.brandPrimary, alignItems: "center", justifyContent: "center", elevation: 6 },
});

const mStyles = StyleSheet.create({
  root: { flex: 1, justifyContent: "flex-end" },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.6)" },
  sheet: { backgroundColor: theme.surfaceSecondary, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: spacing.xl, borderTopWidth: 1, borderColor: theme.border },
  handle: { width: 44, height: 4, backgroundColor: theme.surfaceTertiary, borderRadius: 4, alignSelf: "center", marginBottom: spacing.md },
  title: { color: theme.onSurface, fontSize: fs.xl, fontWeight: "800", marginBottom: spacing.md },
  label: { color: theme.onSurfaceSecondary, fontSize: fs.sm, marginBottom: spacing.sm, textTransform: "uppercase", letterSpacing: 0.6, marginTop: spacing.md },
  input: { backgroundColor: theme.surfaceTertiary, color: theme.onSurface, borderRadius: radius.md, paddingHorizontal: spacing.lg, paddingVertical: 12, fontSize: fs.base, borderWidth: 1, borderColor: theme.border },
  btn: { marginTop: spacing.lg, backgroundColor: theme.brandPrimary, paddingVertical: 14, borderRadius: radius.md, alignItems: "center", minHeight: 48 },
  btnText: { color: theme.onBrandPrimary, fontWeight: "800", fontSize: fs.lg },
  prio: { flex: 1, paddingVertical: 12, alignItems: "center", borderRadius: radius.md, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surfaceTertiary },
  prioText: { color: theme.onSurfaceSecondary, fontWeight: "700", fontSize: fs.sm, letterSpacing: 0.6 },
});
