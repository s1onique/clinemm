# ACT-CLINEMM-HAR-05 — Swamp Static Architectural Reconnaissance

- **ACT ID**: ACT-CLINEMM-HAR-05-SWAMP-STATIC-ARCHITECTURAL-RECON-01
- **Campaign**: HAR — Harness Architecture Reconnaissance
- **Date**: 2026-12-19
- **Executor**: codium-clinemm4
- **Mode**: STATIC_ONLY / UPSTREAM_READ_ONLY / CLINEMM_EVIDENCE_ONLY
- **Implementation authority**: NONE
- **Disposition**: D2 SWAMP_STATIC_ARCHITECTURAL_CORRESPONDENCE_PARTIAL

## Mission
Investigate Swamp as a workflow/behavior execution and recovery substrate (typed definitions, versioned data, workflow execution, resumable operations, guarded side effects, remote dispatch, evidence-bound automation) and establish whether it reveals mechanisms ClineMM can reuse at narrow seams. Static source only; no Swamp execution/build/install; no ClineMM production delta.

## Pinned subjects
- ClineMM: `cad166ff09d95dea8e4cd74ad8a89701d429f13d` (tree `a9caf8a1ddd967db2ee5ba08955dab304421df71`), origin `git@github.com:s1onique/clinemm.git`, main, clean tracked worktree; protected stash `stash@{0}` `2419b000f533af247bce3457bbfa29118e96eb35` preserved by identity.
- Swamp: `0681e1eedc7b37e4924376eff58b31d611cd1310` (tree `bfa5def5c88f5d0ec170662e58332685f91920d0`), origin `https://github.com/swamp-club/swamp.git`, main, clean, no stashes. Matches the public orientation sample. License AGPL-3.0-only (+ narrow `COPYING-EXCEPTION`); no implementation copied.

## Top source-established findings
1. **Recorded-start-before-effect barrier (selected executor, real checkpointer)** — `DefaultStepExecutor.awaitsStartRecorded = true`; a step start is a content-addressed record (`StepStart`) whose pending promise (`#savingStarts`) resolves only after a save lands; the method (and a vault read) await `ctx.startRecorded`; a definitive start-commit failure raises `StepStartUnrecordedError` and stops the run before the method body. Progress-checkpoint failures are logged, not fatal. Limits: no-op defaults (`NO_RUN_CHECKPOINTS`, `OPEN_RUN_WRITE_FENCE`, `unclaimedRuns`), `no-unit` outcome, application-record (not fsync) durability. (SW-01..SW-15)
2. **Recovery classifier + operator acknowledgement** — `assessRecoveryForRun`: fingerprint mismatch refuses recovery (legacy missing-definitionFingerprint refused); guarded-vs-unguarded unknown steps; `canAutoRecover = !fingerprintMismatch && unguardedSteps.length===0`; unguarded requires `--acknowledge-unknown`; no auto-retry of unknown effects. Bit-flip guard presence is NOT an approval. (SW-17, SW-18, SW-19, SW-20, SW-40)
3. **Executable verification pipeline with exact-commit binding and fail-closed merge, but warning-only missing binding** — attestation `allPassed = failed===0 && all 3 workflow runs present` (machinery excluded, unknown counts failed); CI errors on version/commit-mismatch/allPassed; freshness and MISSING config hash are warnings only; `affectedCommands` displayed not verified; receipt check is equality, not authenticity. Productive static counterexample candidate (key discriminator D). (SW-25..SW-30, SW-31, SW-32)

## Authority maps (see lifecycle-and-authority.md)
- Map 1: workflow start/effect/settlement/interrupt/resume with owners and persistence boundaries.
- Map 2: verification producer/receipt/consumer trust matrix.
- Worker-trust overlay: orchestrator/worker split (DOCUMENTED); placed step fails-not-locally outside orchestrator; target-pin bypasses unverified filter; provenance is a byte-equality label.

## Unknowns / bounded gaps
H09 (versioned resources), H11 (provider transport), F01 (admission conservation under concurrency), F05 (join/notification conservation), C7 (extension capabilities), C10 (argument-revision authority); concrete DispatchService / method authorization / credential boundary not fully read; org branch-protection not inspected.

## Key discriminators A–E
A recorded-start-before-effect; B unknown-effect guarded recovery; C stale-owner fence + changed definition/input revalidation; D non-vacuous exact-source attestation candidate; E data-origin/provenance and remote fail-closed fallback. Each has a future witness and RED in the files.

## Navigation
- `subjects.json` — frozen roles, roots (sanitized), commits/trees, licenses, parent custody.
- `source-index.json` — SW-01..SW-40 (Swamp), CM-01..CM-16 (ClineMM), pinned commit/blob/line-range.
- `mechanism-matrix.json` / `mechanism-matrix.md` — 12 rows H01–H12.
- `lifecycle-and-authority.md` — two authority maps, worker overlay, discriminators A–E.
- `falsification-register.md` — F01–F10 (all RUNTIME_STATUS=NOT_EXECUTED).
- `adoption-queue.md` — C1–C12 crosswalk, ≤5 candidates, rejected patterns, ≤3 first-wave slices.
- `qualification.json` — disposition, counts, flags, validation receipts.
- `raw/` — custody/identity, parent custody, source searches, validation receipt.

## Flags
RUNTIME_EXECUTION=NOT_EXECUTED; FORMAL_VERIFICATION_EXECUTION=NOT_EXECUTED; LIVE_QUALIFICATION=NOT_EXECUTED; PRODUCTION_DELTA=NONE; SWAMP_MUTATION=NONE; PUSH=NOT_PERFORMED.
