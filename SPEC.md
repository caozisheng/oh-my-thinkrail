---
id: thinkrail-workspace
type: system-design
status: active
title: ThinkRail workspace
references: [architecture, module-web, submodule-web-shell-layout]
---

## Functionality

ThinkRail hosts the in-process pi agent and exposes one web client through its CLI and desktop
launchers. The architecture and module specs define each package's responsibilities and dependencies.

The Context tool shows the active chat's live context-window breakdown, its largest contributing
items, free space and auto-compaction threshold. The chat header opens it, and eligible chats can
be compacted there. Context sits beside TODO List in Balanced and Portrait and remains available as
an unplaced tool in Focus and Review, alongside the fork's existing tools.

Newly imported custom-server models use a 1,000,000-token context window when the server reports no
limit and no window override exists. This applies to Chat Completions and Responses, both when
creating a server and when adding models to a saved server. Reported limits and existing models keep
their settings. The saved server's per-model context control can adjust or reset the window through
pi's shared `models.json`; resetting restores pi's detected or catalog default, and later saves do
not reapply the import default to that existing model.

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

## Boundaries and design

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

The agent module applies the custom-model import default through `modelOverrides`, keeping reported
facts in `models[]` separate from the editable window. The existing serialized models-file writer
persists the override and refreshes pi's metadata locally before publishing the provider change.
New chats resolve the saved window; live sessions retain their current model metadata. Pi remains
the sole owner of effective model metadata; imports add no second settings store or wire contract.

The desktop main process owns and persists native page zoom in its installation's `page-zoom.json`.
The web client requests changes and subscribes through the native bridge without a second zoom owner
or host configuration field. Settings availability follows that bridge and keeps the fork's removed
survey and analytics settings absent.

The speech host owns model aliases and their cleanup, leaving the model file intact. Alias failures
use local coded diagnostics; they introduce no remote error reporting. Project-opening copy stays in
the shared locale catalogs, while prompt-title parsing remains in the wire contracts package.
