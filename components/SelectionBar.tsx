import React from "react";
import { View, StyleSheet, Pressable, Text, Platform } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";
import { formatFileSize } from "@/lib/media";

interface SelectionBarProps {
  selectedCount: number;
  totalSize: number;
  selectedPhotoCount: number;
  onDelete: () => void;
  onCompress: () => void;
  onSelectAll: () => void;
  onCancel: () => void;
  allSelected: boolean;
}

export default function SelectionBar({
  selectedCount,
  totalSize,
  selectedPhotoCount,
  onDelete,
  onCompress,
  onSelectAll,
  onCancel,
  allSelected,
}: SelectionBarProps) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.container, { paddingBottom: Math.max(insets.bottom + (Platform.OS === "web" ? 34 : 0), 16) }]}>
      <View style={styles.infoRow}>
        <Text style={styles.countText}>
          {selectedCount} selected
        </Text>
        {totalSize > 0 && (
          <Text style={styles.sizeText}>
            {formatFileSize(totalSize)}
          </Text>
        )}
      </View>

      <View style={styles.actionsRow}>
        <Pressable
          onPress={() => {
            if (Platform.OS !== "web") Haptics.selectionAsync();
            onCancel();
          }}
          style={styles.actionButton}
          testID="cancel-selection"
        >
          <Ionicons name="close" size={20} color={Colors.textSecondary} />
        </Pressable>

        <Pressable
          onPress={() => {
            if (Platform.OS !== "web") Haptics.selectionAsync();
            onSelectAll();
          }}
          style={styles.actionButton}
          testID="select-all"
        >
          <Ionicons
            name={allSelected ? "checkbox" : "checkbox-outline"}
            size={20}
            color={Colors.primary}
          />
          <Text style={[styles.actionText, { color: Colors.primary }]} numberOfLines={1}>
            {allSelected ? "Deselect" : "Select all"}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => {
            if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            onCompress();
          }}
          style={[styles.compressButton, selectedPhotoCount === 0 && styles.buttonDisabled]}
          disabled={selectedPhotoCount === 0}
          testID="compress-selected"
        >
          <Ionicons name="contract-outline" size={18} color={Colors.white} />
          <Text style={styles.compressText} numberOfLines={1}>Compress</Text>
        </Pressable>

        <Pressable
          onPress={() => {
            if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
            onDelete();
          }}
          style={[styles.deleteButton, selectedCount === 0 && styles.buttonDisabled]}
          disabled={selectedCount === 0}
          testID="delete-selected"
        >
          <Ionicons name="trash" size={18} color={Colors.white} />
          <Text style={styles.deleteText} numberOfLines={1}>Delete</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  countText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
    color: Colors.text,
  },
  sizeText: {
    fontFamily: "Inter_700Bold",
    fontSize: 15,
    color: Colors.accent,
  },
  actionsRow: {
    flexDirection: "row",
    gap: 8,
  },
  actionButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: Colors.surfaceHighlight,
    gap: 6,
  },
  actionText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    color: Colors.textSecondary,
  },
  compressButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: Colors.primary,
    gap: 6,
  },
  compressText: {
    fontFamily: "Inter_700Bold",
    fontSize: 13,
    color: Colors.white,
  },
  deleteButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: Colors.danger,
    gap: 6,
  },
  buttonDisabled: {
    opacity: 0.4,
  },
  deleteText: {
    fontFamily: "Inter_700Bold",
    fontSize: 13,
    color: Colors.white,
  },
});
