/** Catalog-only uploads stay public and are omitted from release feeds. */
export function appearsInReleaseFeeds(track) {
  return track?.hide_from_release_feeds !== true;
}
