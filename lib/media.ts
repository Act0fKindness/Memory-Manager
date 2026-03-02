import * as MediaLibrary from "expo-media-library";
import * as FileSystem from "expo-file-system";
import { Platform } from "react-native";

export type MediaFilter = "all" | "photo" | "video";
export type SortOption = "newest" | "oldest" | "largest" | "smallest";

export interface MediaAssetInfo {
  id: string;
  uri: string;
  filename: string;
  mediaType: MediaLibrary.MediaTypeValue;
  width: number;
  height: number;
  duration: number;
  creationTime: number;
  modificationTime: number;
  fileSize: number;
}

export function formatFileSize(bytes: number): string {
  if (bytes <= 0) return "";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  const size = bytes / Math.pow(1024, i);
  return `${size.toFixed(i > 1 ? 1 : 0)} ${units[i]}`;
}

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function getMediaTypeFilter(filter: MediaFilter): MediaLibrary.MediaTypeValue | MediaLibrary.MediaTypeValue[] {
  switch (filter) {
    case "photo":
      return MediaLibrary.MediaType.photo;
    case "video":
      return MediaLibrary.MediaType.video;
    default:
      return [MediaLibrary.MediaType.photo, MediaLibrary.MediaType.video];
  }
}

async function getFileSizeForAsset(asset: MediaLibrary.Asset): Promise<number> {
  try {
    const info = await MediaLibrary.getAssetInfoAsync(asset, { shouldDownloadFromNetwork: false });
    const assetInfo = info as any;

    if (typeof assetInfo.fileSize === "number" && assetInfo.fileSize > 0) {
      return assetInfo.fileSize;
    }

    const localUri = assetInfo.localUri;
    if (localUri && typeof localUri === "string") {
      try {
        const fileInfo = await FileSystem.getInfoAsync(localUri, { size: true });
        if (fileInfo.exists && typeof (fileInfo as any).size === "number" && (fileInfo as any).size > 0) {
          return (fileInfo as any).size;
        }
      } catch {}
    }

    if (Platform.OS === "ios") {
      const uri = assetInfo.localUri || assetInfo.uri;
      if (uri && typeof uri === "string" && uri.startsWith("file://")) {
        try {
          const fileInfo = await FileSystem.getInfoAsync(uri, { size: true });
          if (fileInfo.exists && typeof (fileInfo as any).size === "number") {
            return (fileInfo as any).size;
          }
        } catch {}
      }
    }
  } catch {}

  return estimateFileSize(asset);
}

function estimateFileSize(asset: MediaLibrary.Asset): number {
  if (asset.mediaType === "video") {
    const durationSec = asset.duration || 1;
    const pixels = (asset.width || 1920) * (asset.height || 1080);
    let bitrateMbps = 8;
    if (pixels >= 3840 * 2160) bitrateMbps = 40;
    else if (pixels >= 1920 * 1080) bitrateMbps = 12;
    else if (pixels >= 1280 * 720) bitrateMbps = 8;
    else bitrateMbps = 4;
    return Math.round(durationSec * bitrateMbps * 1000000 / 8);
  } else {
    const pixels = (asset.width || 4000) * (asset.height || 3000);
    const bytesPerPixel = 0.5;
    return Math.round(pixels * bytesPerPixel);
  }
}

export async function fetchMediaPage(
  filter: MediaFilter,
  after?: string,
  pageSize: number = 100,
): Promise<{ assets: MediaLibrary.Asset[]; endCursor: string; hasNextPage: boolean; totalCount: number }> {
  const result = await MediaLibrary.getAssetsAsync({
    first: pageSize,
    after,
    mediaType: getMediaTypeFilter(filter),
    sortBy: [MediaLibrary.SortBy.modificationTime],
  });

  return {
    assets: result.assets,
    endCursor: result.endCursor,
    hasNextPage: result.hasNextPage,
    totalCount: result.totalCount,
  };
}

export async function enrichAssetsWithSize(
  assets: MediaLibrary.Asset[],
  batchSize: number = 5,
): Promise<MediaAssetInfo[]> {
  const results: MediaAssetInfo[] = [];

  for (let i = 0; i < assets.length; i += batchSize) {
    const batch = assets.slice(i, i + batchSize);
    const enriched = await Promise.all(
      batch.map(async (asset) => {
        const fileSize = await getFileSizeForAsset(asset);
        return {
          id: asset.id,
          uri: asset.uri,
          filename: asset.filename,
          mediaType: asset.mediaType,
          width: asset.width,
          height: asset.height,
          duration: asset.duration,
          creationTime: asset.creationTime,
          modificationTime: asset.modificationTime,
          fileSize,
        };
      })
    );
    results.push(...enriched);
  }

  return results;
}

export function sortAssets(assets: MediaAssetInfo[], sortBy: SortOption): MediaAssetInfo[] {
  const sorted = [...assets];
  switch (sortBy) {
    case "newest":
      return sorted.sort((a, b) => b.modificationTime - a.modificationTime);
    case "oldest":
      return sorted.sort((a, b) => a.modificationTime - b.modificationTime);
    case "largest":
      return sorted.sort((a, b) => b.fileSize - a.fileSize);
    case "smallest":
      return sorted.sort((a, b) => a.fileSize - b.fileSize);
    default:
      return sorted;
  }
}

export async function deleteAssets(assetIds: string[]): Promise<boolean> {
  try {
    const result = await MediaLibrary.deleteAssetsAsync(assetIds);
    return result;
  } catch {
    return false;
  }
}
