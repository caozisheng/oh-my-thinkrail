---
id: thinkrail-workspace
type: system-design
status: active
title: ThinkRail workspace
references:
  - architecture
  - module-web
  - submodule-web-shell-layout
  - module-desktop
---

## Functionality

Recalled multi-line prompts retain native Up/Down caret movement between lines. History recall
steps older only from the first line and newer only from the last; Up on the oldest prompt keeps
the caret in place. The composer owns this local interaction through its existing recall ref and
parent-owned draft, without adding host state or wire fields.

Settings → Providers → Subscriptions and the onboarding Connect flow expose `pi`'s built-in Google AI
Ultra plan (`google-ai-ultra`) alongside the `google` API key action when both are unconfigured,
matching the other subscription rows and omitting a duplicate standalone `Google` entry from Available
only while paired. When `google` is already configured, `Google AI Ultra plan` offers Sign in only;
when `google-ai-ultra` is already configured, `Google` stays available as a standalone API-key row.
In the Connect provider picker, search matches either the subscription row (`google-ai-ultra`) or its
paired companion (`google`), and Settings search indexes `google` and `gemini` under Subscriptions.
Signing in uses `pi`'s OAuth flow and shows Google's Unpaid Services terms notice in the Connect
dialog, while the paired API key action opens `google`'s masked API-key login without that notice;
stored `pi` sign-ins surface `Google AI Ultra plan` under Signed in and offer its Gemini models with
the Gemini vendor glyph across model picking, defaults (`gemini-helium`), cheap one-shot selection
(`gemini-3.5-flash-lite`), and subagent delegation.

Bundled extensions use public SDK 1.1 for shell contributions, tool presentation, history and queries.
Standalone package regression covers Tomato's server-only skills alongside the seven web halves.
The SDK-only questionnaire renderer retains the fork's v112 Discuss capability floor.
The host composes the Web access CIDR-list adapter through the extension's exported factory so parent and child sessions retain
the saved trusted-network settings. Mermaid presentation lives in shared resource renderers; chat
retains its local KaTeX math support. A single Escape closes the Resources card and its row preview.
Web access reads CIDR settings when pi loads each parent or child factory: an active turn keeps its
snapshot, settlement reload adopts saved ranges, and an idle refresh revokes removed ranges.
Tomato's skill discovery verifies that the descriptor resolves its owning package's manifest,
independently of whether distribution uses a package name or an owner-relative specifier.
Upstream CLI installation uses install.thinkrail.ai; fork desktop feeds remain explicitly stamped
from this repository and fork CLI releases still require manual replacement.

Browser regression coverage checks resource-card preview cancellation with a controlled clock, so
Escape and outside presses are verified before the delayed preview can run even on busy CI hosts.

The in-process engine uses pi 1.11.0. Chat attachments, tool links, artifact attribution and Session
Insights preserve literal leading `@`, Unicode spaces and file-name fragments while existing-file
lookup follows pi's fallback rules. Fork builds retain 1M custom-model context defaults and unsigned
manual Windows Desktop / Linux CLI releases; upstream Apple/Azure signing entrypoints remain
restricted to the upstream repository, with no telemetry keys or uploads in fork recipes.

Russian projectless-chat actions, continuation messages and model search use the bundled locale.
Welcome setup badges and branch-card captions wrap within their columns; welcome cards can grow
vertically so longer translations remain readable without covering icons or remote status.

Manual Settle can park a workspace with already-observed unread results or paused questions. It
receipts only the completions and questions present at the click; unseen work or active execution,
compaction and input admission block settlement. Settled open questions stay quiet in collapsed
project rollups but still prevent bulk removal. The foreground rail marker also stays quiet when its
question was confirmed at manual settlement. Mark as unread restores the active workspace.
Composer sends remain cancellable while settlement hooks run, and queue edits preserve input identity,
images and order without repeating transformations. Withdrawn review fixes restore their drafts.

Open PR from the topbar or Plan offers default-off CI monitoring and automatic merging for non-draft
GitHub PRs. A confirmed created/updated PR hands the request to shipping-a-pr in the existing workspace
chat; compare and push-only outcomes cannot start it. Issue implementation opens a dialog with the
same delivery intent after implementation, included in a new session's initial host prompt and in
recovery startup. The agent repairs branch-caused CI failures, honors required reviews and protections,
and verifies that the checked head was merged before reporting completion.

ThinkRail hosts the in-process pi agent and exposes one web client through its CLI and desktop
launchers. The architecture and module specs define each package's responsibilities and dependencies.
The web chat renders streamed Markdown incrementally while preserving parity with a fresh full-text split.
Markdown file previews and rendered document diffs support inline, display and fenced LaTeX through
locally bundled KaTeX. Formula errors retain readable source, ordinary code stays literal, and display
formulas keep source-line anchors and remain whole when review cards divide the document. HTML is
sanitized before formula generation. Session messages also render inline, display and fenced LaTeX
with local assets; their incremental lexer keeps display formulas intact across streaming updates,
including LaTeX `\(…\)` inline and `\[…\]` display syntax recognized before Markdown escaping,
including blank lines and nested containers. Chat raw HTML remains disabled. Notebook Markdown inherits
the shared renderer's math defaults while retaining its own image/link and raw-HTML policy.
Review split protection reads code, table and math ranges from the rendering grammar, including
formulas nested in lists and blockquotes.
Dialog widths and text-field chrome use shared UI size presets.
Clearing Find in Files invalidates the active request so late replies cannot revive it or discard a newer
search. Git-backed search preserves leading U+FEFF characters in paths and content, treating a leading
file BOM as encoding metadata only on the first line. Reverting a large deleted hunk reconstructs the
line sequence without spreading it into function arguments.
Workspace rows display the Git branch beneath a differing display name; the two-line row fits its density height without extra vertical padding.

The Context tool shows the active chat's live context-window breakdown, its largest contributing
items, free space and auto-compaction threshold. The chat header opens it, and eligible chats can
be compacted there. Context sits beside TODO List in Balanced and Portrait and remains available as
an unplaced tool in Focus and Review, alongside the fork's existing tools.

An idle chat composer collapses into an island showing the model and current background activity.
Resources can be inspected through the chat's background-work card, a layout tool, or preview and kept
detail tabs. Balanced places Resources beside Context and TODO List while retaining the Issues tool;
other presets can reveal it through their existing tool controls. Settings controls composer collapse
and card placement. Ukrainian is available in the bundled language catalog.
Appearance settings include a five-step interface-density control for pane, menu, list and settings
rows; it changes spacing without changing text size and persists per client.
The topbar uses a 20px OMT mark and keeps the project and delivery context on one line; the Resources roster puts
subagents first with collapsible sections and compact sentence-case rows. The model effort indicator
renders on the island frame. The JetBrains Central adapter now resolves and invokes the renamed Air CLI
through its verified executable identity.
Opening a history chat focuses its composer; a focused working island keeps its send options
discoverable even with an empty draft. Completed results retain their chat-tab unread marker until
seen, including while a floating Resources card covers the latest edge. Projects rows mark only
foreground pending input, so an unread completion alone never lights that rail.

Models defined in `models.json` default to a 1,000,000-token context window when `contextWindow` is
omitted, including existing and externally generated definitions on any supported API. Explicit model
windows and `modelOverrides` retain their priority; built-in catalog models retain their own metadata.
The saved server's per-model context control can adjust or reset the window through pi's shared file;
resetting restores the declared window, or 1M when none is declared. First imports still persist an
editable 1M override when the server reports no limit.
The direct-file integration fixture loads its model definitions after workspace setup and settles
pi's local metadata refresh before checking catalog and new-chat windows across launcher modes.

Packaged desktop updates use Electrobun's native updater when its stamped HTTPS feed can be configured.
Electrobun 2.0.8 metadata failures are reported and degrade to a disabled update surface so startup still
completes; a pending install journal is settled on that fallback. Windows x64 stable fork builds can use
the fork feed policy, which validates release identity and commit ancestry before allowing the native
controller to download, while the separate fork installer path remains responsible for its checksum and
installer handoff. Update controllers own native lifecycle and journal state; web controls only render typed
snapshots and request check, download, or install actions.

The desktop shell uses native window chrome where the platform supplies it: macOS keeps the system traffic
lights, Windows renders caption controls in the web header while retaining native resize and system-menu
behavior, and Linux keeps window-manager decorations. Desktop attention notifications use the native
notification bridge; on macOS, banners are suppressed while ThinkRail is the active app.

Settings → Connection and sharing keeps each available LAN, Tailscale IP and MagicDNS URL readable
and provides a Show QR code button beside it. Its popover encodes that exact host URL for another
device to scan, supports keyboard activation and Escape dismissal with focus returning to the button,
and fits a phone-width viewport. English and Chinese labels come from the shared locale catalogs.

The desktop remembers page zoom between reloads and launches, bounded to 50%–200%. Settings →
Appearance exposes Interface zoom controls when the native bridge is available; shortcuts, wheel,
pinch and palette changes also show a resettable zoom notification.

The web workbench offers Balanced, Focus, Review, and Portrait layouts in Settings → Layout.
Portrait keeps one center group above a full-width bottom tool pane, with no side panes. Its bottom
toolbar switches among Projects, Files, Specs, Issues, TODO List, Review, and Artifacts; a separate
terminal slot starts folded. Applying a preset preserves open resources and remaps retained workspace
views atomically. The current frame and default selection belong to each frontend surface and survive
reloads; selecting Portrait is explicit and does not depend on viewport orientation.
Portrait's built-in name and description render through the shared locale catalog; its English keys
follow the catalog's sorted order, and custom preset names remain user data.

Opening a project by path accepts a folder on the computer running ThinkRail; `~/` names that
account's home folder. A bare `/skill:<name>` prompt keeps the skill command as its title even when
followed by whitespace or newlines. On Windows, local speech uses an ASCII short path or a temporary
hard-link alias when the model's path contains non-ASCII characters.

Settings → Extensions presents one Installed list with details, a Discover tab and an Advanced view
for loose extension files. Add extension selects Discover, where searchable community listings share
a single safety notice and an always-available Install from a link action. The install dialog previews
the source and allows trusted project scope for pi packages; ThinkRail extensions install globally.
Skills from other agents live on Settings → Skills; pi's built-in MCP
client and tool search live under MCP servers → Engine features. Web access retains its validated
trusted CIDR editor in its extension details, gated by the fork's CIDR-setting protocol capability.
MCP user-list reads and mutation snapshots share the current connection key so stale replies cannot
replace newer state or leave a successful write displaying an earlier read error.

## Boundaries and design

Exposing `google-ai-ultra` removes the upstream hidden-provider filter and `ModelRuntime` guards from
`packages/server` without adding wire fields, protocol versions, or a second credential store.
`providerStatus` and `providerLogin` pass through `pi`'s `ModelRuntime` directly, and `pi` remains the
sole owner of Google AI Ultra OAuth sign-in, token refresh, and model metadata; account-scoped ChatGPT
and proxy-listing filters plus the `unavailableModel: "unoffered"` session guard remain in place.
Pairing `google`'s API key action beside `google-ai-ultra`'s Sign in lives solely in web presentation
(`panels/ProviderRow`, shared by `ProvidersSettings` and `ConnectProviderOptions`), so wire provider
capabilities stay truthful (`google-ai-ultra` remains OAuth-only and `google` remains API-key-only) and
each provider configures or signs out independently. Paired rows keep `google-ai-ultra` on the primary
focus slot and `google`'s API key on the side slot, combine busy state across both provider IDs during
an active login, and leave native behavior untouched if `google-ai-ultra` ever reports `canApiKey`
directly. The Connect dialog's Unpaid Services terms notice uses `LoginDialog`'s existing `notice` slot
from `panels/useProviderAuth` and shared locale catalogs, keeping `auth` provider-agnostic.

Coordinated settle-past-attention semantics use additive protocol v164; all existing fork feature
floors remain unchanged. The paired pi 1.10.0 SDK/core queue patches report consumption before async
turn preparation; the SDK patch also preserves the fork's 1M default for omitted model windows.
Staged delivery uses the existing host queue owner and optional lifecycle callbacks. Product
telemetry and remote error reporting remain absent.

Resources in custom layout presets use additive protocol v163, preserving all earlier fork feature
floors. The shell owns tool placement and resource tabs; chat renderers consume the existing resource
catalog and transcript projections. A kept resource tab can hydrate its source chat runtime without
opening that chat. Workspace entry restores only locally persisted placements, and unplaced sessions
remain in history even when live or carrying open todos. The integration retains the fork's absence
of client telemetry and adds no alternate session or resource authority.

Issue delivery intent uses additive protocol v162; earlier hosts keep their exact request shape and
hide that option. Deterministic PR creation and Issue session startup remain host-owned; pi and the
existing shipping skill own the subsequent conversation and lifecycle. No second monitor service or
agent runtime is added. The option grants no Issue closure or provider-operation bypass.

The unified extension model derives presentation from existing host catalogs and package summaries.
The panels own list navigation and local CIDR drafts; the host owns persisted extension settings and
network permissions. The integration preserves the fork's protocol floors, Tomato workflow extension,
and absence of telemetry, survey and analytics controls.

Context breakdown uses protocol v161 so older fork hosts do not advertise support. The agent host
reads pi's live session, preserving pi's reported token total while estimating category shares. The
web panel refreshes that typed projection on session updates without importing the engine or owning
another context state.

The panels module shares one props-driven ConnectionAddress renderer between LAN and online
Tailscale results. It generates QR SVGs locally with qrcode.react, using black modules on a white
background and a four-module quiet zone so scanning remains independent of the active UI theme.
The existing connection.get response and external-access switch remain the source of address
availability; refreshing, disconnecting, failed discovery or disabling sharing unmounts the address
renderers and any open popovers. The host retains discovery and access-control ownership. QR
presentation adds no wire fields, host state, stored selection or external image-service request.

The shell owns arrangement and local persistence. Feature panels receive the same layout-independent
contracts in every preset. Portrait uses the existing frame grammar, tool renderer injection, and
local preset application; it introduces no host settings, wire fields, or mobile state owner.
The one-line topbar and Resources roster remain presentation changes within the shell and chat
resource modules. Central integration identity remains host-owned; the shared adapter verifies Air's
absolute executable path before probing or running its supported commands.

The pinned pi 1.10.0 patches preserve Anthropic's retryable classification for truncated SSE responses
and apply the missing JSON model window default in pi's own model composition and matching schema,
without rewriting user configuration or wrapping runtime reads.
The agent module keeps reported facts in `models[]` separate from editable import overrides. The
existing serialized models-file writer persists overrides and refreshes pi before publishing changes.
New chats resolve the saved window; live sessions retain their current model metadata. Pi remains
the sole owner of effective model metadata; imports add no second settings store or wire contract.

The desktop main process owns and persists native page zoom in its installation's `page-zoom.json`.
The web client requests changes and subscribes through the native bridge without a second zoom owner
or host configuration field. Settings availability follows that bridge and keeps the fork's removed
survey and analytics settings absent.

The speech host owns model aliases and their cleanup, leaving the model file intact. Alias failures
use local coded diagnostics; they introduce no remote error reporting. Project-opening copy stays in
the shared locale catalogs, while prompt-title parsing remains in the wire contracts package.

Desktop update enablement is derived from packaged metadata, platform, channel, and artifact-test seams.
The desktop adapter may read Electrobun's native last-error diagnostic through one read-only FFI call, but
it does not move feed selection or update policy into the renderer. Fork-feed validation remains injected
into the native controller, and native update journals stay in the desktop user-data directory rather than
in web state or the host wire.

The desktop launcher and web shell divide native chrome ownership by platform. Electrobun owns the native
frame capabilities and title-bar double-click actions; the web header only renders Windows controls and
consumes typed window-state and inset updates. Desktop notifications pass through a narrow native bridge,
while the web client decides whether to dispatch attention and the macOS notification option suppresses a
banner if app activation races that dispatch. These capabilities add no second window or notification
state owner to the browser client.

## Explicit workspace directory policies

Settings → Workspaces defines separate read-only rules for ordinary and Issue workspaces. Ordinary New Workspace checkouts use the editable Worktree directory setting, with project-slug and branch subfolders. When blank, its root is `<host data directory>/worktrees`; the data directory defaults to `~/.oh-my-thinkrail` and follows the host's data-directory override. The setting explicitly excludes Issue workspaces. Issue checkouts use the project's `.worktrees` or the selected project-group layout root's `.worktrees`, preserving member repositories' relative layout inside an Issue slot.

Default workspaces use the original project folder, and attached worktrees retain their existing locations. These policies do not relocate existing worktrees. The editable Projects folder setting selects the default parent for creating or cloning repositories only; it does not select the ordinary or Issue worktree root.

The Settings panel, its searchable catalog, and user documentation must describe these policies explicitly. A general worktree-directory promise with an implicit Issue exception is not part of the product contract. Settings presents these fixed allocation rules; the host modules retain their allocation and lifecycle ownership.

## Settings functionality and boundaries

The Workspaces settings page presents a **Workspace directory rules** group with three separately labelled, read-only rows: **New Workspace directory**, **Issue workspace directory**, and **Default and attached workspaces**. The editable **Projects folder** row explicitly states that it does not change workspace directories, including Issue workspaces. The page describes new-checkout placement and existing-checkout retention together so changing a project default cannot imply a worktree migration.

`WorkspacesSettingsView` renders the rules through the existing Settings group and row primitives. Each row takes its identity, label and description from the Settings catalog, making the same rule discoverable through Settings search. The page uses the locale translator at render time; English, Simplified Chinese and Russian catalogs carry the directory rules. The README explanations follow the same policies.

These rows own presentation only: they expose no path editor, reset action or settings mutation. They introduce no application-config key, transport field, browser-side path allocator or additional state owner. The existing Worktree directory, Projects folder and idle-settling controls keep their existing save/reset behavior. The Worktree directory description explicitly states that it only affects ordinary New Workspace creation; the Issue rule is visible beside it. The workspaces host remains responsible for ordinary checkout allocation and lifecycle, while the Issues host chooses its explicit project or group-layout target through the workspaces module's existing guarded creation seam. Neither boundary is widened by the explanatory UI.

## Verification contract

Rendering coverage associates each directory rule with its own label and location and verifies that the rule rows have no editing controls. A browser regression opens Workspaces Settings directly, checks all three policies and the Projects folder limitation, and verifies that the rules remain read-only. Catalog and locale checks enforce searchable identities and valid translated keys; the owning module specifications remain authoritative for checkout creation and lifecycle behavior.

New Workspace browser fixtures that import a repository finish the optional Issue-association prompt
before opening the creation dialog. The fetch-error regression shares this explicit initialization
path; dismissing association during a later workspace assertion would otherwise close that dialog.
This ordering belongs to the browser harness and changes no project-opening or checkout behavior.

MCP browser regressions use Appearance as the independent Settings section when remounting MCP or
starting a Settings-search jump. This keeps delayed-list and engine-switch race coverage valid in the
fork, whose navigation excludes Privacy, without restoring removed analytics controls.

Windows desktop release collection and publication inspect the actual native archive and require
its embedded update feed to be empty while fork native updates remain unqualified. The release
workflow proceeds through ordinary expanded-app and installer smoke without the obsolete 2.0.5
JavaScript-fetch SDK probe, which cannot guard 2.0.8's native downloader. Fork installer updates
continue through their existing checksum-verified path; native feed enablement remains gated on
core-supported validation and Windows update qualification.
The shared native-asset test verifies every generated ICO raster against the SVG source and allows
up to 60 seconds for the repeated high-resolution rasterization under parallel test load.

Google AI Ultra coverage verifies provider status listing, OAuth sign-in initiation, credential
resolution, virtual-model routing, catalog refresh inclusion, delegation child admission, cheap
one-shot model preference (`gemini-3.5-flash-lite`), Gemini glyph mapping, localized Connect
dialog notice rendering, and companion API-key row pairing across all configured/unconfigured states,
query matching, and primary/side focus slot assignment. The `unavailableModel: "unoffered"` session
guard and restored-questionnaire behavior remain covered through a proxy-filtered OpenAI runtime
(`refreshModelListings`). Browser coverage verifies that `Google AI Ultra plan` appears under
Settings → Providers → Subscriptions with both Sign in (`google-ai-ultra`) and API key (`google`),
omits the duplicate standalone `google` row from Available while paired, opens the OAuth Connect
dialog with Google's authorization URL and Unpaid Services terms notice, and opens the `google`
API-key dialog with a masked key prompt and no Unpaid Services notice.
