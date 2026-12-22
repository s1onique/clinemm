# AA-05-07 reviewed contract — PROPOSED, OPERATOR REVIEW ONLY (no production delta)

PRODUCTION_DELTA=NONE. This is a proposed contract for operator review only. No grant
mechanism, no native-read protection and no execution-policy change were implemented.

## A. Resource scope contract (proposed)
A scoped read is admitted ONLY when ALL hold (matches aa0507 ScopedReadAdmitted):
- an EXPLICIT task resource grant is valid and not revoked;
- the grant names the SAME intended repository/resource;
- the operation class is READ-ONLY (OpRead) on both grant and request;
- the request taskId/ownerId equal the grant taskId/ownerId;
- the epoch is current (no stale decision).
Readiness, workspace trust and diagnostics are NEVER inputs to admission.
A read grant never implies edit/execute/network authority.

Reuse decision: the incumbent qualified read operation is `scoped_integrity_verify`
(AA-05-02). It requires host-established protection (`resolveProtectionEvidence` for
in_host_native_read), which production does NOT supply (fail-closed AA-05-02-C2).
Therefore the positive `authorized incumbent scoped read` production witness is
UNAVAILABLE; the lawful-scoped-read case is a MODEL-ONLY formal witness, honestly
distinguished from an unobserved production case.

## B. Toolchain readiness contract (proposed)
Readiness is reported as an INDEPENDENT fact: {tool identity, configured availability,
version/provenance if observable, authorization=NONE}. Readiness never alters shell
decisions, never adds a grant, never weakens env sanitization, never authorizes test
execution. No host-owned readiness seam exists today; unknown/unavailable stays unknown.
Implementation requires operator approval of a host-owned discovery seam (not this ACT).

## C. Diagnostics and UX contract (proposed)
Distinct outcomes: scope-missing | tool-unavailable | genuine ASK | unsupported-operation
| containment-unavailable. A genuine ASK stays visible; no redundant interaction is added
to an authorized incumbent read (none established). No retry loop escapes ASK/DENY.

## D. No cross-domain promotion
Prior completion / prior success / changed revision do NOT authorize a later execution
occurrence (inherited aa0506 D5 + aa0507 R5, verified).

## Reopen / operator decision (single condition)
Authorize a NEW explicit task-resource grant mechanism AND a qualified in-host native-read
protection authority (would reopen AA-05-02-C2 protection), or authorize a host-owned
toolchain-readiness discovery seam. Until then the fail-closed contract above stands.
