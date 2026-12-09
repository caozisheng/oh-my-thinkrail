# merging.md — explicit auto-merge completion

Entry: the user explicitly requested automatic merging and `checks.md` established wait-mode
readiness. A snapshot, ordinary PR creation, CI repair or wait-mode request alone grants no merge.

1. Resolve the PR's repository from its confirmed URL or origin's push URL. Use `--repo <owner/repo>`
   and the PR number on every `gh` call; do not substitute another PR or a same-named fork branch.
   Re-read `state,isDraft,headRefName,headRefOid,baseRefName,baseRefOid,mergeStateStatus,reviewDecision,statusCheckRollup`.
   Confirm the intended branch and base, non-draft state, all configured checks passing, and
   `CLEAN` or `HAS_HOOKS`. Any head/base change invalidates readiness: return to `checks.md` and
   sync/repair as required. `REVIEW_REQUIRED`, changes requested or a protection blocker needs a
   clear report, never a bypass. If the repository has no CI, state that explicitly.
2. Read allowed merge methods. Reuse an explicitly chosen method; otherwise use squash when allowed,
   then merge, then rebase. If the chosen method is disallowed or no method is known to be allowed,
   report the blocker rather than guessing. The explicit auto-merge request already authorizes
   merging after readiness; do not ask again merely because checks passed.
3. Merge exactly the checked `headRefOid` with `gh pr merge <n> --repo <owner/repo>
   --match-head-commit <sha> --<method>`. Never use `--admin`, bypass branch protection, or add
   `--delete-branch`: deleting/switching local branches can break a worktree. Honor the repository's
   merge queue. Do not call a queued or auto-merge-enabled result a completed merge.
4. Re-read PR state and head. When queued, keep observing the queue/checks until state is `MERGED`,
   repairing only branch-caused failures within scope. When the head changes before merging, return
   to `checks.md` for the new head. A closed unmerged PR, unavailable permission, human-review need
   or other out-of-scope failure is an explicit blocker. Never recreate a closed PR automatically.
5. Report the PR link, observed merged state, verified checks and any exclusions. Do not delete the
   workspace or local branch. Explicitly requested cleanup uses the project's existing workflow.

Issue-bound sessions retain their host operation and provider confirmation boundaries: use the
existing Issue delivery/merge tools where required; never route around a refusal through `gh`.
