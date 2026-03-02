import React from "react";
import { View, StyleSheet, Pressable, Text, Platform } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";
import { MediaFilter } from "@/lib/media";

interface FilterBarProps {
  activeFilter: MediaFilter;
  onFilterChange: (filter: MediaFilter) => void;
  counts: { all: number; photo: number; video: number };
}

const filters: { key: MediaFilter; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: "all", label: "All", icon: "grid" },
  { key: "photo", label: "Photos", icon: "image" },
  { key: "video", label: "Videos", icon: "videocam" },
];

export default function FilterBar({ activeFilter, onFilterChange, counts }: FilterBarProps) {
  return (
    <View style={styles.container}>
      {filters.map((filter) => {
        const isActive = activeFilter === filter.key;
        const count = counts[filter.key];
        return (
          <Pressable
            key={filter.key}
            onPress={() => {
              if (Platform.OS !== "web") {
                Haptics.selectionAsync();
              }
              onFilterChange(filter.key);
            }}
            style={[styles.filterButton, isActive && styles.filterButtonActive]}
            testID={`filter-${filter.key}`}
          >
            <Ionicons
              name={filter.icon}
              size={16}
              color={isActive ? Colors.white : Colors.textSecondary}
            />
            <Text style={[styles.filterLabel, isActive && styles.filterLabelActive]}>
              {filter.label}
            </Text>
            <View style={[styles.countBadge, isActive && styles.countBadgeActive]}>
              <Text style={[styles.countText, isActive && styles.countTextActive]}>
                {count}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 8,
  },
  filterButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: Colors.surface,
    gap: 6,
  },
  filterButtonActive: {
    backgroundColor: Colors.primary,
  },
  filterLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    color: Colors.textSecondary,
  },
  filterLabelActive: {
    color: Colors.white,
  },
  countBadge: {
    backgroundColor: Colors.surfaceHighlight,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 1,
    minWidth: 24,
    alignItems: "center",
  },
  countBadgeActive: {
    backgroundColor: "rgba(255,255,255,0.25)",
  },
  countText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    color: Colors.textMuted,
  },
  countTextActive: {
    color: Colors.white,
  },
});
