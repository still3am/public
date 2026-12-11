# Credit reduction implementation

Implemented December 11, 2026, following `free-services-and-credit-audit.md`.

## Active changes

| Area | Implementation |
| --- | --- |
| Player | The earlier Web Audio/AudioWorklet/Meyda implementation remains in place. |
| Mix | `generateMix` defaults to the local catalog builder; cloud generation requires an explicit engine selection. Genre, artist, era, clean content, exclusions, pins, runtime and song-length rules remain. Verified descriptive tags and BPM support mood/pace requests. Song counts accept simple adjective/genre wording. Saved/recent taste hints and a per-request variation seed guide selection. Unsupported requests ask for clarification rather than inventing metadata. |
| Melody recommendations | Uses the local Mix route or existing deterministic matching; taste data is kept separate from refinement instructions. |
| Melody conversations | Actions and local app guidance are the default. A new Replies dialog offers optional WebLLM download/setup on compatible WebGPU devices, with progress, cancellation and account isolation. Online replies are an explicit choice rather than an automatic credit-consuming fallback. Local conversation quality/speed still needs real-device evaluation. |
| Search | Fuse.js typo fallback for global music search, playlist song selection, saved Library songs and Downloads. Exact matches keep priority; folder/tag scope is applied before fuzzy matching. |
| Profile and Connect QR | SVG QR codes generated locally through `qrcode`; no QR-server request. Provider text updated in Privacy. |
| Metadata | Bounded, versioned public-provider response caches in browser storage; successful identical requests share in-flight work. MusicBrainz, Wikimedia, lyrics and news reuse responses across reloads. Only public provider results go here; no signed audio, accounts or private catalog rows. |
| Upload genres | Embedded tags still take priority. Existing metadata enrichment is tried before a second backend genre lookup; confirmed supported genre matches are cached. |
| Media upload | A shared account-scoped cache reuses confirmed public uploads on retry. Static JPEG/PNG images above 768 KiB are offered local high-quality WebP preparation, max 4096 pixels, without upscaling. Animated media and video stay untouched. Conversion failure keeps the original. Only outputs at least 10% smaller replace the original. |
| Playlist FLOW | Save existing flow colors without generating/uploading a redundant cover image. Explicitly chosen cover files still upload and must succeed. |
| Moderation | Gateway and Moments share a server-only cache of successful reviews, keyed by SHA-256 of exact text plus policy version. Ten-minute lifetime, bounded size, in-flight deduplication. Failed/rejected results are not cached; validation and authorization still execute. Raw text is not stored in this cache. |
| Offline | Check available device storage and active account before saving audio. Existing IndexedDB ownership, persistence requests and retry/sync logic remain. |
| Home | Completed listening sessions receive stronger taste weight; early exits reduce the corresponding track's weight without pretending they prove dislike. Existing explicit preferences, dismissals, blocks and catalog-only visibility still apply. |
| Library refresh | Hidden/offline tabs stop interval refreshes. Visible/online recovery refreshes promptly; existing subscriptions and local change events remain. Fallback interval reduced from 30 to 60 seconds. |

## What still incurs costs

Normal app backend runs, first successful file uploads, first text safety reviews, explicitly selected online Melody replies, and the AudD recognition service still use their existing services. These changes reduce repeat work; they do not make hosting or all app operations free. No claim of a measured percentage saving is made.

## Verified external setup blockers

The app's secret-name inventory was checked through the platform API. Song recognition and GIF provider credentials exist. No external object-storage credentials or self-hosted moderation configuration are present. No secret values were read or printed. No new paid resources were provisioned, and no media was migrated.

### Object storage activation

Recommended candidate: an owner-controlled Cloudflare R2 Standard bucket. The owner must create/connect the account and set a scoped bucket credential in Base44 Dashboard → Secrets. Proposed secret names for the later implementation: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`. A public media base URL is also needed for public artwork; private audio must use authenticated short-lived signing rather than public access.

Once configured, implement and verify authorized upload/sign/delete operations, storage-provider fields, private-audio playback resolution and deletion cleanup. Compare storage/operation volume against the free allowance before migration. Run a small dry run and validate playback, artwork, account blocks and deletion before any catalog-wide migration. Existing media must stay readable during rollback. Backend code reading missing storage credentials has intentionally not been deployed.

### Moderation service replacement

A self-hosted endpoint and authentication are required, together with a model/policy evaluation covering threats, harassment, hate, sexual exploitation/solicitation, personal information, ordinary profanity and artistic lyrics. A generic toxicity score is insufficient for Public's whole policy. Deploy privately, validate representative allowed/rejected examples, add human escalation and outage behavior, then connect the endpoint through the existing server review path. The current review service remains the fallback; caching is already active without a new service.

### Recognition / instrumental separation

AudD remains the configured nearby-music recognizer. A Public-only fingerprint index is a separate data/indexing project and cannot claim global Shazam coverage. True instrumental stems require a separation worker, processed files and storage (for example an evaluated maintained Demucs deployment). Browser vocal reduction remains available; it is not represented as full vocal isolation. Neither a global recognition replacement nor a stem-processing service has been provisioned.

## Verification

Focused suites exercise local Mix rules, typo recovery, public metadata caches, local QR output, moderation cache policy boundaries, upload reuse/account cancellation and optional local-model lifecycle. Production build and full-suite results are recorded in the delivery message. WebGPU model downloading/inference and real-device listening are not claimed as tested by mocked lifecycle tests.

Final validation: production build passed. Full runner: 117/135 suites passed; the same 18 suite names failed before this work. The two new suites and the focused security-gateway, Moments, upload-queue, metadata, lyrics and Home suites pass. Repository-wide lint still reports eight pre-existing unused-import errors. WebGPU conversation model lifecycle is tested with mocked inference; an actual model download/reply on supported hardware has not been verified.
