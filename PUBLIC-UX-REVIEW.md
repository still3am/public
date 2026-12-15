# PUBLIC Music · Release review
Draft only. A source count is not an interaction test. Guest probe uses local fixtures and short route samples. Redirects, loading and fallback states need separate review.

## Verified with sample tracks
- [x] Recently Added and Top Charts: query, genre mismatch, clear, focus return, result counts and overflow at 320, 390, 820 and 1440 CSS px.
- [x] Guest fixture: album unavailable and missing artist both open Search.
- [x] Figma Home compact player opens Now playing.
- [ ] Real playback, swipe cancellation, audio fade, queue and lyrics
- [ ] Authenticated account switching, personalized content, custom palettes, uploads and admin workflows
- [ ] Real iOS, tablet touch, screen reader and keyboard end-to-end checks

## Playback and media pass
- [x] Chromium 390 and 1440 px, silent WAV + three fixture tracks: open player, queue, two upcoming, open and close library picker, Escape, synced lines, manual scroll, follow and return.
- [x] Track detail fixture: two video IDs, switch both directions, verify iframe and external link. External streaming not exercised.
- [ ] MELODY palette cycle now observes reduced motion and page visibility. Runtime profiling pending.
- [ ] Device audio, seek, real library additions, reorder, shuffle, playback interruptions and video streaming.
- [ ] Figma queue and lyric concepts added. Final visual comparison pending.

## Profile and settings pass
- [x] Mock signed-in profile, Settings section shortcuts and heading focus at 320, 390, 820, 1440 px. Narrow navigation correction checked at 320 px.
- [x] Privacy read failure and retry with simulated server. Dark appearance on/off and account picker Escape/focus return at 320 px.
- [ ] Real cross-account preference persistence, custom palettes, admin shortcuts and privacy writes.

## Motion system pass
- [x] Shared press, spring release, panel and artwork timing in src/motion.css. Figma 10:75 has reversible save variants.
- [x] Chromium fixture at 390px: two dock pulls interrupted during recovery return swipe gain to 1.0, dock transform to none and playback active. Generated silent WAV only.
- [x] Player art drag cancelled at initial 48% with mute on and off. Original volume and mute restored. Seek preview at 42s cancelled on blur. Reduced-motion queue entry animation disabled.
- [x] Mock profile and library create returned saved state. Search expansion no overflow at 390px. Build and 146 test suites passed.
- [ ] Physical iOS output, haptics, 60/120Hz frame profiling, custom theme contrast, long queue reorder, real library remove and offline recovery.

## Artwork and Mix pass
- [x] Figma 11:102 release and 14:102 Mix prototypes. Original record-sleeve studies, shared dialog implementation, no new packages.
- [x] Album fixture at 320/390/820/1440: uncropped covers, arrows, Escape and restored focus. Swipe advance, pointer cancellation, reduced motion and active player status checked in Chromium.
- [x] Signed-in fixture Mix at 320/820/1440: cover stack opens and closes. Narrow screenshot reviewed and Shuffle contrast corrected.
- [x] Track and playlist detail use the viewer. Build passed. 144 suites passed first run and both remaining isolated suites passed after adding viewer stubs.
- [ ] Physical iOS gestures and playback, custom playlists, external cover failures, large-screen visual review, real account data, frame timing and the remaining route reviews.
- [ ] src/components/ArtworkViewer.jsx · cover opener, previous/next, keyboard, drag, cancellation, dismiss. Further checks above.

## Route checklist
Checkbox means full interaction review, not just a rendered route.
- [ ] /oauth-consent — guest sample /oauth-consent · Authorize access · overflow 0px · buttons needing name review 0
- [ ] /mfa — guest sample /mfa · Welcome to the app · overflow 0px · buttons needing name review 0
- [ ] /login — guest sample /login · Welcome back · overflow 0px · buttons needing name review 0
- [ ] /register — guest sample /register · Create your account · overflow 0px · buttons needing name review 0
- [ ] /forgot-password — guest sample /forgot-password · Reset password · overflow 0px · buttons needing name review 0
- [ ] /reset-password — guest sample /reset-password · Invalid reset link · overflow 0px · buttons needing name review 0
- [ ] /recap/:year? — guest sample /login · Welcome back · overflow 0px · buttons needing name review 0
- [ ] / — guest sample / · Good afternoon · overflow 0px · buttons needing name review 0
- [ ] /search — guest sample /search · Search · overflow 0px · buttons needing name review 0
- [ ] /moments — guest sample /moments · Moments · overflow 0px · buttons needing name review 0
- [ ] /moments/:id — guest sample /moments/1 · Moments · overflow 0px · buttons needing name review 0
- [ ] /top — guest sample /top · Top Charts · overflow 0px · buttons needing name review 0
- [ ] /recent — guest sample /recent · Recently Added · overflow 0px · buttons needing name review 0
- [ ] /track/:id — guest sample /track/1 · Slow Motion · overflow 0px · buttons needing name review 0
- [ ] /album/:key — guest sample /album/1 · Album unavailable · overflow 0px · buttons needing name review 0
- [ ] /records/:id — guest sample /records/1 · Follow  0 songs  Songs 0 songs  No lead-artist songs · overflow 0px · buttons needing name review 0
- [ ] /records — guest sample /records · Behind the music. · overflow 0px · buttons needing name review 0
- [ ] /artist — guest sample /artist · No Public Record · overflow 0px · buttons needing name review 0
- [ ] /support — guest sample /support · PUBLIC Support · overflow 0px · buttons needing name review 0
- [ ] /privacy — guest sample /privacy · PUBLIC Privacy Policy · overflow 0px · buttons needing name review 0
- [ ] /terms — guest sample /terms · PUBLIC Terms & Community Standards · overflow 0px · buttons needing name review 0
- [ ] /playlist/:id — guest sample /playlist/1 · Couldn’t refresh this page. Check your connection an · overflow 0px · buttons needing name review 0
- [ ] /suggestions — guest sample /suggestions · Make PUBLIC better · overflow 0px · buttons needing name review 0
- [ ] /mix/:id — guest sample /login · Welcome back · overflow 0px · buttons needing name review 0
- [ ] /recap/month/:value — guest sample /login · Welcome back · overflow 0px · buttons needing name review 0
- [ ] /recap/all — guest sample /login · Welcome back · overflow 0px · buttons needing name review 0
- [ ] /recap/year/:value — guest sample /login · Welcome back · overflow 0px · buttons needing name review 0
- [ ] /profile — guest sample /login · Welcome back · overflow 0px · buttons needing name review 0
- [ ] /profile/:id — guest sample /login · Welcome back · overflow 0px · buttons needing name review 0
- [ ] /music-requests — guest sample /login · Welcome back · overflow 0px · buttons needing name review 0
- [ ] /artist-registration — guest sample /login · Welcome back · overflow 0px · buttons needing name review 0
- [ ] /upload — guest sample /login · Welcome back · overflow 0px · buttons needing name review 0
- [ ] /upload/review — guest sample /login · Welcome back · overflow 0px · buttons needing name review 0
- [ ] /upload/publish — guest sample /login · Welcome back · overflow 0px · buttons needing name review 0
- [ ] /library — guest sample /login · Welcome back · overflow 0px · buttons needing name review 0
- [ ] /downloads — guest sample /login · Welcome back · overflow 0px · buttons needing name review 0
- [ ] /admin — guest sample /login · Welcome back · overflow 0px · buttons needing name review 0
- [ ] /settings/transitions — guest sample /login · Welcome back · overflow 0px · buttons needing name review 0
- [ ] /notifications — guest sample /login · Welcome back · overflow 0px · buttons needing name review 0
- [ ] /artist-dashboard — guest sample /login · Welcome back · overflow 0px · buttons needing name review 0
- [ ] /ownership — guest sample /login · Welcome back · overflow 0px · buttons needing name review 0
- [ ] /my-uploads — guest sample /login · Welcome back · overflow 0px · buttons needing name review 0
- [ ] /unfinished-uploads — guest sample /login · Welcome back · overflow 0px · buttons needing name review 0
- [ ] /connect/:code — guest sample /login · Welcome back · overflow 0px · buttons needing name review 0
- [ ] /lounge/:code — guest sample /login · Welcome back · overflow 0px · buttons needing name review 0
- [ ] * — guest sample /missing-test · This page isn’t here · overflow 0px · buttons needing name review 0

## Surface inventory
Counts are source occurrences. Each control still needs behavioral verification.
- [ ] src/App.jsx · 2 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/components/AlbumLibraryButton.jsx · 1 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/AppHeader.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/AppleIcon.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ArtistAlbums.jsx · 2 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/ArtistAliases.jsx · 2 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ArtistCatalogInfo.jsx · 1 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/ArtistColorTint.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ArtistDiscovery.jsx · 3 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/components/ArtistLinks.jsx · 1 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ArtistMusicVideos.jsx · 1 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ArtistNameEditor.jsx · 4 controls · 3 click handlers · 0 touch/pointer handlers
- [ ] src/components/ArtistReleaseFollow.jsx · 1 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/ArtistSimilarCard.jsx · 1 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/AudioVisualizer.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/AuthLayout.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/Avatar.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/BottomSheetSelect.jsx · 4 controls · 5 click handlers · 0 touch/pointer handlers
- [ ] src/components/BrandGradient.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/CardRail.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/CollapsibleText.jsx · 1 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/CollectionFilters.jsx · 3 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/CollectionSpotlight.jsx · 3 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/components/DesktopHeader.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/DialogFocusManager.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/DownloadCover.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/EditTrackModal.jsx · 11 controls · 4 click handlers · 0 touch/pointer handlers
- [ ] src/components/EmptyState.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ErrorBoundary.jsx · 1 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/FacebookIcon.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/FullScreenPlayer.jsx · 10 controls · 11 click handlers · 4 touch/pointer handlers
- [ ] src/components/GenrePicker.jsx · 4 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/GlobalStatus.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/GoogleIcon.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/HeroPlayingTint.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/HomeSpotlight.jsx · 4 controls · 3 click handlers · 4 touch/pointer handlers
- [ ] src/components/IncrementalList.jsx · 1 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/Layout.jsx · 0 controls · 0 click handlers · 2 touch/pointer handlers
- [ ] src/components/LibraryButton.jsx · 1 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/LibraryEntryRow.jsx · 1 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/LoadError.jsx · 1 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/Logo.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/LoungeHostModal.jsx · 13 controls · 19 click handlers · 0 touch/pointer handlers
- [ ] src/components/LyricCoverGradient.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/LyricInterlude.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/LyricSharePicker.jsx · 4 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/components/MfaFlow.jsx · 4 controls · 4 click handlers · 0 touch/pointer handlers
- [ ] src/components/MfaManage.jsx · 6 controls · 6 click handlers · 0 touch/pointer handlers
- [ ] src/components/MfaMethodSetup.jsx · 2 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/components/MfaParts.jsx · 5 controls · 3 click handlers · 0 touch/pointer handlers
- [ ] src/components/MicrosoftIcon.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/MobileMoreSheet.jsx · 2 controls · 4 click handlers · 0 touch/pointer handlers
- [ ] src/components/MobileTabBar.jsx · 6 controls · 5 click handlers · 2 touch/pointer handlers
- [ ] src/components/MotionGradient.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/MusicHeading.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/MusicRequestSync.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/NewMemberOnboarding.jsx · 32 controls · 25 click handlers · 1 touch/pointer handlers
- [ ] src/components/OfflineSyncManager.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/OverflowText.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/PageHeading.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/PasswordInput.jsx · 1 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/PlayPauseButton.jsx · 1 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/PlaybackSeekSlider.jsx · 1 controls · 1 click handlers · 6 touch/pointer handlers
- [ ] src/components/PlayerBar.jsx · 10 controls · 9 click handlers · 4 touch/pointer handlers
- [ ] src/components/PlayerSoundDialog.jsx · 6 controls · 4 click handlers · 0 touch/pointer handlers
- [ ] src/components/Podium.jsx · 2 controls · 3 click handlers · 0 touch/pointer handlers
- [ ] src/components/ProfileMedia.jsx · 0 controls · 0 click handlers · 1 touch/pointer handlers
- [ ] src/components/ProfileQRModal.jsx · 5 controls · 7 click handlers · 0 touch/pointer handlers
- [ ] src/components/ProtectedRoute.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/PublicFooter.jsx · 5 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/PullToRefresh.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/PulseVisualizer.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/PureBadge.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/QRScannerModal.jsx · 2 controls · 4 click handlers · 0 touch/pointer handlers
- [ ] src/components/QueueLibraryPicker.jsx · 6 controls · 5 click handlers · 0 touch/pointer handlers
- [ ] src/components/QueuePanel.jsx · 13 controls · 13 click handlers · 0 touch/pointer handlers
- [ ] src/components/ReleaseAtmosphere.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ReleaseList.jsx · 2 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/ResumePlaybackBanner.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/SafetyControls.jsx · 5 controls · 3 click handlers · 0 touch/pointer handlers
- [ ] src/components/ScoreboardTrackCount.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ScrollShelf.jsx · 3 controls · 3 click handlers · 5 touch/pointer handlers
- [ ] src/components/ScrollToTop.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ScrollingBanner.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/Sidebar.jsx · 6 controls · 2 click handlers · 5 touch/pointer handlers
- [ ] src/components/SongCatalogInfo.jsx · 1 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/SuggestionCard.jsx · 1 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/SyncedLyrics.jsx · 2 controls · 2 click handlers · 9 touch/pointer handlers
- [ ] src/components/ThemeToggle.jsx · 7 controls · 4 click handlers · 5 touch/pointer handlers
- [ ] src/components/TrackCard.jsx · 2 controls · 4 click handlers · 1 touch/pointer handlers
- [ ] src/components/TrackCatalogLyrics.jsx · 1 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/TrackMusicVideo.jsx · 1 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/TrackRow.jsx · 4 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/components/TrackVideoLinksDialog.jsx · 4 controls · 3 click handlers · 0 touch/pointer handlers
- [ ] src/components/UserNotRegisteredError.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/admin/ApprovalRow.jsx · 3 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/components/admin/ApprovalsManager.jsx · 5 controls · 4 click handlers · 0 touch/pointer handlers
- [ ] src/components/admin/BannerEditor.jsx · 6 controls · 5 click handlers · 0 touch/pointer handlers
- [ ] src/components/admin/CreatorAccessManager.jsx · 4 controls · 3 click handlers · 0 touch/pointer handlers
- [ ] src/components/admin/GalleryReviews.jsx · 3 controls · 3 click handlers · 0 touch/pointer handlers
- [ ] src/components/admin/GenreTool.jsx · 2 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/components/admin/LiveTrackRow.jsx · 2 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/admin/MusicProtection.jsx · 5 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/components/admin/ReleaseReadiness.jsx · 6 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/components/admin/ReportsManager.jsx · 4 controls · 4 click handlers · 0 touch/pointer handlers
- [ ] src/components/admin/SuggestionsManager.jsx · 3 controls · 3 click handlers · 0 touch/pointer handlers
- [ ] src/components/admin/SupportInbox.jsx · 3 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/components/admin/UploadSwitch.jsx · 2 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/components/admin/UserCountStat.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/admin/UserRow.jsx · 3 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/components/admin/UsersManager.jsx · 2 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/components/catalog/ExternalCatalog.jsx · 6 controls · 6 click handlers · 0 touch/pointer handlers
- [ ] src/components/catalog/MusicBrainzCatalog.jsx · 2 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/components/home/AnnualRecap.jsx · 12 controls · 6 click handlers · 3 touch/pointer handlers
- [ ] src/components/home/FollowingReleases.jsx · 2 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/home/ListeningRecap.jsx · 1 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/home/MadeForYou.jsx · 10 controls · 7 click handlers · 0 touch/pointer handlers
- [ ] src/components/home/ShareRecap.jsx · 5 controls · 4 click handlers · 0 touch/pointer handlers
- [ ] src/components/home/SharedWithYou.jsx · 6 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/components/library/BulkAddToPlaylistSheet.jsx · 4 controls · 5 click handlers · 0 touch/pointer handlers
- [ ] src/components/library/BulkOrganizeSheet.jsx · 7 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/library/LibraryBulkBar.jsx · 6 controls · 6 click handlers · 0 touch/pointer handlers
- [ ] src/components/melody/MelodyAssistant.jsx · 27 controls · 12 click handlers · 6 touch/pointer handlers
- [ ] src/components/melody/MelodyFlow.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/melody/MelodyLauncher.jsx · 1 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/melody/MelodyMark.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/melody/MelodyOverlay.jsx · 10 controls · 10 click handlers · 4 touch/pointer handlers
- [ ] src/components/melody/MelodyPanelProvider.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/melody/MelodyVoice.jsx · 1 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/messages/ConversationMuteSwitch.jsx · 1 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/messages/GroupChatPanel.jsx · 11 controls · 6 click handlers · 0 touch/pointer handlers
- [ ] src/components/moments/MomentComposer.jsx · 16 controls · 8 click handlers · 1 touch/pointer handlers
- [ ] src/components/moments/MomentGifPicker.jsx · 8 controls · 5 click handlers · 0 touch/pointer handlers
- [ ] src/components/moments/MomentMedia.jsx · 7 controls · 5 click handlers · 8 touch/pointer handlers
- [ ] src/components/moments/MomentReplies.jsx · 6 controls · 6 click handlers · 0 touch/pointer handlers
- [ ] src/components/moments/MomentWaveform.jsx · 3 controls · 0 click handlers · 2 touch/pointer handlers
- [ ] src/components/moments/MomentsChrome.jsx · 6 controls · 4 click handlers · 0 touch/pointer handlers
- [ ] src/components/playlist/AddToPlaylistPicker.jsx · 11 controls · 10 click handlers · 0 touch/pointer handlers
- [ ] src/components/playlist/PlaylistActionsSheet.jsx · 2 controls · 3 click handlers · 0 touch/pointer handlers
- [ ] src/components/playlist/PlaylistArtwork.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/playlist/PlaylistCard.jsx · 1 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/playlist/PlaylistCollaborators.jsx · 4 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/components/playlist/PlaylistPickerModal.jsx · 6 controls · 6 click handlers · 0 touch/pointer handlers
- [ ] src/components/playlist/PlaylistStudio.jsx · 1 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/components/playlist/studio/FlowArtwork.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/playlist/studio/StudioAddSongs.jsx · 5 controls · 4 click handlers · 0 touch/pointer handlers
- [ ] src/components/playlist/studio/StudioComposer.jsx · 2 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/playlist/studio/StudioDetails.jsx · 6 controls · 3 click handlers · 0 touch/pointer handlers
- [ ] src/components/playlist/studio/StudioFiltersToggle.jsx · 1 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/playlist/studio/StudioHead.jsx · 5 controls · 5 click handlers · 0 touch/pointer handlers
- [ ] src/components/playlist/studio/StudioHero.jsx · 3 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/components/playlist/studio/StudioMatching.jsx · 1 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/playlist/studio/StudioMixFilters.jsx · 2 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/playlist/studio/StudioSuggestions.jsx · 1 controls · 1 click handlers · 2 touch/pointer handlers
- [ ] src/components/playlist/studio/StudioTracklist.jsx · 5 controls · 5 click handlers · 0 touch/pointer handlers
- [ ] src/components/profile/AccountPicker.jsx · 3 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/components/profile/AdminProfileBadge.jsx · 0 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/profile/AvatarPicker.jsx · 11 controls · 11 click handlers · 0 touch/pointer handlers
- [ ] src/components/profile/BannerGallery.jsx · 8 controls · 8 click handlers · 0 touch/pointer handlers
- [ ] src/components/profile/DiscoverPeople.jsx · 9 controls · 6 click handlers · 4 touch/pointer handlers
- [ ] src/components/profile/DiscoverProfileCard.jsx · 7 controls · 4 click handlers · 0 touch/pointer handlers
- [ ] src/components/profile/FollowListModal.jsx · 4 controls · 5 click handlers · 0 touch/pointer handlers
- [ ] src/components/profile/FriendsFamilyProfileBadge.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/profile/GalleryContribute.jsx · 4 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/profile/GiphyPicker.jsx · 9 controls · 6 click handlers · 0 touch/pointer handlers
- [ ] src/components/profile/NoteEmojiPicker.jsx · 5 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/components/profile/NoteReactions.jsx · 6 controls · 5 click handlers · 0 touch/pointer handlers
- [ ] src/components/profile/ProfileAvatar.jsx · 3 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/components/profile/ProfileBannerEditor.jsx · 4 controls · 3 click handlers · 0 touch/pointer handlers
- [ ] src/components/profile/ProfileColorPicker.jsx · 20 controls · 16 click handlers · 4 touch/pointer handlers
- [ ] src/components/profile/ProfileColorWheel.jsx · 3 controls · 0 click handlers · 4 touch/pointer handlers
- [ ] src/components/profile/ProfileComments.jsx · 9 controls · 6 click handlers · 0 touch/pointer handlers
- [ ] src/components/profile/ProfileDetailsEditor.jsx · 1 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/profile/ProfileImageEditor.jsx · 7 controls · 5 click handlers · 5 touch/pointer handlers
- [ ] src/components/profile/ProfileMarketplace.jsx · 1 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/profile/ProfileMediaViewer.jsx · 4 controls · 3 click handlers · 0 touch/pointer handlers
- [ ] src/components/profile/ProfileMotionEditor.jsx · 4 controls · 3 click handlers · 1 touch/pointer handlers
- [ ] src/components/profile/ProfilePlaylists.jsx · 3 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/components/profile/ProfileSong.jsx · 10 controls · 8 click handlers · 0 touch/pointer handlers
- [ ] src/components/profile/PublicNotes.jsx · 20 controls · 17 click handlers · 0 touch/pointer handlers
- [ ] src/components/profile/RestrictedProfile.jsx · 1 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/profile/SettingsSheet.jsx · 6 controls · 17 click handlers · 0 touch/pointer handlers
- [ ] src/components/profile/StatusMessage.jsx · 1 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/profile/TopTracks.jsx · 8 controls · 7 click handlers · 0 touch/pointer handlers
- [ ] src/components/profile/TrackPickerSheet.jsx · 9 controls · 7 click handlers · 0 touch/pointer handlers
- [ ] src/components/search/ArtistRow.jsx · 1 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/search/GenreBrowse.jsx · 7 controls · 5 click handlers · 0 touch/pointer handlers
- [ ] src/components/search/SearchResults.jsx · 1 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/search/SidebarSearchField.jsx · 3 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/search/VinylCrate.jsx · 1 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/search/VinylSleeve.jsx · 1 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/track/HoverTrackMenu.jsx · 0 controls · 1 click handlers · 1 touch/pointer handlers
- [ ] src/components/track/ReportTrackDialog.jsx · 3 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/components/track/SendTrackModal.jsx · 11 controls · 10 click handlers · 0 touch/pointer handlers
- [ ] src/components/track/TrackFavoriteButton.jsx · 1 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/track/TrackLoungeAction.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/track/TrackMenuList.jsx · 1 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/track/TrackOptionsMenu.jsx · 2 controls · 6 click handlers · 2 touch/pointer handlers
- [ ] src/components/ui/accordion.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/alert-dialog.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/alert.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/aspect-ratio.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/avatar.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/badge.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/breadcrumb.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/button.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/calendar.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/card.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/carousel.jsx · 2 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/chart.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/checkbox.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/collapsible.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/command.jsx · 1 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/context-menu.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/dialog.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/drawer.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/dropdown-menu.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/form.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/hover-card.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/image.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/input-otp.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/input.jsx · 1 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/label.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/menubar.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/navigation-menu.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/pagination.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/popover.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/progress.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/radio-group.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/resizable.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/scroll-area.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/select.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/separator.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/sheet.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/sidebar.jsx · 2 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/skeleton.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/slider.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/sonner.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/switch.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/table.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/tabs.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/textarea.jsx · 1 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/toast.jsx · 1 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/toaster.jsx · 0 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/toggle-group.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/toggle.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/tooltip.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/ui/use-toast.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/upload/AlbumMetadataFields.jsx · 3 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/upload/BulkPublicSubmitBar.jsx · 2 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/components/upload/CatalogMetadataPicker.jsx · 2 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/upload/CoverPicker.jsx · 2 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/upload/DuplicateModal.jsx · 4 controls · 4 click handlers · 0 touch/pointer handlers
- [ ] src/components/upload/FileDropZone.jsx · 0 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/upload/MusicVideoPicker.jsx · 2 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/upload/MusicVideoSearch.jsx · 7 controls · 6 click handlers · 0 touch/pointer handlers
- [ ] src/components/upload/PublicSubmitButton.jsx · 1 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/components/upload/ReleaseChecklist.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/upload/UploadBatchProgress.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/components/upload/UploadItem.jsx · 3 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/components/upload/UploadTrackEditor.jsx · 17 controls · 7 click handlers · 0 touch/pointer handlers
- [ ] src/components/upload/YoutubePreview.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/context/LibraryContext.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/context/PlayerContext.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/context/SafetyContext.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/context/UploadContext.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/hooks/use-mobile.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/hooks/use-size.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/lib/AuthContext.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/lib/PageNotFound.jsx · 3 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/main.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/pages/Admin.jsx · 10 controls · 6 click handlers · 0 touch/pointer handlers
- [ ] src/pages/AlbumDetail.jsx · 9 controls · 5 click handlers · 0 touch/pointer handlers
- [ ] src/pages/ArtistByName.jsx · 1 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/pages/ArtistDashboard.jsx · 8 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/pages/ArtistRegistration.jsx · 13 controls · 5 click handlers · 0 touch/pointer handlers
- [ ] src/pages/Downloads.jsx · 17 controls · 14 click handlers · 0 touch/pointer handlers
- [ ] src/pages/ForgotPassword.jsx · 3 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/pages/Home.jsx · 6 controls · 3 click handlers · 0 touch/pointer handlers
- [ ] src/pages/Library.jsx · 27 controls · 16 click handlers · 0 touch/pointer handlers
- [ ] src/pages/Login.jsx · 11 controls · 4 click handlers · 0 touch/pointer handlers
- [ ] src/pages/Lounge.jsx · 19 controls · 16 click handlers · 0 touch/pointer handlers
- [ ] src/pages/Mfa.jsx · 3 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/pages/Moments.jsx · 48 controls · 35 click handlers · 0 touch/pointer handlers
- [ ] src/pages/MusicRequests.jsx · 29 controls · 16 click handlers · 0 touch/pointer handlers
- [ ] src/pages/MyUploads.jsx · 8 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/pages/Notifications.jsx · 9 controls · 8 click handlers · 0 touch/pointer handlers
- [ ] src/pages/OAuthConsent.jsx · 2 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/pages/Ownership.jsx · 13 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/pages/PersonalMix.jsx · 5 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/pages/PlaylistDetail.jsx · 42 controls · 27 click handlers · 0 touch/pointer handlers
- [ ] src/pages/Policies.jsx · 3 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/pages/Profile.jsx · 20 controls · 16 click handlers · 0 touch/pointer handlers
- [ ] src/pages/PublicRecords.jsx · 11 controls · 6 click handlers · 0 touch/pointer handlers
- [ ] src/pages/PublicRecordsIndex.jsx · 7 controls · 4 click handlers · 4 touch/pointer handlers
- [ ] src/pages/RecapPage.jsx · 3 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/pages/RecapPlaylist.jsx · 4 controls · 1 click handlers · 0 touch/pointer handlers
- [ ] src/pages/RecentlyAdded.jsx · 0 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/pages/Register.jsx · 11 controls · 6 click handlers · 0 touch/pointer handlers
- [ ] src/pages/ResetPassword.jsx · 3 controls · 0 click handlers · 0 touch/pointer handlers
- [ ] src/pages/Search.jsx · 7 controls · 6 click handlers · 0 touch/pointer handlers
- [ ] src/pages/SongTransitions.jsx · 4 controls · 5 click handlers · 0 touch/pointer handlers
- [ ] src/pages/Suggestions.jsx · 10 controls · 4 click handlers · 0 touch/pointer handlers
- [ ] src/pages/Support.jsx · 13 controls · 6 click handlers · 0 touch/pointer handlers
- [ ] src/pages/TopCharts.jsx · 2 controls · 2 click handlers · 0 touch/pointer handlers
- [ ] src/pages/TrackDetail.jsx · 6 controls · 4 click handlers · 0 touch/pointer handlers
- [ ] src/pages/UnfinishedUploads.jsx · 16 controls · 8 click handlers · 0 touch/pointer handlers
- [ ] src/pages/Upload.jsx · 20 controls · 8 click handlers · 0 touch/pointer handlers

## Identity and navigation review
Official SVG 930 × 194. Figma 15:102. Preserve text in user data, visibility controls, native dialogs, accessibility labels and external shares.
Search shortcuts and return paths tested with fixtures. Empty Search widths 320, 390, 820, 1440. Light and dark Support and mobile login screenshots reviewed. Production build passed. 145/146 plus isolated Activity rerun passed after loading the brand fixture.
Remaining: audit dynamic assistant and notification copy, custom palettes, authenticated workflows and physical-device behavior.

Source means the component references the shared identity system. Open means no complete verification yet.

|Page|Visual|Brand|Logo|Usability|Navigation|Motion|Responsive|Accessibility|Actions|Performance|
|---|---|---|---|---|---|---|---|---|---|---|
|Admin|Open|Open|Source|Open|Open|Open|Open|Open|Open|Open|
|AlbumDetail|Open|Open|Open|Open|Open|Open|Open|Open|Open|Open|
|ArtistByName|Open|Open|Source|Open|Open|Open|Open|Open|Open|Open|
|ArtistDashboard|Open|Open|Open|Open|Open|Open|Open|Open|Open|Open|
|ArtistRegistration|Open|Open|Source|Open|Open|Open|Open|Open|Open|Open|
|Downloads|Open|Open|Source|Open|Open|Open|Open|Open|Open|Open|
|ForgotPassword|Open|Open|Open|Open|Open|Open|Open|Open|Open|Open|
|Home|Open|Open|Source|Open|Open|Open|Open|Open|Open|Open|
|Library|Open|Open|Open|Open|Open|Open|Open|Open|Open|Open|
|Login|Screenshot|Login|Rendered|Open|Open|Open|390 px|Open|Open|Open|
|Lounge|Open|Open|Open|Open|Open|Open|Open|Open|Open|Open|
|Mfa|Open|Open|Open|Open|Open|Open|Open|Open|Open|Open|
|Moments|Open|Open|Open|Open|Open|Open|Open|Open|Open|Open|
|MusicRequests|Open|Open|Source|Open|Open|Open|Open|Open|Open|Open|
|MyUploads|Open|Open|Open|Open|Open|Open|Open|Open|Open|Open|
|Notifications|Open|Open|Source|Open|Open|Open|Open|Open|Open|Open|
|OAuthConsent|Open|Open|Open|Open|Open|Open|Open|Open|Open|Open|
|Ownership|Open|Open|Source|Open|Open|Open|Open|Open|Open|Open|
|PersonalMix|Open|Open|Open|Open|Open|Open|Open|Open|Open|Open|
|PlaylistDetail|Open|Open|Source|Open|Open|Open|Open|Open|Open|Open|
|Policies|Open|Open|Rendered|Open|Open|Open|390 px|Open|Open|Open|
|Profile|Open|Open|Source|Open|Open|Open|Open|Open|Open|Open|
|PublicRecords|Open|Open|Source|Open|Open|Open|Open|Open|Open|Open|
|PublicRecordsIndex|Open|Open|Source|Open|Open|Open|Open|Open|Open|Open|
|RecapPage|Open|Open|Source|Open|Open|Open|Open|Open|Open|Open|
|RecapPlaylist|Open|Open|Open|Open|Open|Open|Open|Open|Open|Open|
|RecentlyAdded|Open|Open|Open|Open|Search round trip|Open|Open|Open|Shortcut|Open|
|Register|Open|Open|Open|Open|Open|Open|Open|Open|Open|Open|
|ResetPassword|Open|Open|Open|Open|Open|Open|Open|Open|Open|Open|
|Search|Open|Open|Open|Open|Search round trip|Open|320–1440 px|Open|Shortcut|Open|
|SongTransitions|Open|Open|Open|Open|Open|Open|Open|Open|Open|Open|
|Suggestions|Open|Open|Rendered|Open|Open|Open|390 px|Open|Open|Open|
|Support|Screenshot|Light + dark|Rendered|Open|Open|Open|390 px|Open|Open|Open|
|TopCharts|Open|Open|Open|Open|Search round trip|Open|Open|Open|Shortcut|Open|
|TrackDetail|Open|Open|Open|Open|Open|Open|Open|Open|Open|Open|
|UnfinishedUploads|Open|Open|Source|Open|Open|Open|Open|Open|Open|Open|
|Upload|Open|Open|Source|Open|Open|Open|Open|Open|Open|Open|
