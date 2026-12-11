# Public: free services and credit audit

Reviewed December 11, 2026. This is a source-code and provider-documentation audit, not a measurement of account billing or a browser-by-browser UI audit. Route inventory comes from `src/App.jsx`; dependencies and backend calls were traced through the corresponding pages, shared components, libraries and functions.

Follow-up implementation status: see [credit-reduction-implementation.md](./credit-reduction-implementation.md). The original audit below records findings before that follow-up.

## Implemented in the initial audio update

- Ten-band Web Audio EQ: 31, 62, 125, 250, 500, 1000, 2000, 4000, 8000 and 16000 Hz. Flat, Bass, Clarity and Warm presets. Existing five-band preferences migrate using logarithmic interpolation.
- AudioWorklet captures short audio frames and stereo peaks on a silent analysis branch. It cannot interrupt or replace the audible path. Messages are limited to about four per second.
- Meyda 5.6.3 extracts RMS, spectral centroid and flatness in a separate worker. PURE uses measured brightness to reduce its presence boost on already bright recordings, while retaining its backend-controlled tuning bounds and peak response.
- The existing analyzer remains the fallback until valid results arrive, including unsupported browsers, failed module loads, processor errors and stalled workers. Analysis stops on pause, PURE bypass and remote playback.
- All of this processing uses the device. No audio is uploaded, no key is needed, and no Base44 function or LLM is called for these measurements. This does not add stem separation or restore information missing from a recording.

## What currently spends credits or money

| Code path | Finding | Best reduction path |
| --- | --- | --- |
| `src/lib/aiPlaylist.js`; PlaylistStudio; Melody mix generation | `Core.InvokeLLM` builds/refines mixes. PlaylistStudio already has a local catalog builder, but uses it after quota failure. | Upgrade the local builder's constraint parsing, taste weighting and metadata coverage before making it the primary route. Keep complex natural-language requests on an explicit optional model route. Avoid silently reducing current quality. |
| `src/lib/melodyConversation.js`; `base44/functions/melodyReply/entry.ts` | Open-ended conversation invokes the LLM. The server fallback also invokes an LLM; it is not a free model. | Keep deterministic app actions/guide answers local. Offer an optional device model through WebLLM for capable hardware. Large downloads, model licenses, memory and WebGPU compatibility require evaluation. |
| `base44/functions/securityGateway/entry.ts` | LLM moderation covers profile text, playlist text, track metadata, lyrics paths, annotations, comments and suggestions. | Server-side result reuse for identical text/policy versions, change detection, and a validated self-hosted classifier plus rules and human escalation. Do not move enforcement into the client or bypass review when credits end. |
| `base44/functions/moments/entry.ts` | Text moderation invokes the LLM for nonempty, non-emoji-only content. | Same server moderation strategy. Toxicity classification alone does not cover every existing policy category. |
| UploadQueue, EditTrackModal, Profile, MomentComposer, PlaylistStudio/PlaylistDetail, gallery and onboarding photo upload | Built-in public/private uploads are used for audio, videos, artwork and profile media. | Parse tags, resize images and generate video posters locally; reuse confirmed uploads on retry. Consider object storage with signed uploads for new media, preserving owner authorization, private access, cleanup and size checks. |
| `base44/functions/melodyListen/entry.ts` | Nearby-song recognition uses AudD, an independently priced service. | Cache valid repeated recognition results where appropriate. A self-hosted fingerprint index can match Public's own catalog; it is not a free replacement for recognition across the world's catalog. |
| Backend functions throughout the app | Calling a free upstream provider via a Base44 function still has the function invocation charge. | Cache/coalesce lookups, paginate and batch safe reads, and avoid repeat polling. Never remove backend authorization to save this charge. |

Base44's current docs describe approximately one integration credit per built-in upload and about one per 100 backend runs; operations inside a function can add their own charges. Private signed URL creation is currently listed as zero credits. Exact account usage must be checked in the app's billing dashboard. No usage totals or savings percentage are asserted here.

## Page-by-page opportunities

Status describes the code found, not a claim that each provider is already complete or production-ready.

| Pages or feature | Existing approach | Free or lower-credit improvement | Limits and costs |
| --- | --- | --- | --- |
| Song player, fullscreen player, song menu | Web Audio, PURE, local transition engine | Added AudioWorklet + Meyda, expanded EQ and presets | Device CPU/battery; remote outputs bypass processing. |
| Song Transitions | Local crossfade and preloading | Continue local timing and gap handling; no hosted API needed | Browser background/audio restrictions still apply. |
| Home, Made for You, PersonalMix | `homeRecommendations` and `personalMixes` rank the actual catalog and user taste locally | Improve skip/completion weighting, diversity and freshness using first-party listening data | Reading/syncing data still uses the existing platform; no recommendation LLM is necessary. |
| Search, genre browsing | Local catalog search and curated/generated genre mixes; external metadata helpers | Add Fuse.js for typo tolerance if existing ranking needs it; optional local text embeddings for semantic matching | Index only allowed catalog fields. Local search is not global song recognition. |
| Library, playlist editing and Mix | Normal library operations use catalog/database; prompt Mix calls a model | Improve existing `catalogMix` and deterministic prompt parsing, preserving exclusions, pins and requested counts | Complex conversational intent needs a model or an honest clarification. |
| Upload, edit-song, My Uploads, Unfinished Uploads | `music-metadata`, local file checks, MusicBrainz/iTunes genre lookups, built-in media uploads | Prefer embedded tags/artwork first, exact matches before remote calls, normalized metadata caches and duplicate checks before upload | Tags can be absent/wrong. Genre fallback remains Other when no reliable match exists. Storage is not made free by local tag parsing. |
| Track details and lyrics | MusicBrainz, iTunes, Cover Art Archive and LRCLIB helpers | Cache verified recording IDs and metadata; improve LRCLIB matching and honor Retry-After | LRCLIB is free/rate-limited. MusicBrainz hosted commercial access needs an agreement; Apple assets have promotional-use conditions. |
| Albums | Public's catalog/release model | Reuse verified recording/release metadata and existing local artwork/flow | Do not generate album facts with an LLM. Cover images retain their owners' rights. |
| Artists, Artist by Name, artist directory | Public catalog, MusicBrainz helpers, Wikimedia biography, attached video shelf | Improve verified IDs and Wikimedia attribution/cache; extend existing ListenBrainz-based similar-artist discovery | Do not send private listening history to another provider automatically. Provider rate limits and data licenses apply. |
| Artist/track music videos | Attached uploads or YouTube links | YouTube IFrame player for attached videos | Embedding is distinct from downloading or applying Public EQ to YouTube audio. YouTube search is a different API with quotas. |
| Music news in Search/genres | Pitchfork RSS through `musicNews` | Cache feed responses and add suitable permitted publisher feeds with source links | RSS is not an unrestricted license to reproduce full articles or images. No LLM needed for headline cards. |
| Profile, private/blocked profile, Settings and appearance | First-party profile data, local presets, built-in media uploads | Browser Canvas for resize/compression and local QR generation; cache safe public identity data | Block/private checks remain server-enforced. Do not put sensitive data in public caches. |
| Profile QR, Lounge/Connect QR | External QR-server image requests | `qrcode` generates SVG/canvas locally | Eliminates QR-provider dependency and sending the link to that provider; does not remove Lounge backend costs. |
| Downloads/offline music | Existing offline caching/sync | IndexedDB/Cache Storage plus storage persistence/quota handling | Browser storage can be denied or evicted. Offline music must retain existing account and download permissions. |
| Moments and replies | File uploads, GIF provider and server moderation | Compress media before upload, paginate feeds, reuse media retries; evaluate server moderation alternatives | GIF APIs and hosting may have limits. Keep moderation and ownership checks. |
| Top Charts, Recently Added | Public's play events/release-feed rules | Cache aggregate counts and fetch only necessary deltas | Use Public statistics; an external chart API would describe different listeners. Quiet-upload visibility rules must remain intact. |
| Notifications | First-party notification records | Reduce duplicate fetches/polling; optional browser notification support | No new hosted API needed for the notification list. Web Push still needs a delivery backend. |
| Music Requests | External links/metadata via dedicated backend | Cache normalized external IDs and lookup results; verify provider responses | External metadata availability is not permission to download music. |
| Artist Dashboard and registration | Deterministic `musicInsights`, ownership and approval data | Cache aggregate analytics and use existing Recharts; avoid AI for sums/counts | Retain role/ownership checks and truthful statistics. |
| Admin | First-party moderation, settings and catalog management | Batched operations, audit logs, targeted queries and caches | Keep privileged actions on the backend. A free API does not replace access control. |
| Suggestions and Support | Database tickets/votes, server validation/moderation | Local searchable help content and cached FAQs; batch reads | Do not auto-answer private account issues with unverified facts. |
| Login, Register, Forgot/Reset Password, OAuth consent; MFA components | Existing authentication flows | Keep platform auth; use browser validation/password managers/WebAuthn only through supported auth integration | No reason to add a third-party API just to add one. Do not migrate auth as a credit optimization. |
| Privacy/Terms, not-found screens | Static/local content | No external API needed | Preserve reviewed text; no generative calls needed on page load. |
| Recap and Recap playlists | Release-gated, deterministic first-party statistics | Local aggregation and Canvas/share APIs when the feature is released | Leave release gate and current presentation intact. |

There is no routed Messages page in `src/App.jsx`. Dormant message files were excluded from the active-page recommendations, rather than reintroducing that page.

## Provider shortlist and free boundaries

1. **Web Audio, AudioWorklet, browser workers and Meyda:** no per-call service billing. Added for the player in this change.
2. **music-metadata:** MIT browser-compatible file-tag parser already installed. Reuse it before any network enrichment.
3. **Fuse.js:** local fuzzy search candidate; use only if it improves measured queries over existing ranking.
4. **LRCLIB:** existing free lyrics source; client identification, caching and throttling are required. No unlimited-throughput assumption.
5. **MusicBrainz:** existing metadata/genre/artist source; its hosted API is free for noncommercial use, with commercial access terms and approximately one request per second. Do not call it an unrestricted free commercial API.
6. **Wikimedia/Wikidata:** existing artist-bio source; maintain attribution, factual ID matching and API etiquette.
7. **ListenBrainz:** existing Melody similar-artist helper; can extend artist discovery after mapping results back to Public's allowed catalog. User-specific external history syncing would be a separate opt-in feature.
8. **YouTube IFrame API:** suitable for videos already linked to tracks; not an external audio source for EQ or instrumental extraction.
9. **qrcode:** MIT local QR generator; replaces current external QR image requests.
10. **Transformers.js/Whisper:** already used for on-device voice transcription. Keep cached model downloads and fallback UX; the code's browser speech synthesis is also already credit-free. Download bandwidth and device compute remain.
11. **WebLLM:** optional local conversation/intent model candidate; requires compatible WebGPU and model downloads, with per-model license/quality checks. Not installed by this change.
12. **Demucs:** open-source instrumental separation candidate. The original repository is archived; evaluate a maintained deployment. Compute, storage and serving stems are real costs. Not added here.
13. **Cloudflare R2:** potential storage migration, not unlimited free hosting. Standard storage currently has a monthly free tier (10 GB-month storage, 1 million Class A and 10 million Class B operations) and no egress charge. Workers/signing services, overages and migration operations are separate considerations. No account created or files migrated.
14. **Self-hosted moderation (for example Detoxify as one component):** candidate to reduce model-provider credits; requires a running server, validation across Public's policy categories and languages, and human escalation. Not a drop-in replacement for the present policy review.
15. **AcoustID:** noncommercial hosted free service with commercial terms; not an unrestricted free Shazam replacement. A local catalog fingerprint matcher has narrower coverage. AudD remains independently billed after its trial.

## Recommended order after the player update

1. Measure actual billing by source and request count without logging raw personal text/audio.
2. Add durable verified metadata caches, in-flight deduplication and provider-wide backoff/queues. Cache keys must include the metadata identity and policy version where relevant; never share private responses across accounts.
3. Strengthen the existing local Mix builder and compare results against the model on real Public prompts before changing the default.
4. Replace external QR requests and perform image resize/poster extraction before upload. These reduce dependencies and bytes; they do not eliminate the remaining upload operation's credit charge.
5. Add optional local-model Melody on capable devices, leaving current conversational capability available during evaluation.
6. Evaluate storage and moderation infrastructure separately; preserve permissions, migration rollback, deletion and review behavior.

## Sources checked

- Web Audio: https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API
- AudioWorklet: https://developer.mozilla.org/en-US/docs/Web/API/AudioWorkletNode
- Meyda features: https://meyda.js.org/audio-features
- Base44 billing: https://docs.base44.com/Account-and-billing/Credits
- MusicBrainz access: https://musicbrainz.org/doc/MusicBrainz_API
- MusicBrainz throttling: https://musicbrainz.org/doc/MusicBrainz_API/Rate_Limiting
- Apple Search: https://performance-partners.apple.com/search-api
- LRCLIB: https://lrclib.net/docs
- ListenBrainz: https://listenbrainz.readthedocs.io/en/latest/users/api/core.html
- Wikimedia: https://www.mediawiki.org/wiki/API:Etiquette
- YouTube: https://developers.google.com/youtube/iframe_api_reference
- music-metadata: https://github.com/Borewit/music-metadata
- Fuse.js: https://www.fusejs.io/
- QR generation: https://github.com/soldair/node-qrcode
- Transformers.js: https://huggingface.co/docs/transformers.js/en/index
- WebLLM: https://webllm.mlc.ai/docs/user/get_started.html
- Demucs: https://github.com/facebookresearch/demucs
- R2: https://developers.cloudflare.com/r2/pricing/
- Detoxify: https://github.com/unitaryai/detoxify
- AcoustID: https://acoustid.org/webservice
- AudD: https://audd.io/pricing/

## Validation

Production build and focused player/audio tests passed, including actual Meyda extraction, synthetic AudioWorklet frame/peak capture, analysis cancellation/fallback, legacy EQ migration, PURE and remote playback. The built worker was also executed in an isolated worker-like environment to catch browser-global dependency errors. Device listening/background playback still needs hands-on verification.

The full test runner passed 115/133 suites. All 18 failing suite names also fail in the prior checkpoint (114/132 there); this update adds one passing suite and no new failing suites. Focused lint passes. Repository-wide lint and typecheck still report existing failures outside these audio changes.
