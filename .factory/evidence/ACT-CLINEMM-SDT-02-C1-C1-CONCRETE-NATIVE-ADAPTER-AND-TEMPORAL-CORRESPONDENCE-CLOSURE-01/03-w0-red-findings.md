# 03 — W0 findings confirmed at actual HEAD and executable RED

ACT: `ACT-CLINEMM-SDT-02-C1-C1-CONCRETE-NATIVE-ADAPTER-AND-TEMPORAL-CORRESPONDENCE-CLOSURE-01`
Predecessor evidence in this root (`00-`, `01-`, `02-terminal-report.md`, `w0/custody.txt`,
`w0/absence-inventory.txt`, `w4/*`) belongs to the earlier
`HALT_PREDECESSOR_SUBJECT_ABSENT` attempt and is PRESERVED byte-for-byte.

## Confirmation of each finding at ENTRY_HEAD `0938d1b50`

Probe: `w0/red-probe.ts` (drives the ACTUAL pre-repair production module, no
reference reimplementation). Output: `w0/red-probe-output.txt`.
Run: `/Volumes/UserData/Users/chistyakov/.bun/bin/bun .factory/evidence/.../w0/red-probe.ts` → exit 0.

| ID | Severity | Status | Observed executable fact (pre-repair) |
| --- | --- | --- | --- |
| T1 | P0 | REPRODUCED | `EXPECTED_VERSION=1 version_observed_before_dispatch=1 HOST_ACCEPTED=true VERSION_AFTER_AWAIT=2 PRE_REPAIR_GUARD_FIELD(versionMovedAtEffect)=true` → the model premise `GuardedHost(hostAccepted ==> !versionMovedAtEffect)` is violated by the adapter's own field on every success. Also `outcome=committed` while the field says moved. |
| T1.b | P0 | REPRODUCED | Independent change-then-revert inside the await window: `REVERT_INTERVENED=true outcome=rejected_stale content_after="alpha"`. Digest-before/after equality (or inequality) is not causally unique to the operation. |
| T2.a | P0 | REPRODUCED | Same operation submitted twice while the first host call is REALLY pending: `first.outcome=committed second.outcome=committed HOST_DISPATCH_COUNT(editCalls)=2` — expected ≤1. |
| T2.b | P0 | REPRODUCED | Retry after a rejected operation with UNCHANGED baseline: `first.outcome=rejected_unknown (version unchanged at 1) second.outcome=committed HOST_DISPATCH_COUNT=2` — expected ≤1.`operationId` was unused. |
| T3 | P0 | STRUCTURAL (capability absence) | `revision-conditional-editor-mutation-vscode-host.ts` absent (`ls` exit 2). No executable RED invented for a nonexistent API; the successor implements the concrete binding. |
| T4.a | P1 | REPRODUCED | `line="abc" utf16_length=3 edit endCharacter=99 validation={"ok":true}` — an out-of-line character offset was admitted; the host would clamp/normalize a different edit. |
| T4.b | P1 | REPRODUCED | two zero-length insertions at `(0,1)`: `validation={"ok":true}` — ambiguous same-position insertions admitted. |
| T4.c | P1 | CONTROL | valid edit → `{"ok":true}` (positive control, so validation is not an always-refuse). |
| T5.a | P1 | REPRODUCED | `DISPATCH_OCCURRED=true promise_rejected=true message=host channel lost after dispatch result_outcome=none` — an asynchronous exception escaped instead of a typed indeterminate result. |
| T5.b | P1 | REPRODUCED | `classifier(ambiguous=true)=indeterminate` — but the adapter hard-coded `acknowledgementAmbiguous:false` at its only call site, so the ambiguity witness exercised only the pure classifier. |
| T6 | P1 | CONFIRMED | The C1 evidence root contains `w3-dafny-verify.log` but NO executed `dafny audit` receipt. A new audit receipt is produced here (see 04-w3) and no historical receipt was rewritten. |

## Disposition of the probe

The RED probe is saved before the repair (`w0/red-probe.ts` +
`w0/red-probe-output.txt`) and is isolated from the default suite: it lives in the
evidence root, imports the production module by path, and is not matched by any
test include. One bounded repair cycle was executed (next document).
