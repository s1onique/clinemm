# ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-17-F5-STATEFUL-EXECUTABLE-CORRESPONDENCE-01

Bounded F5 result only. Authorized scope: F5. **Production delta: NONE.** No
dedicated testbed. Overall OPD track remains **D2**.

## 1. Custody / source identity

| Field | Value |
| --- | --- |
| Entry HEAD | `4b88b2d1abd8c70947271d606ec5bdd5dc0d03b6` |
| Entry tree | `97ad8b0c718e11073f7abfa79225453cac617482` |
| First implementation commit (subject) | `f40941d485fb8fe3983b7b9613d4b7ab55d46552` |
| Subject tree | `3403a3e8e28b800af43bcf8c5c9f8c49c1a36217` |
| Subject worktree status | clean |
| Final head/tree | see `evidence/f5-source-identity.txt` + closing evidence commit (evidence-only commit) |

Protected stash `SEP01-baseline-vscode` and foreign worktrees preserved. No
reset/rebase/cherry-pick/push.

## 2. What was delivered (qualification-only, additive)

- `tools/formal-verification/verification/opd01c9c1c17.f5.harness.dfy` — versioned
  F5 harness over the frozen C10 composed model: one `C4.Comp` state driven
  through 14 composed operations, 15 `EmitRow` boundaries
  (`C17_F5_00_INITIAL` … `C17_F5_14_D_SETTLE`), a `PubFold` publication fold and
  F5 lemmas (`F5_Chain_OwnerAndGeneration`, `F5_Chain_CSettlesOnce_AndNoops`,
  `F5_PublicationFold`, `F5_TurnScopedProjections`).
- `apps/vscode/src/sdk/__tests__/opd01c9c1c11.ordinary-q5-correspondence.test.ts`
  — additive, read-only 15-boundary capture (`captureF5(0..14)`), one
  `F6RunIndexBijection` (A=1/B=2/C=3/D=4), new raw marker
  `OPD01C9C1C17_F5_OBSERVED`. All original F5 assertions and the original
  `OPD01C9C1C13_F5_CHAIN` payload preserved.
- `tools/formal-verification/verification/opd01c9c1c17.f5.strict-correspondence.ts`
  — hardened C17 comparator (15 rows × 27 fields = 405 strict comparisons,
  duplicate-aware, fail-closed shape/order/type).
- `tools/formal-verification/verification/opd01c9c1c17.f5.comparator-controls.ts`
  — 17 corruption/semantic controls.
- `tools/formal-verification/verification/opd01c9c1c17.f5-receipt.ts` — bounded
  ACT-owned fresh-build receipt runner (completeness enforced at the runner
  boundary; no global canonical admission).

Frozen models (C10/C7/C6/C5/C4/C1/C8/C3) and the C13/C14/C15 harness bytes are
unchanged; only a versioned C17 harness + additive seam observer were added.

## 3. Correspondence result (committed candidate)

- Focused witness on committed candidate: `Tests 1 passed` (7300-byte observed raw).
- **REQUIRED = 15, EXECUTED = 15, COMPARED = 15, PASSED = 15.**
- **Compared fields: 405 total, 405 passed, 0 mismatches, 0 problems.**
- Per-row: every `C17_F5_*` row compared 27/27.
- 27 compared fields: `phase, c8phase, ownerBound, ownerRun, pending, gen,
  displacedBound, displacedRun, markerBound, markerInterrupted, markerGen,
  markerOcc, eff, trInterrupted, trOcc, cause, running, ctrl, settle, raw,
  unclass, distinct, mult1, mult2, mult3, mult4, multOther`.
  `stamp` is **diagnostic-only** (never equated to the shared production minter seq).

Semantic outcome (model-derived from compiled Dafny execution, matching the
real seam): 3 CONTROL writes + one C settlement; duplicate / re-evaluation /
A+B stale produce no further writes; then fourth CONTROL + one D settlement —
raw 6, effective 2, per-occurrence multiplicity C=1, D=1; zero UNCLASSIFIED;
no effect/authority drift from duplicate, re-evaluation or stale events.

Replay classification preserved: stale/duplicate injected deliveries are
`ADVERSARIAL_SYNTHETIC`; the genuine production seam is `REAL_PRODUCTION_SEAM`
(not `LIVE`).

## 4. Formal qualification (committed bytes)

Pinned `nix develop path:./tools/formal-verification`:
Dafny 4.11.0 / Z3 4.16.0 / Node v22.22.3 (bun 1.4.4 outside nix).

Transitive include closure (9 files), each `dafny verify` AND `dafny audit`:

- `opd01c9c1c17.f5.harness.dfy` — verify 35 verified, 0 errors; audit 0 findings.
- C10/C7/C6/C5/C4/C1/C8/C3 — verify_exit=0, audit_exit=0, 0 findings each.

Totals: **VERIFY_FAIL=0, AUDIT_FAIL=0** (logs under `evidence/formal/`).

## 5. Fresh compiled oracle + receipt

- Compiled artifact: `opd01c9c1c17.js`, size 179915, sha256
  `80290ed6e493c92eed8a8a753eef7e4e202994717d943435e22f9b2a39e39016`.
- Raw expected sha256 `66c5b8370c0970c80fa31e952f172f2da264dfa58048c2feda3b946a72f2c4b6`
  (15 rows); raw observed sha256 `a4422d6f9b51b8ec1de4897e4fe03ff131a0971c054be84742d1ed85a0410271`.
- Harness sha256 `7876487734e2fa8ad6f2ed4023ff099f2bb24b5b00dc71b21f67635d28455368`.
- Comparator sha256 `3da6ae466cbf2efff1fb6b23c5fe9be6e71db586800020806cb6d567ba34fb8b`.
- Controls sha256 `684ab94dd344204426ef07908f7e1569c0d43c0420bafd52f667019cd291b5c9`.
- Witness sha256 `9f4d3fbb83563f51dd04ae202e1ee8d4cd38fc3979612707f42737c890661711`.
- Config sha256 `68507af147caca3780416aac3d6e2ea93e87cfe117f165f1f9defeca682d4406`.
- Receipt `requiredComplete=true` (buildExit 0, nodeExit 0, 15 expected rows,
  GREEN 405/405, controls 17/17).

## 6. Controls

17/17 pass (`evidence/f5-controls.log`, `evidence/f5-controls-summary.json`),
including:
- wrong-expected / wrong-observed value, duplicate-key / duplicate-row,
  missing-row, extra-row, malformed JSON, wrong type, zero rows, out-of-order
  rows, stale source identity;
- **16 — semantic mutant** (`C17_F5_08_C_DUPLICATE|eff` 1→2): killed **at the
  intended `eff` semantic comparison** (not just identity failure), i.e. the
  F5 duplicate/stale/independent-positive discriminator is load-bearing.
- Original raw artefacts restored → 15/15 GREEN reconfirmed.

## 7. Honest limitations / remaining global qualification

- This bounded ACT qualifies **F5 only**; it is never C9-C1 OPD overall D1.
- Wider qualification remains **D2**: F1/F4/F6/P1 general families, C11 strict
  final rebinding, full canonical VTK/CQ restoration and affected full mutants
  remain outstanding.
- `ARTIFACT_QUALIFICATION=NOT_EXECUTED_OPERATOR_OWNED`;
  `LIVE_QUALIFICATION=PENDING_OPERATOR`;
  `OPERATOR_HANDOFF=NO_OVERALL_OPD_QUALIFIED_HANDOFF`.
- `PRODUCTION_DELTA=NONE`; `CANONICAL_OPD_AND_CQ=NOT_IN_SCOPE`.

## 8. Files

```
REPORT.md
SHA256SUMS
evidence/f5-raw-expected.txt
evidence/f5-raw-observed.json
evidence/f5-receipt.json
evidence/f5-comparison-receipt.json
evidence/f5-controls-summary.json
evidence/f5-controls.log
evidence/f5-comparator.log
evidence/f5-build.log
evidence/f5-witness.log
evidence/f5-dafny-version.txt
evidence/f5-z3-version.txt
evidence/f5-node-version.txt
evidence/f5-source-identity.txt
evidence/formal/verify-*.log
evidence/formal/audit-*.log
evidence/formal/verify-audit.sh
```

