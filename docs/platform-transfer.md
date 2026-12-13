# PUBLIC operator transfer

Keep PUBLIC_TRANSFER_LIVE unset pending isolated staging review. This changes PUBLIC application roles. Workspace ownership, billing, hosting, domains, provider accounts, licensing contracts and copyright assignments are separate work.

## Provisioning

Verify the owner independently. Never infer it from an admin role. Provision one PlatformControl row with a random UUID revision and a ledger string containing {"owner":"VERIFIED_ACCOUNT_ID","pending":null,"history":[]}. Set PUBLIC_CONTROL_ID to the row ID. There is no client bootstrap.

PUBLIC_IDENTITY_KEY and PUBLIC_RIGHTS_KEY each hold a distinct base64 encoded raw 32-byte Ed25519 public key. Use separate trusted identity and rights reviewers. Keep private keys outside PUBLIC and its browser. Verify direct row access fails for every client role including admin. Verify conditional updateMany on id and revision allows only one winner, SDK role changes work, stale sessions lose privileges and account deletion is blocked for both parties. The onboarding follow initializer expects the official social account to remain an admin. Resolve that dependency before transferring from that identity. Verify catalog access and playback on devices. Archive revisions externally. The embedded history can be changed by infrastructure operators. Monitor record size.

## Approval

Open Admin → Settings → Platform ownership. Enter a standard user ID and non-sensitive legal case reference. Share /ownership independently with the recipient. Offers expire in 72 hours. Acceptance starts a 24-hour hold. Either participant can cancel before application. The owner must return to finalize.

The JSON challenge contains scope, control ID, revision, action, actor ID, owner ID, recipient ID, case reference and issuance time in milliseconds. Verify these against a trusted independent case and environment. Require fresh identity checks and MFA for the actor, confirm recipient control and eligibility. Never sign a challenge solely on applicant instructions. Sign the exact UTF-8 text without a trailing newline using Ed25519. Return a base64 signature only to the verified actor within ten minutes. A separate legal reviewer signs the same final challenge after confirming catalog scope, rights, restrictions, legal obligations, consents and license continuity. Withhold clearance for unresolved items. Retain evidence independently using the case reference.

Only set PUBLIC_TRANSFER_LIVE to enabled after staging and review. The grant and demotion are sequential. Other admins retain their roles. Track, playlist, uploader and playback records remain unchanged.

## Interruption

Disable finalization. Never replay a locked handoff. Review both effective roles and sessions, the control revision and independent evidence. A roles_restored event means compensation succeeded but review remains required. Restrict privileged operations if both accounts retain access. Reconcile the ledger with the independently verified outcome, preserving history and appending a reviewed recovery event with a new revision. Verify both sessions, ownership, onboarding, catalog permissions and playback before reopening. No automatic unlock is provided.