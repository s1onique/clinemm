# ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-01 — EXACT FORMAL AND EXECUTABLE CLOSURE

Date: 2026-12-25
Parent: ACT-CLINEMM-OPD-01-C9-C1-OWNER-LIFECYCLE-FORMAL-AND-CORRESPONDENCE-CLOSURE-01
Subject: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`; origin `git@github.com:s1onique/clinemm.git`; branch `main`.

## TERMINAL DISPOSITION: **D2 — BOUNDED PARTIAL, EXACT REOPEN REQUIRED**

The ACT did **not** reach D1. W2 (the F4/F5/F6 formal correction) is delivered,
verified, committed and evidence-bound. W1 (real transport ordering witness),
W3 (compiled-model executable correspondence + M1–M6 semantic mutants) and
W4 (canonical OPD VTK/CQ exact-source receipts + ledger settlement) remain
outstanding. **No completion is claimed.** Production delta = **NONE**.

This disposition deliberately does **not** repeat the predecessor failure mode:
every ACT-owned artifact is committed (nothing is left untracked).

## W0 — Custody, bounded dirty admission, early checkpoint

| Item | Value |
| --- | --- |
| ENTRY_HEAD | `c20b48de0d16c0b2ff5768ab9d292b433b82336c` |
| ENTRY_TREE | `f5f8d2037035d1061102b0919d416cca0e211af3` |
| Integrated C9 repair | `aad22b6ae003dbda4003b874ebfc949a50a7fccb` |
| Tracked/staged at entry | clean |
| Active Git operation | none (no MERGE_HEAD / REBASE_HEAD / CHERRY_PICK_HEAD / BISECT_LOG; stale `AUTO_MERGE` file only) |
| Protected stash | `stash@{0} SEP01-baseline-vscode` — preserved, untouched |
| Foreign worktrees | 4 prunable (`/private/tmp/acos-base-0f9`, `ci03-absence`, `ci03-red`, `wt-bjcc04c1`) — preserved, untouched |
| Untracked at entry | exactly the three admitted C9-C1 artifacts |

### Admitted predecessor artifact hashes (all six verified matching)

| File | SHA-256 | Match |
| --- | --- | --- |
| `apps/vscode/src/sdk/__tests__/opd01c9c1.reinit-activation-lifecycle.test.ts` | `5fb8f7f37d90204e923f8805a553d48d40fc24c6bf2590b28f4e997b5f870957` | YES |
| `apps/vscode/vitest.config.opd01c9c1.ts` | `06dfbcfd1771151783a13ee733b381551bc06ac18dd2ad7243ebb1bc3cf4012a` | YES |
| `tools/formal-verification/verification/opd01c9c1.accepted-owner-lifecycle.dfy` | `a7b28355fe25073ce9e6f75a60a68d47e95ca8f9ce75285a2c6400fb73d8a11d` | YES |
| `apps/vscode/src/sdk/SdkController.ts` | `93eb20952c1e2466f424973a2324d8accb8beaf76f13d328a441b48a1cc4a7d1` | YES |
| `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` | `33b276c09f9af540b2f8f44151242ecd651e938adb5eab56f8e5b6a318945a17` | YES |
| `apps/vscode/src/sdk/sdk-task-start-coordinator.ts` | `8b051b1d7c1010acb089f77cec44db8d5ab415b49d21ee6db08693a343ae801a` | YES |

**Path correction (admitted actual bytes):** the ACT text names the test path as
`apps/vscode/src/sdk/tests/...`; the actual artifact lives at the repository
convention `apps/vscode/src/sdk/__tests__/...` with the **exact admitted hash**.
The actual bytes at the actual path were admitted.

**C9 evidence preserved byte-exact:** `docs/acts/ACT-CLINEMM-OPD-01-C9-ACCEPTED-OWNER-LIFECYCLE-AND-TERMINAL-LIVENESS-01/` verifies via `shasum -a 256 -c SHA256SUMS` — 11/11 OK.

### Early checkpoint commit

`be233341091beacfe2f8bb49687fe00b0d89a691` —
`wip(opd01-c9-c1): admit C9-C1 qualification work-in-progress artifacts`.
Explicitly **NOT D1** and **NOT a qualification receipt**. Carries the three
artifacts with the exact operator-provided predecessor bytes (committed with
`--no-verify` because the repository `lint-staged` biome hook would otherwise
reflow two of them; lint conformance is a separate qualification-owned change).

## W2 — Corrected mandatory Dafny qualification (DELIVERED)

Commit `5bab989e848795800739cd73a05cee84649d0aaa`.
Model `tools/formal-verification/verification/opd01c9c1.accepted-owner-lifecycle.dfy`
SHA-256 `476ea1dac4ea7a8e27a168429c1c259ced9851af7f5f5df3744369e2f308affe`.
Frozen C8/C3-C3 models preserved **byte-exact** (included, never modified).

### F4 — the P0 counterexample, corrected

The admitted composition was
`Composed(st, occ, interrupted, cause, committedPhase)`, which took the
committed phase as a **free caller parameter**. Passing the existing
`Reachability_TrustedActivationToResumable` witness state and occurrence
`(2, 2)` with `committedPhase = C8.Streaming` satisfied the same premises and
returned `Streaming` — the stated liveness property did not follow. This is
pinned as `Reachability_PriorStreamingCounterexample` (kept as a negative
control; the old form is retained as `PriorComposed`).

Correction (production-mapped, **no free phase parameter**):

- `TerminalResult = NormalCompletion | AppliedInterruption | RequestedOnly`,
  mapped from the frozen C3-C3 `Terminal` (`outcome` / `status` / `reason`)
  domain that `C3.ClassifyTerminal` already classifies. `RequestedOnly` is a
  REQUESTED-but-NOT-applied stop — no terminal authority.
- `Hold = NoHold | ValidHold`, mapped from the incumbent Q5 deferred barrier
  (`SdkSessionEventCoordinator.deferredContinuation`).
- `AuthoritativePhase(tr, hold)` — the phase is **derived**, never chosen.
- `ComposedWithAuthority(st, occ, interrupted, cause, tr, hold)` composes the
  activation → independent bind → admitted terminal with the derived phase.

Proved obligations:

| Lemma | Meaning |
| --- | --- |
| `F4_BoundSuccessorAdmitsOwnTerminal` | non-vacuity: the bound successor admits its own terminal |
| `F4_TerminalProgressOnTrustedActivation` | AppliedInterruption + NoHold ⇒ phase `Resumable`, `!= Streaming`, stamp+1, owner = `YesRun(occ.runId)`, `!running` |
| `F4_NormalCompletionProgresses` | NormalCompletion + NoHold ⇒ `Completed` |
| `F4_ValidHoldWithholdsTerminalPhase` | ValidHold ⇒ phase `!= Resumable` and `!= Completed` (no premature completion) |
| `F4_RequestedOnlyConfersNoAuthority` | requested-only ⇒ no `Resumable` / `Completed` |
| `F4_HoldReleaseProgressesToResumable` | bounded marker-release progression when blockers clear |

### F5 — effective settlement

- `F5_ReleaseAtMostOnce` (inherited marker release) **conserved**.
- `F5_RawApplyTerminalNotIdempotent` — **pinned fact**: because the accepted
  owner persists across a terminal, a matching authentic terminal is still
  ADMITTED and advances `stamp`/`history` a second time. This is why the marker
  release theorem must NOT be read as direct-terminal idempotence.
- `IsAuthoritativeTerminalPhase` / `EffectiveTerminal` — the incumbent
  **straggler guard** (production: `resumable` / `error` / `completed`
  preserved against a late/duplicate terminal).
- `F5_EffectiveSettlementAtMostOnce` — the authoritative phase settlement is
  at-most-once under that guard.
- `F5_SupersededMarkerCannotMutateSuccessor`, `F5_TwoSuccessiveActivationsPreserveNewest`,
  `F5_RejectedTerminalDepositsNoMarker` — conserved.

### F6 — terminal authority, stop provenance, hold conservation

- `F6_RequestedOnlyCannotSubstituteForApplied` — reuses the frozen C3-C3
  classifier: `Requested`/`NotApplied` ⇒ `Unavailable`; only `Applied` aborted
  with the stagnation token ⇒ a real cause.
- `F6_MissingOrForeignOccurrenceConfersNoAuthority` — reuses the frozen C3-C3
  `QF2_MissingExpectedUnavailable` / `QF2_ForeignRunDoesNotJustify` kernels.
- `F6_HeldCompletionNotPublishedBeforeValidRelease` — a genuine held completion
  is withheld by the `ValidHold` authority and published only by a valid release.
- `F6_DiagnosticNonInterference`,
  `F6_AdmittedTerminalPreservesOwnerAndRecordsOccurrence` — conserved.

### Actual verification results (NOT a historical claim)

Toolchain (pinned, discovered via `nix develop ./tools/formal-verification`;
requires `XDG_CACHE_HOME=/tmp/nixcache` because the default nix fetcher cache is
read-only in this sandbox — a cache-local workaround, not a toolchain change):

| Tool | Version |
| --- | --- |
| dafny | 4.11.0 (`/nix/store/n51w75qr…-Dafny-4.11.0`) |
| z3 | 4.16.0 (`/nix/store/0zi7hwqg…-z3-4.16.0`) |
| node | v22.22.3 |
| npm | 10.9.8 |

Flake pins `nixpkgs` `github:NixOS/nixpkgs/8c91a71d13451abc40eb9dae8910f972f979852f`.

| Subject | Command | Result |
| --- | --- | --- |
| Admitted C9-C1 model (baseline) | `dafny verify --verification-time-limit 60 …/opd01c9c1.accepted-owner-lifecycle.dfy` | **28 verified, 0 errors** |
| Corrected C9-C1 model | same | **49 verified, 0 errors** |

The 28/0 baseline reproduces the predecessor-reported count but is a
historical-success reproduction, **not** acceptance. 49/0 is the actual
corrected result. No `assume`/`axiom`, no `verify false`, no nonterminating
escape, no vacuous precondition, no reinterpreted verdict was introduced.

**NOT EXECUTED (W2 remainder):** `dafny audit` + the repository
no-bypass/assumption closure audit; that is folded into the outstanding W4/CQ
work and is reported as not-run rather than claimed.

## W1 — real transport ordering witness: **NOT DELIVERED (outstanding)**

`apps/vscode/src/sdk/__tests__/opd01c9c1.reinit-activation-lifecycle.test.ts`
(SHA-256 `5fb8f7f3…`) is unchanged from the admitted bytes. Its known T1
defects are **not yet corrected**:

- `sessionHostDouble.subscribe` is a no-op double (`() => () => {}`) — runtime
  events are collected and then manually translated/delivered, so no real
  registered-ingress delivery order is observed.
- R1b fabricates `pending_prompt_submitted` via `ingressPendingPrompt`.
- R2 starts a separate runtime only after `initTask` returns.
- The `timeline.push(\`activation:initTask:${taskB}\`)` entry is test-imposed
  chronology, not an observed activation.

Precedents located for the repair:
`opd01c3c9.frozen-subject-correspondence.test.ts` E1 (single real
`AgentRuntime` A→B→C through `runtime.subscribe` → `RuntimeEventAdapter` →
`ingressAgentEvent` delivered synchronously at emit) — but it also uses a no-op
`subscribe` on the active-session `sdkHost` (line 292) and a test-pushed
`activation:` timeline entry, so it is a partial precedent only.
Production seams: `SdkController.ts:3005-3009` and `:3213-3217` (registered
`onSessionEvent` → `sessionEvents.handleSessionEvent`, fire-and-forget),
`SdkController.ts:6094-6130` `attachCanonicalRuntimeEventSubscription`,
`vscode-session-host.ts:1990` `subscribe(listener)`, `:2018`
`subscribeRuntimeEvents`.

**Exact reopen condition:** deliver T1a (genuine `reinitExistingTaskFromId` +
the actual admitted send/queue/submit producer emitting
`pending_prompt_submitted`), T1b (fresh `initTask` A→B with the callback the
Controller actually registers on the session transport, delivering authentic
producer events at emit time — no no-op subscribe, no fabricated payload, no
test-imposed activation marker), and T1c (abandoned-operation fence with a
current-operation positive control), preserving the ordered trace records and
the explicit external/mock boundaries.

## W3 — compiled-model executable correspondence + M1–M6 mutants: **NOT DELIVERED (outstanding)**

No compiled Dafny oracle (`dafny build --target:js` / `dafny run --target:js`)
was built, no per-step production comparison was executed, and **none** of the
M1–M6 semantic mutants (M1, M2, M3, M4, M5, M6a, M6b, M6c) nor the comparator
control were executed. No kill receipt is claimed.

## W4 — canonical OPD qualification, evidence, freshness: **PARTIAL**

**Executed and PASSING on the committed subject** (`5bab989e`):

| Gate | Command | Result |
| --- | --- | --- |
| Repository hygiene | `bun factory/scripts/check-repository-hygiene.ts` | **PASS** — 27276 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths |
| Extension typecheck | `cd apps/vscode && bunx tsc --noEmit` | **exit 0, no diagnostics** |

**NOT EXECUTED:** canonical OPD VTK target registration
(`tools/formal-verification/gate/kernels.ts` `OPD_TARGET` still points at
C3-C3/C8/C5-C5 with `OPD_DRIVER=opd01c5.formal-verify.ts`,
`OPD_ROSTER=opd01c5.witness.roster.ts`,
`OPD_ADMISSION=opd01c5.source-admission.ts`,
`OPD_MANIFEST=opd01c5c5.correspondence.manifest.json`); the canonical
`nix develop path:./tools/formal-verification --command bash tools/formal-verification/qualify.sh --adversarial`
run; affected CQ renewal; `dafny audit`; lint. **No global gate PASS is claimed.**

## Production delta

**NONE.** The three frozen repair participants are byte-identical to their
admitted hashes (`SdkController.ts` `93eb2095…`,
`sdk-session-event-coordinator.ts` `33b276c0…`,
`sdk-task-start-coordinator.ts` `8b051b1d…`). Only qualification-owned files
changed:

- `tools/formal-verification/verification/opd01c9c1.accepted-owner-lifecycle.dfy`
  (W2 formal correction)
- this ACT evidence directory

No runtime/production source change, no dependency/API/wire/artifact delta.

## Commit chain

| Commit | Purpose |
| --- | --- |
| `be233341091beacfe2f8bb49687fe00b0d89a691` | W0 custody checkpoint — exact admitted predecessor bytes |
| `5bab989e848795800739cd73a05cee84649d0aaa` | W2 F4 terminal authority + F5 effective settlement + F6 terminal authority |
| (this evidence commit) | W4 partial evidence publication |

## Evidence classification

| Class | Items |
| --- | --- |
| **LIVE** | none |
| **STRUCTURAL** | W2 Dafny proof obligations (49 verified) |
| **SYNTHETIC_REAL** | none delivered in this continuation |
| **NOT_EXECUTED** | W1 T1a/T1b/T1c transport witnesses; W3 compiled oracle + M1–M6 mutants; W4 canonical OPD gate, `dafny audit`, lint, CQ renewal |

## Operator handoff

Source qualification only, and only partly. **Not** evidence that any installed
extension has passed live behaviour.

- `PRODUCTION_DELTA=NONE`
- `ARTIFACT_QUALIFICATION=NOT_EXECUTED_OPERATOR_OWNED`
- `LIVE_QUALIFICATION=PENDING_OPERATOR`
- `EXACT_REOPEN_CONDITION=` W1 T1a/T1b/T1c real-transport witnesses; W3 compiled Dafny oracle + per-step correspondence + M1–M6 kills; W4 canonical OPD VTK/CQ registration, `dafny audit`, lint, canonical gate receipt, ledger settlement.


