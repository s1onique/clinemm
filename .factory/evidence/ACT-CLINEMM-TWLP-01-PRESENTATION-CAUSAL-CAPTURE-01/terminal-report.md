# ACT-CLINEMM-TWLP-01-PRESENTATION-CAUSAL-CAPTURE-01 — terminal report

Status: D1 — TWLP_PRESENTATION_DEFECT_CAUSALLY_ESTABLISHED_REPAIR_SOURCE_QUALIFIED (operator live validation pending).

## What was established

1. The real header path is host `deriveTwlProgress` -> `SdkController.getStateToPostToWebview()` -> `sendStateUpdate` -> webview `ExtensionStateContext` reducer (stale fence) -> `TaskHeader` -> `TaskHeaderTwlProgress`. (production-seams.md)
2. The observed symptom in both screenshots is `TWL —` beside a LIVE quantum (`Q 2/8`, `Q 5/8`). In the production renderer `TWL —` is emitted only when a progress value EXISTS and `settlement.status !== "known"`; an absent value renders nothing at all. So the value reached the webview; the settlement, not the transport, was "unavailable".
3. The first divergent boundary is the host header projection: `progress-projection.ts` rule 6 asserted `settled + withdrawn + outstanding === total` as a partition. The Elm kernel does not produce a partition: dispositions count committed STATE while `Domain.outstandingItems` uses `effectivelyOutstanding = isOutstanding || not applicabilityApplies`. A settled obligation whose current qualification applicability was withdrawn (kernel `invalidate_qualification_evidence`, host-reachable from `reconcileCurrentEvidenceApplicability`) is counted in BOTH buckets.
4. That false anomaly (`obligation_counts_do_not_conserve`) drove `deriveSettlement` to `accounting_defect`, which rendered `TWL —` while the quantum (scheduling accounting, read independently) stayed readable — the incident presentation exactly.

## RED / necessity / GREEN

- RED (observed pre-repair): `apps/vscode/src/sdk/task-work-ledger/progress-projection.applicability-withdrawal.twlp01.test.ts`, `TWLP01-R01` failed with `AssertionError: expected [ 'obligation_counts_do_not_conserve' ] to deeply equal []` after the kernel transition, while the pre-transition positive control was `settlement.status="known"`, `anomalies=[]`.
- Necessity: same ledger, same witness — only the single kernel transition (`invalidateItemQualificationEvidence("child","local_subject_advanced")`) changes the outcome. Quantum stays `known` (`roundLimit` value 8) in both cases, so the quantum is not the cause and is not the effect.
- GREEN (post-repair): the same witness passes (2 tests); incumbent suites pass: host `progress-projection.test.ts` (10), `progress-projection.malformed.test.ts`, `progress-publication.test.ts` (7) = 25 tests; webview `TaskHeaderTwlProgress*.test.tsx` + `twl-progress-publication-boundary01.test.tsx` = 42 tests (5 files).

## Repair (one transition only)

`apps/vscode/src/sdk/task-work-ledger/progress-projection.ts` — rule 6 conservation now asserts the kernel's real semantics:
- `settled + withdrawn <= total`,
- `outstanding <= total`,
- `settled + withdrawn + outstanding >= total`,
instead of the false equality. A genuinely non-conserving count set is still reported (`obligation_counts_do_not_conserve`), never repaired. No allocation, quantum, renewal, completion-policy or protocol field changed.

## Gates (executed on the committed subject)

| Gate | Command | Result |
|---|---|---|
| New witness (RED then GREEN) | `cd apps/vscode && ./node_modules/.bin/vitest run --config vitest.config.ts src/sdk/task-work-ledger/progress-projection.applicability-withdrawal.twlp01.test.ts` | RED pre-repair (1 failed, see above); GREEN post-repair: 2 passed |
| Host TWL projection/publication suites | `cd apps/vscode && ./node_modules/.bin/vitest run --config vitest.config.ts src/sdk/task-work-ledger/progress-projection.test.ts src/sdk/task-work-ledger/progress-projection.malformed.test.ts src/sdk/task-work-ledger/progress-publication.test.ts` | 3 files, 25 tests passed |
| Webview TWL header suites | `cd apps/vscode/webview-ui && ./node_modules/.bin/vitest run src/components/chat/task-header/TaskHeaderTwlProgress.test.tsx ... src/components/chat/chat-view/__tests__/twl-progress-publication-boundary01.test.tsx` | 5 files, 42 tests passed |
| Repository hygiene | `bun run verify:repository-hygiene` | PASS: "repository-root hygiene gate PASS: 19060 tracked paths, 0 ephemeral root fixtures", exit 0 |
| Extension typecheck | `cd apps/vscode && ./node_modules/.bin/tsc --noEmit --project tsconfig.json` | exit 0 (log `/tmp/twlp01-tsc.log`: `EXIT=0`) |

Gates not executed by the agent: VSIX packaging/installation, live VS Code GUI dogfood, formal (VTK/Dafny) gate — none required by this ACT and the formal gate does not cover TWL presentation.

## Provenance and limitations

- Incident archives are local and hashed (see production-seams.md §4); A's source head is not in this repository, B's is an ancestor; neither archive carries a TWL header record or `qualificationApplicability`, so the historical incidents remain HYPOTHESIS_ONLY for this mechanism.
- No telemetry was added (W2 not justified): the repair is source-qualified, the live runtime incident is not claimed resolved.
- Removal/ownership of temporary diagnostics: none added, so nothing to remove.
- Operator handoff: build/install via the canonical VSIX path, exercise a fresh/resumed TWL task, capture the header via the normal manual incident export; reopen TWLP-02 on a causally joinable incident.
