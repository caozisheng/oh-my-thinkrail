---
id: submodule-web-updates
type: submodule-design
status: active
title: updates — optional application update capability
parent: module-web
depends-on: [module-contracts, submodule-web-settingskit]
references: [submodule-desktop-fork-update, submodule-desktop-updates]
tags: [ui, updates]
references: [submodule-desktop-updates]
---

## Responsibility

Own one application-update presentation over a local native update authority, the fork's GitHub release
advisory, or a host-owned CLI update lifecycle. The module normalizes those capabilities into one shell hook,
one software-update settings surface, and one durable status affordance without teaching the UI which launcher
is running.

## Boundary

- **Public surface (`index.ts`):** `useUpdates`, `UpdateSettings`, `UpdateReadyButton`, and
  `UpdateInstallSurfaces`.
- **External deps:** React, Remix Icon, `@thinkrail/contracts` types, the sibling store barrel (host notice,
  toasts and the running-work selector), the sibling `settingsKit` barrel (the Settings page, group, row and notice blocks),
  `@thinkrail/ui` `button`/`dialog`/`utils`, and `@thinkrail/locales/react` for every user-visible string.
- **Forbidden:** `panels` imports (the Settings catalog, defaults and saving stay there); Electron/Electrobun
  imports; server/shared/transport imports; launcher-name checks;
  renderer-selected feed URLs; update check/download/install logic; browser-supplied shell commands, paths,
  channels, versions, or URLs; draft saving, input protection, renderer preparation, or any second native
  restart-consent step. The web asks once before dispatching install when known agent work or terminal
  processes would be interrupted. Cancel leaves native readiness and the current work unchanged; confirmation
  explains tasks end without automatic restoration. Every install entry point uses this same action.

The optional frozen `__THINKRAIL_NATIVE_UPDATES__` bridge remains the native authority. Its adapter subscribes
before its initial read, accepts monotonic revisions at one ingestion point, and wraps rejected requests with the
phase that failed. Native snapshots remain shell-local and never enter Zustand. Checks expose **Download** for an
available release. While it downloads, the bar shows a percentage when the native state carries `progress`
and is indeterminate when it is null; a `preparing` state shows a distinct **Preparing update** phase.
Electrobun 2.0.8 reports neither, so a download there is one indeterminate bar until the ready state exposes
**Install & Restart** ([[submodule-desktop-updates]]). Closing Settings is the deferral action. Disabled/source native state exposes no section.
The UI calls the packaged `canary` identity **nightly** without changing feed selection.

Windows fork installer updates check GitHub Releases and expose the verified version in the same settings
surface. The user starts download and installation with **Install update**; the installer runs after
coordinated shutdown, with confirmation first when active work or terminals would be interrupted. A fixed
release-page fallback remains available. Release-note links route strict fork versions to the fork
repository, while ordinary upstream version links retain their existing repository.

The optional host snapshot arrives through the versioned wire and is synchronized in the store. It remains
visible through a temporary disconnect and the next welcome replaces or clears it. Current hosts expose
available/running/succeeded/failed state and one **Run Update** action; the action sends an empty version-gated
request and the host alone chooses and runs its update command. Success still asks for a manual host restart.
Older hosts retain fixed `thinkrail update` guidance. No command text or arbitrary diagnostics cross the wire.

A present native bridge always wins over host state: while its capability is resolving it shows nothing, and
when it reports `disabled` it hands the slot to the fork advisory (below) — never to the host. With no usable
capability, the Updates settings section and affordance are absent. The topbar remains a path back to Settings
throughout actionable native, fork, and host phases, not only after a package is ready.

## Fork release updater

The second native capability is the optional frozen `__THINKRAIL_FORK_UPDATES__` bridge
([[submodule-desktop-fork-update]]), read as its own source `"fork"` with the same subscribe-before-read and
monotonic-revision ingestion. Precedence is native → fork → host, and a present bridge claims its slot: a
native surface that reports `disabled` hands the slot to the fork, never to the host, so one launcher can
never show another's lifecycle. Resolving or disabled fork state shows nothing.

The fork source is the working surface of a Windows fork build, where the Electrobun feed is empty. It
presents current version, up-to-date and checking status, an explicit **Check again** action, and an
**Install update** action when the exact installer asset is available. The desktop downloads the
versioned Windows ZIP, verifies its GitHub SHA-256 before extraction, and launches setup after coordinated
shutdown. If known agent work or terminal processes would be interrupted, the same confirmation surface
used by native updates asks before dispatch. Download or handoff failures stay visible with a retry path;
the fixed release-page link remains a secondary fallback. The topbar chip appears while a release is
available or an install attempt needs attention. Its strings live in `updates.fork.*`.

Optional fork progress shows received/total bytes, percent, source attempt and extraction phase. Older
snapshots retain their generic download text. The release-page action remains available during a
download so a slow connection does not trap the user in a busy card.

The fork failure snapshot may include a closed `failure` reason for timeout, network, checksum, storage
or extraction. The settings surface translates that reason; older snapshots without it retain the generic
download/install explanation. No raw native diagnostic, download URL or filesystem path crosses the bridge.

## Settings section

`UpdateSettings` is the Updates section Shell injects into Settings, built from [[submodule-web-settingskit]]
blocks like every other section: a page titled with its nav name (the native or host description under it), a
**Software updates** group, and one row whose id is the literal `software-updates` — the catalog entry in
`panels/settingsCatalog.ts` it must match, so Settings search and the palette jump to it (this module never
imports `panels`; the Settings search drift check keeps the two in step). The row's label is the status title;
its description holds the detail, the progress bar and label, the inline error (`role=alert`), the version
line and, when ready, the deferral note. Its actions are size-`m` buttons in phase order, each with an
explicit `tabIndex`: the row itself is the walk's stop and they are its buttons (→ walks them; Enter presses
the only one, else lands on the first — [[submodule-web-settingskit]], *The walk*). The last-install
failure callout, the fixed host guidance and the host restart guidance follow the row as notices.

## Native install journey

`UpdateInstallSurfaces` is mounted once by Shell and is the only part that pushes toasts or calls
`dismissInstallResult`. The dialogs are props-driven and live in the main bundle. That matters because
the host socket closes during shutdown while the RPC bridge keeps working, so nothing they use may be a
lazy chunk. All wording is web-owned and lives in `packages/locales/en.json`
(`updates.install`, `.log`, `.result`, `.recovery`, `.cause`); desktop sends only data.
- **While `installing`:** a dialog that can't be dismissed. It shows the four steps (prepared, stopping,
  handoff, restarting) as a determinate bar, says up front that ThinkRail will close
  and reopen, and offers a log console with **Copy log**. The console translates each structured log
  event and source label; only `diagnostic` events, which hold raw SDK or helper errors, appear verbatim. It has no Cancel: Install & Restart was the
  consent, and quit stays coordinated. It closes as soon as the state leaves `installing`, so an error
  never traps the user.
- **`lastInstall: installed`:** one success toast with **Details**, then an immediate dismiss. Details
  opens from the web's own snapshot and shows the saved log plus **What's new**
  (`releases/tag/v<version>`).
- **`failed` / `unreported`:** a failure dialog, the Settings callout and the topbar chip "Update
  didn't install" stay until dismissed or retried.
  - The cause comes from the pure `installFailureCopy`. It is platform-neutral because this module
    doesn't detect platforms, and the raw installer text appears only in the console.
  - Recovery follows the live state rather than assuming the package survived the rollback: **Try
    again** when `ready`, **Download again** when `available`, **Check again** otherwise, and a
    disabled progress label while work runs. **Later** dismisses.
