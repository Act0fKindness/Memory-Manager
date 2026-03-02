import * as MediaLibrary from "expo-media-library";
import * as FileSystem from "expo-file-system";

export type MediaFilter = "all" | "photo" | "video";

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
  if (bytes === 0) return "-- B";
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

async function getFileSize(asset: MediaLibrary.Asset): Promise<number> {
  try {
    const info = await MediaLibrary.getAssetInfoAsync(asset, { shouldDownloadFromNetwork: false });
    const assetInfo = info as any;

    if (assetInfo.fileSize && assetInfo.fileSize > 0) {
      return assetInfo.fileSize;
    }

    const localUri = assetInfo.localUri || assetInfo.uri || asset.uri;
    if (localUri) {
      const fileInfo = await FileSystem.getInfoAsync(localUri, { size: true });
      if (fileInfo.exists && (fileInfo as any).size) {
        return (fileInfo as any).size;
      }
    }
  } catch {}
  return 0;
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
  batchSize: number = 10,
): Promise<MediaAssetInfo[]> {
  const results: MediaAssetInfo[] = [];

  for (let i = 0; i < assets.length; i += batchSize) {
    const batch = assets.slice(i, i + batchSize);
    const enriched = await Promise.all(
      batch.map(async (asset) => {
        const fileSize = await getFileSize(asset);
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

export async function deleteAssets(assetIds: string[]): Promise<boolean> {
  try {
    const result = await MediaLibrary.deleteAssetsAsync(assetIds);
    return result;
  } catch {
    return false;
  }
}
