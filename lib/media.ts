import * as MediaLibrary from "expo-media-library";
import * as ImageManipulator from "expo-image-manipulator";
import * as FileSystem from "expo-file-system/legacy";
import { Platform } from "react-native";

export type CompressionQuality = "high" | "medium" | "low";

export interface CompressionPreset {
  key: CompressionQuality;
  label: string;
  description: string;
  quality: number;
  maxDimension: number;
  estimatedRatio: number;
}

export const COMPRESSION_PRESETS: CompressionPreset[] = [
  { key: "high",   label: "High quality",   description: "Smaller — visually identical",  quality: 0.8, maxDimension: 3000, estimatedRatio: 0.5 },
  { key: "medium", label: "Medium quality", description: "Much smaller — barely noticeable", quality: 0.6, maxDimension: 2000, estimatedRatio: 0.25 },
  { key: "low",    label: "Low quality",    description: "Smallest — visible compression", quality: 0.4, maxDimension: 1280, estimatedRatio: 0.12 },
];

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

export function estimateFileSize(asset: { mediaType: string; width: number; height: number; duration: number }): number {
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

async function getFileSizeForAsset(asset: MediaLibrary.Asset): Promise<number> {
  try {
    const info = await MediaLibrary.getAssetInfoAsync(asset, { shouldDownloadFromNetwork: false });
    const assetInfo = info as any;

    if (typeof assetInfo.fileSize === "number" && assetInfo.fileSize > 0) {
      return assetInfo.fileSize;
    }
  } catch {}

  return estimateFileSize(asset);
}

export async function enrichAssetsOneByOne(
  assets: MediaLibrary.Asset[],
  onProgress: (enrichedId: string, fileSize: number, index: number) => void,
  abortSignal?: { aborted: boolean },
): Promise<void> {
  for (let i = 0; i < assets.length; i++) {
    if (abortSignal?.aborted) return;
    try {
      const fileSize = await getFileSizeForAsset(assets[i]);
      onProgress(assets[i].id, fileSize, i);
    } catch {}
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

export interface DuplicateGroup {
  id: string;
  assets: MediaAssetInfo[];
  recommendedKeepId: string;
  potentialSavings: number;
  reason: "burst" | "exact-copy";
}

const BURST_WINDOW_MS = 5000;

function findGroupsInBucket(bucket: MediaAssetInfo[]): DuplicateGroup[] {
  if (bucket.length < 2) return [];

  const groups: DuplicateGroup[] = [];

  const exactBySize = new Map<number, MediaAssetInfo[]>();
  for (const a of bucket) {
    if (a.fileSize <= 0) continue;
    const arr = exactBySize.get(a.fileSize);
    if (arr) arr.push(a);
    else exactBySize.set(a.fileSize, [a]);
  }
  const usedExact = new Set<string>();
  for (const arr of exactBySize.values()) {
    if (arr.length < 2) continue;
    for (const a of arr) usedExact.add(a.id);
    const recommendedKeepId = arr[0].id;
    const totalSize = arr.reduce((s, a) => s + a.fileSize, 0);
    const keepSize = arr.find((a) => a.id === recommendedKeepId)?.fileSize ?? 0;
    groups.push({
      id: `exact-${arr[0].id}`,
      assets: arr,
      recommendedKeepId,
      potentialSavings: Math.max(0, totalSize - keepSize),
      reason: "exact-copy",
    });
  }

  const remaining =
    usedExact.size > 0 ? bucket.filter((a) => !usedExact.has(a.id)) : bucket.slice();
  remaining.sort((a, b) => a.creationTime - b.creationTime);

  let i = 0;
  while (i < remaining.length) {
    const cluster: MediaAssetInfo[] = [remaining[i]];
    let j = i + 1;
    while (
      j < remaining.length &&
      remaining[j].creationTime - cluster[cluster.length - 1].creationTime <= BURST_WINDOW_MS
    ) {
      cluster.push(remaining[j]);
      j++;
    }
    if (cluster.length >= 2) {
      const recommended = cluster.reduce((best, cur) =>
        cur.fileSize > best.fileSize ? cur : best
      );
      const totalSize = cluster.reduce((s, a) => s + a.fileSize, 0);
      groups.push({
        id: `burst-${cluster[0].id}`,
        assets: cluster,
        recommendedKeepId: recommended.id,
        potentialSavings: Math.max(0, totalSize - recommended.fileSize),
        reason: "burst",
      });
    }
    i = j;
  }

  return groups;
}

export function findDuplicateGroups(assets: MediaAssetInfo[]): DuplicateGroup[] {
  const photos = assets.filter((a) => a.mediaType === "photo" && a.width > 0 && a.height > 0);
  if (photos.length < 2) return [];

  const buckets = new Map<string, MediaAssetInfo[]>();
  for (const p of photos) {
    const key = `${p.width}x${p.height}`;
    const arr = buckets.get(key);
    if (arr) arr.push(p);
    else buckets.set(key, [p]);
  }

  const groups: DuplicateGroup[] = [];
  for (const bucket of buckets.values()) {
    const found = findGroupsInBucket(bucket);
    if (found.length) groups.push(...found);
  }

  groups.sort((a, b) => b.potentialSavings - a.potentialSavings);
  return groups;
}

/**
 * Streaming duplicate detection that processes the library in dimension buckets,
 * yielding to the JS thread periodically and emitting groups as they are found.
 * Avoids the long synchronous block (and resulting OS crash) on very large
 * libraries, and lets the UI show groups progressively.
 */
export async function findDuplicateGroupsStreaming(
  assets: MediaAssetInfo[],
  onProgress: (groups: DuplicateGroup[]) => void,
  shouldAbort?: () => boolean,
): Promise<DuplicateGroup[]> {
  const photos = assets.filter((a) => a.mediaType === "photo" && a.width > 0 && a.height > 0);
  if (photos.length < 2) {
    onProgress([]);
    return [];
  }

  const buckets = new Map<string, MediaAssetInfo[]>();
  for (const p of photos) {
    const key = `${p.width}x${p.height}`;
    const arr = buckets.get(key);
    if (arr) arr.push(p);
    else buckets.set(key, [p]);
  }

  const groups: DuplicateGroup[] = [];
  let processedBuckets = 0;
  let lastEmitCount = 0;

  for (const bucket of buckets.values()) {
    if (shouldAbort?.()) return groups;

    const found = findGroupsInBucket(bucket);
    if (found.length) groups.push(...found);

    processedBuckets++;
    if (processedBuckets % 20 === 0 && groups.length !== lastEmitCount) {
      lastEmitCount = groups.length;
      const sorted = [...groups].sort((a, b) => b.potentialSavings - a.potentialSavings);
      onProgress(sorted);
      await new Promise<void>((r) => setTimeout(r, 0));
    }
  }

  groups.sort((a, b) => b.potentialSavings - a.potentialSavings);
  onProgress(groups);
  return groups;
}

export async function deleteAssets(assetIds: string[]): Promise<boolean> {
  try {
    const result = await MediaLibrary.deleteAssetsAsync(assetIds);
    return result;
  } catch {
    return false;
  }
}

export interface CompressionResult {
  newAssetId: string;
  newUri: string;
  newFileSize: number;
  originalFileSize: number;
  bytesSaved: number;
}

export async function compressPhoto(
  asset: MediaAssetInfo,
  preset: CompressionPreset,
): Promise<CompressionResult> {
  if (asset.mediaType !== "photo") {
    throw new Error("Only photos can be compressed");
  }

  const info = await MediaLibrary.getAssetInfoAsync(asset.id, { shouldDownloadFromNetwork: false });
  const sourceUri = (info as any).localUri || (info as any).uri || asset.uri;

  const longestSide = Math.max(asset.width || 0, asset.height || 0);
  const actions: ImageManipulator.Action[] = [];
  if (longestSide > preset.maxDimension && longestSide > 0) {
    if ((asset.width || 0) >= (asset.height || 0)) {
      actions.push({ resize: { width: preset.maxDimension } });
    } else {
      actions.push({ resize: { height: preset.maxDimension } });
    }
  }

  const result = await ImageManipulator.manipulateAsync(sourceUri, actions, {
    compress: preset.quality,
    format: ImageManipulator.SaveFormat.JPEG,
  });

  let measuredNewSize = 0;
  try {
    const fi = await FileSystem.getInfoAsync(result.uri, { size: true } as any);
    measuredNewSize = (fi as any).size || 0;
  } catch {}

  const originalFileSize = asset.fileSize;

  let newAsset: MediaLibrary.Asset;
  try {
    newAsset = await MediaLibrary.createAssetAsync(result.uri);
  } catch (err) {
    try {
      if (result.uri.startsWith("file://") || result.uri.startsWith("/")) {
        await FileSystem.deleteAsync(result.uri, { idempotent: true });
      }
    } catch {}
    throw err;
  }

  let oldAssetDeleted = false;
  try {
    oldAssetDeleted = await MediaLibrary.deleteAssetsAsync([asset.id]);
  } catch {
    oldAssetDeleted = false;
  }

  try {
    if (result.uri.startsWith("file://") || result.uri.startsWith("/")) {
      await FileSystem.deleteAsync(result.uri, { idempotent: true });
    }
  } catch {}

  if (!oldAssetDeleted) {
    try {
      await MediaLibrary.deleteAssetsAsync([newAsset.id]);
    } catch {}
    throw new Error("Could not replace the original photo. It may be protected or sync-locked.");
  }

  const finalNewSize = measuredNewSize || Math.round(originalFileSize * preset.estimatedRatio);

  return {
    newAssetId: newAsset.id,
    newUri: newAsset.uri,
    newFileSize: finalNewSize,
    originalFileSize,
    bytesSaved: Math.max(0, originalFileSize - finalNewSize),
  };
}
