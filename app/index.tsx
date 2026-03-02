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
  fetchMediaPage,
  enrichAssetsOneByOne,
  estimateFileSize,
  deleteAssets,
  formatFileSize,
  sortAssets,
} from "@/lib/media";
import MediaThumbnail from "@/components/MediaThumbnail";
import FilterBar from "@/components/FilterBar";
import SortBar from "@/components/SortBar";
import SelectionBar from "@/components/SelectionBar";
import StorageSummary from "@/components/StorageSummary";
import PermissionScreen from "@/components/PermissionScreen";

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
  const [calculatingSizes, setCalculatingSizes] = useState(false);
  const [sizeProgress, setSizeProgress] = useState(0);
  const [sizesTotal, setSizesTotal] = useState(0);

  const loadedRef = useRef(false);
  const loadingRef = useRef(false);
  const rawAssetsRef = useRef<MediaLibrary.Asset[]>([]);
  const enrichAbortRef = useRef<{ aborted: boolean }>({ aborted: false });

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
      enrichAbortRef.current.aborted = true;
      enrichAbortRef.current = { aborted: false };
      rawAssetsRef.current = [];

      try {
        let cursor: string | undefined = undefined;
        let hasMore = true;
        let isFirst = true;
        const allRawAssets: MediaLibrary.Asset[] = [];

        while (hasMore) {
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

          allRawAssets.push(...page.assets);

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

          cursor = page.endCursor;
          hasMore = page.hasNextPage;
        }

        rawAssetsRef.current = allRawAssets;
        loadingRef.current = false;
        setLoading(false);

        setCalculatingSizes(true);
        setSizeProgress(0);
        setSizesTotal(allRawAssets.length);

        const abort = enrichAbortRef.current;
        await enrichAssetsOneByOne(
          allRawAssets,
          (id, fileSize, index) => {
            if (abort.aborted) return;
            setAssets((prev) =>
              prev.map((a) => (a.id === id && fileSize > 0 ? { ...a, fileSize } : a))
            );
            if ((index + 1) % 10 === 0 || index === allRawAssets.length - 1) {
              setSizeProgress(index + 1);
            }
          },
          abort,
        );

        if (!abort.aborted) {
          setCalculatingSizes(false);
        }
      } catch (err) {
        console.error("Failed to load assets:", err);
        loadingRef.current = false;
        setLoading(false);
        setCalculatingSizes(false);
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
      }
    },
    [selectMode]
  );

  const handleLongPress = useCallback((asset: MediaAssetInfo) => {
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
      setFilter(newFilter);
      if (selectMode) {
        setSelectMode(false);
        setSelectedIds(new Set());
      }
    },
    [selectMode]
  );

  const handleSortChange = useCallback((newSort: SortOption) => {
    setSortBy(newSort);
  }, []);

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
      <StorageSummary
        totalItems={assets.length}
        totalSize={totalSize}
        photoCount={photoCount}
        videoCount={videoCount}
      />
      <FilterBar
        activeFilter={filter}
        onFilterChange={handleFilterChange}
        counts={{
          all: assets.length,
          photo: photoCount,
          video: videoCount,
        }}
      />
      <SortBar activeSort={sortBy} onSortChange={handleSortChange} />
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
                : 20 + Math.max(insets.bottom, 16),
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

      {selectMode && (
        <SelectionBar
          selectedCount={selectedIds.size}
          totalSize={selectedSize}
          onDelete={handleDelete}
          onSelectAll={handleSelectAll}
          onCancel={handleCancelSelection}
          allSelected={allSelected}
        />
      )}

      {calculatingSizes && (
        <View style={styles.calculatingBanner}>
          <ActivityIndicator size="small" color={Colors.primary} />
          <View style={styles.calculatingInfo}>
            <Text style={styles.calculatingText}>
              Calculating exact sizes... {sizeProgress}{sizesTotal > 0 ? ` / ${sizesTotal}` : ""}
            </Text>
            {sizesTotal > 0 && (
              <View style={styles.calcProgressBarBg}>
                <View
                  style={[
                    styles.calcProgressBarFill,
                    { width: `${Math.min((sizeProgress / sizesTotal) * 100, 100)}%` as any },
                  ]}
                />
              </View>
            )}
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
  calculatingBanner: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(11, 20, 38, 0.95)",
    paddingVertical: 12,
    paddingHorizontal: 20,
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.surfaceHighlight,
  },
  calculatingInfo: {
    flex: 1,
    gap: 5,
  },
  calculatingText: {
    fontFamily: "Inter_500Medium",
    fontSize: 13,
    color: Colors.textSecondary,
  },
  calcProgressBarBg: {
    height: 3,
    borderRadius: 2,
    backgroundColor: Colors.surfaceHighlight,
    overflow: "hidden" as const,
  },
  calcProgressBarFill: {
    height: 3,
    borderRadius: 2,
    backgroundColor: Colors.primary,
  },
});
