# ACT-CLINEMM-HAA-04-03-C7-C2-C1 — EXECUTABLE CORRESPONDENCE AND QUALIFICATION SETTLEMENT

- **ACT_ID**: ACT-CLINEMM-HAA-04-03-C7-C2-C1
- **CLASSIFICATION**: QUALIFICATION_ONLY
- **PRODUCTION DELTA**: NONE (no tracked production source modified)
- **OPERATOR POLICY**: DOGFOOD_DEFAULT_ON_PUBLIC_STABLE_OFF

## TERMINAL_DISPOSITION

**D1 HAA04_03_C7_C2_C1_EXECUTABLE_CORRESPONDENCE_AND_QUALIFICATION_CLOSED**

All mandatory proof, correspondence, integration, predecessor-conservation, affected
executable gates and evidence settlement requirements are complete. One pre-existing,
ACT-independent incumbent test failure is reported honestly below and is NOT a prerequisite
of C7 qualification (no production repair is authorized here).

## ENTRY_HEAD/TREE

- ENTRY_HEAD = `e8abde589c648ca847b6b9127ad9b01024470aac`
- ENTRY_TREE = `930c4a2a90d16a6eda4fc6bfdec8463d5a094438`

## PREDECESSOR_CUSTODY

- Accepted C7-C2 subject `b100c10efb7ce1ed97f3359e65dfaac9faec1412` reconciled in Git history
  (`cef6355fc` is its landing commit); HEAD is later lineage, so source identities were
  discovered and verified rather than historical ancestry assumed.
- The original C7-C2 mutant-only evidence root
  `.factory/acts/ACT-CLINEMM-HAA-04-03-C7-C2/` is PRESERVED UNCHANGED (7 files; verified
  `git diff` clean after an accidental transient write during the mutant re-run was
  reverted with `git checkout --`).
- C7-C1 runtime guard, the accepted archive repair, protected stashes `stash@{0}` (`daf01-wip`)
  and `stash@{1}` are preserved. No production file was modified.

## PRODUCTION_DELTA_FROM_ACCEPTED_C7_C2_SUBJECT

NONE. This ACT adds only: one Dafny harness, one correspondence runner, two test suites and
the evidence root. `apps/vscode/src/sdk/automatic-incident-export-sources.ts` and
`apps/vscode/src/sdk/cache-economics-export.ts` are untouched.

## DAFNY_VERIFY_AUDIT_MUTANTS

- Model `haa0403c7c2.archive-scope-qualification.dfy` UNCHANGED
  (sha256 `c81f05b9cafa6343390ba31e3c4e241ce234875c45a66a59e09f7faf9cdd0008`).
- Closure `dafny verify --verify-included-files`: exit 0, 0 errors (`raw-c7c2-dafny-verify.log`).
- Audit: no `assume`, `{:axiom}`, `{:verify false}`, `expect`, `{:extern}` in any of the five
  closure members (enforced by the runner's fail-closed static scan).
- Dafny 4.11.0; translated JS artifact sha256 `5ec11587ae445545f05b5e4ac00bc30075eaea1e31852d003b58eacb541d9aaf`
  executed under Bun, exit 0 (`raw-c7c2-harness-translate-run.log`).
- Mutants: six C7-C2 semantic mutants re-executed against the unchanged model —
  6/6 REJECTED (errors 9/7/3/3/2/3), baselines green before and after, failures 0
  (`haa0403c7c2-mutants-receipt.json`).

## EXECUTABLE_ORACLE_ROSTER_AND_CORRESPONDENCE

- `HAA0403C7C2_CORRESPONDENCE=PASS`
- ORACLE_ROWS=13 (independently declared roster a01–a13), VITEST_TOTAL=14,
  VITEST_PASSED=14, VITEST_FAILED=0, VITEST_SKIPPED=0, FAILURES=0.
- Every row is decided through the ACTUAL archive consumer (`prepareAutomaticIncidentExport`
  → `joinAutomaticIncidentExportSources` → `joinCacheEvidence` →
  `joinPreparationDispatchBindings`, then `buildCacheEvidence`) and compared against the
  ACTUAL `cache-evidence-projection-attribution.jsonl` and `cache-evidence-summary.json`
  (`projectionAttribution.dispatchBinding` counts).
- Row identity pins the retained row's observed session/task/preparation/submitted, the
  incident session/task, the candidate count, the decision and the seven summary aggregates.
- Structurally unreachable model cases are declared in `formal-coverage.md` and NOT
  fabricated as oracle rows.

## ACTUAL_X07_NAMESPACE_AND_ZIP_READBACK

`apps/vscode/src/sdk/__tests__/haa0403c7c2-x07-integration-namespace.witness.test.ts` (1/1 PASS):
real `SessionRuntime` + `AgentRuntime` offline-adapter route (one adapter invocation, one
runtime-emitted submission observation); retained preparation `taskId` ASSERTED EQUAL to the
certified TDP logical invocation `taskId` (and session and preparation); actual incident ZIP
read back: `dispatch.status = joined`, one attempt whose `attemptId` equals the certified
`modelRequestId`, `usageStatus = known`, `inputTokens = 120`, `outputTokens = 30`; summary
`joinedPreparations=1, unjoinedPreparations=0, ambiguousPreparations=0, certifiedAttempts=1,
attemptsWithKnownUsage=1, attemptsWithUnknownUsage=0`. Evidence class SYNTHETIC_REAL.

## FOREIGN_SCOPE_AND_USAGE_EXCLUSION

- C7-C2 archive witnesses re-executed: 11/11 PASS (`c7c2c1-c7c2-archive-witnesses.log`) —
  foreign-task exclusion (X01), same-task positive control (X02), preparation/prefix/foreign
  session exclusion (X03/X03b), ambiguity (X04/X04b), retry/replay conservation (X05),
  known-zero versus unknown usage (X05b), both cache-producer availability branches
  (X06/X06b), no-certified-submission (X08).
- Oracle a06 (foreign task), a05 (foreign preparation), a12 (prefix-only) are all `unjoined`
  with zero certified attempts.

## OBSERVER_OFF_FAULT_CONSERVATION

`haa0403c7-final-submission-lineage.witness.test.ts` re-executed: 6/6 PASS — C7-ROW6
(observer OFF and observer FAULT do not change request, admission, dispatch or terminal
outcome) and C7-ROW3 (physical attempt ceiling emits NO submission observation for a denied
attempt) are conserved.

## PREDECESSOR_FORMAL_RECEIPTS (exact-source-bound, conserved not re-executed)

| Subject | Receipt | Result |
|---|---|---|
| HAA-04-02-C2 | `ACT-CLINEMM-HAA-04-02-C2/haa0402c2-dafny-verify-included.txt` | 176 verified, 0 errors |
| HAA-04-03 kernel | `ACT-CLINEMM-HAA-04-03/haa0403-dafny-verify-model.txt` | 49 verified, 0 errors |
| C5 | `ACT-CLINEMM-HAA-04-03-C5/haa0403c5-{dafny-model,correspondence-receipt}.txt` + mutants | 100/0; 29 oracle rows, 30 tests, 0 skipped, 13 mutants |
| C6-C1 | `ACT-CLINEMM-HAA-04-03-C6-C1/haa0403c6c1-{dafny-model,correspondence-receipt}.txt` + mutants | 100/0; 430 oracle rows, 431 tests, 0 skipped, 7 mutants |
| C7 | `ACT-CLINEMM-HAA-04-03-C7/{haar0403c7-dafny-verify.log,haa0403c7-*}` | 130/0; 94-row correspondence, 12 mutants |
| C7-C1 | `ACT-CLINEMM-HAA-04-03-C7-C1/{c7c1-dafny-include-set-verify.log,haa0403c7c1-model-oracle-rows.txt}` | 158/0; 28-row correspondence, 5 mutants |
| C7-C2 | this ACT | fresh verify/audit, 13-row executable correspondence, 6-mutant conservation |

## AFFECTED_EXECUTABLE_GATES

- Extension typecheck (`bunx tsc --noEmit` in `apps/vscode`): exit 0
  (`c7c2c1-extension-typecheck.log`).
- Repository hygiene (`bun factory/scripts/check-repository-hygiene.ts`): PASS — 25200
  tracked paths, 0 ephemeral root fixtures, 0 non-portable paths
  (`c7c2c1-repository-hygiene.log`).
- SDK artifact freshness (`bun factory/scripts/sdk-artifact-freshness.ts`): exit 0
  (`c7c2c1-sdk-artifact-freshness.log`).
- Affected HAA-04 witness + correspondence suites and TDP/cache-economics export suites
  (`c7c2c1-affected-suites.log`): 63 passed, 464 skipped (oracle-gated suites without the
  oracle env), 1 pre-existing failure.
- Lint on the two added suites: clean (`biome lint`, 2 files checked, no diagnostics).
- **Pre-existing failure (NOT caused by this ACT)**: `cache-economics-export01.ce01c01`
  `measures the archive growth of the cache members against the existing fixture`
  (482 vs 481). Reproduces with every file this ACT added removed from the tree; no
  production delta exists in this ACT; no repair is authorized.

## NATIVE_SOURCE_ADMISSION_CONSERVATION

Active OPD source-admission manifest `opd01c5c4.correspondence.manifest.json` validated by
the ACTUAL validator `validateOpdSourceManifest` (opd01c5.source-admission.ts):
`ok=true checked=40 mismatched=0 missing=0 extra=0 dup=0`. The superseded historical
manifests (`opd01c3c*`, `opd01c5`, `opd01c5c1..c3`) are bound to earlier source states and
remain historical receipts; their bound subjects did not change in this ACT.
No full packaging campaign, no VSIX build, no installation, no push.

## SUBJECT_HEAD/TREE

- SUBJECT_HEAD = `e8abde589c648ca847b6b9127ad9b01024470aac`
- SUBJECT_TREE = `930c4a2a90d16a6eda4fc6bfdec8463d5a094438` (pre-commit working subject)

## FINAL_HEAD/TREE

Recorded in `FINAL_HEAD.txt` of this evidence root.

## EVIDENCE_ROOT_AND_SHA256_MANIFEST

`.factory/acts/ACT-CLINEMM-HAA-04-03-C7-C2-C1/` with `SHA256SUMS` (verified with
`shasum -a 256 -c SHA256SUMS`).

## HOST_LEDGER_SETTLEMENT

`repository-hygiene` and `extension-typecheck` settled by genuine host verification;
`root` settled by semantic attestation; outstandingCount=0.

## Mandatory invariants

- HAA04_03_OVERALL=D2 (C7 bounded end-to-end exact-scope qualification is now closed; the
  overall HAA-04-03 programme remains partial on its other increments)
- TOKEN_OR_COST_SAVINGS=NOT_ESTABLISHED
- LIVE_QUALIFICATION=NOT_EXECUTED
- VSIX_INSTALL=NOT_AUTHORIZED
- PUSH=NOT_PERFORMED

## NEXT_SINGLE_STEP

C7 bounded end-to-end exact-scope qualification is closed. Next selection is the remaining
E3 scope/prefix/supersession necessity and subsumption check. NOT begun autonomously. STOP.
