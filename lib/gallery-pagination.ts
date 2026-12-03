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
