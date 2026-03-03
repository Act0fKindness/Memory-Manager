import React, { useRef, useCallback } from "react";
import {
  View,
  StyleSheet,
  Pressable,
  Text,
  useWindowDimensions,
  StatusBar,
  Platform,
} from "react-native";
import { Image } from "expo-image";
import { useVideoPlayer, VideoView } from "expo-video";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as MediaLibrary from "expo-media-library";
import Colors from "@/constants/colors";
import { MediaAssetInfo, formatFileSize, formatDuration } from "@/lib/media";

interface MediaViewerProps {
  asset: MediaAssetInfo;
  onClose: () => void;
}

export default function MediaViewer({ asset, onClose }: MediaViewerProps) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const isVideo = asset.mediaType === "video";
  const [videoUri, setVideoUri] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (isVideo) {
      (async () => {
        try {
          const info = await MediaLibrary.getAssetInfoAsync(asset.id, {
            shouldDownloadFromNetwork: false,
          });
          const localUri = (info as any).localUri || info.uri;
          setVideoUri(localUri);
        } catch {
          setVideoUri(asset.uri);
        }
      })();
    }
  }, [asset.id, isVideo]);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      <View style={styles.mediaContainer}>
        {isVideo ? (
          videoUri ? (
            <VideoPlayerView uri={videoUri} width={width} height={height} />
          ) : (
            <View style={styles.loadingVideo}>
              <Ionicons name="hourglass-outline" size={32} color={Colors.textSecondary} />
            </View>
          )
        ) : (
          <Image
            source={{ uri: asset.uri }}
            style={styles.fullImage}
            contentFit="contain"
          />
        )}
      </View>

      <Pressable
        style={[styles.closeButton, { top: insets.top + 8 }]}
        onPress={onClose}
        testID="close-viewer"
      >
        <Ionicons name="close" size={24} color={Colors.white} />
      </Pressable>

      <View style={[styles.infoBar, { paddingBottom: Math.max(insets.bottom, 16) }]}>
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
    </View>
  );
}

function VideoPlayerView({ uri, width, height }: { uri: string; width: number; height: number }) {
  const player = useVideoPlayer({ uri }, (p) => {
    p.play();
  });

  return (
    <VideoView
      player={player}
      style={{ width, height }}
      contentFit="contain"
      allowsFullscreen={false}
      allowsPictureInPicture={false}
      nativeControls={true}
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
  loadingVideo: {
    justifyContent: "center",
    alignItems: "center",
  },
  closeButton: {
    position: "absolute",
    left: 16,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(0,0,0,0.6)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
  },
  infoBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "rgba(0,0,0,0.7)",
    paddingHorizontal: 16,
    paddingTop: 12,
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
});
