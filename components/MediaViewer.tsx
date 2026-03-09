import React from "react";
import {
  View,
  StyleSheet,
  Pressable,
  Text,
  Alert,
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
  asset: MediaAssetInfo;
  onClose: () => void;
  onDelete: (asset: MediaAssetInfo) => void;
}

export default function MediaViewer({ asset, onClose, onDelete }: MediaViewerProps) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const isVideo = asset.mediaType === "video";
  const [videoUri, setVideoUri] = React.useState<string | null>(null);
  const [videoLoading, setVideoLoading] = React.useState(true);

  React.useEffect(() => {
    if (isVideo) {
      (async () => {
        try {
          const info = await MediaLibrary.getAssetInfoAsync(asset.id, {
            shouldDownloadFromNetwork: false,
          });
          const assetInfo = info as any;
          const uri = assetInfo.localUri || assetInfo.uri || asset.uri;
          setVideoUri(uri);
        } catch {
          setVideoUri(asset.uri);
        }
      })();
    }
  }, [asset.id, isVideo]);

  const handleDelete = () => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    Alert.alert(
      "Delete File",
      `Are you sure you want to delete "${asset.filename}"? This action cannot be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => onDelete(asset),
        },
      ]
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      <View style={styles.mediaContainer}>
        {isVideo ? (
          videoUri ? (
            <View style={styles.videoWrapper}>
              {videoLoading && (
                <View style={styles.videoLoadingOverlay}>
                  <ActivityIndicator size="large" color={Colors.primary} />
                </View>
              )}
              <Video
                source={{ uri: videoUri }}
                style={{ width, height: height * 0.7 }}
                resizeMode={ResizeMode.CONTAIN}
                useNativeControls
                shouldPlay
                onLoad={() => setVideoLoading(false)}
                onError={() => setVideoLoading(false)}
              />
            </View>
          ) : (
            <ActivityIndicator size="large" color={Colors.primary} />
          )
        ) : (
          <Image
            source={{ uri: asset.uri }}
            style={styles.fullImage}
            contentFit="contain"
          />
        )}
      </View>

      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={styles.infoSection}>
          <Text style={styles.filename} numberOfLines={1}>{asset.filename}</Text>
          <View style={styles.infoRow}>
            {isVideo && (
              <View style={styles.infoBadge}>
                <Ionicons name="time-outline" size={12} color={Colors.textSecondary} />
                <Text style={styles.infoText}>{formatDuration(asset.duration)}</Text>
              </View>
            )}
            <View style={styles.infoBadge}>
              <Ionicons name="resize-outline" size={12} color={Colors.textSecondary} />
              <Text style={styles.infoText}>{asset.width} × {asset.height}</Text>
            </View>
            {asset.fileSize > 0 && (
              <View style={styles.infoBadge}>
                <Ionicons name="document-outline" size={12} color={Colors.textSecondary} />
                <Text style={styles.infoText}>{formatFileSize(asset.fileSize)}</Text>
              </View>
            )}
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
  videoWrapper: {
    justifyContent: "center",
    alignItems: "center",
  },
  videoLoadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 1,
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
