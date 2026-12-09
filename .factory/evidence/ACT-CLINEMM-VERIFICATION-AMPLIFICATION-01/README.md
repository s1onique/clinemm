# ACT-CLINEMM-VERIFICATION-AMPLIFICATION-01 (VA-01) — EVIDENCE BUNDLE

## §14.1 EVIDENCE BUNDLE INDEX

This directory is the repository-native evidence record for VA-01. It uses the
repository's own `.factory/evidence/<ACT-ID>/` convention: no dedicated evidence
platform was built, and no evidence database was created.

| §14.1 required item | Artifact |
|---|---|
| 1. Selected production seam | `w1-candidate-decision-record.md` — §"SELECTED SUBSYSTEM", §"SOURCE PATH AND SYMBOL", §"EXACT PRODUCTION CALL PATH" |
| 2. Frozen decision inventory | `w1-candidate-decision-record.md` §"APPLICABLE INVARIANTS" + `w2-baseline-characterization.md` §8.4 (D1–D6, 32 atomic conditions) |
| 3. Independent condition witness matrix | `w3-mcdc-witness-matrix.md` §9.3 (per-decision witness tables + independence pairs) |
| 4. Frozen mutation inventory and exact patches | `w4-mutation-inventory.md` §10.3 (12 mutants, exact anchors) + `factory/scripts/va01-mutation-harness.ts` (the executable patches) |
| 5. Baseline mutation results | `w4-mutation-inventory.md` §10.7 |
| 6. Amplified mutation results | `w5-amplification-result.md` §12.1 |
| 7. Detecting test identifiers | `w4-mutation-inventory.md` §10.7 + `w5-amplification-result.md` §12.1 (named test cases quoted verbatim) |
| 8. Execution commands and outcomes | `w2-baseline-characterization.md` §8.1/§8.2, `w3-mcdc-witness-matrix.md` §"W3 EXECUTION EVIDENCE", `w8-terminal-qualification.md` |
| 9. Source identity | everywhere: `ENTRY_HEAD eb2a18039133ebee95650628e169177327e03871`, production SHA-256 `f7d879d39593b2528df60c5919dd6b40cc7f9d3a03037c10b6032d103233200b` |
| 10. Measured verification economics | `w6-w7-economics.md` §13.1–§13.5 |
| 11. Known limitations | `w1-candidate-decision-record.md` §"KNOWN LIMITATIONS" + `w6-w7-economics.md` §13.5 |
| 12. Adoption recommendation | `w6-w7-economics.md` §13.7 (**ADOPT_TARGETED_VERIFICATION_PATTERN**) |

## DELIVERED SOURCE ARTIFACTS

| Path | Role |
|---|---|
| `apps/vscode/src/sdk/__tests__/task-work-ledger.verification-amplification01.va01-mcdc-witness.test.ts` | The executed source-level independence witnesses (W3), plus the retained behavioural tests. No production change. |
| `factory/scripts/va01-mutation-harness.ts` | The FROZEN MUTATION INVENTORY and its READ-ONLY `--list` listing. **CORRECTION-02: the mutation EXECUTION and calibration paths are DISABLED** — they refuse read-only, before any worktree is created and before any file is created, modified or removed. The CORRECTION-01 harness mirrored the operator's dependency store into the worktree, which made the worktree's `node_modules/@cline` a junction to the operator's real scope directory, so `linkWorkspacePackages()` removed and replaced the OPERATOR'S ACTIVE package links through that scope. No dependency. |

## §14.2 EVIDENCE IDENTITY

| Binding | Value |
|---|---|
| Production source identity | `eb2a18039133ebee95650628e169177327e03871` |
| Production source SHA-256 (unmodified, before and after) | `f7d879d39593b2528df60c5919dd6b40cc7f9d3a03037c10b6032d103233200b` |
| Test source identity | the VA-01 witness file, at the content committed in DELIVERY_HEAD |
| Mutation inventory identity | `w4-mutation-inventory.md` §10.3, bound to the pinned production SHA-256; the harness refuses to run against any other source |
| Execution environment | darwin, node v26.0.0, bun 1.4.4, vitest 4.x, `apps/vscode/node_modules/.bin/vitest` |
| Commands | see `w2-baseline-characterization.md` §8.1 and `w8-terminal-qualification.md` |
| Result artifacts | `tmp/va01-mutant-<M>.log` (per-mutant run logs) and `tmp/va01-calibration-clean.log`, produced by the harness during the challenge |

**QUALIFIED_SOURCE_HEAD vs DELIVERY_HEAD.** The qualified source and the qualified test
inputs are byte-identical between QUALIFIED_SOURCE_HEAD and DELIVERY_HEAD: the only
difference between the two commits is that the second one adds the evidence documents
(the §14.1 bundle) and the terminal report. The production source file
(`apps/vscode/src/sdk/task-work-ledger/before-tool-admission.ts`) and the witness test
file are **unchanged** between the two commits — this is asserted by the per-file
SHA-256 values recorded in `w8-terminal-qualification.md`.

**Honest statement.** The evidence artifacts were generated BEFORE the delivery commit.
They are bound to the production source identity and to the test source content, NOT to
the delivery commit itself. No evidence artifact is claimed to be bound to DELIVERY_HEAD
merely because it was generated before it.

## §16 EVIDENCE QUALITY — the vocabulary used, honestly

| Claim made | Class used | Not claimed |
|---|---|---|
| The production decision was exercised through a deterministic test | **REAL_PRODUCTION_SEAM** | — |
| The defects introduced during the challenge are artificial | **SYNTHETIC_REAL** | not a LIVE incident reproduction; not LIVE behavioural qualification; not evidence that a historical production failure occurred; not proof of global software correctness |
| The independence witnesses | **EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS** | **NOT** `MEASURED_RUNTIME_MCDC` — no condition or MC/DC instrument exists in the repository and none was installed. **No numeric independence ratio is asserted** (exit marker `INDEPENDENCE_EVIDENCE_PARTIAL_UNQUANTIFIED`). |
| The mutation verdicts | Executed test outcomes against synthetic defects | not a mutation-score claim about the repository |
| The coverage metrics | Counts of executed witnesses | not coverage-tool readings; no MC/DC inferred from branch coverage |

## THE HEADLINE RESULT, IN ONE PARAGRAPH

The pilot's measurable outcome is a **negative result with a positive byproduct**. On
the single bounded seam examined — the Task Work Ledger's work-plane execution
admission boundary — the **incumbent ClineMM verification suite already killed 12 of 12
frozen meaningful safety-relevant mutants** aimed at its most consequential decisions.
No verification gap existed, and none was manufactured to justify the ACT. What the
ACT leaves behind is reusable: an explicit frozen decision inventory, a per-condition
classification of executed independence witnesses, and a frozen mutant inventory with
exact reproducible patches.

**The mutation EXECUTION harness is DISABLED pending isolation.** The CORRECTION-01
harness mirrored the operator's dependency store into the disposable worktree, which
made the worktree's `node_modules/@cline` a junction to the operator's real scope
directory; `linkWorkspacePackages()` then removed and replaced the OPERATOR'S ACTIVE
package links through that scope. `node_modules/` is untracked, so the unchanged
production hash and a clean `git status` were both blind to that mutation. The
execution and calibration paths are therefore disabled and refuse read-only; the frozen
inventory and its read-only `--list` listing are preserved. **No claim is made that
the current mutation harness is safely reusable.**

The recurring cost of the retained oracle is **+0.17 s** (≈4% of a 4.21 s focused
gate), with **0 new dependencies** and **zero production semantic change**.
