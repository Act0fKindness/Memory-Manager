import * as MediaLibrary from "expo-media-library";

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
  if (bytes === 0) return "0 B";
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

export async function fetchMediaAssets(
  filter: MediaFilter,
  after?: string,
  pageSize: number = 50,
): Promise<{ assets: MediaAssetInfo[]; endCursor: string; hasNextPage: boolean; totalCount: number }> {
  const result = await MediaLibrary.getAssetsAsync({
    first: pageSize,
    after,
    mediaType: getMediaTypeFilter(filter),
    sortBy: [MediaLibrary.SortBy.modificationTime],
  });

  const assetsWithInfo: MediaAssetInfo[] = await Promise.all(
    result.assets.map(async (asset) => {
      let fileSize = 0;
      try {
        const info = await MediaLibrary.getAssetInfoAsync(asset);
        fileSize = (info as any).fileSize || 0;
      } catch {
        fileSize = 0;
      }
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

  return {
    assets: assetsWithInfo,
    endCursor: result.endCursor,
    hasNextPage: result.hasNextPage,
    totalCount: result.totalCount,
  };
}

export async function deleteAssets(assetIds: string[]): Promise<boolean> {
  try {
    const result = await MediaLibrary.deleteAssetsAsync(assetIds);
    return result;
  } catch {
    return false;
  }
}
