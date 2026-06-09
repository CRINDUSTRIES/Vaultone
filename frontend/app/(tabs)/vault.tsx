import React, { useCallback, useEffect, useState } from "react";
import {
  View, Text, StyleSheet, FlatList, Pressable, ActivityIndicator, RefreshControl,
  Modal, TextInput, KeyboardAvoidingView, Platform, ScrollView,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { api } from "@/src/api";
import { theme, spacing, radius, fs } from "@/src/theme";

type Doc = { id: string; title: string; kind: string; tags: string[]; created_at: string; ai_summary?: string; content?: string };

export default function Vault() {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<Doc | null>(null);

  const load = useCallback(async () => {
    try { setDocs(await api.listDocuments()); } catch (e) { console.warn(e); }
    setLoading(false); setRefreshing(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <SafeAreaView style={styles.root} edges={["top"]}>
      <View style={styles.header}>
        <Text style={styles.h1}>Vault</Text>
        <Text style={styles.sub}>Encrypted documents & contracts</Text>
      </View>

      {loading ? (
        <ActivityIndicator color={theme.brandPrimary} style={{ marginTop: 60 }} />
      ) : (
        <FlatList
          data={docs}
          keyExtractor={(d) => d.id}
          numColumns={2}
          columnWrapperStyle={{ gap: spacing.md }}
          contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120, gap: spacing.md }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={theme.brandPrimary} />}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="lock-closed-outline" size={42} color={theme.onSurfaceSecondary} />
              <Text style={styles.emptyTitle}>Vault is empty</Text>
              <Text style={styles.emptySub}>Add your first contract or document</Text>
            </View>
          }
          renderItem={({ item }) => (
            <Pressable
              testID={`doc-${item.id}`}
              onPress={async () => {
                const full = await api.getDocument(item.id);
                setDetail(full);
              }}
              style={styles.docCard}
            >
              <View style={[styles.docIcon, { backgroundColor: item.kind === "contract" ? theme.brandTertiary : theme.surfaceTertiary }]}>
                <Ionicons name={item.kind === "contract" ? "document-text" : "document"} size={22} color={item.kind === "contract" ? theme.brandSecondary : theme.onSurfaceSecondary} />
              </View>
              <Text style={styles.docTitle} numberOfLines={2}>{item.title}</Text>
              <Text style={styles.docDate}>{new Date(item.created_at).toLocaleDateString()}</Text>
              {item.tags?.length > 0 && (
                <View style={styles.tagRow}>
                  {item.tags.slice(0, 2).map(t => <Text key={t} style={styles.tag}>{t}</Text>)}
                </View>
              )}
            </Pressable>
          )}
        />
      )}

      <Pressable testID="add-doc-fab" onPress={() => setOpen(true)} style={styles.fab}>
        <Ionicons name="add" size={28} color={theme.onBrandPrimary} />
      </Pressable>

      <NewDocModal visible={open} onClose={() => setOpen(false)} onCreated={load} />
      <DocDetailModal doc={detail} onClose={() => setDetail(null)} onDelete={(id) => { setDetail(null); api.deleteDocument(id).then(load); }} />
    </SafeAreaView>
  );
}

function NewDocModal({ visible, onClose, onCreated }: any) {
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<"document" | "contract">("document");
  const [content, setContent] = useState("");
  const [tags, setTags] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!title.trim()) return;
    setBusy(true);
    try {
      await api.createDocument({ title: title.trim(), kind, content, tags: tags.split(",").map(t => t.trim()).filter(Boolean) });
      setTitle(""); setContent(""); setTags("");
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
          <Text style={mStyles.title}>New Document</Text>

          <View style={mStyles.segRow}>
            <Pressable testID="kind-document" onPress={() => setKind("document")} style={[mStyles.seg, kind === "document" && mStyles.segActive]}>
              <Text style={[mStyles.segText, kind === "document" && mStyles.segTextActive]}>Document</Text>
            </Pressable>
            <Pressable testID="kind-contract" onPress={() => setKind("contract")} style={[mStyles.seg, kind === "contract" && mStyles.segActive]}>
              <Text style={[mStyles.segText, kind === "contract" && mStyles.segTextActive]}>Contract</Text>
            </Pressable>
          </View>

          <Text style={mStyles.label}>Title</Text>
          <TextInput testID="doc-title" value={title} onChangeText={setTitle} placeholder="e.g. NDA - VendorX" placeholderTextColor={theme.onSurfaceSecondary} style={mStyles.input} />
          <Text style={mStyles.label}>Tags (comma separated)</Text>
          <TextInput testID="doc-tags" value={tags} onChangeText={setTags} placeholder="legal, vendor" placeholderTextColor={theme.onSurfaceSecondary} style={mStyles.input} />
          <Text style={mStyles.label}>Content / Notes</Text>
          <TextInput testID="doc-content" value={content} onChangeText={setContent} multiline placeholder="Paste contract text here for AI summary…" placeholderTextColor={theme.onSurfaceSecondary} style={[mStyles.input, { height: 120, textAlignVertical: "top", paddingTop: 12 }]} />

          <Pressable testID="save-doc-btn" onPress={save} disabled={busy} style={mStyles.btn}>
            {busy ? <ActivityIndicator color={theme.onBrandPrimary} /> : <Text style={mStyles.btnText}>Save to Vault</Text>}
          </Pressable>
          <Pressable onPress={onClose} style={{ alignItems: "center", paddingVertical: 12 }}>
            <Text style={{ color: theme.onSurfaceSecondary }}>Cancel</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function DocDetailModal({ doc, onClose, onDelete }: any) {
  const [summary, setSummary] = useState<string>("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (doc) setSummary(doc.ai_summary || ""); }, [doc]);

  if (!doc) return null;

  const summarize = async () => {
    setBusy(true);
    try {
      const r = await api.summarizeDocument(doc.id);
      setSummary(r.summary || "");
    } catch (e) { console.warn(e); }
    setBusy(false);
  };

  return (
    <Modal visible={!!doc} transparent animationType="slide" onRequestClose={onClose}>
      <View style={mStyles.root}>
        <Pressable style={mStyles.backdrop} onPress={onClose} />
        <View style={[mStyles.sheet, { maxHeight: "85%" }]}>
          <View style={mStyles.handle} />
          <ScrollView>
            <Text style={mStyles.title}>{doc.title}</Text>
            <Text style={{ color: theme.onSurfaceSecondary, marginBottom: spacing.md }}>{doc.kind} • {new Date(doc.created_at).toLocaleDateString()}</Text>

            {doc.content ? (
              <View style={mStyles.contentBox}>
                <Text style={{ color: theme.onSurfaceSecondary, fontSize: fs.base, lineHeight: 22 }}>{doc.content}</Text>
              </View>
            ) : null}

            <View style={mStyles.aiBox}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: spacing.sm }}>
                <Ionicons name="sparkles" size={16} color={theme.brandSecondary} />
                <Text style={{ color: theme.brandSecondary, fontWeight: "800", letterSpacing: 0.6, fontSize: fs.sm }}>AI SUMMARY</Text>
              </View>
              {summary ? (
                <Text style={{ color: theme.onSurface, lineHeight: 22 }}>{summary}</Text>
              ) : (
                <Text style={{ color: theme.onSurfaceSecondary, fontStyle: "italic" }}>No summary yet. Tap "Summarize with AI".</Text>
              )}
              <Pressable testID="ai-summarize-doc" onPress={summarize} disabled={busy} style={mStyles.aiBtn}>
                {busy ? <ActivityIndicator color={theme.onBrandPrimary} /> : <Text style={{ color: theme.onBrandPrimary, fontWeight: "800" }}>Summarize with AI</Text>}
              </Pressable>
            </View>

            <Pressable testID="delete-doc-btn" onPress={() => onDelete(doc.id)} style={[mStyles.btn, { backgroundColor: theme.surfaceTertiary, borderWidth: 1, borderColor: theme.error }]}>
              <Text style={{ color: theme.error, fontWeight: "800" }}>Delete Document</Text>
            </Pressable>
            <Pressable onPress={onClose} style={{ alignItems: "center", paddingVertical: 12 }}>
              <Text style={{ color: theme.onSurfaceSecondary }}>Close</Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.surface },
  header: { padding: spacing.lg, paddingBottom: spacing.sm },
  h1: { color: theme.onSurface, fontSize: fs.xxl, fontWeight: "800" },
  sub: { color: theme.onSurfaceSecondary, fontSize: fs.base, marginTop: 2 },

  docCard: { flex: 1, backgroundColor: theme.surfaceSecondary, borderRadius: radius.lg, padding: spacing.lg, borderWidth: 1, borderColor: theme.border, minHeight: 140 },
  docIcon: { width: 44, height: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center", marginBottom: spacing.md },
  docTitle: { color: theme.onSurface, fontWeight: "700", fontSize: fs.base },
  docDate: { color: theme.onSurfaceSecondary, fontSize: fs.sm, marginTop: 4 },
  tagRow: { flexDirection: "row", flexWrap: "wrap", gap: 4, marginTop: spacing.sm },
  tag: { color: theme.brandSecondary, backgroundColor: theme.brandTertiary, paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.sm, fontSize: 10, fontWeight: "700" },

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
  title: { color: theme.onSurface, fontSize: fs.xl, fontWeight: "800", marginBottom: spacing.sm },
  segRow: { flexDirection: "row", backgroundColor: theme.surfaceTertiary, borderRadius: radius.md, padding: 4, marginBottom: spacing.md },
  seg: { flex: 1, paddingVertical: 10, alignItems: "center", borderRadius: radius.sm },
  segActive: { backgroundColor: theme.brandPrimary },
  segText: { color: theme.onSurfaceSecondary, fontWeight: "700" },
  segTextActive: { color: theme.onBrandPrimary },
  label: { color: theme.onSurfaceSecondary, fontSize: fs.sm, marginBottom: spacing.sm, textTransform: "uppercase", letterSpacing: 0.6, marginTop: spacing.md },
  input: { backgroundColor: theme.surfaceTertiary, color: theme.onSurface, borderRadius: radius.md, paddingHorizontal: spacing.lg, paddingVertical: 12, fontSize: fs.base, borderWidth: 1, borderColor: theme.border },
  btn: { marginTop: spacing.lg, backgroundColor: theme.brandPrimary, paddingVertical: 14, borderRadius: radius.md, alignItems: "center", minHeight: 48 },
  btnText: { color: theme.onBrandPrimary, fontWeight: "800", fontSize: fs.lg },
  contentBox: { backgroundColor: theme.surfaceTertiary, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.lg, borderWidth: 1, borderColor: theme.border },
  aiBox: { backgroundColor: theme.brandTertiary, borderRadius: radius.lg, padding: spacing.lg, borderWidth: 1, borderColor: theme.brandPrimary, marginBottom: spacing.md },
  aiBtn: { marginTop: spacing.md, backgroundColor: theme.brandPrimary, paddingVertical: 12, borderRadius: radius.md, alignItems: "center" },
});
