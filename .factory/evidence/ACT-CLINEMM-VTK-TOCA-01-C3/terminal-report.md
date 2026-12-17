# ACT-CLINEMM-VTK-TOCA-01-C3 — Terminal Report (PARTIAL, D2)

Date: 2026-12-17. Branch `main`. **Disposition: D2 (partial) — NOT full
qualification.** No D1 claim is made; the mandatory correspondence roster
C01–C12 is only partially exercised.

## Identity

- ENTRY_HEAD / TREE: `663cc5e9eddc9e2a9fdd4a02babc169a8280eda7` /
  `74a3e30e684e206eb3df86404923d0bd51972a0a` (matches reported C2 closure).
- Work commits on this subject:
  - `d57a1685f` W0 — corrected bridge (independent positive disposition
    evidence; `UNOBSERVABLE_AT_SEAM` on absence-only), strict structured
    comparator, fail-closed correspondence gate with fresh nonce + hashes,
    scoped `vitest.config.toca-correspondence.ts`.
  - `9dbf182a5` W1-A — C04 receipt boundary paired traces
    (`SCN_RECEIPT_FOREIGN`, `SCN_RECEIPT_WRONG_EVIDENCE`,
    `SCN_RECEIPT_DUPLICATE`, `SCN_UNRELATED_DEBT_CONSERVED`).
  - `8dcdbfb0a` W4-partial — typecheck fix in bridge entry loop + fresh gate
    evidence logs.
- Model SHA-256 conserved byte-for-byte:
  `fab72cc5eeb1a21fac1c310cc5d62ed06370f54867cedf1597bce9787896cc1f`.
- Protected stashes unchanged (`cb839fdf…`, `7e501263…`). Predecessor evidence
  roots (ACT-CLINEMM-VTK-TOCA-01, -C1, -C2) untouched. No push.

## W0 — corrected bridge (implemented and executed)

- Settlement is admitted ONLY from independent positive disposition evidence:
  receipt path — `consumeTerminalReceipt` disposition on the receipt path;
  snapshot path — `commitDeferredCanonicalObservations` return plus correlated
  `terminal_observation_commitment` record (`phase:"settled"`, exact job/owner,
  `resolution:null` / `settlementOutcome:"no_marker"`).
- Absence without positive evidence is classified `UNOBSERVABLE_AT_SEAM` and
  rejected; `settlements` no longer restates disappearance.
- Split checkpoints: before `command_status`, after observation, after actual
  handoff. Receipt path proves handoff returns 0 without repeating discharge;
  snapshot path proves debt remains until the correlated committed handoff.
- Structured comparator: `parseScenarioRowStrict`, `validateScenarioResultBlock`
  — exact grammar, ordered roster, unknown-ID rejection (no shared `-1` token),
  duplicate/missing/extra checks, evidence-class check.
- Seven executed negative discriminators detected by the comparator/gate.
- Gate records fresh nonce, actual model/bridge/gate SHA-256, scenario IDs and
  executed counts.

## Executed fresh evidence on this subject

| Path | Result |
| --- | --- |
| `w0-corr-run1/corr/correspondence-receipt.txt` | `VTK_TOCA_CORRESPONDENCE=PASS` scenarios=2, tests=3, controls 7/7, gate controls 8/8 |
| `w1-a-run1/corr/correspondence-receipt.txt` | `VTK_TOCA_CORRESPONDENCE=PASS` scenarios=6, STEP_COUNT=25, tests=4, controls 7/7, gate controls 8/8 |
| `gates/repository-hygiene.log` | `bun run verify:repository-hygiene` exit 0 — "PASS: 18704 tracked paths, 0 ephemeral root fixtures" |
| `gates/check-types.log` | `cd apps/vscode && bun run check-types` exit 0 (`CHECK_TYPES_EXIT=0`) |

### Correspondence roster status (honest)

| ID | Status |
| --- | --- |
| C04 | **Partial (executed):** receipt-backed discharge (W0), foreign/wrong-evidence/duplicate receipt, unrelated debt conserved (W1-A). Not executed: stale receipt variant in its own scenario. |
| C05 | **Partial:** snapshot-only observation + correlated handoff (W0 `SCN_SNAPSHOT_PATH`); bounded eviction/no-fabricated-success scenario not extended. |
| C01, C02, C03, C06, C07, C08, C09, C10, C11, C12 | **Not exercised** in this increment. |
| C13, C14 | **Not exercised.** |

R01–R10 mapping and T01–T10 mapping: not completed in this increment.

## W2 — mutations (not executed this increment — honest gap)

M01–M13 were NOT executed fresh on this subject. The incumbent mutation
infrastructure was not run; no negative mutation receipt exists for C3. C13
(historical load-bearing repair ablation) and C14 (D08/K11/F03/K12/D02-C/D03/
D05/K10 replay) are not exercised.

## W3 — canonical adoption (NOT DONE)

`TOCA` is **not registered** in `tools/formal-verification/gate/kernels.ts`
nor dispatched in `vtk-qualify.ts`. Consistent with the ACT gate: canonical
adoption is permitted only after the full roster is exercised, so it was not
started. Q09/Q10 therefore remain unmet.

## Q-gate status

| Gate | Status |
| --- | --- |
| Q01 entry/ancestry | Met for this entry (entry HEAD/TREE verified at session start, clean status) |
| Q02 pinned Dafny + fresh proof | **NOT re-run this increment** (C2 proof receipt is historical, not a C3 receipt) |
| Q03 T01–T10 roster | **NOT re-established this increment** |
| Q04 trust/unobservable register | Partial (UNOBSERVABLE_AT_SEAM class implemented; register not written) |
| Q05 reachability/non-vacuity | Partial — positive scenarios exercised (6) |
| Q06 full C01–C12 | **NOT met** (see roster status) |
| Q07 C13/C14 | **NOT met** |
| Q08 fresh M01–M13 | **NOT met** |
| Q09 canonical scoped TOCA gate | **NOT met** (not registered) |
| Q10 canonical unscoped gate | **NOT met** |
| Q11 extension check-types | **Met** — exit 0, `gates/check-types.log` |
| Q12 repository hygiene | **Met** — exit 0, `gates/repository-hygiene.log` |
| Q13 production/VTK regression suites | **NOT re-run this increment** |
| Q14 subject/invocation/manifests/stash | Met for the commits above; runtime delta = zero production files changed (only test, formal-verification tooling and evidence) |
| Q15 terminal classification/board/closure | This report + manifest + SHA-256SUMS (evidence-only closure commit follows) |

## Limitations

- All stimuli are scripted (`REAL_PRODUCTION_SEAM`, not live). No live evidence
  and no universal runtime refinement/liveness claim is made.
- Correspondence is only established for 6 scenarios / 25 declared steps.
- No D1 claim: canonical adoption (W3), mutation campaign (W2) and the rest of
  the C01–C12 roster are explicitly outstanding.

## Reopen point

Reopen by continuing the W1 batches on top of `8dcdbfb0a`:
(B) C01/C02/C03/C08/C09; then (C) C06/C10; the unexercised remainder of
C04/C05 (stale receipt variant, bounded eviction); C07/C11/C12; then C13/C14,
fresh M01–M13, and only then W3 registration + W4 closure.
