# ACT-CLINEMM-OPD-01-C5-C3-HAA04-C7-SUBJECT-DRIFT-RECOVERY-01

**Terminal disposition: D2 — OPD_C5_C3_PARTIAL_QUALIFICATION.**
Bounded source recovery + fail-fast ordering are DELIVERED and GREEN; the
mandatory native OPD qualification PASSES on the exact committed subject. The
packaging-equivalent **unscoped** qualification (W3) could NOT be concluded on
this harness (the host terminates a command job at its 600 s containment
deadline; the unscoped route needs ~17 min). It was interrupted mid-run with no
verdict and is therefore **NOT CONCLUDED — not a PASS**.

Classification: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM, NOT_LIVE.
ARTIFACT_IDENTITY=NOT_PRODUCED. LIVE_QUALIFICATION=NOT_PERFORMED.

---

## Mandatory terminal report

```
ACT_ID=ACT-CLINEMM-OPD-01-C5-C3-HAA04-C7-SUBJECT-DRIFT-RECOVERY-01
TERMINAL_DISPOSITION=D2 OPD_C5_C3_PARTIAL_QUALIFICATION
ENTRY_HEAD/TREE=34a9f1c58ca77d9897f50e9a6c24c60e4d3b0ad4 / 4184bd4073f4516590e526a2363159b99f377c3e (branch main; tracked clean; no active git op; stashes daf01-wip + DURABLE-JOB-OBSERVATION-01-CORRECTION-02 preserved)
PREDECESSOR_EVIDENCE_CUSTODY=sha256sum -c SHA256SUMS on .factory/evidence/ACT-CLINEMM-OPD-01-C5-C2-CANONICAL-SUBJECT-DRIFT-RECOVERY-01 == ALL OK (12 entries). c2 manifest 3c1e9687f051433e2298a496ceb166c378a0b7c5d26b2a6452b421899e10a199 unchanged; c1 manifest preserved. logs/predecessor-custody.log
INCIDENT_AND_ACTUAL_ACTIVE_MANIFEST=initially active manifest was opd01c5c2 (sha 3c1e9687…); incident key production:agent-runtime expected a489785e69b22515… actual c503bbd95643a384…
W0_RED_AND_CAUSAL_DISCRIMINATOR=validateOpdSourceManifest(c2, current source) -> ok=false checked=40 mismatched=[driver:c5,gate:kernels,gate:vtk-qualify,production:agent-runtime], missing=extra=duplicateKeys=malformedHashes=missingFiles=[]. Incident key/expected/actual reproduces exactly. Causal commit 497cda9027cd7d3102553a785cdcee47d352944c (HAA-04-03-C7): old bytes (497cda902^) sha256 a489785e69b22515f19d75510ae5aa01e13abdf602bfa1a8ee7b4e8361905942 (C5-C2 accepts), new bytes sha256 c503bbd95643a384c6239a7700a270fb6fc0aaf8c3f1d53f05fa365232d3a488 (C5-C2 rejects); HEAD bytes == c503bbd9…. logs/w0-w1-admission-receipt.txt, logs/w0-causal-discriminator.txt
HAA04_C7_DELTA_AND_OPD_INVARIANT_CONSERVATION=12 insert / 3 delete in sdk/packages/agents/src/agent-runtime.ts: enforcePhysicalAdmission() moved BEFORE observeProviderRequestSubmitted(request). HAA-04-C7 scope (.factory/acts/ACT-CLINEMM-HAA-04-03-C7/) is provider-submission dispatch attribution, not OPD pause/terminal authority. Both Dafny OPD models, oracle, witness roster, source-admission validator, identity-sets and all 13 mutant .dfy are byte-unchanged (E6 ledger: exactly 4 changed keys, 36 unchanged).
SUCCESSOR_MANIFEST_AND_CHANGED_DIGEST_LEDGER=tools/formal-verification/verification/opd01c5c3.correspondence.manifest.json sha256 5fa71063ef181d92c30e29423491aeddb381c591bc2c9990d79c65022bd0af1c; 40 keys (missing=extra=dup=malformed=missingFiles=[]); 4 changed (driver:c5, gate:kernels, gate:vtk-qualify, production:agent-runtime), 36 unchanged. CHANGED-DIGEST-LEDGER.md
FAIL_FAST_SELECTED_ROUTE_RED_GREEN_AND_EXCLUDED_SCOPE=E1–E6 GREEN: bun test tools/formal-verification/gate/opd01c5-gate-integration.test.ts => 45 pass / 0 fail (115 expects). E2 ablation RED (old ordering, preflight disabled): 6 fail, then restored -> GREEN. E4 excluded scope (kernel vtk04.editor-auto-approval) does not run OPD admission. logs/opd-integration-green.log, logs/opd-integration-e2-ablation-red.log, logs/opd-integration-green-after-restore.log
NATIVE_CHILD_ADMISSION_DIGEST_COUNT_EQUALITY=PASS [OPD_A02] 40 source subjects admitted, manifest 5fa71063ef181d92…; native A02 == child receipt (incumbent C5-C2 digest/count-equality controls remain GREEN: different digest, alternate manifest digest, different count, absent digest/count all rejected).
QUALIFYING_COMMITTED_SUBJECT_HEAD/TREE=886cfd2ba0124a11508d650715859e57214d5165 / 321e7fa57c983685ccba321fa9e706e9e0cbb8fa (branch main, tracked clean at W2; evidence committed separately afterwards)
DAFNY_VERIFICATION_AUDIT_AND_MUTATION_RESULTS=PASS [OPD_FORMAL] model c3c3 verified=70 audit clean sha=f0cda86b21523500…; model c8 verified=32 audit clean sha=f3eee91e0e6e3257…; PASS [OPD_MUTATIONS] 13/13 semantic mutants rejected on intended postconditions. OPD_QUALIFICATION_VERDICT=PASS, W2_EXIT=0. logs/w2-native-qualify.log
AFV_AND_REAL_CORRESPONDENCE_CORP_SEAM_RESULTS=PASS [OPD_AFV] FRESH_AFTER_REBUILD subject=886cfd2ba012… route=@cline/shared,@cline/llms,@cline/agents,@cline/core; PASS [OPD_EXTERNAL_GATE] correspondence executed fresh exit=0 receipt=9db7175787c7fce7 (exact CORP 27/27 + SEAM 33/33 identity-set controls remain GREEN in the gate-integration suite).
INTEGRATION_AND_REGRESSION_GATES=bun test tools/formal-verification/gate/opd01c5-gate-integration.test.ts => 45 pass / 0 fail (includes incumbent C5-C1/C5-C2 tamper, receipt-completeness, exact CORP/SEAM roster, AFV/foreign-subject no-launch and OPD_A02 controls, plus E1–E6). logs/opd-integration-green.log
REPOSITORY_HYGIENE_AND_EXTENSION_TYPECHECK=bun factory/scripts/check-repository-hygiene.ts EXIT=0 (PASS, 24275 tracked paths, 0 ephemeral, 0 non-portable); apps/vscode bunx tsc --noEmit EXIT=0. logs/repository-hygiene.log, logs/extension-typecheck.log
UNSCOPED_PACKAGING_EQUIVALENT_QUALIFICATION_EXIT_VERDICT_DURATION=NOT CONCLUDED. Attempt 1 was terminated by the host 600 s command-job containment deadline (SIGTERM, state=containment_failed, elapsed 600039 ms) before any verdict. It had passed base proof qualification, differential/correspondence/composition checks, VTK-RID and VTK-TOCA external gates and stopped in TOCA external gates; OPD and the final verdict were not reached. No QUALIFICATION_VERDICT emitted. logs/w3-unscoped-qualify.log (72 lines, no verdict)
EVIDENCE_SHA256SUMS_VERIFICATION=sha256sum -c SHA256SUMS => ALL OK
FINAL_HEAD/TREE=see FINAL_HEAD.txt (evidence commit on top of 886cfd2b…; no qualifying source byte changed after W2)
LEDGER_SETTLEMENT=root attested; host children repository-hygiene + extension-typecheck host-verified on the committed working copy
ARTIFACT_IDENTITY=NOT_PRODUCED
LIVE_QUALIFICATION=NOT_PERFORMED
REMAINING_SCOPE_AND_REOPEN_CONDITION=REOPEN W3 ONLY: on a host without the 600 s command-job deadline, on the SAME committed subject 886cfd2ba0124a11508d650715859e57214d5165 (tree 321e7fa57c983685ccba321fa9e706e9e0cbb8fa), run once: nix develop path:./tools/formal-verification --command bash tools/formal-verification/qualify.sh --adversarial and require QUALIFICATION_VERDICT=PASS / RESULT=PASS. If the sandbox blocks writes to the ambient nix fetcher cache, prefix XDG_CACHE_HOME=$PWD/.factory/tmp/<dir>.
```

---

## 1. Custody

| Item | Value |
| --- | --- |
| Repository | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` |
| Branch | `main` |
| ENTRY_HEAD / TREE | `34a9f1c58ca77d9897f50e9a6c24c60e4d3b0ad4` / `4184bd4073f4516590e526a2363159b99f377c3e` |
| SUBJECT_HEAD / TREE (W1) | `886cfd2ba0124a11508d650715859e57214d5165` / `321e7fa57c983685ccba321fa9e706e9e0cbb8fa` |
| Protected stashes | `daf01-wip`, `DURABLE-JOB-OBSERVATION-01-CORRECTION-02` — preserved untouched |
| Predecessor evidence | C5-C2 `SHA256SUMS` verified OK (12 entries), bytes unmodified |

No reset, stash pop, force-push, packaging or install was performed.

## 2. W0 — RED reproduced + causal discriminator

- `validateOpdSourceManifest(opd01c5c2.manifest.json, repoRoot)` on the
  unmodified incident subject: `ok=false`, `checked=40`,
  `mismatched=[driver:c5, gate:kernels, gate:vtk-qualify, production:agent-runtime]`,
  all other lists empty. The incident line reproduces exactly:
  `subject 'production:agent-runtime' hash mismatch: expected a489785e69b22515… actual c503bbd95643a384…`.
  (The other three keys are this ACT's own successor/gate/driver edits, not
  additional production drift.)
- Causal commit `497cda9027cd7d3102553a785cdcee47d352944c` (HAA-04-03-C7):
  `sdk/packages/agents/src/agent-runtime.ts` 12 insertions / 3 deletions —
  `enforcePhysicalAdmission()` moved before
  `observeProviderRequestSubmitted(request)`. Old bytes hash `a489785e…`
  (accepted by C5-C2), new bytes hash `c503bbd9…` (rejected). Production change
  NOT reverted.
- OPD invariant conservation: the changed dispatch functions are not referenced
  by the OPD driver, witness roster, identity sets, oracle or either Dafny model;
  those bytes are unchanged (E6). HAA-04-C7's scope is provider-submission
  dispatch attribution, not OPD pause/terminal authority.

## 3. W1 — bounded successor binding + fail-fast ordering

- New versioned successor manifest `opd01c5c3.correspondence.manifest.json`
  (40 keys; 4 changed digests; 36 unchanged; both older manifests preserved).
  See `CHANGED-DIGEST-LEDGER.md`.
- Canonical registry `gate/kernels.ts` `OPD_MANIFEST`, child default
  `verification/opd01c5.formal-verify.ts` `DEFAULT_MANIFEST`, and the freshness
  fixture all point at the successor. Existing native/child digest+count
  equality, AFV admission and exact-subject controls remain GREEN.
- Fail-fast: `opdSourceAdmissionPreflight(target, seam?, repoRoot?)` reuses the
  single real `validateOpdSourceManifest` + `GateFailure` (no second source
  policy). `qualifyOpdTarget` runs it BEFORE any costly layer; the unscoped
  `main()` runs `opdUnscopedEarlySourceAdmissionPreflight(ONLY_KERNEL)` before
  base proof qualification. The seam (`OpdQualifySeam`) is observation-only and
  cannot admit.

### Executable RED/GREEN controls (E1–E6)

- GREEN: 45 pass / 0 fail (115 expects) in
  `tools/formal-verification/gate/opd01c5-gate-integration.test.ts`
  (`logs/opd-integration-green.log`).
- RED on old ordering for E2: temporarily disabling both fail-fast preflights
  produced 6 fail / 0 pass (`logs/opd-integration-e2-ablation-red.log`);
  restored and GREEN confirmed (`logs/opd-integration-green-after-restore.log`).

## 4. W2 — native canonical qualification on the committed subject (PASS)

```
XDG_CACHE_HOME=$PWD/.factory/tmp/c5c3-nix-cache \
nix develop path:./tools/formal-verification \
  --command bash tools/formal-verification/qualify.sh \
  --target opd01-canonical-adversarial-gate --adversarial
```

`W2_EXIT=0`, `OPD_QUALIFICATION_VERDICT=PASS` (`logs/w2-native-qualify.log`):
OPD_FORMAL c3c3 70 verified audit clean, c8 32 verified audit clean;
OPD_MUTATIONS 13/13; OPD_A02 40 subjects admitted (manifest `5fa71063…`);
OPD_AFV FRESH_AFTER_REBUILD; OPD_EXTERNAL_GATE correspondence fresh exit=0.

## 5. W3 — unscoped packaging-equivalent qualification (NOT CONCLUDED → D2)

```
XDG_CACHE_HOME=$PWD/.factory/tmp/c5c3-nix-cache \
nix develop path:./tools/formal-verification \
  --command bash tools/formal-verification/qualify.sh --adversarial
```

The host terminated the command job at its 600 s containment deadline
(`state=containment_failed`, SIGTERM, elapsed 600039 ms). The partial log
(`logs/w3-unscoped-qualify.log`, 72 lines) shows base proof qualification,
differential/correspondence/composition checks, VTK-RID and VTK-TOCA external
gates passing; OPD and the final verdict were not reached. **No verdict.**

## 6. Gates

- `bun factory/scripts/check-repository-hygiene.ts`: PASS EXIT=0 (`logs/repository-hygiene.log`).
- `apps/vscode bunx tsc --noEmit`: EXIT=0 (`logs/extension-typecheck.log`).

## 7. Reopen condition

Reopen **W3 only**, on the same committed subject
`886cfd2ba0124a11508d650715859e57214d5165` / tree
`321e7fa57c983685ccba321fa9e706e9e0cbb8fa`, on a host without the 600 s
command-job deadline, and require overall `QUALIFICATION_VERDICT=PASS` /
`RESULT=PASS`.

