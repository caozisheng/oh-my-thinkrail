---
id: submodule-web-transport
type: submodule-design
status: active
title: transport — WS client to the host
parent: module-web
depends-on: [module-contracts]
---

## Responsibility

ThinkRail does not collect product telemetry, report errors to remote analytics services, or link website visits to installations. Local diagnostics remain local. Analytics preferences, consent prompts, remote surveys, installation identifiers and acquisition claims are removed.

The single WebSocket client to the host, its app-wide singleton, and the ordered delivery boundary that
batches high-frequency Pi events without allowing later wire messages to overtake them.

## Boundary

- **Owns:** `transport.ts` (`WsTransport`: id-correlated `request` — replies time out after 60s unless the
  caller raises `timeoutMs`, which a request the host answers *only once a human has* must do (an open
  folder dialog: a fired timeout also drops the reply that follows it) —, the **`?client=` page identity** and
  **`?protocol=` current wire version** it appends to the socket URL (the identity is minted lazily and *not*
  via the secure-context-only `crypto.randomUUID`, so a plain-http remote origin still boots; it spans
  reconnects but not reloads, correlating replayed requests and terminal stream routing while host-owned PTY
  tabs/shells survive and a reloaded page takes them over by durable `tabKey`; the version lets a newer host
  avoid claiming an addressed feature for an independently shipped older client that cannot render it), **reconnect-safe unresolved requests** — a
  frame that was in flight when its socket died returns to the queue and is replayed under the same request id,
  while the host deduplicates `(clientKey, requestId)`, so an accepted mutation cannot become a false failure or
  execute twice —, the **frame cap** (a request whose frame exceeds `WS_MAX_FRAME_BYTES` in UTF-8 bytes is
  rejected with a `RequestError` coded `FRAME_TOO_LARGE` before it enters `pending`: the host would close
  the socket on it, taking every open request along, and replay would resend it on every reconnect — #671;
  a frame at most a third of the cap in UTF-16 code units is never encoded to measure it), the two frames that are this side's half of that bargain — **`{ ack: [id] }` receipts**
  (every response read is acknowledged, batched on a microtask; until one arrives the host must assume the reply
  died with the socket and keep it replayable; a sent request whose own deadline fires while connected is acknowledged
  too, which tells the host to abandon it rather than hold its slot for a reply nobody awaits — offline, the next
  `resume` already omits it, so nothing is queued during an outage) and the **`{ resume: [ids] }` reconciliation** sent on every
  (re)connect *before* the replays (the complete still-unresolved set, so the host releases everything else).
  Receipts are deliberately best-effort and never retransmitted — one can die in a socket buffer exactly like a
  response can, and the request it named is already gone from `pending`, so nothing would replay or re-ack it;
  `resume` repairs them all at once by restating the truth rather than confirming the confirmations —, channel
  `subscribe` with last-value replay for snapshots; append-only terminal data and the one-shot terminal
  exit/detach + session-creation/deletion + `provider.changed` invalidation
  and `search.textResults` channels, plus scoped `session.resourcesChanged` invalidations and per-session `mcp.status` snapshots, are never cached or replayed to late
  subscribers. Resource metadata hydration belongs to the mounted chat integration, not replayed
  invalidation payloads. **Reconnect backoff** (`reconnectDelay`) starts at 0.5 s, doubles to a 10 s cap,
  and resets only after a connection that stayed open for 5 s. Resetting on every successful open let a
  socket that the host closed seconds after each welcome reconnect at 0.5 s for hours: that was the >16 MiB
  reply loop the host SPEC's outbound-limit bullet records. Any future loop of that shape now degrades to one
  attempt per 10 s, while a stable connection that drops still retries at once;
  `inferUrl` defaults to
  same-origin; **`httpBase()`** derives the host's HTTP origin
  from the WS `url` — for building host HTTP URLs like the `/files/<workspaceId>/<path>` worktree-file
  endpoint the markdown viewer points relative `<img>`s at, targeting the same host the transport dials); `piEventBatcher.ts`
  (the browser-side bounded queue for consecutive `pi.event` frames: exact arrival order, no dropped events,
  one atomic delivery at roughly 30 Hz, a 128-event forced-flush ceiling, and `flush`/`dispose` lifecycle);
  `wireTransport.ts` (`initTransport`/
  `getTransport` singleton; routes `server.welcome`, **`host.updateAvailable`**, **`project.updated`**, `pi.event`, `pi.extensionUi`,
  **`session.created`**, **`session.deleted`**, **`provider.changed`**, addressed **

  **Session state hydrates on every supported welcome.** `session.stateList` is tokenized by connection
  generation and buffers `session.state` pushes until the complete snapshot returns, folds those full-record
  replacements over their snapshot rows in arrival order, then installs the resulting authoritative map once.
  A record is installed whole — its `title` and `firstPrompt` travel with it — so a chat's name needs no
  parallel title sync: a rename republishes the record, and a missed one is repaired by the next snapshot.
  Current-generation failures retain the previous map while retrying with capped backoff; overflowing the
  bounded push buffer restarts the complete read instead of growing without limit, while stale-generation
  outcomes discard their buffers. Pending dialog records replay their exact request, and adding/opening a
  workspace restarts the generation-guarded complete read so pre-existing disk sessions are included.
  Unsupported hosts clear the map. The old `session.activityList` tombstone
  is never requested by this client. Before `WsTransport` dispatches a state push, any queued Pi events flush
  synchronously, so the runtime transcript/render state precedes the host state that refers to it;
  connection-status transitions keep the same barrier.
  This dispatch barrier preserves cross-message order and the store's transcript-revision fence while still
  collapsing consecutive stream frames. All subscriptions happen once at init, never in component effects);
  `errorText.ts` (**`errorText(err, fallback?)`** — normalizes a rejected `request` (the host's error
  string / a timeout / a thrown non-Error) into a short, display-ready line for an error turn/notice. A
  coded error whose `errorDetail` `(code, reason)` is in its static table renders `t(key, params)` in the
  current language; anything else — an unknown reason, no detail, an uncoded error — keeps the host's
  message. The table is typed from `WsErrorReasons`, so every reason the host can send needs a key, and its
  literal keys keep `check:i18n`'s reference scan complete);
  `requestError.ts` (**`RequestError`** + **`wsErrorCode(err)`** / module-internal `wsErrorDetail(err)` — a
  rejection that carries the host's named `WsResponse.errorCode` and optional `errorDetail`. A coded
  response rejects with a `RequestError`, a request that outlives its
  `timeoutMs` with a **`RequestTimeoutError`** (a sent request may still finish on the host — a long install dialog says
  "check the list" rather than "nothing happened"), a frame over the cap with a `RequestError` coded
  `FRAME_TOO_LARGE` that this side names itself, and an unnamed host error with a plain `Error`, so *having*
  a code is exactly how a caller tells "this specific failure" from "the read failed"); `skillLoad.ts` (the one app-integration coordinator for session
  resource loads: single-flight `workspace.watchReady` per workspace; unless the watcher was already known
  ready, fold the conservative `skillChange: "unknown"` wildcard locally as a replay-safe fallback; capture
  the store tick only afterward. Its narrow `prewarmWorkspaceSkillLoad` entry lets a workspace navigator start
  that same preparation before selection without duplicating readiness/fallback policy; failures remain
  retryable by the eventual load. A prewarm preparation is flagged on the wire (`prewarm: true` — the host
  keeps prewarm-only watchers in a bounded, evictable pool) and **never becomes a real load's baseline**:
  the first real load always runs its own real-flagged preparation — answered instantly while the watcher is
  still warm, and re-creating/promoting it (fresh conservative nudge included) when it was evicted — so an
  evicted prewarm can never leave a session on a stale freshness baseline, while prewarms freely ride any
  in-flight preparation and a settled prewarm re-issues (re-warming an evicted watcher on project
  re-selection stays cheap). The `session.create` / `session.reloadResources` wrappers issue their load only
  after that preparation, so no call site can accidentally reverse readiness and baseline ordering. The
  `session.getMessages` wrapper is a transcript read and never waits for readiness (a fresh watcher's ~750ms
  startup would otherwise delay every cold restore): the host answers it with a live summary, whose callers
  discard the baseline, so it sends the same real preparation without awaiting it (the read still starts and
  promotes the watcher; a failure stays retryable by the next load) and reports the tick captured before the
  read — conservative should a disk-only summary ever arrive. It also rejects unless the returned summary
  exactly matches both requested workspace and session, making that untrusted-response identity check one
  shared installation boundary rather than a caller convention).
- **`mcp.ts`** is the one MCP read path shared by Settings and the chat Resources view:
  **`requestMcpList(method, params)`** serializes `mcp.list` and every list-returning mutation per workspace
  and connection generation, including installation through `installMcpList` before dispatching the next
  request. This prevents an older list or mutation reply from overwriting newer configuration or live-chat
  membership. Only a plain read at the queue's tail is shared: a read requested after a queued mutation
  must wait for that mutation and issue a fresh read, never reuse a pre-mutation read. A read passed
  `{ fresh: true }` (both functions take it) follows a write this queue never saw — a pi settings switch,
  an OAuth sign-out — so it never shares a read already sent; it shares a read still queued, which is
  sent after that write, so repeated Retries collapse into one queued read; later plain reads share the
  fresh one; `watchMcpWorkspace(workspaceId, onRead, { fresh })` passes it to its reads. Mutations are never
  shared. The store's `selectMcpRead` installation token is captured at actual dispatch, not enqueue time,
  preserving authoritative session omission while retaining pushes that arrive during the request. Queued
  requests recheck MCP availability, workspace removal and their captured connection generation before
  dispatch; stale queued work rejects without sending, and already-dispatched replies retain the store's
  connection and deletion fences. A new connection starts independently of an older generation's tail,
  workspaces do not block one another, and failed requests reject their callers without poisoning the queue
  or preventing a retry. This queue is transient transport coordination, not a second state owner.
  A request without a workspace never takes this path (it rejects unsent): the user-level servers a host at
  `MCP_USER_SERVERS_PROTOCOL_VERSION` manages with no workspace open (**`supportsUserMcp`**) go through
  **`requestUserMcpList(method, params)`** — `mcp.list`, user-scope `add` / `update` / `remove` and
  `mcp.setUserServer`, typed to carry no `workspaceId` — serialized on its own tail by the same rules and
  connection fence, but returning the result to its caller only: it never installs into
  `mcpByWorkspace`, whose projections are per-workspace chat status a user list must not leak into, and
  never waits on or blocks a workspace's tail.
  **`watchMcpWorkspace(workspaceId, onRead?)`** reads once and then re-reads with bounded backoff
  (`MCP_STARTING_POLL_MS`: 1 → 13 s, six attempts per streak) only while a live chat of that workspace
  still reports a server `starting`. **`watchMcpChatReload(workspaceId)`** spends the same schedule while
  MCP Settings waits for a live chat to reload into `/mcp` after pi's MCP client is switched on: fresh
  reads, and the budget restarts (re-reading at once, or right after a read in flight) when the set of
  chats holding MCP status in `mcpByWorkspace` changes — a chat joins it only once it owns MCP, which a
  reload announces with its first status — or when `session.resourcesChanged` names a chat outside that
  set, as its disposal does. Neither is a signal a list probe sustains: a probe republishes status only
  for chats already in the set, and retires a chat that lost MCP once. The host's `mcpSessions.capture` continues after its caller times out and eventually publishes
  the settled status, including a connected edge; the bounded browser poll remains a refresh helper, not
  the sole completion path. The streak budget resets once nothing is starting; disposal cancels the timer
  and suppresses late watcher callbacks. Independent watchers share reads only under the tail rule above.
Workspace removal, live or reconciled on reconnect, cancels its active MCP login through
`provider.loginCancel` after retiring the local modal. Late login frames for tombstoned workspaces are cancelled instead of installed; the MCP start
response path does the same if removal preceded its acknowledgement. Cancellation is best-effort over
the existing reconnect-safe request transport; the host's bounded probe lifetime remains the final cleanup.
## Get right

- **Bound admission without blocking control replies.** A transport sends at most 256 ordinary
  unresolved requests and 32 control requests at once, below the host's 512 live replay entries. Stop,
  terminal input/resize/close, provider login replies/cancellation, clone and speech-install
  cancellation, and tool/dialog replies use the separate control window. They may pass queued reads
  the transport lists explicitly — project, session and workspace snapshots, transcripts, git reads,
  and worktree file and directory reads, the methods a refresh burst consists of. Any other unsent method forms a FIFO barrier for later work until it is
  sent or expires; unknown methods are barriers too. In particular, cancellation must not overtake
  clone initiation, and Stop must not overtake a follow-up or steering request that could restart work.
  A full control window also preserves that ordering for later ordinary requests.
  A reply or deadline releases the local slot, and its
  receipt is sent before replacement work. The original caller deadline includes queue time: an
  unsent request that expires is removed without execution or a receipt. Admission checks the original
  monotonic deadline even when its timer callback is delayed. Reconnect first removes expired unsent
  work, reconciles the remaining unresolved set, replays admitted frames under their original IDs,
  then admits queued work within the same windows. Receipts and reconciliation themselves never need
  an admission slot.
  The host's retention, deduplication, and 2048 tracked-entry ceiling remain authoritative: repeatedly
  abandoned handlers can still reach that ceiling, and admission is not a cancellation mechanism.
- **`DEFAULT_TIMEOUT_MS` is the ceiling a host-side budget has to fit under, and nothing enforces it.**
  The server bounds network `git` at 55s precisely so its own error — naming the ref, carrying git's
  stderr — wins the race against the causeless `request "…" timed out` this side raises at 60s (issue #209;
  `packages/server/src/git/SPEC.md`). Lower this number below that budget and every stalled fetch silently
  reverts to the generic timeout, with no test or type failing to say so. The two constants live in
  independently-shipped artifacts and are correct by agreement; deriving them from one another belongs in
  `contracts`. Raising a per-request `timeoutMs` is safe, lowering the default is not.
