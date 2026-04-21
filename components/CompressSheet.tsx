import React from "react";
import { View, Text, StyleSheet, Pressable, Modal, Platform } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";
import {
  COMPRESSION_PRESETS,
  CompressionPreset,
  formatFileSize,
} from "@/lib/media";

interface CompressSheetProps {
  visible: boolean;
  totalOriginalSize: number;
  itemCount: number;
  onClose: () => void;
  onConfirm: (preset: CompressionPreset) => void;
}

export default function CompressSheet({
  visible,
  totalOriginalSize,
  itemCount,
  onClose,
  onConfirm,
}: CompressSheetProps) {
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.handle} />

          <Text style={styles.title}>
            Compress {itemCount > 1 ? `${itemCount} photos` : "photo"}
          </Text>
          <Text style={styles.subtitle}>
            Pick a quality. The original will be replaced with the smaller version.
          </Text>

          {COMPRESSION_PRESETS.map((preset) => {
            const estimatedNewSize = Math.round(totalOriginalSize * preset.estimatedRatio);
            const estimatedSavings = totalOriginalSize - estimatedNewSize;
            return (
              <Pressable
                key={preset.key}
                style={({ pressed }) => [styles.option, pressed && styles.optionPressed]}
                onPress={() => {
                  if (Platform.OS !== "web") Haptics.selectionAsync();
                  onConfirm(preset);
                }}
                testID={`compress-preset-${preset.key}`}
              >
                <View style={styles.optionLeft}>
                  <Text style={styles.optionLabel}>{preset.label}</Text>
                  <Text style={styles.optionDescription}>{preset.description}</Text>
                </View>
                <View style={styles.optionRight}>
                  {totalOriginalSize > 0 && (
                    <>
                      <Text style={styles.savingsText}>
                        ~{formatFileSize(estimatedNewSize)}
                      </Text>
                      <Text style={styles.savedHint}>
                        save ~{formatFileSize(estimatedSavings)}
                      </Text>
                    </>
                  )}
                  <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
                </View>
              </Pressable>
            );
          })}

          <Pressable
            style={styles.cancelButton}
            onPress={() => {
              if (Platform.OS !== "web") Haptics.selectionAsync();
              onClose();
            }}
            testID="compress-cancel"
          >
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.border,
    marginBottom: 16,
  },
  title: {
    fontFamily: "Inter_700Bold",
    fontSize: 20,
    color: Colors.text,
    marginBottom: 4,
  },
  subtitle: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: Colors.textSecondary,
    marginBottom: 18,
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: Colors.surfaceHighlight,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 10,
    gap: 12,
  },
  optionPressed: {
    opacity: 0.7,
  },
  optionLeft: {
    flex: 1,
    gap: 2,
  },
  optionLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
    color: Colors.text,
  },
  optionDescription: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: Colors.textSecondary,
  },
  optionRight: {
    alignItems: "flex-end",
    gap: 2,
    flexDirection: "row",
  },
  savingsText: {
    fontFamily: "Inter_700Bold",
    fontSize: 13,
    color: Colors.primary,
    marginRight: 4,
  },
  savedHint: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: Colors.textMuted,
    marginRight: 6,
  },
  cancelButton: {
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 4,
  },
  cancelText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
    color: Colors.textSecondary,
  },
});
