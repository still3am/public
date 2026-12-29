# PUBLIC. — 24-hour release cycle
**Window:** 2026-12-29 11:12:31 ET → 2026-12-30 11:12:31 ET (16:12:31 UTC both days). Work resumes in bounded execution intervals; record actual activity and verification, not continuous runtime. 
**Baseline (pre-cycle, excluded from new-release totals):** checkpoint `6b33da80f9c799f805bfc751`, commit `49a7f12c95c2a2b213eab78bed4f0c4992fd89dd`, published 2026-12-29 16:07:35Z. Original compact Moments creation cards restored. Monochrome opening and visited-profile palette isolation live-verified. Personal-library/admin safeguards remain.

## Checklist (status at 16:17 UTC)
| Phase | Focus | Status |
|---|---|---|
| 01 · hours 1–3 | Architecture, baseline tests, research and prioritize | In progress: routes/source architecture inventoried; reference and audio audits complete; fresh full suite blocked by archive export |
| 02 · hours 4–7 | Design tokens, glass, halo, edge docking, shared interactions | Pending |
| 03 · hours 8–11 | Home, discovery, search, library, profile, artist, album, playlist, mix | Pending |
| 04 · hours 12–15 | Audio lifecycle, player, mini-player, lyrics, queue, Melody, Connect, TV | Pending; speaker-route defect identified and targeted tests passed |
| 05 · hours 16–18 | Unified Moments/Notes/editor, reactions/follows, personalization, notifications | Pending; retain original compact creation cards |
| 06 · hours 19–21 | Request/credit efficiency, performance, uploads, settings, admin | Pending |
| 07 · hours 22–24 | Regression, responsive/accessibility QA, production verification, report | Pending |

## Architecture and protection
React/Vite SPA, React Router, Base44 SDK with authorization-scoped entities and backend functions; shared Layout/PlayerContext/Library/Upload/Safety/Auth providers. Explicit startup and lazy route boundaries, native browser offline data, user-specific appearance and private media. PUBLIC Connect/TV receiver separate from regular routes. Preserve artist pages, private uploads, admin review before shared catalog publication, playlists/history, account scopes, hidden palette visitor isolation; no direct-message resurrection. Protected media stays authorized; only reversible and tested source changes. Do not spend new money, alter payment, or bypass integration/security limits.

Route review inventory: Home (discovery/followed activity/Mix), search/genre, record directory/artist, album and track detail, recent/charts, personal mix, library/downloads/playlist detail, uploads/review/publish/my/unfinished, profile/current/visitor, Moments/updates, notifications, requests/suggestions, support/privacy/terms, song transitions, settings/appearance/identity/account switching, login/register/MFA/password recovery/OAuth, Connect/lounge/TV, admin/ownership, Recap intentionally disabled. Legacy Messages removed, do not restore. Prior source inventory: 36 page JSX files, 47 route declarations including aliases/redirects; not 47 distinct screens.

## Design reference decisions (research conducted 2026-12-29)
- Keep dynamic glass on control/navigation layer; neutral legible text-heavy surfaces, clear material at rest, Halo on selected/dock drag only: [Apple Materials](https://developer.apple.com/design/human-interface-guidelines/materials), [MDN backdrop-filter](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/backdrop-filter). Use supported fallback; no claims of universal optical refraction.
- Shared dock geometry, scroll clearance and focus around all positions: [Material scaffold](https://m3.material.io/m3/pages/scaffold), [WCAG focus not obscured](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum).
- Token primitives → semantic surface, ink, edge, state; align in Figma where useful: [Figma variables/modes](https://help.figma.com/hc/en-us/articles/14506821864087-Overview-of-variables-collections-and-modes). PUBLIC target standard 44px; [WCAG target minimum](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum).
- Distinguish explicit queue order from optional Mix/autoplay, like from save: [Spotify discovery controls](https://newsroom.spotify.com/2025-05-07/experience-a-new-dimension-of-music-discovery-with-more-controls-and-enhanced-tools/), [SoundCloud Next Up](https://help.soundcloud.com/hc/en-us/articles/115000331394-Next-up-Play-Queue).
- Library chooser: separate device offline and account-private uploads, truthful empty/unknown/count states: [YouTube Music library](https://support.google.com/youtubemusic/answer/6313542).
- Unified Notes/Moments continuity without introducing messaging or a different layout: [Meta Notes](https://about.fb.com/news/2022/12/sharing-features-on-instagram-Notes-group-profiles-and-more/). Retain author and audience, block/expiry permission, shared preview/feed renderer.
- Motion: short interruptible compositor animations, reduced-motion and reduced-transparency fallbacks. [Apple Motion](https://developer.apple.com/design/human-interface-guidelines/motion), [web.dev animations](https://web.dev/articles/animations-guide), [Chrome performance](https://developer.chrome.com/docs/devtools/performance/overview). Measure rather than assume.

## Early critical audio findings (source and synthetic tests, not physical hardware)
1. Current player enforce rate 1 and pitch preservation; physical iOS lock/app-switch/Bluetooth still unknown. Default crossfade can create a Web Audio graph on iOS; native effective behavior needs careful testing without changing account's saved preference or weakening admin-only RLS.
2. Partial `createMediaElementSource`/routing failure may leave a media element attached to an incomplete graph; graph creation needs transactional design, including event/output controller rebinding and state preservation if a media element is replaced. Do not make an untested broad refactor.
3. Graph destination connects before asynchronous selected speaker routing completes. Test delayed/rejected output routing; do not emit audio to the wrong destination.
4. **Reproduced defect** Note/Moment preview selected speaker → System default (empty string) ignores default; asynchronous routes can complete in wrong order. Targeted code serializes per-preview route changes including default reset and ignores stale sessions. Added regression coverage for route ordering, duplicate avoidance, pitch protection and stale-session replacement.
5. No real media fetched outside the authorized product. Do not claim pitch resolved physically.

## Test and deployment log
- 16:13Z: 24-hour checklist and half-hour continuation established; final deadline wake scheduled; baseline production checkpoint verified unchanged. Independent design/audio reference audit returned.
- 16:15–16:17Z: Base44 ZIP API cannot return binary through connector; editor download timed out. Prior whole-project source archive unavailable after cloud restart. Last whole-project run before cycle 222/222 (prior release); 3 subsequent focused suites were not counted as a full run. Fresh baseline focused tests: **5/5** passed (`note-preview` including new speaker regression, `opening-palette-isolation`, `settings-navigation-support`, `admin-transitions-experience`, existing `auth-refresh`). No full-suite or physical-device claim. 
- First proposed cycle changes: `src/lib/notePreview.js`, `tests/note-preview.test.mjs`, this checklist. Verify current checkpoint and build/deploy response before describing as live.
 
Maintain this file and linked Activity: append concrete release IDs, UTC timestamps, exact applicable test counts, real visual checks, observed failures and remaining verification at each phase. Every cycle wake should pick up latest source and avoid conflicting edits.

## 16:20–16:27 UTC follow-up
**Release 01:** checkpoint 6b33dd986f156b37d5518039 / d07a031ba0e34c352d34bae4baf8e390e257c565 ready and deployed 2026-12-29 16:20:44Z. Preview routing fix is code-tested, not physical speaker hardware verified.

**Ten additional user priorities** (same deadline): music player transitions/gestures/switch speed/quality, Liquid Glass edge/reflection/transparency, Home hierarchy/larger personal mixes/horizontal motion/artwork, magnetic finger-tracked nav/orientation/Halo, Notes/Moments emoji/reactions/publishing/transitions, personalized skip/repeat/dislike learning, profile banners/color/typography/customization, lyrics synchronization/scroll/highlighting/background, instant typo-tolerant cross-category search, performance/cache/connection recovery. Track independently across phases.

**Live visual baseline** after release 01: Song Transitions two-column desktop layout, changed Crossfade (4s) to Gapless and back; disabled slider preserved 4s, restored original NOVA preference. Admin overview section selected, private unfinished uploads label accurate; catalog review shows actual integration-limited status without false empty or unsafe stale controls. Artist directory “Behind the music” with 1 saved artist, Frank Ocean artist detail loads albums, songs, video and content; artist bio raw link formatting identified for later improvement. Search typo “Frnak Ocaen” eventually found Frank Ocean and tracks but displayed loading before results; no instantaneous result or exact duration claim.

**New source-grounded priorities:** search artwork can block all results through up to 40 pages, repeating audience checks; exact low-play song could be omitted by server popularity TOP 40 even if cached; exact full-name user rank was lost after projection. Proposed release 02 bounds optional cover enrichment to two pages, reuses audience, merges authorized cache with server overriding, sorts raw full-name/username/display match before projecting and avoids broad scan for exact users. Existing matching suite and new search budget/ranking suite **2/2 passed**. Additional follow-ups: directory fuzzy search scopes/caching, progressive results and stable Fuse index arrays; recommendation likes data not consistently used Home/mixes; earlier skip remains despite explicit like; qualified listening signals, private recommendation prefs. 
Navigation audit: actual glass opacity is density^4, incorrect contrast threshold uses raw density; 0% not opaque; contrast remeasure after dock settle, lost pointer capture/resize across mobile breakpoint, finite Halo activity instead of idle infinite paint. Implement/test in Phase 02; do not claim fixed yet.


## 16:27–16:32 UTC
Release 02 confirmed production, checkpoint 6b33df33220ee280f64b987d, commit 6bcd43ba3493e53d49ab7fdd0ecc0a477cbb5619, 16:27:51Z. Search focused 2/2 tests passed. No measured overall latency yet; cover worst-case request cap 40 → 2, not total app traffic.

Proposed release 03: glass density endpoint corrected (0% = solid; existing 55% density .460 retained). Adaptive contrast uses actual fourth-power opacity and falls back when backdrop filtering unavailable. Rail drag cancels safely on lost pointer capture, hidden document, and crossing desktop-to-phone breakpoint; incomplete pointer holds release capture; only valid pointer-up commits preference. Re-sample glass after docking motion settles instead of during mid-drag. New simulated lifecycle and existing bottom-dock player tests **2/2 passed**. Physical touch/orientation and actual contrast still require live verification. Halo idle gradient optimization remains pending.