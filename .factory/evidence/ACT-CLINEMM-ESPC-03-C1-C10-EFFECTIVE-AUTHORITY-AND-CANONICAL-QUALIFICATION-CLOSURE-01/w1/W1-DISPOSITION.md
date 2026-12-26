# ACT-CLINEMM-ESPC-03-C1-C10 — W1 record (DISPOSITION: D2, bounded partial)

ACT: ACT-CLINEMM-ESPC-03-C1-C10-EFFECTIVE-AUTHORITY-AND-CANONICAL-QUALIFICATION-CLOSURE-01
Subject: espc02.epistemic-progress-authority
Date: 2026-12-26
PRODUCTION_DELTA = NONE (no production source byte was modified; only the ESPC-02 Dafny family,
its correspondence/mutant drivers, the campaign roster and this ACT-owned evidence root).

## W0 — custody (verified)

| item | observed |
| --- | --- |
| repository | s1onique/clinemm, origin `git@github.com:s1onique/clinemm.git` |
| branch | `main` |
| ENTRY HEAD | `934cf17ba21ba1de99c47cef3a90a72c33248b5c` |
| ENTRY tree | `3b63efa32b49cd3630bcf5a9a7099b791da52ade` |
| equivalence | byte-identical to the reviewed C9 qualifying/final subject (no proof needed) |
| tracked/staged dirt | none (`git status --short` empty) |
| active Git operation | none (no MERGE/REBASE/CHERRY_PICK/REVERT/BISECT/AM, no `.git/rebase-*`) |
| protected stash | `stash@{0} SEP01-baseline-vscode` present, untouched |
| foreign worktrees | four prunable, untouched (`acos-base-0f9`, `ci03-absence`, `ci03-red`, `wt-bjcc04c1`) |

Toolchain (pinned flake, `XDG_CACHE_HOME=/tmp/c10-nix-cache nix develop --offline --no-write-lock-file path:./tools/formal-verification`):
Dafny 4.11.0, Z3 4.16.0, Node v22.22.3. Bun 1.3.14 is NOT a flake pin (ambient `/opt/homebrew/bin/bun`).

## W1 §2.1 — the effective-authority discriminator (REPRODUCED)

Probe: `w1/probe-discriminator.ts`, executed against the REAL production exports
(`sdk/packages/shared/src/agents/execution-stagnation.ts`,
sha256 `533d8dc74194600214ba838da6652fa904a60025edae7c854408999decd6992d`).

Normalized case: threshold 5, episode allowance 2, run ceiling 4, entitlement 150.

| observation | value |
| --- | --- |
| PRE | streak 4, overBound 3, episode 0, run 4, novelty 150 |
| FOLDED (non-advance `idle`) | streak 5, overBound 3, episode 0, run 4, novelty 150 |
| LEGACY admission | `allowance_exhausted` (run 4 == absolute ceiling 4) |
| MIGRATED admission | `inject` (run-wide counter observational only; episode 0 < 2) |
| POST (migrated) | streak 0, overBound 0, episode 1, run 5, novelty 150 |
| effective episode headroom | 2 -> 1 |
| legacy `MinAuthority` | 0 -> 0 (constant; cannot license a decrease) |
| `isCorrectiveInstructionAvailable` | legacy=false, migrated=true |

This confirms the C9 conditional P06 theorem's excluding `!actionable` premise removes a REAL
charged migrated injection — a qualification/refinement counterexample, NOT a production defect.

## W1 §2.2 — mode-indexed effective-authority refinement

`tools/formal-verification/verification/espc02.epistemic-progress-authority.dfy` extended with:
`datatype RecoveryMode = LegacyMode | MigratedMode`; `ModeCorrectiveAvailable`;
`EffectiveAuthority` (LEGACY definitionally == `MinAuthority`; MIGRATED == finite episode headroom);
`ModeInjectable`; `ModeAppliedTerminal`; `ModeStep`; and the lemmas
`ModeCorrectiveAvailableConservedOnFold`, `EffectiveAuthorityConservedOnFold`,
`EffectiveAuthorityPositive`, `EffectiveAuthorityInjectionCharges`,
`P06_ModeInjectionChargesEffectiveAuthority`, `P06_ModeComposedRankDecreases`,
`P06ModeChargeCount`, `P06_ModeAuthorizedChargesFinite`, `P06NoQualifiedProgressTail`;
plus inhabited-premise witnesses
`P06_MigratedAdmitsChargedInjectionWhereLegacyRefuses`,
`P06_LegacyAdmitsChargedInjectionWithinBothBounds`,
`P06_MigratedRecoveryExhaustedRequiresEpisodeExhausted`,
`P06_MigratedChargedInjectionChargesEffectiveAuthorityAndMayRaisePotential`.

No `assume` / `axiom` / `{:verify false}`. Legacy facts preserved (legacy = the legacy projection
of the refinement, never marked false).

## W1 §2.3 — pinned verification and audit

Captured log: `w1/w1-verify-audit.log`.

| model | verified | errors | audit findings |
| --- | --- | --- | --- |
| espc02.epistemic-progress-authority.dfy | 113 (was 99) | 0 | 0 |
| espc02c1.bounded-observation-history.dfy | 58 | 0 | 0 |
| espc02c1.terminal-absorption.dfy | 47 | 0 | 0 |

## W1 §2.3 — first executable correspondence (QC01)

`espc02.parent-correspondence.ts` gained an INDEPENDENT mode-indexed authority oracle
(re-derived from the amended model text) and the QC01 row executed against the real production
seam. Observed: denominator total=17 executed=17 matched=17 mismatched=0 ok=true,
rowIds `Q01..Q13, QF01, QF02, QF03, QC01`.

QC01 observed: legacyAdmission `allowance_exhausted`, migratedAdmission `inject`,
retiredLegacy false, retiredMigrated true, migratedPost `{streak 0, overBound 0, episodeCharges 1,
runCharges 5, noveltyAdvances 150}`, legacyEffectiveAuthority `0->0`,
migratedEffectiveAuthority `2->1`; production post-state == oracle post-state.

QC01 registered in `PARENT_Q_ROWS` (campaign) and consumed by the receipt parser
(`tools/formal-verification/status/espc02.composed.receipt.test.ts`: 31 pass / 0 fail).

## W1 §2.3 — mutation discrimination (registered; execution incomplete)

Three P06 effective-authority regressions added to `ESPC02_PARENT_MUTANTS` and to
`PARENT_MUTANT_IDS`: `MG01-migrated-authority-as-legacy-minauthority`,
`MG02-migrated-admission-excludes-actual-charge`, `MG03-exhausted-advance-resets-overbound`.
The parent-mutants driver was launched under the pinned Dafny but had not terminated within the
session; its outcome is NOT claimed here.

## W3 §4.1 — roster defect extended (partial)

The four previously-omitted C8 VS Code paths were added to `ESPC02_COMPOSED_SOURCE_INPUTS`:
`apps/vscode/src/sdk/vscode-run-commands-tool.ts`,
`apps/vscode/src/sdk/vscode-run-commands-tool.test.ts`,
`apps/vscode/src/sdk/vscode-run-commands-telemetry.test.ts`,
`apps/vscode/src/test/cline-core-vitest-stub.ts`.

The R23 execution has NOT yet been bound into the SHARED_WITNESSES phase, and the receipt parser's
required-artifact / command populations have NOT been updated for an expanded subexecution.

## DISPOSITION: D2

`ESPC03_C1_C10_BOUNDED_PARTIAL_QUALIFICATION_GAP`.

Not met (mandatory): full M1-M7 mapping/executed outcomes; P01-P07 extension for the P06
mixed-trajectory/authority and R23 premise; residual R/G witnesses (R21a/b, R22a/b, R23a-e,
R24/Q07, R04, G01-G08); R23 execution bound into the canonical campaign phase and the receipt
parser's expanded required artifact/command populations; the exact C10 owner/destination binding;
the nine-phase canonical selective execution with an accepted CURRENT receipt; the fresh host
gates (`repository-hygiene`, `extension-typecheck`); the sealed committed evidence and the
post-publication strict CURRENT re-read.

The root remains blocked/unattested. No VSIX build, install, dogfood, push or stash operation was
performed. LIVE_CAUSAL_ATTRIBUTION=CAPTURE_INSUFFICIENT, VSIX_BUILD=NOT_EXECUTED,
INSTALL=NOT_EXECUTED, LIVE_DOGFOOD=OPERATOR_PENDING.

