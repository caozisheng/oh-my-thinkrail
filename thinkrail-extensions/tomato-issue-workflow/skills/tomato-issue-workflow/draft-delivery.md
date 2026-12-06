# 05 — Draft delivery

Entry: exact repository, source/target branches, commit, validation evidence and applicable delivery authorization are known. Save push/request state and receipt; route to `ready-and-merge.md` only when separately authorized. If the user explicitly authorized CI repair through merge, route each pushed head through `waiting-and-resume.md` and repeat delivery after a repair.

## Trigger and entry state

Use for a requested Draft PR/MR push/create/update. A stage label or stage-report receipt is not a delivery prerequisite.

## Automatic steps

1. Read fresh `issue_context` and repository identity, source/target branches, commit and provider capability facts. Select the participating repository matching the requested delivery and pass its local `projectId` explicitly; never substitute the provider Issue reference's project id. When existing intent and host facts identify one repository, select it without asking again. Ask only if the target remains ambiguous or outside the requested scope.
2. Check for the same active request and verify repository, source and target identity before reuse.
3. Run the requested delivery through advertised `issue_run_operation` without another questionnaire; use legacy fallback in `SKILL.md` only if unavailable.
4. Push only the authorized exact commit, non-force by default; create a Draft request or update the matching active request, never a duplicate.
5. Read back request identity, target and head SHA; report creation/update and CI state separately. For an explicitly authorized repair-and-merge lifecycle, start a fresh managed CI watcher for this head and return to `waiting-and-resume.md`; each repair is a new commit and a new exact-head delivery through the host.

## Host capabilities

The host delivery operation covers ordinary non-force push and Draft PR/MR create/reuse/update. It does not grant ready, merge, close or Issue-body update. Check actual provider support before promising the full lifecycle.

Only for an explicitly requested update of an existing opened same-repository PR/MR after rebasing,
run `pushMode: "force-with-lease"` with exact delivery inputs. Explicit intent is sufficient, without
independent high-risk confirmation. The host freezes the canonical remote/ref, old SHA and replacement
SHA. Missing heads, forks, request/head disagreement and concurrent updates are hard refusals. Never
use implicit leases, unconditional force, shell bypass or automatic retry. This mode cannot create a
request and must not be selected autonomously.

## Completion, questions and recovery

A completed stage record is not proof of delivery, and a failed stage record does not block independently eligible delivery. Changed repository, branch, request or commit invalidates the frozen operation. Do not adopt a request that appeared after the operation snapshot. For refusals or uncertain dispatch, follow `refusals-and-recovery.md` under the original operationId; never blindly resend.

For `repository-not-participating-select-explicit-repository`, refresh `issue_context` and resolve the
participating repository as in step 1. This is a repository-input refusal, not a request for an original
confirmation card or renewed delivery authorization. When the target is clear and preparation reserved
no intent, correct `projectId` and run the already-requested delivery directly through
`issue_run_operation` with a fresh operationId. Do not switch to legacy confirmation to repair this
error; legacy fallback applies only when the direct tool is unavailable. If an operation was already
prepared or dispatch is uncertain, inspect/reconcile its original operationId before proceeding. If no
participating repository matches, report the missing binding; if several remain plausible, ask only
which repository to deliver.

## Handoff

Report committed, pushed, request-created/updated, CI and stage-record states separately. Route to `ready-and-merge.md` only with applicable authorization; route CI repairs through `validation.md` before a later delivery operation.
