import React, { useRef, useCallback } from "react";
import {
  View,
  StyleSheet,
  Pressable,
  Text,
  Alert,
  FlatList,
  useWindowDimensions,
  StatusBar,
  Platform,
  ActivityIndicator,
} from "react-native";
import { Image } from "expo-image";
import { Video, ResizeMode } from "expo-av";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as MediaLibrary from "expo-media-library";
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";
import { MediaAssetInfo, formatFileSize, formatDuration } from "@/lib/media";

interface MediaViewerProps {
  assets: MediaAssetInfo[];
  initialIndex: number;
  onClose: () => void;
  onDelete: (asset: MediaAssetInfo) => void;
}

export default function MediaViewer({ assets, initialIndex, onClose, onDelete }: MediaViewerProps) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [currentIndex, setCurrentIndex] = React.useState(initialIndex);
  const flatListRef = useRef<FlatList>(null);

  const currentAsset = assets[currentIndex] || assets[0];
  const isVideo = currentAsset?.mediaType === "video";

  const handleDelete = () => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    Alert.alert(
      "Delete File",
      `Are you sure you want to delete "${currentAsset.filename}"? This action cannot be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => onDelete(currentAsset),
        },
      ]
    );
  };

  const onViewableItemsChanged = useCallback(({ viewableItems }: any) => {
    if (viewableItems.length > 0) {
      setCurrentIndex(viewableItems[0].index ?? 0);
    }
  }, []);

  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 50 }).current;

  const renderItem = useCallback(({ item, index }: { item: MediaAssetInfo; index: number }) => {
    const isActive = index === currentIndex;
    return (
      <View style={{ width, height }}>
        <View style={styles.mediaContainer}>
          {item.mediaType === "video" ? (
            isActive ? (
              <VideoPlayerWithResolvedUri assetId={item.id} fallbackUri={item.uri} width={width} height={height} />
            ) : (
              <View style={styles.videoPlaceholder}>
                <Image
                  source={{ uri: item.uri }}
                  style={{ width: width * 0.5, height: width * 0.5, borderRadius: 8 }}
                  contentFit="cover"
                />
                <View style={styles.playOverlay}>
                  <Ionicons name="play-circle" size={64} color="rgba(255,255,255,0.7)" />
                </View>
              </View>
            )
          ) : (
            <Image
              source={{ uri: item.uri }}
              style={styles.fullImage}
              contentFit="contain"
            />
          )}
        </View>
      </View>
    );
  }, [width, height, currentIndex]);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      <FlatList
        ref={flatListRef}
        data={assets}
        renderItem={renderItem}
        keyExtractor={(item) => item.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        initialScrollIndex={initialIndex}
        getItemLayout={(_, index) => ({
          length: width,
          offset: width * index,
          index,
        })}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewabilityConfig}
        removeClippedSubviews={true}
        maxToRenderPerBatch={1}
        windowSize={3}
        initialNumToRender={1}
      />

      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={styles.infoSection}>
          <Text style={styles.filename} numberOfLines={1}>{currentAsset.filename}</Text>
          <View style={styles.infoRow}>
            {isVideo && (
              <View style={styles.infoBadge}>
                <Ionicons name="time-outline" size={12} color={Colors.textSecondary} />
                <Text style={styles.infoText}>{formatDuration(currentAsset.duration)}</Text>
              </View>
            )}
            <View style={styles.infoBadge}>
              <Ionicons name="resize-outline" size={12} color={Colors.textSecondary} />
              <Text style={styles.infoText}>{currentAsset.width} × {currentAsset.height}</Text>
            </View>
            {currentAsset.fileSize > 0 && (
              <View style={styles.infoBadge}>
                <Ionicons name="document-outline" size={12} color={Colors.textSecondary} />
                <Text style={styles.infoText}>{formatFileSize(currentAsset.fileSize)}</Text>
              </View>
            )}
            <View style={styles.infoBadge}>
              <Text style={styles.infoText}>{currentIndex + 1} / {assets.length}</Text>
            </View>
          </View>
        </View>

        <View style={styles.actionRow}>
          <Pressable
            style={styles.actionButton}
            onPress={onClose}
            testID="close-viewer"
          >
            <View style={styles.actionCircle}>
              <Ionicons name="close" size={24} color={Colors.white} />
            </View>
            <Text style={styles.actionLabel}>Close</Text>
          </Pressable>

          <Pressable
            style={styles.actionButton}
            onPress={handleDelete}
            testID="delete-viewer"
          >
            <View style={[styles.actionCircle, styles.deleteCircle]}>
              <Ionicons name="trash" size={22} color={Colors.white} />
            </View>
            <Text style={[styles.actionLabel, styles.deleteLabel]}>Delete</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

type VideoState = "resolving" | "ready" | "failed";

function VideoPlayerWithResolvedUri({ assetId, fallbackUri, width, height }: { assetId: string; fallbackUri: string; width: number; height: number }) {
  const [state, setState] = React.useState<VideoState>("resolving");
  const [resolvedUri, setResolvedUri] = React.useState("");
  const videoRef = useRef<Video>(null);

  React.useEffect(() => {
    let mounted = true;
    setState("resolving");

    (async () => {
      try {
        const info = await MediaLibrary.getAssetInfoAsync(assetId);
        const localUri = (info as any).localUri;
        if (localUri && mounted) {
          setResolvedUri(localUri);
          setState("ready");
        } else if (mounted) {
          setResolvedUri(fallbackUri);
          setState("ready");
        }
      } catch {
        if (mounted) {
          setResolvedUri(fallbackUri);
          setState("ready");
        }
      }
    })();

    return () => {
      mounted = false;
      videoRef.current?.unloadAsync().catch(() => {});
    };
  }, [assetId, fallbackUri]);

  if (state === "resolving") {
    return (
      <View style={styles.videoPlaceholder}>
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={styles.loadingText}>Loading video...</Text>
      </View>
    );
  }

  if (state === "failed" || !resolvedUri) {
    return (
      <View style={styles.videoPlaceholder}>
        <Ionicons name="alert-circle-outline" size={48} color={Colors.accent} />
        <Text style={styles.errorText}>Could not load video</Text>
      </View>
    );
  }

  return (
    <Video
      ref={videoRef}
      source={{ uri: resolvedUri }}
      style={{ width, height: height * 0.65 }}
      resizeMode={ResizeMode.CONTAIN}
      useNativeControls
      shouldPlay
      isLooping={false}
    />
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#000",
    zIndex: 100,
  },
  mediaContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  fullImage: {
    width: "100%",
    height: "100%",
  },
  videoPlaceholder: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
  },
  playOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: Colors.textSecondary,
  },
  errorText: {
    fontFamily: "Inter_500Medium",
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: "center",
    paddingHorizontal: 20,
  },
  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "rgba(0,0,0,0.8)",
    paddingHorizontal: 20,
    paddingTop: 14,
  },
  infoSection: {
    marginBottom: 14,
  },
  filename: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
    color: Colors.white,
    marginBottom: 6,
  },
  infoRow: {
    flexDirection: "row",
    gap: 12,
    flexWrap: "wrap",
  },
  infoBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  infoText: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: Colors.textSecondary,
  },
  actionRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.1)",
  },
  actionButton: {
    alignItems: "center",
    gap: 6,
    paddingVertical: 4,
  },
  actionCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  deleteCircle: {
    backgroundColor: "rgba(255, 107, 107, 0.3)",
  },
  actionLabel: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
    color: Colors.textSecondary,
  },
  deleteLabel: {
    color: Colors.accent,
  },
});
