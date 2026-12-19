# ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C2 — Rejection Terminality and Fresh Occurrence Qualification

## W0 — admission and custody

- Branch `main`; tracked tree CLEAN at admission; no active Git operation.
- ENTRY_HEAD `31270ae6f5c62b1386343e8cd1473356f0f3b90d` / ENTRY_TREE `c57729762f38d82523ef874209aa8988d4ca6ed2` (see `admission-and-custody.md`).
- Accepted predecessor C3-C4-C1-C2-C2-C1 subject identities reconciled: implementation `6cb719d7…`/`3beb3bc6…`, coverage map `760d32c2…`/`02e2c043…`, evidence final `31270ae6…`/`c5772976…`.
- Predecessor `SHA-256SUMS` verified against actual bytes: **19/19 OK**; predecessor evidence root preserved untouched; historic RP-09 receipts not relabelled.
- Frozen model `tools/formal-verification/verification/aa01.auto-approval-authority.dfy` SHA-256 `31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3` — unchanged (no proof rerun).
- Protected stash `stash@{0}: On main: SEP01-baseline-vscode` preserved; two unrelated PRUNABLE worktrees (`/private/tmp/acos-base-0f9`, `/private/tmp/wt-bjcc04c1`) preserved; no global prune.
- Contract read: RP-11 → families `M11/M12`, RP-12 → `M16`, RP-14 → `M20b`; all `abstractExclusionPermitted: false`. No required protection deleted or duplicated.

## W1 — shared-suite @cline/agents source binding (one bounded correction)

- Conflict reproduced at the producer selection boundary on ENTRY_HEAD (`SUITE_CONFIG_CONFLICT` for combined `PM-M05,PM-M09`). See `w1-shared-suite-binding.md`.
- Correction: `AA01C3C4_SOURCE_BOUND_SUITES = [AA01C3C4_P09_SUITE]` + shared `aa01c3c4SuiteSourceBindingConfig(suite)` authority in the roster; producer derives `suiteConfigs` from it and refuses unregistered suite binding configs (`VARIANT_SUITE_BINDING_CONFLICT`) and cross-package variants with unbound suites; gate derives bound suites and per-variant declared-config equality from the SAME function.
- Runtime-digest rule preserved: host-source mutation in a bound suite → FROZEN original runtime digest; `PM-M09` (mutates `AA01C3C4_AGENTS_SOURCE_RUNTIME`) → independently recomputed mutant digest; config/entry hashes, owned-worktree containment, exact test path and the single scoped dist deep-import exception all retained.
- Gate regression (`vtk-qualify.test.ts`): GREEN combined `PM-M05`+`PM-M09` under one correct binding; RED wrong runtime digest refused `AA01_SOURCE_BINDING`.
- Combined campaign confirmation: in run `c2run1` all P09 phases (baseline, PM-M05/PM-M12/PM-M16 variants, PM-M09 variant, restore) ran under the ONE bound config `apps/vscode/vitest.config.aa01-agents-source.ts` (sha `d14e7b0e…`), entry `sdk/packages/agents/src/index.ts` (sha `4e96b3a1…`); host-source phases observed frozen runtime `42469c19…`; `PM-M09` observed mutant runtime `5e8dada2…`.

## W2 — rejection / fresh-occurrence cohort (run `c2run1`)

Qualification subject: HEAD `6bfd41fcd9507bb0da97fdfc6f17873e385b7844` / TREE `c25e452f748309df6738f31104d6acba0f8023cc`.
Evidence: `w2-cohort-run1/`. Producer selectors: `AA01C3C4_PM_VARIANTS=PM-M05,PM-M09,PM-M11,PM-M12,PM-M16`, `AA01C3C4_PM_RUN_ID=c2run1`, expected subject HEAD/TREE supplied by invocation.
Receipt: `AA01C3C4_PRODUCTION_MUTANTS_KILLED=5/5`, families `M05,M15,M11,M12,M16,M09`, layer PASS; detail sha256 `c9fe103bf0448f43e3c627b83d02757b63f481b58a40fb052aa55f360ffd08b4`; gate sha `9dcadb2e…`, roster sha `e069961a…`, model sha `31a00ddc…`.

- **Baseline** P09 (bound config, owned worktree): 13 total / 13 passed / 0 failed / 0 pending / 0 todo (zero skips); E01A baseline 0 fail 0 skip.
- **PM-M11** (RP-11 first rejection): killed at designated `E01-A-NEG` — executor `vi.fn()` called 1 time instead of +0.
- **PM-M12** (RP-11 later revival): killed at designated `A09-10` — `RP11_STALE_BOUND_RESPONSE_ROUTE: expected 3 to be +0` (delayed bound YES(A)/NO(A) with no live pending slot promoted into generic follow-up queueing); rejected A stayed at zero admission, zero executor invocation, fresh B pending conserved until its own YES.
- **PM-M16** (RP-12): killed at designated `A09-11` — `RP12_FRESH_HOST_IDENTITY: expected 'apv1.task-c3c3c3c1-a09-11.0.tc_a09_11' not to be 'apv1.task-c3c3c3c1-a09-11.0.tc_a09_11'`.
- **PM-M05** (`A09-3`) and **PM-M09** (`A09-9` `RP09_SAME_STREAM_DISTINCT_OCCURRENCE_COUNT: expected 1 to be 2`): conservation controls (RP-05 / RP-09), NOT claimed as RP-11/12/14 kills.
- **Restoration**: P09 and E01A `exit=0 failed=0 skipped=0 PASS`; `SOURCE_CONSERVED`: coordinator `015d6d76…`, followup-coordinator `7c67e423…`, identity `cca213f9…`, agent-runtime `42469c19…`.
- **RP-14**: no concrete suppressor mutation exists on the fresh-occurrence path; no speculative flag created. Disposition `VERIFIED_ACTUAL_GUARD` with exact source path/digest, governing predicate (coordinator lines 1167-1168 / 1198 / 1201-1204 settlement writes no cross-occurrence state; 848-857 fresh pending bound to its own owner; 1341-1346 observation guard), executed negative `A09-10`/`A09-11` and positive `A09-12`, raw zero-skip report, explicit limit.

## W3 — scoped replay and coverage map

- Scoped canonical replay through `validateAa01GateReceipt` with independently invocation-supplied subject HEAD/TREE, runId and variant set:
  **`REPLAY_SCOPED_SUBSET_ACCEPTED=a49b1db64865ee7b5a6fa5420a857918287dbf5f904f36fb7b1b420202b66e8d`** (`w2-cohort-run1/scoped-replay-result.txt`). Scoped, not canonical qualification.
- Coverage map (source commit `dbffbdd7c06461fbfbbf266de54513e9c2a375ef` / tree `da92a2296218b82fe33abbc5664f28b41b3be304`): RP-11 → `KILLED_CONCRETE_MUTANT [PM-M11, PM-M12]`; RP-12 → `KILLED_CONCRETE_MUTANT [PM-M16]`; RP-14 → `VERIFIED_ACTUAL_GUARD`. RP-04/RP-05/RP-09 preserved.
- Full AA guard at final source subject: **FAIL-CLOSED `AA01_REQUIRED_COVERAGE_MISSING_PROOF_FAMILY`** (missing `M03,M08,M10,M13,M18,M19,M20b,M21`; unresolved 9: RP-03, RP-08, RP-10, RP-13, RP-15, RP-16, RP-17, RP-18, RP-19).
- Outstanding integration obligation: the canonical gate accepts `VERIFIED_ACTUAL_GUARD` by disposition class only and does not machine-verify a guard receipt; `M20b` has no killed variant. RP-14 is NOT promoted to a canonical pass.

## W4 — source gates at final source subject `dbffbdd7`

- `bun run verify:repository-hygiene`: PASS (20138 tracked paths, 0 ephemeral root fixtures) — `gates/repository-hygiene.log`.
- `apps/vscode bun run lint` (biome + proto-lint): EXIT 0 — `gates/vscode-lint.log`.
- `apps/vscode bun x tsc --noEmit`: EXIT 0 — `gates/vscode-tsc-noemit.log`.
- `apps/vscode bun run check-types`: EXIT 0 — `gates/vscode-check-types.log`.
- Gate suite `vtk-qualify.test.ts`: 125 pass / 0 fail.
- P09 suite at final subject: 13 passed / 0 failed; approval-lifecycle host suite: 12 passed / 0 failed.
- No inherited failure required baseline classification: all gates passed at ENTRY_HEAD and final subject.
- Toolchain: bun 1.3.14 (`/opt/homebrew/bin/bun`), node v26.0.0, git 2.54.0 — `gates/toolchain-versions.txt`.

## Terminal block

ACT_ID=ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C2
ENTRY_HEAD/TREE=31270ae6f5c62b1386343e8cd1473356f0f3b90d / c57729762f38d82523ef874209aa8988d4ca6ed2
PREDECESSOR_RP09_RECEIPTS_AND_CUSTODY=predecessor SHA-256SUMS 19/19 verified; historic RP-09 m09run1 receipts and scoped replay preserved immutable; no relabelling
SHARED_SUITE_BINDING_CONFLICT_AND_CORRECTION=reproduced SUITE_CONFIG_CONFLICT at producer selection on ENTRY_HEAD; corrected via AA01C3C4_SOURCE_BOUND_SUITES + aa01c3c4SuiteSourceBindingConfig shared by producer and gate; GREEN combined PM-M05/PM-M09 + RED wrong runtime digest in vtk-qualify.test.ts
COMBINED_PM_M05_PM_M09_BASELINE_KILL_RESTORE=baseline P09 13/13 PASS zero skips; PM-M05 KILLED A09-3, PM-M09 KILLED A09-9; restore 13/13 PASS; all bound to one config and owned-worktree runtime
RP11_MATCHED_NO_LATER_REVIVAL_AND_FRESH_PENDING=PM-M11 KILLED E01-A-NEG (NO treated as YES); PM-M12 KILLED A09-10 (RP11_STALE_BOUND_RESPONSE_ROUTE: expected 3 to be +0); fresh B pending conserved
RP12_FRESH_IDENTITY_BINDING_AND_EXACT_EXECUTOR_INPUT=PM-M16 KILLED A09-11 (RP12_FRESH_HOST_IDENTITY identity reuse); exact-input executor boundary witnessed
RP14_POST_REJECTION_FRESH_LAWFUL_ADMISSION=VERIFIED_ACTUAL_GUARD (coordinator 015d6d76…, settlement clears slot + denial keyed to rejected occurrence, fresh pending bound to own owner) with executed negative A09-10/A09-11 and positive A09-12; not a killed concrete mutant
ACTUAL_DISTINCT_TRANSFORMATIONS_AND_CASE_RUNS=5 distinct source mutations (PM-M05, PM-M11, PM-M12, PM-M16, PM-M09), 5 designated-case runs
ACTUAL_GUARD_EXCLUSIONS_AND_CANONICAL_JOIN_SCOPE=RP-14 only; accepted by disposition class in the map; machine-joined guard-receipt integration at final AA scope is an outstanding integration obligation
SCOPED_VALIDATOR_REPLAY_SUBJECT_RUN_AND_RESULT=subject 6bfd41fc…/c25e452f…, runId c2run1, set PM-M05,PM-M09,PM-M11,PM-M12,PM-M16 => ACCEPTED a49b1db64865ee7b5a6fa5420a857918287dbf5f904f36fb7b1b420202b66e8d
REQUIRED_COVERAGE_MAP_AND_FULL_GATE_FAIL_CLOSED=RP-11/12/14 dispositions recorded; full guard FAIL-CLOSED AA01_REQUIRED_COVERAGE_MISSING_PROOF_FAMILY (M03,M08,M10,M13,M18,M19,M20b,M21; 9 unresolved)
FROZEN_MODEL_CONSERVED=31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3 unchanged
SOURCE_GATES_AND_BASELINES=repository-hygiene PASS; lint EXIT 0; tsc --noEmit EXIT 0; check-types EXIT 0; vtk-qualify 125 pass; P09 13 passed; approval-lifecycle 12 passed; no inherited failures
QUALIFICATION_SUBJECT_HEAD/TREE=6bfd41fcd9507bb0da97fdfc6f17873e385b7844 / c25e452f748309df6738f31104d6acba0f8023cc
EVIDENCE_MANIFEST_VERIFIED_AND_COMMITTED=this directory; SHA-256SUMS lists every evidence file and was verified with shasum -a 256 -c before the evidence-only commit
FINAL_HEAD/TREE=dbffbdd7c06461fbfbbf266de54513e9c2a375ef / da92a2296218b82fe33abbc5664f28b41b3be304 plus the evidence-only commit that carries this directory
LEDGER_CHILD_RECEIPTS_AND_ROOT_DISPOSITION=repository-hygiene and extension-typecheck host children cited in the final ledger report; root attested on scoped disposition
LOCAL_TERMINAL_DISPOSITION=C2-D1 AA_REJECTION_AND_FRESH_OCCURRENCE_PROTECTIONS_ESTABLISHED (bounded: RP-11, RP-12, RP-14; RP-14 as VERIFIED_ACTUAL_GUARD with recorded limit)
AA01_PARENT_DISPOSITION=D6 AUTO_APPROVAL_QUALIFICATION_INCOMPLETE
REMAINING_IDENTITY_BATCH=RP-06 residual / SP-AUTO-IDENTITY-ORDER
OTHER_PARENT_CAMPAIGNS=remaining protections, all scope receipts, final canonical four-layer gate
HISTORICAL_INCIDENT_ATTRIBUTION=CAPTURE_INSUFFICIENT
ACTUAL_OS_COMMAND_EXECUTION=NOT_CLAIMED
NATIVE_SEATBELT_ENFORCEMENT=NOT_CLAIMED
LIVE_STATUS=NOT_LIVE
VSIX_BUILT_OR_INSTALLED_BY_ACT=NO
WORKTREE_AND_PROTECTED_STASH_CUSTODY=stash@{0} SEP01-baseline-vscode preserved; two unrelated prunable worktrees preserved; owned worktree .worktrees/aa01c3c4-pm-c2run1 removed; no global prune
REOPEN_CONDITION=RP-14 has no killed variant (family M20b uncovered) and guard receipts are not machine-joined by the canonical gate; reopen if the final AA scope requires a concrete M20b kill or machine-verified guard receipts, or if any mutation/witness/roster/config byte changes
