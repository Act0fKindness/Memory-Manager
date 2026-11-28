import React, { useEffect, useMemo, useState, useCallback, useRef } from "react";
import {
  View,
  StyleSheet,
  Text,
  Pressable,
  FlatList,
  ActivityIndicator,
  Alert,
  Platform,
} from "react-native";
import * as MediaLibrary from "expo-media-library";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Stack, useRouter } from "expo-router";
import Colors from "@/constants/colors";
import {
  MediaAssetInfo,
  DuplicateGroup,
  fetchMediaPage,
  estimateFileSize,
  findDuplicateGroupsStreaming,
  deleteAssets,
  formatFileSize,
} from "@/lib/media";
import {
  computeHashesForAssets,
  pruneHashCache,
  ImageHash,
} from "@/lib/imageHash";
import DuplicateGroupCard from "@/components/DuplicateGroupCard";
import MediaViewer from "@/components/MediaViewer";
import { trackEvent } from "@/lib/analytics";

export default function DuplicatesScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [permission] = MediaLibrary.usePermissions();
  const accessPrivileges = (permission as any)?.accessPrivileges;

  const [scanning, setScanning] = useState(false);
  const [scanPhase, setScanPhase] = useState<"idle" | "listing" | "fingerprinting" | "matching">("idle");
  const [hashProgress, setHashProgress] = useState<{ processed: number; total: number }>({
    processed: 0,
    total: 0,
  });
  const [scanned, setScanned] = useState(false);
  const [scanCount, setScanCount] = useState(0);
  const [scanTotal, setScanTotal] = useState(0);
  const [analyzing, setAnalyzing] = useState(false);
  const [groups, setGroups] = useState<DuplicateGroup[]>([]);
  const [scanIssue, setScanIssue] = useState<string | null>(null);
  const [keepOverrides, setKeepOverrides] = useState<Record<string, string>>({});
  const [selectedToDelete, setSelectedToDelete] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);
  const [viewer, setViewer] = useState<{ groupId: string; index: number } | null>(null);

  const scanRunId = useRef(0);

  const scanLibrary = useCallback(async () => {
    const runId = ++scanRunId.current;
    const isStale = () => scanRunId.current !== runId;

    setScanning(true);
    setScanned(false);
    setScanCount(0);
    setScanTotal(0);
    setAnalyzing(false);
    setGroups([]);
    setScanIssue(null);
    setKeepOverrides({});
    setSelectedToDelete(new Set());
    setScanPhase("listing");
    setHashProgress({ processed: 0, total: 0 });
    try {
      let cursor: string | undefined;
      let hasMore = true;
      const seenCursors = new Set<string>();
      let total = 0;
      const all: MediaAssetInfo[] = [];

      while (hasMore) {
        if (cursor && seenCursors.has(cursor)) {
          console.warn("Media library pagination repeated a cursor; stopping the duplicate scan.");
          break;
        }
        if (cursor) seenCursors.add(cursor);

        const page = await fetchMediaPage("photo", cursor, 500);
        if (isStale()) return;
        for (const a of page.assets) {
          all.push({
            id: a.id,
            uri: a.uri,
            filename: a.filename,
            mediaType: a.mediaType,
            width: a.width,
            height: a.height,
            duration: a.duration,
            creationTime: a.creationTime,
            modificationTime: a.modificationTime,
            fileSize: estimateFileSize(a),
          });
        }
        const nextCursor = page.endCursor || undefined;
        const cursorAdvanced = nextCursor !== undefined && nextCursor !== cursor;
        cursor = nextCursor;
        hasMore = page.hasNextPage && page.assets.length > 0 && cursorAdvanced;
        if (page.hasNextPage && !hasMore) {
          console.warn("Media library pagination did not advance; stopping the duplicate scan.");
        }
        if (page.totalCount > 0) total = page.totalCount;
        setScanTotal(total);
        setScanCount(all.length);
        if (hasMore) {
          await new Promise<void>((r) => setTimeout(r, 0));
        }
      }

      setScanning(false);
      if (all.length === 0) {
        setScanIssue(
          "No photos were available to scan. Grant full photo-library access and use a development build if Expo Go is restricting access."
        );
      } else if (accessPrivileges === "limited") {
        setScanIssue(
          `Only the ${all.length} photos allowed by limited access were scanned. Grant full photo-library access to check the complete library.`
        );
      }

      setScanPhase("fingerprinting");
      setHashProgress({ processed: 0, total: all.length });
      let hashes: Map<string, ImageHash> = new Map();
      try {
        hashes = await computeHashesForAssets(
          all.map((a) => ({
            id: a.id,
            uri: a.uri,
            modificationTime: a.modificationTime,
            mediaType: a.mediaType,
          })),
          (p) => {
            if (isStale()) return;
            setHashProgress({ processed: p.processed, total: p.total });
          },
        );
        if (all.length > 0 && hashes.size === 0) {
          setScanIssue(
            "The app could list your photos but could not read their image content. If you're using Expo Go, use a development build and grant full photo access."
          );
        } else if (hashes.size < all.length) {
          setScanIssue(
            `Only ${hashes.size} of ${all.length} photos could be checked by image content. Cloud-only or restricted photos may be missing from these results.`
          );
        }
        pruneHashCache(new Set(all.map((a) => a.id))).catch(() => {});
      } catch (err) {
        console.warn("Perceptual hashing failed, falling back to heuristic only:", err);
      }
      if (isStale()) return;

      setScanPhase("matching");
      setAnalyzing(true);
      setKeepOverrides({});

      const selection = new Set<string>();
      const finalGroups = await findDuplicateGroupsStreaming(
        all,
        (partial) => {
          if (isStale()) return;
          setGroups(partial);
        },
        isStale,
        hashes,
      );
      if (isStale()) return;

      for (const g of finalGroups) {
        for (const a of g.assets) {
          if (a.id !== g.recommendedKeepId) selection.add(a.id);
        }
      }
      setGroups(finalGroups);
      setSelectedToDelete(selection);
      trackEvent("duplicate_scan_completed", {
        scanned_count: all.length,
        group_count: finalGroups.length,
        duplicate_item_count: finalGroups.reduce((count, group) => count + group.assets.length, 0),
      });
    } catch (err) {
      console.error("Duplicate scan failed:", err);
    } finally {
      if (!isStale()) {
        setScanning(false);
        setAnalyzing(false);
        setScanned(true);
        setScanPhase("idle");
      }
    }
  }, [accessPrivileges]);

  useEffect(() => {
    if (permission?.granted) {
      scanLibrary();
    }
    return () => {
      scanRunId.current++;
    };
  }, [permission?.granted, scanLibrary]);

  const effectiveGroups = useMemo(
    () =>
      groups.map((g) => {
        const override = keepOverrides[g.id];
        const overrideValid = !!override && g.assets.some((a) => a.id === override);
        const baseValid = g.assets.some((a) => a.id === g.recommendedKeepId);
        let keepId: string;
        if (overrideValid) {
          keepId = override!;
        } else if (baseValid) {
          keepId = g.recommendedKeepId;
        } else {
          const fallback = g.assets.reduce(
            (best, cur) => (cur.fileSize > best.fileSize ? cur : best),
            g.assets[0]
          );
          keepId = fallback.id;
        }
        const totalSize = g.assets.reduce((s, a) => s + a.fileSize, 0);
        const keepSize = g.assets.find((a) => a.id === keepId)?.fileSize ?? 0;
        return {
          ...g,
          recommendedKeepId: keepId,
          potentialSavings: Math.max(0, totalSize - keepSize),
        };
      }),
    [groups, keepOverrides]
  );

  const totalDuplicateCount = useMemo(
    () => effectiveGroups.reduce((s, g) => s + g.assets.length, 0),
    [effectiveGroups]
  );

  const totalPotentialSavings = useMemo(() => {
    return effectiveGroups.reduce((s, g) => {
      const keepSize = g.assets.find((a) => a.id === g.recommendedKeepId)?.fileSize ?? 0;
      const total = g.assets.reduce((acc, a) => acc + a.fileSize, 0);
      return s + Math.max(0, total - keepSize);
    }, 0);
  }, [effectiveGroups]);

  const selectedSize = useMemo(() => {
    let sum = 0;
    for (const g of effectiveGroups) {
      for (const a of g.assets) {
        if (selectedToDelete.has(a.id)) sum += a.fileSize;
      }
    }
    return sum;
  }, [effectiveGroups, selectedToDelete]);

  const handleToggleAsset = useCallback((assetId: string) => {
    setSelectedToDelete((prev) => {
      const next = new Set(prev);
      if (next.has(assetId)) next.delete(assetId);
      else next.add(assetId);
      return next;
    });
  }, []);

  const handleSetKeep = useCallback((groupId: string, assetId: string) => {
    trackEvent("duplicate_keep_changed");
    setKeepOverrides((prev) => ({ ...prev, [groupId]: assetId }));
    setSelectedToDelete((prev) => {
      const group = groups.find((g) => g.id === groupId);
      if (!group) return prev;
      const next = new Set(prev);
      for (const a of group.assets) {
        if (a.id === assetId) next.delete(a.id);
        else next.add(a.id);
      }
      return next;
    });
  }, [groups]);

  const handleOpenViewer = useCallback((group: DuplicateGroup, index: number) => {
    trackEvent("duplicate_viewer_opened", { group_size: group.assets.length });
    setViewer({ groupId: group.id, index });
  }, []);

  const viewerGroup = useMemo(
    () => (viewer ? effectiveGroups.find((g) => g.id === viewer.groupId) ?? null : null),
    [viewer, effectiveGroups]
  );

  const handleDeleteFromViewer = useCallback(
    async (asset: MediaAssetInfo) => {
      if (!viewer) return;

      const group = groups.find((g) => g.id === viewer.groupId);
      if (!group || !group.assets.some((a) => a.id === asset.id)) return;

      setDeleting(true);
      const ok = await deleteAssets([asset.id]);
      if (ok) {
        trackEvent("duplicate_delete_completed", { mode: "viewer", item_count: 1, outcome: "success" });
        const remaining = group.assets.filter((a) => a.id !== asset.id);
        const groupSurvives = remaining.length >= 2;

        setGroups((prev) =>
          prev
            .map((g) => {
              if (g.id !== group.id) return g;
              if (!groupSurvives) return null;
              const recommendedKeepId = remaining.some((a) => a.id === g.recommendedKeepId)
                ? g.recommendedKeepId
                : remaining.reduce(
                    (best, cur) => (cur.fileSize > best.fileSize ? cur : best),
                    remaining[0]
                  ).id;
              return { ...g, assets: remaining, recommendedKeepId };
            })
            .filter((g): g is DuplicateGroup => g !== null)
        );
        setKeepOverrides((prev) => {
          if (!(group.id in prev)) return prev;
          if (groupSurvives && prev[group.id] !== asset.id) return prev;
          const next = { ...prev };
          delete next[group.id];
          return next;
        });
        setSelectedToDelete((prev) => {
          const next = new Set(prev);
          next.delete(asset.id);
          if (!groupSurvives) {
            for (const remainingAsset of remaining) next.delete(remainingAsset.id);
          }
          return next;
        });
        setViewer(
          groupSurvives
            ? { groupId: group.id, index: Math.min(viewer.index, remaining.length - 1) }
            : null
        );
        if (Platform.OS !== "web") {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }
      } else {
        trackEvent("duplicate_delete_completed", { mode: "viewer", item_count: 1, outcome: "failure" });
        Alert.alert("Error", "The photo could not be deleted.");
      }
      setDeleting(false);
    },
    [groups, viewer]
  );

  const handleDeleteOthersInGroup = useCallback(
    (group: DuplicateGroup) => {
      const keepId = group.recommendedKeepId;
      const keepInGroup = group.assets.some((a) => a.id === keepId);
      if (!keepInGroup || group.assets.length < 2) return;
      const idsToDelete = group.assets.filter((a) => a.id !== keepId).map((a) => a.id);
      if (idsToDelete.length === 0) return;
      const sizeToFree = group.assets
        .filter((a) => a.id !== keepId)
        .reduce((s, a) => s + a.fileSize, 0);

      Alert.alert(
        "Delete duplicates",
        `Delete ${idsToDelete.length} duplicate${idsToDelete.length > 1 ? "s" : ""} and free up ${formatFileSize(sizeToFree)}?`,
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Delete",
            style: "destructive",
            onPress: async () => {
              setDeleting(true);
              const ok = await deleteAssets(idsToDelete);
              if (ok) {
                trackEvent("duplicate_delete_completed", {
                  mode: "group_duplicates",
                  item_count: idsToDelete.length,
                  outcome: "success",
                });
                setGroups((prev) => prev.filter((g) => g.id !== group.id));
                setKeepOverrides((prev) => {
                  if (!(group.id in prev)) return prev;
                  const next = { ...prev };
                  delete next[group.id];
                  return next;
                });
                setSelectedToDelete((prev) => {
                  const next = new Set(prev);
                  for (const a of group.assets) next.delete(a.id);
                  return next;
                });
                if (Platform.OS !== "web") {
                  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                }
              } else {
                trackEvent("duplicate_delete_completed", {
                  mode: "group_duplicates",
                  item_count: idsToDelete.length,
                  outcome: "failure",
                });
                Alert.alert("Error", "Some items could not be deleted.");
              }
              setDeleting(false);
            },
          },
        ]
      );
    },
    []
  );

  const handleDeleteAllInGroup = useCallback(
    (group: DuplicateGroup) => {
      const idsToDelete = group.assets.map((a) => a.id);
      if (idsToDelete.length === 0) return;
      const sizeToFree = group.assets.reduce((s, a) => s + a.fileSize, 0);

      Alert.alert(
        "Delete all photos",
        `Delete all ${idsToDelete.length} photo${idsToDelete.length > 1 ? "s" : ""} in this group and free up ${formatFileSize(sizeToFree)}? Nothing in this group will be kept.`,
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Delete all",
            style: "destructive",
            onPress: async () => {
              setDeleting(true);
              const ok = await deleteAssets(idsToDelete);
              if (ok) {
                trackEvent("duplicate_delete_completed", {
                  mode: "group_all",
                  item_count: idsToDelete.length,
                  outcome: "success",
                });
                const idSet = new Set(idsToDelete);
                setGroups((prev) => prev.filter((g) => g.id !== group.id));
                setKeepOverrides((prev) => {
                  if (!(group.id in prev)) return prev;
                  const next = { ...prev };
                  delete next[group.id];
                  return next;
                });
                setSelectedToDelete((prev) => {
                  const next = new Set(prev);
                  for (const id of idsToDelete) next.delete(id);
                  return next;
                });
                if (Platform.OS !== "web") {
                  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                }
              } else {
                trackEvent("duplicate_delete_completed", {
                  mode: "group_all",
                  item_count: idsToDelete.length,
                  outcome: "failure",
                });
                Alert.alert("Error", "Some items could not be deleted.");
              }
              setDeleting(false);
            },
          },
        ]
      );
    },
    []
  );

  const handleDeleteAllSelected = useCallback(() => {
    if (selectedToDelete.size === 0) return;
    const ids = Array.from(selectedToDelete);
    Alert.alert(
      "Delete duplicates",
      `Delete ${ids.length} photo${ids.length > 1 ? "s" : ""} and free up ${formatFileSize(selectedSize)}?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            setDeleting(true);
            const ok = await deleteAssets(ids);
            if (ok) {
              trackEvent("duplicate_delete_completed", {
                mode: "selected",
                item_count: ids.length,
                outcome: "success",
              });
              const idSet = new Set(ids);
              const nextGroups = groups
                .map((g) => {
                  const remaining = g.assets.filter((a) => !idSet.has(a.id));
                  if (remaining.length < 2) return null;
                  const recommended = remaining.some((a) => a.id === g.recommendedKeepId)
                    ? g.recommendedKeepId
                    : remaining.reduce(
                        (best, cur) => (cur.fileSize > best.fileSize ? cur : best),
                        remaining[0]
                      ).id;
                  return { ...g, assets: remaining, recommendedKeepId: recommended };
                })
                .filter((g): g is DuplicateGroup => g !== null);
              const survivingGroupIds = new Set(nextGroups.map((g) => g.id));
              const nextOverrides: Record<string, string> = {};
              for (const [gid, aid] of Object.entries(keepOverrides)) {
                if (survivingGroupIds.has(gid) && !idSet.has(aid)) nextOverrides[gid] = aid;
              }

              setGroups(nextGroups);
              setKeepOverrides(nextOverrides);
              setSelectedToDelete(new Set());
              if (Platform.OS !== "web") {
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              }
            } else {
              trackEvent("duplicate_delete_completed", {
                mode: "selected",
                item_count: ids.length,
                outcome: "failure",
              });
              Alert.alert("Error", "Some items could not be deleted.");
            }
            setDeleting(false);
          },
        },
      ]
    );
  }, [selectedToDelete, selectedSize, groups, keepOverrides]);

  if (!permission?.granted) {
    return (
      <View style={[styles.container, { paddingTop: insets.top + 20 }]}>
        <Stack.Screen options={{ headerShown: false }} />
        <Header onBack={() => router.back()} insetTop={insets.top} />
        <View style={styles.center}>
          <Text style={styles.emptyText}>Photo permission is required to scan for duplicates.</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <Header onBack={() => router.back()} insetTop={insets.top} />

      <FlatList
        data={effectiveGroups}
        keyExtractor={(g) => g.id}
        renderItem={({ item }) => (
          <DuplicateGroupCard
            group={item}
            selectedToDelete={selectedToDelete}
            onToggleAsset={handleToggleAsset}
            onSetKeep={handleSetKeep}
            onDeleteOthers={handleDeleteOthersInGroup}
            onDeleteAll={handleDeleteAllInGroup}
            onOpenViewer={handleOpenViewer}
          />
        )}
        ListHeaderComponent={
          <View style={styles.summary}>
            {scanning || analyzing ? (
              <View style={styles.scanRow}>
                <ActivityIndicator color={Colors.primary} />
                <Text style={styles.summaryText}>
                  {scanPhase === "listing" &&
                    (scanCount > 0
                      ? `Scanning ${scanCount}${scanTotal > 0 ? ` of ${scanTotal}` : ""} photos...`
                      : "Scanning your library...")}
                  {scanPhase === "fingerprinting" &&
                    `Fingerprinting photos... ${hashProgress.processed}/${hashProgress.total}`}
                  {scanPhase === "matching" &&
                    `Finding duplicates... ${effectiveGroups.length > 0 ? `(${effectiveGroups.length} groups so far)` : ""}`}
                  {scanPhase === "idle" && "Scanning..."}
                </Text>
              </View>
            ) : (
              <>
                <Text style={styles.summaryTitle}>
                  {effectiveGroups.length === 0
                    ? "No duplicates found"
                    : `${effectiveGroups.length} duplicate group${effectiveGroups.length > 1 ? "s" : ""}`}
                </Text>
                <Text style={styles.summarySubtitle}>
                  {effectiveGroups.length === 0
                    ? "Your photo library looks tidy."
                    : `${totalDuplicateCount} photos · up to ${formatFileSize(totalPotentialSavings)} can be freed`}
                </Text>
                {scanIssue ? <Text style={styles.scanIssue}>{scanIssue}</Text> : null}
                <Pressable style={styles.rescanBtn} onPress={scanLibrary} testID="rescan-btn">
                  <Ionicons name="refresh" size={14} color={Colors.primary} />
                  <Text style={styles.rescanText}>Rescan</Text>
                </Pressable>
              </>
            )}
          </View>
        }
        ListEmptyComponent={
          !scanning && !analyzing && scanned ? (
            <View style={styles.center}>
              <Ionicons name="checkmark-circle" size={56} color={Colors.success} />
              <Text style={styles.emptyTitle}>You're all clean</Text>
              <Text style={styles.emptyText}>
                {scanIssue
                  ? "Duplicate detection could not check the full image content."
                  : "We didn't find any obvious duplicate or burst photos in your library."}
              </Text>
            </View>
          ) : null
        }
        contentContainerStyle={{
          paddingBottom: selectedToDelete.size > 0 ? 120 + insets.bottom : 24 + insets.bottom,
        }}
        showsVerticalScrollIndicator={false}
        initialNumToRender={6}
        maxToRenderPerBatch={6}
        windowSize={7}
        removeClippedSubviews
      />

      {selectedToDelete.size > 0 && (
        <View
          style={[
            styles.actionBar,
            { paddingBottom: Math.max(insets.bottom, 16) },
          ]}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.actionBarTitle}>
              {selectedToDelete.size} selected
            </Text>
            <Text style={styles.actionBarSubtitle}>
              Free up {formatFileSize(selectedSize)}
            </Text>
          </View>
          <Pressable
            style={styles.actionBarBtn}
            onPress={handleDeleteAllSelected}
            testID="delete-all-selected"
          >
            <Ionicons name="trash" size={16} color={Colors.white} />
            <Text style={styles.actionBarBtnText}>Delete</Text>
          </Pressable>
        </View>
      )}

      {deleting && (
        <View style={styles.overlay}>
          <View style={styles.overlayBox}>
            <ActivityIndicator color={Colors.primary} size="large" />
            <Text style={styles.overlayText}>Deleting duplicates...</Text>
          </View>
        </View>
      )}

      {viewer && viewerGroup && viewerGroup.assets.length > 0 && (
        <MediaViewer
          key={`${viewerGroup.id}:${viewerGroup.assets.map((asset) => asset.id).join(",")}`}
          assets={viewerGroup.assets}
          initialIndex={Math.min(viewer.index, viewerGroup.assets.length - 1)}
          keepId={viewerGroup.recommendedKeepId}
          onSetKeep={(asset) => handleSetKeep(viewerGroup.id, asset.id)}
          onDelete={handleDeleteFromViewer}
          onClose={() => setViewer(null)}
        />
      )}
    </View>
  );
}

function Header({ onBack, insetTop }: { onBack: () => void; insetTop: number }) {
  return (
    <View style={[styles.header, { paddingTop: insetTop + 8 }]}>
      <Pressable onPress={onBack} style={styles.headerBtn} testID="back-btn">
        <Ionicons name="chevron-back" size={24} color={Colors.text} />
      </Pressable>
      <Text style={styles.headerTitle}>Duplicates</Text>
      <View style={styles.headerBtn} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingBottom: 12,
  },
  headerBtn: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    flex: 1,
    textAlign: "center",
    fontFamily: "Inter_700Bold",
    fontSize: 18,
    color: Colors.text,
  },
  summary: {
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 16,
    backgroundColor: Colors.surface,
    borderRadius: 16,
  },
  summaryTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 20,
    color: Colors.text,
  },
  summarySubtitle: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 4,
  },
  scanIssue: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    lineHeight: 17,
    color: Colors.danger,
    marginTop: 8,
  },
  summaryText: {
    fontFamily: "Inter_500Medium",
    fontSize: 14,
    color: Colors.textSecondary,
  },
  scanRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  rescanBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "flex-start",
    marginTop: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "rgba(0, 201, 167, 0.15)",
  },
  rescanText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    color: Colors.primary,
  },
  center: {
    paddingHorizontal: 32,
    paddingVertical: 48,
    alignItems: "center",
    gap: 8,
  },
  emptyTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 18,
    color: Colors.text,
    marginTop: 8,
  },
  emptyText: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: "center",
  },
  actionBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 14,
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    gap: 12,
  },
  actionBarTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 15,
    color: Colors.text,
  },
  actionBarSubtitle: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  actionBarBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: Colors.danger,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 12,
  },
  actionBarBtnText: {
    fontFamily: "Inter_700Bold",
    fontSize: 14,
    color: Colors.white,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: Colors.overlay,
    alignItems: "center",
    justifyContent: "center",
  },
  overlayBox: {
    backgroundColor: Colors.surface,
    paddingVertical: 24,
    paddingHorizontal: 32,
    borderRadius: 16,
    alignItems: "center",
    gap: 12,
  },
  overlayText: {
    fontFamily: "Inter_500Medium",
    fontSize: 14,
    color: Colors.text,
  },
});
