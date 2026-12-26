# W2 — minimal repair, same-case GREEN, isolated-copy ablation, control conservation

ACT: ACT-CLINEMM-AA-05-30-C2-SESSION-EVIDENCE-RESERVATION-REACHABILITY-AND-AUTHORITY-CLOSURE-01
W1_BRANCH = RED_REPRODUCED (frozen in `W1-RED-BRANCH.md` BEFORE any production change).

## Minimal correction — one owning boundary, one authority

Owning boundary: `apps/vscode/src/sdk/editor-mutation-scope.ts` `evaluateEditMutationScope`
(the single central scope boundary used pre-approval at `sdk-interaction-coordinator.ts:1040-1041`,
at dispatch at `sdk-diff-edit-coordinator.ts:125`, and by `revision-conditional-editor-mutation-vscode-host.ts:474`
and `native-document-formatter-vscode-host.ts:475`).

Authority reused (NOT a new subsystem, NOT a filename heuristic, NOT a live-grant dependency):
`apps/vscode/src/sdk/task-work-ledger/evidence-location.ts` gains
`isHostManagedSessionEvidenceTarget(candidateCanonical, sessionsDir)` — canonical containment in the
HOST SESSION-DATA NAMESPACE, whose resolver is the incumbent `resolveSessionDataDir()`
(`@cline/shared/storage`), the SAME resolver the host identity boundary uses to place the store
(`session-host.ts:4783`).

`evaluateEditMutationScope` now resolves that namespace once per request and, per target, records
`reservedHostStore`; `reservedHostStore` refuses the WHOLE request with the new
`EDIT_SCOPE_HOST_RESERVED_REASON` before any approval card and before any dispatch.

Design properties preserved:
- no prohibition by spelling: a store-shaped directory OUTSIDE the host namespace stays admitted;
- the incumbent independent nested-repository `.git` boundary is unchanged;
- the incumbent canonicalization (`resolveCanonicalEditTarget`) is the only path resolution used;
- whole-request rejection — a mixed request containing one reserved member has no partial effect;
- no new model grant, no widened task root, no new permission system, no duplicate evidence registry;
- `AA0529_PUBLICATION` remains OPEN/PARKED (untouched).

## Same-case GREEN (exact W1 case, after the correction)

`src/sdk/aa0530c2.session-evidence-reservation.reachability.test.ts` — 2 tests, 2 passed
(vitest v4.1.10, `--root apps/vscode --config apps/vscode/vitest.config.ts`):

| Case | Observation |
| --- | --- |
| C1/C2 genuine host store | `location.path = <fixture>/session-data/sessions/c2-session-a.evidence`, `isDirectory=true`, `roots()=[path]`, store outside the audited repo |
| C2 inside-audited-root grant | `kind="refused"`, `cause="evidence_location_inside_audited_repository"` |
| C3 disjoint root (negative control) | `admitted=false, classification="outside"` |
| host acceptance of encompassing root (session B) | binding `!== null`; `getLiveTWLEvidenceLocation("c2-session-b") === undefined` (host still refuses B's own grant) |
| store of session A after B | `exists=true`, `roots()=[storePath]` (unchanged, still host-managed) |
| **C4 the W1 RED target under the encompassing root** | **`admitted=false`, `reason = EDIT_SCOPE_HOST_RESERVED_REASON`** |
| C5 ordinary project destination (`…/project/.host-sessions/lookalike.evidence/note.md`, same encompassing root) | `admitted=true, classification="inside"` — lawful, no spelling prohibition |
| C6 store-shaped lookalike inside the independent nested repository | `admitted=false` (incumbent `.git` boundary) |
| C7 mixed `apply_patch` request (one reserved + one lawful member) | `admitted=false`, `reason = EDIT_SCOPE_HOST_RESERVED_REASON` (whole request) |

## Isolated-copy ablation (only the minimal correction)

The correction was disabled in isolation (`if (false && isHostManagedSessionEvidenceTarget(...))`)
and the EXACT same witness was re-run:

```
× C3/C4/C5/C6/C7 … AssertionError: expected true to be false
  ❯ src/sdk/aa0530c2…test.ts:138  expect(reserved.admitted).toBe(false)
Tests  1 failed | 1 passed (2)
```

The genuine boundary violation returns, so the correction is CAUSALLY NECESSARY.
The file was then restored from the byte-exact backup and the digests re-verified:

| File | sha256 (restored) |
| --- | --- |
| `apps/vscode/src/sdk/editor-mutation-scope.ts` | `658588f92c2c7ecfeb6fc279ae7e347319b28e24ab89846cffff6fbac6c075e0` |
| `apps/vscode/src/sdk/task-work-ledger/evidence-location.ts` | `ed294c48a850da52e10cde7eb2ed532f6bd7e8a0f98921440a0d8e2861b13742` |

Restored-green re-run: `Tests 2 passed (2)`.

## Control conservation (incumbent suites, unchanged)

| Suite | Tests |
| --- | --- |
| `src/sdk/aa0530c1.host-managed-session-evidence.c1.test.ts` | 6 passed |
| `src/sdk/aa0530.host-managed-session-evidence.witness.test.ts` | 6 passed |
| `src/sdk/__tests__/editor-write-scope-authority01.test.ts` | 12 passed |
| `src/sdk/__tests__/task-work-ledger.verification-admissibility01-correction01.evidence-location.test.ts` | 24 passed |
| `src/sdk/__tests__/task-work-ledger.evidence-location-incarnation01.test.ts` | 4 passed |
| `src/sdk/__tests__/task-work-ledger.evidence-location-disposal-authority02.test.ts` | 8 passed |
| **total** | **60 passed / 60** |

## NOT DONE (blocks D1)

The mandatory W3 additive formal + executable qualification of this ACT is NOT complete:
no successor Dafny model (`tools/formal-verification/verification/aa0530c2.session-evidence-reservation-reachability.dfy`),
no verify/audit run, no semantic-mutant campaign (M01–M13), no compiled Dafny oracle, no strict keyed
typed comparator and perturbation controls, no machine-readable receipt. See `terminal-report.md` (D2).
