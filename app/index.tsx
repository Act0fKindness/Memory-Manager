import React, { useState, useCallback, useRef, useMemo } from "react";
import {
  View,
  StyleSheet,
  FlatList,
  Text,
  Pressable,
  Alert,
  ActivityIndicator,
  RefreshControl,
  InteractionManager,
  useWindowDimensions,
  Platform,
} from "react-native";
import * as MediaLibrary from "expo-media-library";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";
import {
  MediaFilter,
  MediaAssetInfo,
  SortOption,
  CompressionPreset,
  fetchMediaPage,
  estimateFileSize,
  deleteAssets,
  compressPhoto,
  formatFileSize,
  sortAssets,
} from "@/lib/media";
import MediaThumbnail from "@/components/MediaThumbnail";
import SelectionBar from "@/components/SelectionBar";
import GalleryControlsDrawer, {
  COLLAPSED_DRAWER_HEIGHT,
  EXPANDED_DRAWER_HEIGHT,
} from "@/components/GalleryControlsDrawer";
import MediaViewer from "@/components/MediaViewer";
import PermissionScreen from "@/components/PermissionScreen";
import CompressSheet from "@/components/CompressSheet";
import FeedbackModal from "@/components/FeedbackModal";
import { trackEvent } from "@/lib/analytics";

const NUM_COLUMNS = 3;

function WebFallback() {
  const insets = useSafeAreaInsets();
  const topInset = insets.top + 67;

  return (
    <View style={[webFallbackStyles.container, { paddingTop: topInset }]}>
      <View style={webFallbackStyles.content}>
        <View style={webFallbackStyles.iconContainer}>
          <Ionicons name="phone-portrait-outline" size={48} color={Colors.primary} />
        </View>
        <Text style={webFallbackStyles.title}>Open on Your Device</Text>
        <Text style={webFallbackStyles.description}>
          This app requires access to your device's photo library. Please open it on your iPhone or Android device using the Expo Go app.
        </Text>
      </View>
    </View>
  );
}

const webFallbackStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  content: {
    alignItems: "center",
  },
  iconContainer: {
    width: 96,
    height: 96,
    borderRadius: 24,
    backgroundColor: "rgba(0, 201, 167, 0.12)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
  },
  title: {
    fontFamily: "Inter_700Bold",
    fontSize: 24,
    color: Colors.text,
    textAlign: "center",
    marginBottom: 12,
  },
  description: {
    fontFamily: "Inter_400Regular",
    fontSize: 15,
    color: Colors.textSecondary,
    textAlign: "center",
    lineHeight: 22,
  },
});

export default function GalleryScreen() {
  if (Platform.OS === "web") {
    return <WebFallback />;
  }

  return <NativeGalleryScreen />;
}

function NativeGalleryScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const topInset = insets.top;

  const [permission, requestPermission] = MediaLibrary.usePermissions();
  const [assets, setAssets] = useState<MediaAssetInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [filter, setFilter] = useState<MediaFilter>("all");
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);
  const [initialLoaded, setInitialLoaded] = useState(false);
  const [viewingIndex, setViewingIndex] = useState<number | null>(null);
  const [showBulkCompressSheet, setShowBulkCompressSheet] = useState(false);
  const [compressingProgress, setCompressingProgress] = useState<{ current: number; total: number; bytesSaved: number } | null>(null);
  const [controlsExpanded, setControlsExpanded] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);

  const selectedPhotoCount = useMemo(
    () => assets.filter((a) => selectedIds.has(a.id) && a.mediaType === "photo").length,
    [assets, selectedIds]
  );
  const selectedPhotoSize = useMemo(
    () =>
      assets
        .filter((a) => selectedIds.has(a.id) && a.mediaType === "photo")
        .reduce((sum, a) => sum + a.fileSize, 0),
    [assets, selectedIds]
  );

  const loadedRef = useRef(false);
  const loadingRef = useRef(false);

  const itemSize = (width - 2 * (NUM_COLUMNS - 1)) / NUM_COLUMNS;

  const photoCount = useMemo(
    () => assets.filter((a) => a.mediaType === "photo").length,
    [assets]
  );
  const videoCount = useMemo(
    () => assets.filter((a) => a.mediaType === "video").length,
    [assets]
  );
  const totalSize = useMemo(
    () => assets.reduce((sum, a) => sum + a.fileSize, 0),
    [assets]
  );
  const selectedSize = useMemo(
    () =>
      assets
        .filter((a) => selectedIds.has(a.id))
        .reduce((sum, a) => sum + a.fileSize, 0),
    [assets, selectedIds]
  );

  const filteredAssets = useMemo(() => {
    let result = assets;
    if (filter !== "all") {
      result = result.filter((a) =>
        filter === "photo" ? a.mediaType === "photo" : a.mediaType === "video"
      );
    }
    return sortAssets(result, sortBy);
  }, [assets, filter, sortBy]);

  const loadAllAssets = useCallback(
    async () => {
      if (loadingRef.current) return;
      loadingRef.current = true;
      setLoading(true);

      try {
        let cursor: string | undefined = undefined;
        let hasMore = true;
        const seenCursors = new Set<string>();
        let isFirst = true;
        let loadedPhotoCount = 0;
        let loadedVideoCount = 0;

        while (hasMore) {
          if (cursor && seenCursors.has(cursor)) {
            console.warn("Media library pagination repeated a cursor; stopping the scan.");
            break;
          }
          if (cursor) seenCursors.add(cursor);

          const page = await fetchMediaPage("all", cursor, 200);

          const assetsWithEstimates: MediaAssetInfo[] = page.assets.map((a) => ({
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
          }));
          loadedPhotoCount += assetsWithEstimates.filter((a) => a.mediaType === "photo").length;
          loadedVideoCount += assetsWithEstimates.filter((a) => a.mediaType === "video").length;

          if (isFirst) {
            setAssets(assetsWithEstimates);
            setTotalCount(page.totalCount);
            setInitialLoaded(true);
            isFirst = false;
          } else {
            setAssets((prev) => {
              const existingIds = new Set(prev.map((a) => a.id));
              const newItems = assetsWithEstimates.filter((a) => !existingIds.has(a.id));
              return [...prev, ...newItems];
            });
          }

          const nextCursor = page.endCursor || undefined;
          const cursorAdvanced = nextCursor !== undefined && nextCursor !== cursor;
          cursor = nextCursor;
          hasMore = page.hasNextPage && page.assets.length > 0 && cursorAdvanced;

          if (page.hasNextPage && !hasMore) {
            console.warn("Media library pagination did not advance; stopping the scan.");
          }

          if (hasMore) {
            await new Promise<void>((resolve) => {
              InteractionManager.runAfterInteractions(() => resolve());
            });
          }
        }
        trackEvent("media_library_loaded", {
          item_count: loadedPhotoCount + loadedVideoCount,
          photo_count: loadedPhotoCount,
          video_count: loadedVideoCount,
        });
      } catch (err) {
        console.error("Failed to load assets:", err);
      } finally {
        loadingRef.current = false;
        setLoading(false);
      }
    },
    []
  );

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    loadingRef.current = false;

    try {
      await loadAllAssets();
    } catch (err) {
      console.error("Failed to refresh:", err);
    } finally {
      setRefreshing(false);
    }
  }, [loadAllAssets]);

  const handlePermissionGranted = useCallback(async () => {
    const result = await requestPermission();
    trackEvent("media_permission_result", {
      granted: Boolean(result?.granted),
      can_ask_again: Boolean(result?.canAskAgain),
    });
    if (result?.granted && !loadedRef.current) {
      loadedRef.current = true;
      loadAllAssets();
    }
  }, [requestPermission, loadAllAssets]);

  React.useEffect(() => {
    if (permission?.granted && !loadedRef.current) {
      loadedRef.current = true;
      loadAllAssets();
    }
  }, [permission?.granted, loadAllAssets]);

  const handleThumbnailPress = useCallback(
    (asset: MediaAssetInfo) => {
      if (selectMode) {
        setSelectedIds((prev) => {
          const next = new Set(prev);
          if (next.has(asset.id)) {
            next.delete(asset.id);
          } else {
            next.add(asset.id);
          }
          if (next.size === 0) {
            setSelectMode(false);
          }
          return next;
        });
      } else {
        const idx = filteredAssets.findIndex((a) => a.id === asset.id);
        trackEvent("media_viewer_opened", { media_type: asset.mediaType });
        setViewingIndex(idx >= 0 ? idx : 0);
      }
    },
    [selectMode, filteredAssets]
  );

  const handleLongPress = useCallback((asset: MediaAssetInfo) => {
    trackEvent("selection_started", { source: "long_press", media_type: asset.mediaType });
    setSelectMode(true);
    setSelectedIds(new Set([asset.id]));
  }, []);

  const handleSelectAll = useCallback(() => {
    const allIds = filteredAssets.map((a) => a.id);
    const allSelected = allIds.every((id) => selectedIds.has(id));

    if (allSelected) {
      setSelectedIds(new Set());
      setSelectMode(false);
    } else {
      setSelectedIds(new Set(allIds));
    }
    trackEvent("selection_all_toggled", {
      selected: !allSelected,
      item_count: allIds.length,
    });
  }, [filteredAssets, selectedIds]);

  const handleCancelSelection = useCallback(() => {
    setSelectMode(false);
    setSelectedIds(new Set());
  }, []);

  const handleDelete = useCallback(() => {
    if (selectedIds.size === 0) return;

    const count = selectedIds.size;
    const sizeStr = formatFileSize(selectedSize);

    Alert.alert(
      "Delete Media",
      `Are you sure you want to delete ${count} item${count > 1 ? "s" : ""}? This will free up ${sizeStr} of storage.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            setDeleting(true);
            const ids = Array.from(selectedIds);
            const success = await deleteAssets(ids);

            if (success) {
              trackEvent("media_delete_completed", {
                item_count: ids.length,
                outcome: "success",
              });
              setAssets((prev) =>
                prev.filter((a) => !selectedIds.has(a.id))
              );
              setTotalCount((prev) => prev - ids.length);
              if (Platform.OS !== "web") {
                Haptics.notificationAsync(
                  Haptics.NotificationFeedbackType.Success
                );
              }
            } else {
              trackEvent("media_delete_completed", {
                item_count: ids.length,
                outcome: "failure",
              });
              Alert.alert(
                "Error",
                "Some items could not be deleted. They may have already been removed."
              );
            }

            setSelectedIds(new Set());
            setSelectMode(false);
            setDeleting(false);
          },
        },
      ]
    );
  }, [selectedIds, selectedSize]);

  const handleFilterChange = useCallback(
    (newFilter: MediaFilter) => {
      trackEvent("filter_changed", { filter: newFilter });
      setFilter(newFilter);
      if (selectMode) {
        setSelectMode(false);
        setSelectedIds(new Set());
      }
    },
    [selectMode]
  );

  const handleSortChange = useCallback((newSort: SortOption) => {
    trackEvent("sort_changed", { sort: newSort });
    setSortBy(newSort);
  }, []);

  const replaceAssetInList = useCallback(
    (oldId: string, newAsset: MediaAssetInfo) => {
      setAssets((prev) => {
        const idx = prev.findIndex((a) => a.id === oldId);
        if (idx === -1) return [newAsset, ...prev.filter((a) => a.id !== oldId)];
        const next = [...prev];
        next[idx] = newAsset;
        return next;
      });
    },
    []
  );

  const handleSinglePhotoCompress = useCallback(
    async (asset: MediaAssetInfo, preset: CompressionPreset) => {
      if (asset.mediaType !== "photo") return;
      setCompressingProgress({ current: 0, total: 1, bytesSaved: 0 });
      try {
        const result = await compressPhoto(asset, preset);
        const newAsset: MediaAssetInfo = {
          id: result.newAssetId,
          uri: result.newUri,
          filename: asset.filename,
          mediaType: "photo",
          width: asset.width,
          height: asset.height,
          duration: 0,
          creationTime: asset.creationTime,
          modificationTime: Date.now(),
          fileSize: result.newFileSize,
        };
        replaceAssetInList(asset.id, newAsset);
        setCompressingProgress(null);
        if (Platform.OS !== "web") {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }
        Alert.alert(
          "Photo compressed",
          `Saved ${formatFileSize(result.bytesSaved)} (${formatFileSize(result.originalFileSize)} → ${formatFileSize(result.newFileSize)})`
        );
        trackEvent("photo_compression_completed", {
          mode: "single",
          preset: preset.key,
          success_count: 1,
          bytes_saved: result.bytesSaved,
        });
      } catch (err) {
        setCompressingProgress(null);
        console.error("Compression failed:", err);
        trackEvent("photo_compression_completed", {
          mode: "single",
          preset: preset.key,
          success_count: 0,
          bytes_saved: 0,
        });
        Alert.alert("Compression failed", "Could not compress this photo. It may be in an unsupported format.");
      }
    },
    [replaceAssetInList]
  );

  const handleBulkCompressPress = useCallback(() => {
    if (selectedPhotoCount === 0) return;
    const hasNonPhotos = Array.from(selectedIds).some((id) => {
      const a = assets.find((x) => x.id === id);
      return a && a.mediaType !== "photo";
    });
    if (hasNonPhotos) {
      Alert.alert(
        "Videos can't be compressed",
        "Video compression isn't available in this version. Only the selected photos will be compressed.",
        [
          { text: "Cancel", style: "cancel" },
          { text: "Continue", onPress: () => setShowBulkCompressSheet(true) },
        ]
      );
    } else {
      setShowBulkCompressSheet(true);
    }
  }, [selectedPhotoCount, selectedIds, assets]);

  const handleBulkCompressConfirm = useCallback(
    async (preset: CompressionPreset) => {
      setShowBulkCompressSheet(false);
      const photosToCompress = assets.filter(
        (a) => selectedIds.has(a.id) && a.mediaType === "photo"
      );
      if (photosToCompress.length === 0) return;

      setSelectMode(false);
      setSelectedIds(new Set());

      let totalSaved = 0;
      let successCount = 0;
      let failCount = 0;
      setCompressingProgress({ current: 0, total: photosToCompress.length, bytesSaved: 0 });

      for (let i = 0; i < photosToCompress.length; i++) {
        const photo = photosToCompress[i];
        try {
          const result = await compressPhoto(photo, preset);
          const newAsset: MediaAssetInfo = {
            id: result.newAssetId,
            uri: result.newUri,
            filename: photo.filename,
            mediaType: "photo",
            width: photo.width,
            height: photo.height,
            duration: 0,
            creationTime: photo.creationTime,
            modificationTime: Date.now(),
            fileSize: result.newFileSize,
          };
          replaceAssetInList(photo.id, newAsset);
          totalSaved += result.bytesSaved;
          successCount++;
        } catch (err) {
          console.error("Compression failed for", photo.filename, err);
          failCount++;
        }
        setCompressingProgress({
          current: i + 1,
          total: photosToCompress.length,
          bytesSaved: totalSaved,
        });
      }

      setCompressingProgress(null);
      if (Platform.OS !== "web") {
        Haptics.notificationAsync(
          successCount === 0
            ? Haptics.NotificationFeedbackType.Error
            : Haptics.NotificationFeedbackType.Success
        );
      }
      if (successCount === 0) {
        Alert.alert(
          "Compression failed",
          `Could not compress any of the ${failCount} photo${failCount !== 1 ? "s" : ""}.`
        );
      } else {
        Alert.alert(
          "Compression complete",
          `Compressed ${successCount} photo${successCount !== 1 ? "s" : ""}${failCount > 0 ? ` (${failCount} failed)` : ""}. Saved ${formatFileSize(totalSaved)} of storage.`
        );
      }
      trackEvent("photo_compression_completed", {
        mode: "bulk",
        preset: preset.key,
        item_count: photosToCompress.length,
        success_count: successCount,
        failed_count: failCount,
        bytes_saved: totalSaved,
      });
    },
    [assets, selectedIds, replaceAssetInList]
  );

  if (!permission) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <PermissionScreen
        onRequestPermission={handlePermissionGranted}
        isDenied={permission.status === "denied"}
        canAskAgain={permission.canAskAgain}
      />
    );
  }

  const allSelected =
    filteredAssets.length > 0 &&
    filteredAssets.every((a) => selectedIds.has(a.id));

  const renderItem = ({ item }: { item: MediaAssetInfo }) => (
    <MediaThumbnail
      asset={item}
      isSelected={selectedIds.has(item.id)}
      selectMode={selectMode}
      onPress={handleThumbnailPress}
      onLongPress={handleLongPress}
      size={itemSize}
    />
  );

  const keyExtractor = (item: MediaAssetInfo) => item.id;

  const ListHeader = () => (
    <View>
      {selectMode && (
        <View style={styles.selectModeHeader}>
          <Ionicons name="checkmark-circle" size={16} color={Colors.primary} />
          <Text style={styles.selectModeText}>
            Tap items to select them for deletion
          </Text>
        </View>
      )}
    </View>
  );

  const ListEmpty = () => {
    if (loading || !initialLoaded) {
      return (
        <View style={styles.emptyContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.emptyText}>Loading your media...</Text>
        </View>
      );
    }
    return (
      <View style={styles.emptyContainer}>
        <Ionicons
          name={filter === "video" ? "videocam-off" : "image-outline"}
          size={48}
          color={Colors.textMuted}
        />
        <Text style={styles.emptyTitle}>
          {filter === "all"
            ? "No Media Found"
            : filter === "photo"
              ? "No Photos Found"
              : "No Videos Found"}
        </Text>
        <Text style={styles.emptyText}>
          Your {filter === "all" ? "media" : filter} library is empty
        </Text>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: topInset + 8 }]}>
        <View style={styles.headerLeft}>
          <Text style={styles.headerTitle}>Storage</Text>
        </View>
        {!selectMode ? (
          <Pressable
            onPress={() => {
              if (Platform.OS !== "web") Haptics.selectionAsync();
              setSelectMode(true);
            }}
            style={styles.headerButton}
            testID="enter-select-mode"
          >
            <Ionicons name="checkmark-circle-outline" size={22} color={Colors.primary} />
          </Pressable>
        ) : (
          <Text style={styles.selectedCountHeader}>
            {selectedIds.size} selected
          </Text>
        )}
      </View>

      <FlatList
        data={filteredAssets}
        renderItem={renderItem}
        keyExtractor={keyExtractor}
        numColumns={NUM_COLUMNS}
        ListHeaderComponent={ListHeader}
        ListEmptyComponent={ListEmpty}
        contentContainerStyle={[
          styles.listContent,
          {
            paddingBottom:
              selectMode
                ? 120 + Math.max(insets.bottom, 16)
                : (controlsExpanded ? EXPANDED_DRAWER_HEIGHT : COLLAPSED_DRAWER_HEIGHT) + Math.max(insets.bottom, 12),
          },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={Colors.primary}
            colors={[Colors.primary]}
          />
        }
        ListFooterComponent={
          loading && assets.length > 0 ? (
            <View style={styles.loadingMore}>
              <ActivityIndicator size="small" color={Colors.primary} />
              <View style={styles.loadingMoreInfo}>
                <Text style={styles.loadingMoreText}>
                  Loading media... {assets.length}{totalCount > 0 ? ` of ${totalCount}` : ""}
                </Text>
                {totalCount > 0 && (
                  <View style={styles.progressBarBg}>
                    <View
                      style={[
                        styles.progressBarFill,
                        { width: `${Math.min((assets.length / totalCount) * 100, 100)}%` as any },
                      ]}
                    />
                  </View>
                )}
              </View>
            </View>
          ) : null
        }
        showsVerticalScrollIndicator={false}
        removeClippedSubviews={Platform.OS !== "web"}
        maxToRenderPerBatch={30}
        windowSize={10}
      />

      {!selectMode && (
        <GalleryControlsDrawer
          expanded={controlsExpanded}
          bottomInset={insets.bottom}
          totalItems={assets.length}
          totalSize={totalSize}
          photoCount={photoCount}
          videoCount={videoCount}
          activeFilter={filter}
          activeSort={sortBy}
          onToggle={() => setControlsExpanded((current) => !current)}
            onOpenFeedback={() => {
              trackEvent("feedback_opened");
              setShowFeedbackModal(true);
            }}
          onFilterChange={handleFilterChange}
          onSortChange={handleSortChange}
        />
      )}

      {selectMode && (
        <SelectionBar
          selectedCount={selectedIds.size}
          totalSize={selectedSize}
          selectedPhotoCount={selectedPhotoCount}
          onDelete={handleDelete}
          onCompress={handleBulkCompressPress}
          onSelectAll={handleSelectAll}
          onCancel={handleCancelSelection}
          allSelected={allSelected}
        />
      )}

      {loading && (
        <View style={styles.loadingOverlay}>
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={styles.loadingBoxTitle}>Loading Your Media</Text>
            <Text style={styles.loadingBoxText}>
              Please wait whilst we load your files{assets.length > 0 ? ` (${assets.length}${totalCount > 0 ? ` / ${totalCount}` : ""})` : ""}
            </Text>
          </View>
        </View>
      )}

      {deleting && (
        <View style={styles.deletingOverlay}>
          <View style={styles.deletingBox}>
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={styles.deletingText}>Deleting...</Text>
          </View>
        </View>
      )}

      <CompressSheet
        visible={showBulkCompressSheet}
        totalOriginalSize={selectedPhotoSize}
        itemCount={selectedPhotoCount}
        onClose={() => setShowBulkCompressSheet(false)}
        onConfirm={handleBulkCompressConfirm}
      />

      {compressingProgress && (
        <View style={styles.deletingOverlay}>
          <View style={styles.deletingBox}>
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={styles.deletingText}>
              {compressingProgress.total > 1
                ? `Compressing ${compressingProgress.current} of ${compressingProgress.total}...`
                : "Compressing photo..."}
            </Text>
            {compressingProgress.bytesSaved > 0 && (
              <Text style={styles.loadingBoxText}>
                Saved so far: {formatFileSize(compressingProgress.bytesSaved)}
              </Text>
            )}
          </View>
        </View>
      )}

      {viewingIndex !== null && (
        <MediaViewer
          assets={filteredAssets}
          initialIndex={viewingIndex}
          onClose={() => setViewingIndex(null)}
          onCompress={async (asset, preset) => {
            setViewingIndex(null);
            await handleSinglePhotoCompress(asset, preset);
          }}
          onDelete={async (asset) => {
            try {
              const success = await deleteAssets([asset.id]);
              if (success) {
                setAssets((prev) => prev.filter((a) => a.id !== asset.id));
                setTotalCount((prev) => prev - 1);
                setViewingIndex(null);
                if (Platform.OS !== "web") {
                  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                }
              } else {
                Alert.alert("Error", "Could not delete this file. It may have already been removed.");
              }
            } catch {
              Alert.alert("Error", "Something went wrong while deleting.");
            }
          }}
        />
      )}

      <FeedbackModal
        visible={showFeedbackModal}
        onClose={() => setShowFeedbackModal(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: "center",
    justifyContent: "center",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 8,
    backgroundColor: Colors.background,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  headerTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 28,
    color: Colors.text,
  },
  headerButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  selectedCountHeader: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
    color: Colors.primary,
  },
  listContent: {
    flexGrow: 1,
  },
  selectModeHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
    gap: 6,
    marginHorizontal: 16,
    marginBottom: 4,
    backgroundColor: "rgba(0, 201, 167, 0.1)",
    borderRadius: 8,
  },
  selectModeText: {
    fontFamily: "Inter_500Medium",
    fontSize: 13,
    color: Colors.primary,
  },
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 60,
    gap: 8,
  },
  emptyTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 18,
    color: Colors.text,
    marginTop: 8,
  },
  emptyText: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: Colors.textSecondary,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(11, 20, 38, 0.85)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 50,
  },
  loadingBox: {
    backgroundColor: Colors.surface,
    borderRadius: 20,
    padding: 32,
    alignItems: "center",
    gap: 12,
    marginHorizontal: 40,
  },
  loadingBoxTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 18,
    color: Colors.text,
  },
  loadingBoxText: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: "center",
  },
  deletingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: Colors.overlay,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 100,
  },
  deletingBox: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 32,
    alignItems: "center",
    gap: 16,
  },
  deletingText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 16,
    color: Colors.text,
  },
  loadingMore: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    paddingHorizontal: 24,
    gap: 12,
  },
  loadingMoreInfo: {
    flex: 1,
    gap: 6,
  },
  loadingMoreText: {
    fontFamily: "Inter_500Medium",
    fontSize: 13,
    color: Colors.textSecondary,
  },
  progressBarBg: {
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.surfaceHighlight,
    overflow: "hidden" as const,
  },
  progressBarFill: {
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.primary,
  },
});
