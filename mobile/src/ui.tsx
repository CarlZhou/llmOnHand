// SPDX-License-Identifier: AGPL-3.0-only

import Feather from "@expo/vector-icons/Feather";
import type { ComponentProps, ReactNode } from "react";
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet,
  Text, TextInput, View, type TextInputProps,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export const ink = "#102439", paper = "#F4FAFB", mint = "#54E5B7", muted = "#ABC0D0";
export const surface = "#19334C", line = "#2C4963", danger = "#FFAD9D";

export const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: ink },
  frame: { flex: 1, width: "100%", maxWidth: 760, alignSelf: "center" },
  bar: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8, paddingHorizontal: 12 },
  grow: { flex: 1 },
  scroll: { padding: 22, gap: 16, paddingBottom: 36 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  label: { color: mint, fontWeight: "700", fontSize: 12, letterSpacing: 1.5 },
  title: { color: paper, fontWeight: "700", fontSize: 30, letterSpacing: -0.7 },
  heading: { color: paper, fontWeight: "600", fontSize: 17 },
  body: { color: paper, fontSize: 17, lineHeight: 25 },
  hint: { color: muted, fontSize: 14, lineHeight: 21 },
  error: { color: danger, fontSize: 15, lineHeight: 22 },
  input: { color: paper, backgroundColor: surface, paddingHorizontal: 16, paddingVertical: 15, fontSize: 16,
    borderRadius: 15, borderColor: line, borderWidth: 1 },
  item: { padding: 16, gap: 4, backgroundColor: surface, borderRadius: 16 },
  pill: { backgroundColor: surface, minHeight: 44, borderRadius: 24, paddingHorizontal: 15, justifyContent: "center" },
  action: { minHeight: 52, borderRadius: 18, backgroundColor: mint, justifyContent: "center" },
});

type Icon = ComponentProps<typeof Feather>["name"];

export function IconButton({ name, label, onPress, disabled, color = paper, filled = false }: {
  name: Icon; label: string; onPress: () => void; disabled?: boolean; color?: string; filled?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
      style={({ pressed }) => ({
        width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center",
        backgroundColor: filled ? mint : "transparent", opacity: disabled ? 0.4 : pressed ? 0.55 : 1,
      })}>
      <Feather name={name} size={21} color={filled ? ink : color} />
    </Pressable>
  );
}

export function Button({ title, onPress, busy, icon }: {
  title: string; onPress: () => void; busy?: boolean; icon: Icon;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} disabled={busy} onPress={onPress}
      style={({ pressed }) => [styles.action, styles.row, { opacity: pressed ? 0.65 : 1 }]}>
      {busy ? <ActivityIndicator color={ink} /> : <Feather name={icon} color={ink} size={19} />}
      <Text style={[styles.heading, {color:ink}]}>{title}</Text>
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{gap:7}}>
      <Text style={styles.hint}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={muted} selectionColor={mint}
        autoCapitalize="none" autoCorrect={false} style={styles.input} {...props} />
    </View>
  );
}

export function Panel({ children, title, back }: {
  children: ReactNode; title: string; back?: () => void;
}) {
  return (
    <SafeAreaView style={styles.page}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.frame}>
        <View style={styles.bar}>
          {back && <IconButton label="Go back" name="chevron-left" onPress={back} />}
          <Text style={[styles.heading, { marginLeft: back ? 0 : 10, lineHeight:44 }]}>llmOnHand</Text>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>
          <Text style={styles.title} accessibilityRole="header">{title}</Text>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
