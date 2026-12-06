---
id: submodule-desktop-fork-update
type: submodule-design
status: active
title: Fork release updates
parent: module-desktop
tags: [desktop, updates]
---

## Responsibility

Watch the independent fork's GitHub Releases for a newer Windows desktop build, download its published
installer, verify the release SHA-256, and hand off to the native Windows installer. This uses the fork's
ordinary installer path rather than Electrobun's in-place updater, so it does not depend on Authenticode
signing or the native updater feed qualification ([[module-ci-release]]).

## Boundary

- **Public surface (`index.ts`):** `createForkUpdateController` with its dependency and controller types,
  `fetchLatestForkRelease`, `forkUpdatesEnabled`, `createForkUpdateAdvisoryStore` /
  `FORK_UPDATE_ADVISORY_FILE`, `downloadForkInstaller`, `launchForkInstallerAfterExit`, and the pure
  `shouldNotify` rule.
- **Allowed deps:** the type-only `ForkUpdateBridge` / `ForkUpdateState` contract, the sibling
  `errorReporting` helper, shared's `CodedError` classifier, Bun/Node, and injected
  clocks/randomness/fetch/process lifecycle callbacks.
- **Forbidden:** web or server imports; the Electrobun updater, its feed, and its journal; host wire methods;
  renderer-supplied URLs or paths; running a downloaded installer before validating its release identity and digest.

Only a packaged stable Windows x64 build outside the desktop artifact-test seams checks at all; source,
browser, CLI, and development hosts never issue the request. The check is a single unauthenticated
`releases/latest` read with a five-second timeout after window readiness, then on a jittered six-hour
cadence. The release must contain the exact versioned Windows installer ZIP and a valid SHA-256 from
GitHub's asset digest or the release's `SHA256SUMS`. A newer offer can be installed from Settings; the
ZIP is downloaded to a bounded temporary path, verified before extraction, and its stable setup
executable is launched only after ThinkRail's coordinated shutdown. Every failure leaves the offered
version available for retry and never executes unverified bytes.

Each transfer has bounded header and idle-read deadlines as well as a total deadline. A failed direct
transfer retries once with a fresh request, then may use the same fixed GitHub download mirrors as
rimeterm. Mirror fallback requires the SHA-256 obtained directly from GitHub's asset metadata; checksum
documents are fetched only from GitHub, never from a mirror. Every attempt starts a fresh partial file,
and size/hash verification still gates extraction. Network timeout, network failure, integrity mismatch,
local storage failure and extraction failure are projected as closed, translated error reasons; raw paths,
URLs and third-party error text stay outside the bridge and analytics properties.

## Version verdict

Fork tags are `vX.Y.Z.<fork sha8>` and the running build carries the same identity, so the comparison is
that triple plus the sha: a larger base is an update, a smaller base is ignored (never a downgrade), an equal
base with a different sha is an update (a re-published rebuild), and an equal base with the same sha is
current. A tag outside the strict pattern is no answer at all. The check selects the exact Windows
installer ZIP for the validated version, so Linux CLI binaries attached to the same `vX.Y.Z.<sha8>` Latest
Release are ignored ([[module-ci-release]]). Standalone Linux CLI Releases use `cli-v…` tags and are
never marked latest, so they never reach this check. Asset URLs are composed locally from the validated
tag and expected filename; response URLs are not trusted.

## Notification and memory

One native OS notification per discovered version, only while the window is unfocused: a focused window
already shows the Settings card and topbar chip, so a notification there would be noise. The announced
version lives in `<userData>/fork-update-advisory.json` and an unreadable file simply forgets, which can cost
at most one repeated notice. Notifications carry no click action; the card and chip are the entry points.

**Deferred:** native in-place Electrobun updater enablement, a macOS/Linux fork desktop build,
notification click-through, and a user setting that disables the check.
