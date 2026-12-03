/** Missing or recurring cursors must never trigger another native fetch. */
export function nextGalleryPage<T extends { id: string }>(
  page: { assets: T[]; endCursor: string; hasNextPage: boolean },
  requestedCursor: string | undefined,
  seenCursors: Set<string>,
  seenIds: Set<string>,
) {
  if (requestedCursor) seenCursors.add(requestedCursor);
  const assets = page.assets.filter(({ id }) => {
    if (seenIds.has(id)) return false;
    seenIds.add(id);
    return true;
  });
  const next = page.endCursor;
  const cursor = page.hasNextPage && assets.length && next && next !== requestedCursor && !seenCursors.has(next)
    ? next
    : undefined;
  return { assets, cursor, stalled: page.hasNextPage && !cursor };
}

export async function readGalleryCounts(
  fetchPage: (kind: "photo" | "video", cursor: undefined, size: 1) => Promise<{ totalCount: number }>,
) {
  const count = async (kind: "photo" | "video") => {
    try {
      const { totalCount } = await fetchPage(kind, undefined, 1);
      return Number.isSafeInteger(totalCount) && totalCount >= 0 ? totalCount : null;
    } catch {
      return null;
    }
  };
  const [photo, video] = await Promise.all([count("photo"), count("video")]);
  return { photo, video };
}
