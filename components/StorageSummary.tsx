import React from "react";
import { View, StyleSheet, Text, Pressable, Platform } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";
import { formatFileSize, MediaFilter } from "@/lib/media";

interface StorageSummaryProps {
  totalItems: number;
  totalSize: number;
  photoCount: number;
  videoCount: number;
  activeFilter: MediaFilter;
  onFilterChange: (filter: MediaFilter) => void;
}

const filterItems: { key: MediaFilter; label: string; icon: keyof typeof Ionicons.glyphMap; activeColor: string; bgColor: string }[] = [
  { key: "all", label: "All", icon: "albums", activeColor: Colors.warning, bgColor: "rgba(255, 165, 2, 0.15)" },
  { key: "photo", label: "Photos", icon: "image", activeColor: Colors.primary, bgColor: "rgba(0, 201, 167, 0.15)" },
  { key: "video", label: "Videos", icon: "videocam", activeColor: Colors.accent, bgColor: "rgba(255, 107, 107, 0.15)" },
];

export default function StorageSummary({
  totalItems,
  totalSize,
  photoCount,
  videoCount,
  activeFilter,
  onFilterChange,
}: StorageSummaryProps) {
  const counts: Record<MediaFilter, number> = {
    all: totalItems,
    photo: photoCount,
    video: videoCount,
  };

  return (
    <View style={styles.container}>
      <View style={styles.mainStat}>
        <Text style={styles.totalSize}>
          {totalSize > 0 ? formatFileSize(totalSize) : "Calculating..."}
        </Text>
        <Text style={styles.totalLabel}>
          {totalSize > 0 ? "total storage used" : "computing file sizes"}
        </Text>
      </View>

      <View style={styles.statsRow}>
        {filterItems.map((item, index) => {
          const isActive = activeFilter === item.key;
          return (
            <React.Fragment key={item.key}>
              {index > 0 && <View style={styles.divider} />}
              <Pressable
                style={[styles.stat, isActive && styles.statActive]}
                onPress={() => {
                  if (Platform.OS !== "web") {
                    Haptics.selectionAsync();
                  }
                  onFilterChange(item.key);
                }}
                testID={`filter-${item.key}`}
              >
                <View style={[styles.statIcon, { backgroundColor: isActive ? item.activeColor : item.bgColor }]}>
                  <Ionicons name={item.icon} size={16} color={isActive ? Colors.white : item.activeColor} />
                </View>
                <Text style={[styles.statValue, isActive && styles.statValueActive]}>
                  {counts[item.key]}
                </Text>
                <Text style={[styles.statLabel, isActive && styles.statLabelActive]}>
                  {item.label}
                </Text>
              </Pressable>
            </React.Fragment>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginHorizontal: 16,
    marginBottom: 8,
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 16,
  },
  mainStat: {
    alignItems: "center",
    marginBottom: 16,
  },
  totalSize: {
    fontFamily: "Inter_700Bold",
    fontSize: 28,
    color: Colors.text,
  },
  totalLabel: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  statsRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  stat: {
    flex: 1,
    alignItems: "center",
    gap: 4,
    paddingVertical: 8,
    borderRadius: 12,
  },
  statActive: {
    backgroundColor: Colors.surfaceHighlight,
  },
  statIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  statValue: {
    fontFamily: "Inter_700Bold",
    fontSize: 18,
    color: Colors.text,
  },
  statValueActive: {
    color: Colors.primary,
  },
  statLabel: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: Colors.textSecondary,
  },
  statLabelActive: {
    color: Colors.primary,
  },
  divider: {
    width: 1,
    height: 40,
    backgroundColor: Colors.border,
  },
});
