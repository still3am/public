# Focused music improvements

December 11, 2026. Baseline: the earlier audio checkpoint `5412cca1b4be256669572b001419068c559a2f55`, most recently deployed before this request. The sandbox was aligned to that restored checkpoint before applying these changes. The later broad Mix/Melody, QR, storage and moderation changes were not reapplied.

## Scope

1. Player / PURE / transitions: Web Audio, AudioWorklet, Meyda.
2. Home / Made for You / genre mixes: local first-party listening ranking.
3. Search / Library: Fuse.js typo recovery.
4. Upload / edit song: reuse embedded music-metadata tags and fill missing details safely.
5. Track lyrics: LRCLIB matching and caching.

## Changes

- Worklet analysis retains stereo energy even when channel phases cancel. A stronger channel supplies spectral analysis, while level uses both channels. Worker backpressure drops excess frames rather than building a processing queue. Closed contexts, processor failure and invalid measurements keep the native analyzer fallback.
- PURE resets its learned signal at song boundaries. Crossfade overlap enables peak control even when the EQ is flat; completion/cancellation restores the normal path. Existing EQ, presets, louder/vocal-reduction controls and transition choices stay available. This is vocal reduction, not stem separation.
- Home listening weights decay over time and favor completed sessions. Discovery shelves avoid duplicate recordings. Personal mixes use a listener/day seed with stronger distribution, saved music, favorites, recent artists and genres. Quiet uploads stay out of Made for You. Genre rotation incorporates that listener's recent/saved music while preserving genre membership and named global selections such as Essentials.
- Fuse.js supplies conservative fallback matches across artist/title words and artist aliases. Every meaningful query token must match. Exact/lyrics results retain priority; Library folder/tag restrictions apply before fuzzy recovery. No extra hosted search API is introduced.
- music-metadata parses each upload File once and reuses tags for title, artist, album, genre, duration, artwork, ISRC and BPM. Known tags avoid redundant manual extraction; unsupported files retain previous readers. A successful parser with no picture avoids scanning arbitrary audio bytes for accidental image signatures. Editing fills only missing details and never replaces fields the user has edited.
- LRCLIB positive results have a bounded persistent cache; failed responses are not stored. Callers receive copies so options fallback cannot mutate cached results. Manual choices include recording album/duration identity and clear on account changes. Named collaborator conflicts are rejected. Numeric and HTTP-date Retry-After values are honored, including 503 responses that specify backoff; transient errors without backoff retain existing fallback behavior.

## Verification and limits

New regression suites exercise actual tagged WAV input, parser reuse, metadata edit protection, typo recovery, listener/day rotation, recording deduplication, quiet-upload filtering, lyric cache isolation and provider backoff. Existing player, uploads, Home, search and lyric checks were also run. Build and full-suite results are reported in the delivery message. Device listening and iOS background playback still need real-device evaluation; synthetic tests do not establish subjective sound quality.

No new accounts, external storage, paid resources or database migrations were created. These local processing/ranking/search features do not call an LLM. Existing uploads, backend operations and other app services retain their normal platform usage.

Final verification: production build passed; focused music suites passed; the full runner passed 117/135 suites. The 18 failing suite names match the known baseline failures. Repository-wide lint still reports the eight existing unused-import errors outside these changes.
