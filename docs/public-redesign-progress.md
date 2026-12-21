# PUBLIC experience inventory

Implemented means source changes, not visual or device QA. No changes to audio engine, data, catalog access or permissions.

## First pass implemented
- Shared palette-aware canvas, text hierarchy, navigation surfaces, keyboard focus, press and artwork motion, sheets and menus using shared surfaces. Keep original wordmark and monogram.
- Home: greeting and Moments first, featured record with play, title link, horizontal gesture, keyboard arrows, rotation pause and position; recent listening ahead of release lists. Existing recommendation and sharing paths retained.
- Listening: mobile artwork fills available visual space with Flow active, minimized-player access, cover-tinted stage, transport, queue and lyrics styling; existing volume, swipe, recoil and synced lyric handlers retained.

## Browsing refinement
- Inspected Home on phone and tablet, Search on phone, and Library on narrow phone and tablet before edits. Adjusted floating navigation contrast, compact hero sizing, tablet shelf controls, shortcut spacing, search links, and library grid alignment. Post-change device checks pending.

## Partial styling, dedicated journey redesign still due
- Search and genre browsing; Library and Downloads; Track, Album, artist records and directory, playlist detail and studio; Profile and settings; Moments viewer and composer; MELODY; TV pairing, lyrics and controls; Notifications, Upload and Admin. Check customized surfaces, all dialogs, empty, loading and recovery states individually.

## Remaining beyond shared styling
- Top charts, recently added, personal mixes, monthly/yearly/all-time recap and recap playlists, suggestions, music requests, artist registration and dashboard, ownership, private and unfinished uploads, transitions, Connect/Lounge, onboarding, account switching, login, registration, password recovery/reset, MFA, consent, support, privacy, terms, unknown routes and access errors.

## Research notes
- Spotify Home shortcuts and YouTube Music Samples: keep return listening near discovery; make playback direct rather than opening a detail view. https://newsroom.spotify.com/2023-03-08/new-home-page-scroll-clips-previews/ and https://blog.youtube/news-and-events/taking-music-discovery-to-the-next-level-with-samples/
- Apple animated artwork: retain a still composition with reduced motion. https://developer.apple.com/documentation/mediaplayer/providing-animated-artwork-for-media-items
- Awwwards music artist journey: use layered depth without adding another continuous WebGL renderer. https://www.awwwards.com/inspiration/immersive-webgl-music-artist-journey

## Pending review
Rendered and functional QA pending. Check narrow phone, landscape, tablet, desktop and TV; keyboard and touch; long titles, missing art, light/dark and hidden palettes, Flow on/off, reduced motion. Play from Home, drag volume, seek, open lyrics and queue, minimize, navigate away and return without losing playback. Check upload review and account separation when backend access is restored. No performance measurements yet. Figma file not connected.