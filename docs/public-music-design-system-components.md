# PUBLIC music component system — December 29, 2026
Use TrackCard and ScrollShelf for artwork-first collections on Home, Search, genres and artist/track shelves. Do not write parallel card styling for individual routes. TrackRow covers dense tracks/album lists. The approved genre masthead and mix cover remain unchanged; omit genre-level song counts.

## Card behavior
- Rest: square artwork, title and artist; no visible forced play or menu overlay.
- Pointer reveal/focus: playback control bottom-right, menu top-right; both keyboard reachable. Tap artwork on touch to play. Press and hold reveals menu; no permanent play badge on idle touch cards.
- Current/playing: outline on artwork and .public-song-playing equalizer; reduced motion stops animation.
- Select: visible checkbox; selected outline; Enter/Space selection.
- Explicit metadata: concise E badge with accessible label.
- Titles use existing Inter 13px (12px compact), 650 weight; artist 11px. Rows use 48px artwork and compact metadata. Width is responsive, not fixed; role of card stays consistent.

## Runtime tokens (public-song-cards.css)
| Token | Value |
|---|---|
| --pm-song-art-radius | 14px |
| --pm-song-art-radius-compact | 12px |
| --pm-song-action-size | 44px |
| --pm-song-menu-size | 40px; touch 44px |
| --pm-song-action-inset | 10px |
| --pm-song-menu-inset | 8px |
| --pm-song-copy-gap | 9px |
| --pm-song-row-art-radius | 12px |
| --pm-song-reveal-duration | 160ms; 0 reduced motion |

Existing experienced adaptive radius --pm-cover-radius applies where the shared surface layer wins. Theme colors remain the authorized current listener palette. Use semantic hsl(var(--foreground)), background, muted, ring; no hardcoded light/dark page backgrounds. Keep foreground contrast and visible keyboard focus. Source docs for dynamic artwork/controls: src/components/TrackCard.jsx, TrackRow.jsx, ScrollShelf.jsx, src/public-song-cards.css, src/experience.css, src/components/browse-surfaces.css. Figma foundations exist at https://www.figma.com/design/aeGA6j8B2uMdrYZdrhtPNO?node-id=3-2 (48 theme variables, 5 text styles); component variants have not yet been created/verified because Starter MCP quota is exhausted. Do not claim Figma parity until verified. No upgrade purchased.
