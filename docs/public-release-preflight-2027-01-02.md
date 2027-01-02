# PUBLIC Music — Pending release preflight
As of 2027-01-02T14:52:48.907Z, no publication was attempted. Base44 lists main as the sole active branch. Its general app status says ready, version eaa7e418baba939455dded385c0780ef0f1170de, but that is not evidence of a newly built or deployed checkpoint. Latest checkpoint and last deployment are Release 106, checkpoint 6b370c669a3c613d1b5a9aa4, commit 7352212f74a4a01b1691bc7730d7ea143b81fd18, deployed 2027-01-01 02:16:50 UTC. Latest workspace subscription check 2027-01-02 13:18 UTC inactive. Do not publish a source-only candidate or assume this status equals a successful build.
 
## Current focused regression results
Nine exact current test files rerun together with their current source dependencies in an isolated local Node environment. Final result 64/64 checks passed. An initial local dependency omission (noteReadRetry.js) was resolved by reading the exact source and rerunning; no app defect inferred. This is not a full build or device test.
- tests/avatar-error-scope.test.mjs (5)
- tests/overflow-text-visibility.test.mjs (6)
- tests/profile-privacy-quota-scope.test.mjs (8)
- tests/profile-privacy-recovery.test.mjs (6)
- tests/artwork-palette-scope.test.mjs (6)
- tests/picker-recovery.test.mjs (7)
- tests/shelf-motion.test.mjs (6)
- tests/shelf-rapid-scroll.test.mjs (3)
- tests/playback-seek-gesture.test.mjs (17)

## Release gates after entitlement is active
1. Reconcile exact current main source, including every saved post-106 change and recorded rollback. Freeze the candidate temporarily. Check for conflicting edits, unexpected entity/authorization changes, and stale test assertions against approved UI decisions.
2. Run npm test (tests/run-all.mjs discovers every .test.mjs), npm run build, and review lint/typecheck with existing baseline. Resolve real failures before continuing. Do not silently skip failed applicable suites or relax assertions solely to make tests pass.
3. Create named checkpoint only when entitled, wait for its own preview_status=ready, verify candidate commit/build identity and current editor source. A generic ready response is not proof. Retain the Release 106 rollback.
4. Use NOVA's authorized test account, not owner data, for browser verification: Home and Search moveable dock and grip, no content shove, clear glass and halo; mobile/iPad/desktop orientations; mini player/duration, queue, Flow and song reactions; genre/album/artist routes; personal library and private metadata; Moments creation, lyrics, note reactions, approved shared picker; profiles/avatar crop/palette/account switch; pet hatch in isolated test account, rare species poses, account-scoped persistence, top-dock flight/roost, snow no device tilt. Keep approved original Moments cards and genre style. Do not alter the owner's pet.
5. Test synthetic/rights-cleared authorized media and ordinary account access with credits available. Confirm authorized public/private source scopes, secure signer, queue, playback rate/pitch, transitions, background audio and TV controls. No external protected audio fetch, no bypass, no expense. Physical device behavior must be marked unverified unless actually tested.
6. Verify privacy/block/revocation boundaries, uploads/remove-from-library distinction, no authorization relaxation, no exposure of private data, and safe rollback. Verify NOVA access remains limited to authorized accounts. Don't restore removed Messages, karaoke, or screenshot UI.
7. Publish only the exact tested checkpoint after all applicable gates pass, confirm last_deployed_at and production version, then verify ordinary intended journeys. Report what is actually live and any physical-device or provider limitations. On regression, use the known-good release and preserve saved source; do not blindly revert user changes.
 
## Open priorities
- Restore subscription/access before build and protected playback verification; no paid upgrade has been authorized.
- Pending source includes many narrowly tested improvements, especially navigation, halo, snow, pets, and reliability. Prioritize consolidation and real verification over further speculative visual changes.
- Genre audit remains ongoing across all categories: 1,535 of 8,664 independently verified; 1,541 historical verified corrections, 574 Other. Exact recording evidence only.
