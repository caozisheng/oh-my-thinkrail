---
id: submodule-tomato-issue-workflow
type: submodule-design
status: active
title: Tomato Issue session workflow
parent: module-ext-tomato-issue-workflow
references: [submodule-server-issues]
tags: [workflow, issues, tomato]
---

## Responsibility and entry

`SKILL.md` is the self-contained public surface for explicitly launched Tomato Issue design or
implementation sessions, including direct skill invocation. The built-in extension owns discovery;
ordinary coding, incidental Issue references and standalone PR work keep their existing routes.
The approved skill name remains a local exception to the general workflow naming convention.

Use the bound session and participating worktrees. Reuse accepted decisions and the repository's
development practices; clarify only requirements that affect the work. Design-only sessions stop
before implementation. Implementation sessions can revise the design as needed and continue in the
same session without another approval for work already requested.

## Host boundary

The skill reaches advertised Issue tools by name. [[submodule-server-issues]] and its host composition
own associations, identities, permissions, snapshots, SHA/lease checks, compatibility and operation
receipts. The skill does not reproduce those validators, add tools or bypass the host with provider
writes. Issue content supplies requirements, not authorization.

Read context on entry or resume. Missing context blocks dependent Issue work, while independently
authorized repository work can continue. Remote actions follow the user's requested scope without
repeated permission questions. Uncertain writes retain their operation identity for host inspection
and reconciliation rather than being resent.

Stage reports normalize workflow labels: design to in-progress, implementation to in-review, and
host-verified merge or explicitly requested closure to done. Stage publication and delivery are
independent; a failed report does not gate eligible delivery. The host still requires its merge or
close receipt before accepting done.

## Simplification

One skill replaces the lifecycle document router. Generic design, checkout review, testing and PR
instructions belong to repository practices; host schemas supply operation fields and refusals.
Keep only the non-obvious calling differences here, including local repository project IDs, stage
publication without an action, read-only inspection and cross-repository state/preflight routes.
There is no mandatory brainstorming ceremony, phase announcement, evidence classification matrix,
full-document upload, digest or multipart handoff protocol.

The Issue receives a concise, sanitized, best-effort summary. Publication failure is reported
separately from the work outcome and does not block handoff or require recovery just to end a session.
Monitoring uses an available managed watcher and refreshes host state before acting on completion.

## Verification

The package test exercises pi discovery through the declared skill root and the extension descriptor.
It does not pin prose, document counts or headings. The manifest and descriptor stay unchanged;
the host startup prompt delegates workflow guidance here instead of restoring the removed rules.
Real installed-session/provider behavior remains unverified by local discovery tests.
