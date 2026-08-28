import React from "react";
import { View, StyleSheet, Text, Pressable, Platform } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";
import { MediaFilter, SortOption } from "@/lib/media";
import StorageSummary from "@/components/StorageSummary";
import SortBar from "@/components/SortBar";

interface GalleryControlsDrawerProps {
  expanded: boolean;
  bottomInset: number;
  totalItems: number;
  totalSize: number;
  photoCount: number;
  videoCount: number;
  activeFilter: MediaFilter;
  activeSort: SortOption;
  onToggle: () => void;
  onFilterChange: (filter: MediaFilter) => void;
  onSortChange: (sort: SortOption) => void;
  onOpenDuplicates: () => void;
}

export const COLLAPSED_DRAWER_HEIGHT = 72;
export const EXPANDED_DRAWER_HEIGHT = 350;

export default function GalleryControlsDrawer({
  expanded,
  bottomInset,
  totalItems,
  totalSize,
  photoCount,
  videoCount,
  activeFilter,
  activeSort,
  onToggle,
  onFilterChange,
  onSortChange,
  onOpenDuplicates,
}: GalleryControlsDrawerProps) {
  const filterLabel = activeFilter === "all" ? "All media" : activeFilter === "photo" ? "Photos" : "Videos";
  const sortLabel = activeSort.charAt(0).toUpperCase() + activeSort.slice(1);

  return (
    <View style={[styles.shell, { paddingBottom: Math.max(bottomInset, 12) }]}>
      <Pressable
        onPress={() => {
          if (Platform.OS !== "web") Haptics.selectionAsync();
          onToggle();
        }}
        style={styles.drawerHeader}
        testID="gallery-controls-toggle"
        accessibilityRole="button"
        accessibilityLabel={expanded ? "Collapse gallery controls" : "Expand gallery controls"}
      >
        <View style={styles.handle} />
        <View style={styles.headerRow}>
          <View style={styles.headerIcon}>
            <Ionicons name="options-outline" size={18} color={Colors.primary} />
          </View>
          <View style={styles.headerCopy}>
            <Text style={styles.headerTitle}>{expanded ? "Library controls" : filterLabel}</Text>
            <Text style={styles.headerDetail}>
              {expanded ? "Filter, sort, and find duplicates" : `Sorted by ${sortLabel}`}
            </Text>
          </View>
          <View style={styles.chevron}>
            <Ionicons name={expanded ? "chevron-down" : "chevron-up"} size={18} color={Colors.textSecondary} />
          </View>
        </View>
      </Pressable>

      {expanded && (
        <View style={styles.content}>
          <StorageSummary
            totalItems={totalItems}
            totalSize={totalSize}
            photoCount={photoCount}
            videoCount={videoCount}
            activeFilter={activeFilter}
            onFilterChange={onFilterChange}
          />
          <Pressable
            style={styles.duplicatesEntry}
            onPress={onOpenDuplicates}
            testID="open-duplicates"
          >
            <View style={styles.duplicatesIcon}>
              <Ionicons name="copy" size={17} color={Colors.warning} />
            </View>
            <View style={styles.duplicatesCopy}>
              <Text style={styles.duplicatesTitle}>Find duplicate photos</Text>
              <Text style={styles.duplicatesSubtitle}>Review bursts and copies together</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
          </Pressable>
          <SortBar activeSort={activeSort} onSortChange={onSortChange} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 20,
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: Colors.border,
    shadowColor: "#07101F",
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.28,
    shadowRadius: 18,
    elevation: 20,
  },
  drawerHeader: {
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 10,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 999,
    backgroundColor: Colors.surfaceHighlight,
    alignSelf: "center",
    marginBottom: 9,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  headerIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0, 201, 167, 0.12)",
  },
  headerCopy: {
    flex: 1,
    marginLeft: 10,
  },
  headerTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
    color: Colors.text,
  },
  headerDetail: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  chevron: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.surfaceHighlight,
  },
  content: {
    paddingHorizontal: 12,
    gap: 8,
  },
  duplicatesEntry: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surfaceLight,
    borderRadius: 13,
  },
  duplicatesIcon: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: "rgba(255, 165, 2, 0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  duplicatesCopy: {
    flex: 1,
    marginLeft: 10,
  },
  duplicatesTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    color: Colors.text,
  },
  duplicatesSubtitle: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 1,
  },
});