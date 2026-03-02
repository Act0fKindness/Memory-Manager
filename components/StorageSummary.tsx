import React from "react";
import { View, StyleSheet, Text } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Colors from "@/constants/colors";
import { formatFileSize } from "@/lib/media";

interface StorageSummaryProps {
  totalItems: number;
  totalSize: number;
  photoCount: number;
  videoCount: number;
}

export default function StorageSummary({
  totalItems,
  totalSize,
  photoCount,
  videoCount,
}: StorageSummaryProps) {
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
        <View style={styles.stat}>
          <View style={[styles.statIcon, { backgroundColor: "rgba(0, 201, 167, 0.15)" }]}>
            <Ionicons name="image" size={16} color={Colors.primary} />
          </View>
          <Text style={styles.statValue}>{photoCount}</Text>
          <Text style={styles.statLabel}>Photos</Text>
        </View>

        <View style={styles.divider} />

        <View style={styles.stat}>
          <View style={[styles.statIcon, { backgroundColor: "rgba(255, 107, 107, 0.15)" }]}>
            <Ionicons name="videocam" size={16} color={Colors.accent} />
          </View>
          <Text style={styles.statValue}>{videoCount}</Text>
          <Text style={styles.statLabel}>Videos</Text>
        </View>

        <View style={styles.divider} />

        <View style={styles.stat}>
          <View style={[styles.statIcon, { backgroundColor: "rgba(255, 165, 2, 0.15)" }]}>
            <Ionicons name="albums" size={16} color={Colors.warning} />
          </View>
          <Text style={styles.statValue}>{totalItems}</Text>
          <Text style={styles.statLabel}>Total</Text>
        </View>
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
  statLabel: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: Colors.textSecondary,
  },
  divider: {
    width: 1,
    height: 40,
    backgroundColor: Colors.border,
  },
});
