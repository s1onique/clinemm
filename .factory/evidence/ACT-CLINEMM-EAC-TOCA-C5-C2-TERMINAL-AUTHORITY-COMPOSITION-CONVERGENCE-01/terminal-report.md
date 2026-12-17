# ACT-CLINEMM-EAC-TOCA-C5-C2-TERMINAL-AUTHORITY-COMPOSITION-CONVERGENCE-01 — Terminal Report

Evidence root: `.factory/evidence/ACT-CLINEMM-EAC-TOCA-C5-C2-TERMINAL-AUTHORITY-COMPOSITION-CONVERGENCE-01/`
Local disposition: **D2 C5_C2_TERMINAL_AUTHORITY_COMPOSITION_PARTIAL** (useful evidence; exact unmet predicates below)

## Source identity

- ENTRY_HEAD: `4358585fe7bb8e1cceef92bcf031cd64f9724946` / ENTRY_TREE: `c4aa24eb1e4b5cf780823020e74cec77acdcc4ae`
- Subject commit 1 (W1–W4 witnesses): `ca90c5dcc8de2eee5d304ce50de3456f9330512f` / tree `651fa5ac85f4dc73bddcc5902825910ba1043b05`
- **QUALIFICATION_SUBJECT_HEAD**: `448ee6f2eb9ab08f75b41d4be51de1c501afe5d8` / **QUALIFICATION_SUBJECT_TREE**: `420a0e71a8f79bed203e46f204e52c582dd29713` (type-narrowing fix to the F06 witness; all frozen-subject receipts below are bound to this HEAD/tree)
- Witness files changed: `terminal-recovery-authority-c5c1.d08.probe.test.ts`, `terminal-recovery-authority-c5c1.k11.probe.test.ts`, `terminal-recovery-authority-c5c1.f03.probe.test.ts`, `terminal-disposition-pressure-c4.probe.test.ts`. No production source, no config, no wire/API change.
- Protected stashes preserved: `cb839fdfc7e47df720c924c98b9ec6a744b0226d` (stash@{0}), `7e501263a5a52a1793458e4d273ab29f9622461d` (stash@{1}). No push. C5-C1 evidence bytes untouched.

## Witness results (working-tree receipts, pre-freeze)

| Witness | Receipt | SHA-256 | Result |
| --- | --- | --- | --- |
| W1 / D08-B2 (B2-A..D, exact +1 cardinality) | `receipt-c5c2-d08b2-vitest.full.log` | `93cf3f4babca9678c1a8ea97a810dcfc434bef6b6dc2872b9673c8fed18dd925` | 8/8 green, exit 0 |
| W2 / K11-C2 (C2-A..D) | `receipt-c5c2-k11c2-vitest.full.log` | `3f95c422f70a4e25baf97c0783d5e8cefa12600119ceee1d66d82848c96403d3` | 8/8 green, exit 0 |
| W3 / F03-B2 + K12 + host wiring | `receipt-c5c2-f03b2-vitest.full.log` | `919b189f25baa358bdd10b8f9f4deae8a803f7b72c4e1d2f27829714d5a8247f` | 14/14 green, exit 0 |
| W4 / D02-C2-F02 + D03-F06 | `receipt-c5c2-w4-c4pressure-vitest.full.log` | `e4b08e48c1ed2a7eec07dfe669b97bb5c0f672034e303a3946f2c2bee0d01414` | 8/8 green, exit 0 |

Reports: `d08b2-report.md`, `k11c2-report.md`, `f03b2-report.md`, `w4-d02c-d03-report.md`.

## Frozen-subject gates (bound to 448ee6f2 / 420a0e71)

| Gate | Receipt | SHA-256 | Result |
| --- | --- | --- | --- |
| Extension typecheck (`cd apps/vscode && bun run check-types`) | `receipt-c5c2-frozen-typecheck.log` | `79c6367418f8aa20742b032d1ad3b4d90577a17402ebc1f96d799d3972366369` | EXIT=0 |
| Repository hygiene (`bun run verify:repository-hygiene`) | `receipt-c5c2-frozen-hygiene.log` | `96d04e27e3c6cd50d73c9b895aa9c14ab61d25bf85928ea23a6d62a3399206d6` | PASS, exit 0 (18602 tracked paths) |
| C1 Branch B (`bctl01` 13 + `bctl01-c1` 4 + `eac-toca` 2 + `eac02` 7) | `receipt-c5c2-frozen-c1-branchb.log` | `d40a86d116702b581a1d15ec7662b4310dc4189e4d3fdc35baef03573620b87a` | 26/26 green, exit 0 |
| hbop01 baseline (`host-blocked-outcome-publication01.hbop01.test.ts`) | `receipt-c5c2-frozen-hbop01.log` | `3d7a38f56b2af133b691c786d31751cc2f90075635b5a3eee7d4603b8a2da7b1` | 8 failed / 4 passed (12), exit 1 — identical to the admitted C4 baseline (8 failed / 12) |
| Witness suite on frozen subject (4 files) | `receipt-c5c2-frozen-witnesses-vitest.log` | `f857744a7a7fb518b43841a03b023020c2de93485efdea85e656b69d410cb670` | 38/38 green, exit 0 |
| Regression suite (C2/C3/C4/C5 + CHRJ/BJCC/EAC10, 24 files) | `receipt-c5c2-frozen-regression-vitest.log` | `fc6f72bcba24364a03b5292e9f80a09cf212715fc4c37de28ce626fe379f8fee` | 139/139 green, exit 0 |

## Witness static typecheck

- `terminal-disposition-pressure-c4.probe.test.ts`, `terminal-recovery-authority-c5c1.k11.probe.test.ts` and `terminal-recovery-authority-c5c1.f03.probe.test.ts` are members of the base extension compile: the canonical `tsc --noEmit` caught `TS2339` in the F06 witness during this campaign (fixed in `448ee6f2`) and then exited 0 — so those three witnesses are statically typechecked by the canonical gate.
- `terminal-recovery-authority-c5c1.d08.probe.test.ts` is excluded from `apps/vscode/tsconfig.json` (line 633; TS6059 because it imports the SDK pending-prompt source outside the extension `rootDir`) and is **not** listed in `tsconfig.c2-4-c-bridge.json` `include`. It is therefore only transpiled by Vitest and never statically typechecked by any supported project. **WITNESS_STATIC_TYPECHECK = PARTIAL (D08 witness gap)**; no supported bridge project exists for it; no config widening performed.

## Not executed / limitations

- **C3 necessity ablation**: NOT EXECUTED. Blocker: the ablation requires an isolated disposable worktree of the C3 pre-repair subject with only the causal change removed; this bounded campaign made no C5-C2 production repair, so C5-C2 repair ablation is `NOT_APPLICABLE_NO_REPAIR`, and the predecessor C3 ablation was left partial rather than executed out of scope. Reopen: run it in a disposable worktree at the C3 repair-parent commit.
- **Host verification**: `executable_evidence_unavailable:oracle_not_authorized`. All receipts are independently executed and subject-bound; no host receipt exists for the executable gates.
- **hbop01**: 8 failures are the genuine known pre-existing failures matching the admitted C4 baseline (8 failed / 12) under equivalent invocation; not waived.

## Decision block (observed execution)

ACT_ID=ACT-CLINEMM-EAC-TOCA-C5-C2-TERMINAL-AUTHORITY-COMPOSITION-CONVERGENCE-01
ENTRY_HEAD=4358585fe7bb8e1cceef92bcf031cd64f9724946
ENTRY_TREE=c4aa24eb1e4b5cf780823020e74cec77acdcc4ae
PREDECESSOR_CORRESPONDENCE=C5-C1 evidence preserved untouched; D08/K11/F03 witness files extended in place; C5-C1 exclusions retained
PROTECTED_STASHES=cb839fdfc7e47df720c924c98b9ec6a744b0226d,7e501263a5a52a1793458e4d273ab29f9622461d (preserved)
FROZEN_EVIDENCE=C5-C1 evidence bytes unchanged; C5-C2 evidence root new
C5_C1_LEDGER_STATE=predecessor ledger nonterminal (blocked); not mutated
CONTINUATION_LEDGER_AUTHORITY=fresh continuation ledger; semantic_attestation_authorized; host verification unavailable (oracle_not_authorized)
D08_B2_FIRST_RESULT=8/8 green (receipt-c5c2-d08b2-vitest.full.log)
D08_PREDECESSOR_CAUSAL_IDENTITY=distinct captured P vs S generation tokens observed in B2-A
D08_SUCCESSOR_ACTUAL_ADMISSION=exact +1 admission/drain cardinality in B2-A/B2-D
D08_FINAL_PHASE_WRITER_GENERATION=predecessor release leaves S phase/writer/generation conserved after quiescence
D08_CURRENT_GENERATION_INTERVENTION=B2-C positive control: same-generation intervention still publishes once and holds obligation
D08_SUCCESSOR_POSITIVE_PROGRESS=B2-D: S progresses and completes exactly once
K11_FOREIGN_FACT_PRODUCER_CONTRACT=caller owner fields are fallback metadata; canonical owner from held-obligation record
K11_FOREIGN_FACT_DISPOSITION=foreign-named fact -> at_capacity, held set unchanged, no unauthorized restoration
K11_FOREIGN_FACT_CREDIT_AND_POSTOBSERVATION_SET=secondary 0->1, recoveryRevision +1; canonical owner then ok:true capacity_drop, settles once; foreign observers refused; foreign job grants no credit
K11_RECOVERY_DOMAIN=IRRECOVERABLE_BY_CONTRACT (no real re-delivery producer found)
K11_REPLAY_PRODUCER=NONE_FOUND (source reachability + negative controls)
K11_CONDITIONAL_REPLAY=CONDITIONAL_REPLAY_RECOVERY_QUALIFIED (C2-D)
F03_RECEIPT_SETTLEMENT_CONTRACT=receipt-backed observations release credit at observation time; snapshot-backed defer until committed handoff (vscode-runtime-builder.ts:331-343)
F03_AUTHORIZE_WITHHELD_REACHABILITY=REACHABLE_AFTER_PAIRED_RUN_END
F03_PRECOMMIT_COMPLETION_AUTHORITY=completion authority decided before result commit; checkElmCompletionAuthority gates on authorize
F03_VALID_COMMIT_POSITIVE_CONTROL=F03-B2-A/B: withheld commit not authorized while active run holds; after paired run end authorize reachable; release commit -> exactly one permitted completion
K12_ACTUAL_HOST_WIRING=createVscodeExtraTools deferral selection + onToolResultCommitted -> commitDeferredCanonicalObservations exercised in HOST-WIRING arm
K12_FIVE_JOB_DISCHARGE=exact five identities settled per callback via real AgentRuntime + production callback wiring; no collateral credit
K12_DEFAULT_BOUNDED_RECOVERY=covered by W1/D08-B2 bounded episode (no duplicate test)
K12_MIXED_BATCH=preserved; exact roster asserted without altering historical receipt bytes
D02C_PENDING_HANDOFF=no obligation during pressure window; reservation owner/identity preserved below/at/above cap; eviction of unprotected victim demonstrated
D03_CONTAINMENT_FIELDS_AND_RECONCILIATION=jobId/pgid/reason/owner conserved; foreign owner -> owner_mismatch; wrong pgid -> stale_evidence; missing pgid -> insufficient_evidence; same-owner original-PGID -> resolved; observation discharge distinct
C1_BRANCH_B=26/26 green exit 0 (receipt-c5c2-frozen-c1-branchb.log)
HBOP01_BASELINE=8 failed / 4 passed (12) exit 1 = admitted baseline (receipt-c5c2-frozen-hbop01.log)
C3_NECESSITY_ABLATION=NOT_EXECUTED (blocker: isolated disposable C3 worktree; no C5-C2 repair exists)
NEW_PRODUCT_DEFECT=NOT_ESTABLISHED
RED_GREEN_NECESSITY=NOT_APPLICABLE_NO_REPAIR
WITNESS_STATIC_TYPECHECK=PARTIAL (3/4 witnesses in base tsc; d08 witness excluded, no bridge include)
EXTENSION_TYPECHECK_EXECUTED=EXIT=0 (receipt-c5c2-frozen-typecheck.log)
EXTENSION_TYPECHECK_HOST_VERIFIED=UNAVAILABLE (oracle_not_authorized)
REPOSITORY_HYGIENE=PASS exit 0 (receipt-c5c2-frozen-hygiene.log)
ENGINEERING_LEDGER_OBLIGATIONS=d08-successor-fencing-discriminator attested; k11-foreign-fact-conservation attested; f03-precommit-completion-safety attested; w4-pending-handoff-containment attested; w5-conservation-and-gates attested; extension-typecheck and repository-hygiene executable_verification (host unavailable); root pending
CONSERVATION=38/38 witnesses + 139/139 regression + 26/26 Branch B on frozen subject; no production delta
QUALIFICATION_SUBJECT_HEAD=448ee6f2eb9ab08f75b41d4be51de1c501afe5d8
QUALIFICATION_SUBJECT_TREE=420a0e71a8f79bed203e46f204e52c582dd29713
FINAL_HEAD=recorded in manifest.md at closure commit (evidence-only delta following 448ee6f2)
FINAL_TREE=recorded in manifest.md at closure commit
TEMPORARY_DIAGNOSTICS=NONE
MANIFEST_SHA256=manifest.md + SHA-256SUMS in evidence root
HISTORICAL_RED_A=UNCHANGED_NOT_REQUALIFIED
HISTORICAL_CAUSALITY=UNCHANGED_NOT_REQUALIFIED
FORMAL_COMPOSITION=DEFERRED
CANONICAL_VTK=DEFERRED
OPERATOR_DOGFOOD=NOT_AUTHORIZED_BY_THIS_ACT
TERMINAL_DISPOSITION=D2 C5_C2_TERMINAL_AUTHORITY_COMPOSITION_PARTIAL
PARENT_D1=NOT_IMPLIED
REOPEN_CONDITION=execute C3 necessity ablation in a disposable C3 worktree; provide host verification for extension-typecheck and repository-hygiene; provide a supported static typecheck for the d08 witness (or accept the documented gap)

