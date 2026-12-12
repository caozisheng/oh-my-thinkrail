---
id: submodule-desktop-updates
type: submodule-design
status: active
title: Native desktop updates
parent: module-desktop
tags: [desktop, updates]
---

## Responsibility

Own the native desktop updater as one controller: forward-only eligibility, background checks, explicit
full-package download, bounded check retry/scheduling, state snapshots, the explicit install/restart handoff,
and the durable report of how that handoff ended after the relaunch. The controller is the sole owner of
Electrobun's status callback. It projects the callback into available, transfer, preparation, ready, and
installation phases, plus install steps and the post-relaunch result. Electrobun single-flights each SDK
operation, while the controller keeps only the cross-operation sequencing needed to prevent overlaps.

The independent fork's Windows installer advisory belongs to [[submodule-desktop-fork-update]]. When a
packaged Windows x64 stable build uses the fork feed, its validated feed policy wraps this same native
controller and guards its manifest, archive URL, and commit ancestry before download. The separate fork
installer bridge remains responsible for its checksum-verified installer handoff; ordinary upstream feeds
continue to use the native controller directly.

Feed provenance is an adapter concern: once an offer passes the applicable upstream or fork policy, the
controller exposes the same typed availability, download, preparation, install, and journal states. The
renderer and the controller do not branch on repository identity or infer which archive source was used.

## Boundary

- **Public surface:** Electrobun update-controller and quit-coordinator construction, plus
  `readPendingInstallVersion` for the startup splash, are exported only through `index.ts`. The pure
  controller, enablement policy, journal store, dependency shapes, and lifecycle implementation stay internal.
- **Allowed deps:** the type-only native update contract from `@thinkrail/contracts`, `electrobun/main` in the
  SDK adapter, shared's `CodedError` classifier, and injected
  clocks/randomness/fetch/lifecycle callbacks in pure policies and the controller.
- The SDK adapter may also make one read-only Bun FFI call to Electrobun's core library to classify a
  metadata configuration failure; fork-feed validation remains in the injected policy.
- **Forbidden:** web or server imports; renderer-selected feed URLs; host wire methods; release publication,
  signing, or authentication; draft persistence; shutdown ownership; a second SDK subscription.

Only packaged supported stable/canary builds whose release metadata supplies a nonempty HTTPS updater base URL
enable the production adapter. Electrobun's native updater is stricter than that check: the base must be an
HTTPS directory URL with no credentials, query or fragment (it appends
`/<channel>-<platform>-<arch>-update.json?<nonce>` itself), so a query-signed base would pass enablement
and be rejected when the updater is configured (`InvalidUpdateUrl`), which disables updates as described
next. HTTPS redirects are followed, including to another host, which is how GitHub release assets are
served; a redirect to plain HTTP is refused.

**An updater that cannot be configured disables updates; it never stops startup.** Electrobun 2.0.8's
`Updater.getLocalInfo()` configures the native updater on first use and throws when that fails. The core
rejects more than a broken bundle: a stable or canary build on Windows or Linux whose install directory is
not `<data root>/<identifier>/<channel>/app` (`UnmanagedUpdateDirectory`), which includes a data root
reached through a symlink, because the core compares the symlink-resolved executable path with the
environment's unresolved `LOCALAPPDATA` / `XDG_DATA_HOME` / `HOME`; a missing home (`UpdateHomeUnavailable`);
an invalid feed URL. The adapter catches the rejection, reports it under the `updates` scope and builds a
disabled controller from the launcher's own version and channel, so the app runs and Settings shows no
update section. The SDK's error carries no cause, so the adapter reads the core's
`electrobun_core_last_error` through Bun FFI for the console line; that private symbol is a mirror tracked
in [[electrobun-compatibility]]. Such an install stops updating until it is reinstalled in place.

A disabled controller never touches the journal, so on this path the adapter settles it first: a `pending`
journal left by the build that installed this one becomes `resolved` by the rule below for a missing
reconciliation (`installed` when the running version is its target, otherwise `unreported`). The splash
reads the journal before that, so the first launch after the update still says "Finishing update to X…"
and later launches say "Starting ThinkRail…". Post-mortem: the first version of the fallback left the
journal `pending` for good, so every later launch showed the update splash. Packaged metadata is the sole feed authority; renderer input and a duplicate
application feed constant are forbidden. Development and ordinary artifact seams remain disabled. Tests inject an
updater dependency into the controller rather than altering production feed selection.

Manual actions acknowledge immediately while work continues through state revisions. Automatic checks start
after desktop readiness, repeat on a jittered six-hour cadence, and retry transient check failures within a
bound; they never start or retry a download. A newer unprepared offer becomes `available`, **Download** owns
transfer and preparation, and only a matching newer `updateReady` result becomes `ready`. Electrobun 2.0.8's
native updater reports a download as `download-starting`, `downloading` and `download-complete` with no
progress, so the state stays `downloading` with a null `progress` until the package is staged: the UI shows
an indeterminate bar, never a percentage or a separate preparing step. The controller still maps
`download-progress` and the patch and decompression statuses the SDK's status type declares (transfer
reaching 100% is `preparing`, not readiness), which 2.0.5 emitted and a later release may again; that path
is covered by tests but dormant on 2.0.8. A failed native operation resolves its SDK call and leaves the
cause in `updateInfo().error`, so the controller reads that field after every call instead of relying on a
rejection. The SDK's `Updater` facade exposes no operation to cancel an in-flight download or discard a
prepared package (the native core has one, unexposed), so while the app
remains running, transfer and preparation continue to completion or error; closing Settings only defers
installation. The UI must not claim cancellation while native work continues. Errors retain the failed phase so retry repeats the intended
operation, while a prepared package survives unrelated check failures. **Install & Restart** applies that package
without re-fetching the feed; Electrobun's native helper owns final payload validation during handoff.

## Windows fork native-feed qualification

The packaged fork feed is exactly the repository's HTTPS `releases/latest/download` endpoint. Only
Windows x64 stable can enable it, and source/artifact seams remain disabled. Before accepting an SDK
offer, validate the native manifest against that offer's version/hash, app identity, channel, target,
deterministic full-archive filename and full fork commit. A valid fork version carries the commit's
first eight digits. Compare numeric base versions without treating a SHA as semver. A candidate must
have a nondecreasing base and a different commit proven ahead by GitHub's full-commit compare API;
diverged/behind/unknown candidates and check races fail closed. Only that verified version passes the
controller's injected eligibility predicate. The SDK retains its checked manifest for download. Because
2.0.5 does not expose that manifest, the single status callback guards its actual full-archive URL
synchronously before fetch. Patch attempts are vetoed into the SDK's full-bundle path. A cached ready
record is not exposed until a guarded full preparation has completed in this process; rejecting its
cached completion makes the SDK replace it through the same guarded full download. This avoids trusting
a second fetch to prove which archive the SDK retained.

Automatic download starts once per verified offer after check completion; failures require a manual
retry. Transfer and preparation still belong entirely to Electrobun. Installation never starts automatically.
Ordinary stable builds keep the feed empty until published Windows A→B and failure qualification passes.
Build-only qualification mode may package this exact feed for disposable qualification artifacts; it is
never a renderer/runtime override. Runtime SDK downloads do not claim SHA-256 validation or signing.

Electrobun 2.0.8 moved network requests and prepared state into the native core. Its
`UpdaterClient.notify` catches listener exceptions; those callbacks cannot veto a download. The
2.0.5 fork policy and its unit tests remain dormant qualification code, not evidence of a working
2.0.8 download guard. The old `test:updater-sdk` probe is removed: it mocked JavaScript fetch/quit
while configuring no real core, so it failed before its guard assertions. Release collection and
publication instead require an empty feed in the real archive metadata. Do not enable the native
fork feed until a core-supported validated-manifest/eligibility seam and published Windows A→B and
failure qualification establish the guard. This adds no replacement downloader or native mock.

## Install attempt and result

One install attempt spans the whole coordinated handoff, not the first SDK call. The native updater asks
the `before-quit` handlers for approval before it arms its helper, and the quit coordinator's
first `applyUpdate()` is always vetoed so the host can shut down; the SDK reports that veto as an `idle`
status, not an error. It resolves to whether shutdown
started, and that decides whether the attempt continues. Only the process exiting or a terminal error
ends a continuing attempt.

During the attempt, `installStep` follows the SDK statuses: `stopping` from acceptance, `handoff` at
`applying`, and `restarting` at `launching-new-version`. The bounded `log` records structured events, never
wording: the steps, plus how long host shutdown took. The only free text is a `diagnostic` event carrying
an SDK or helper error verbatim. Any `error` status, including the second handoff's helper-start failure, ends
the attempt as an `install` failure. A handoff that never started shutdown fails with the SDK's error,
or else "couldn't start the installer". The SDK delivers the final two transitions and then quits in the
same poll tick, so their pushes are best-effort.

Electrobun's native helper has no UI and writes only a final result, which the SDK reconciles once
after relaunch and immediately marks observed. ThinkRail therefore keeps one validated, bounded
`update-journal.json` in userData with two states:
- **pending.** From/to version, start time and log. Written synchronously at `launching-new-version`,
  the checkpoint after the helper is armed. A write failure stays local, outside the SDK's cleanup
  path.
- **resolved.** The `lastInstall` result. It is rehydrated on every launch until dismissed.

After a relaunch, reconciliation becomes `lastInstall`:
- `complete` → `installed`.
- "failed during <phase>" → `failed`, with the phase and the raw cause. This parses the SDK's
  message (unchanged from 2.0.5 to 2.0.8), with a raw fallback.
- A pending journal contributes the from-version and the log. An upgrade from a build without the
  journal reports a null from-version and an empty log.
- A pending journal with no reconciliation within 5 s resolves as `installed` if the running version
  is its target, otherwise `unreported`.

Accepting a new attempt clears the previous result, and `dismissInstallResult` clears it on request. A
rollback can only be reported when the restored build has this journal; older builds relaunch
silently.
