# ACT-CLINEMM-OPD-01-C3-C8 — Terminal Admission Atomicity and Correspondence Closure

ACT_ID: `ACT-CLINEMM-OPD-01-C3-C8-TERMINAL-ADMISSION-ATOMICITY-AND-CORRESPONDENCE-CLOSURE-01`
DATE: 2026-12-21
PREDECESSOR: `ACT-CLINEMM-OPD-01-C3-C7-OWNER-ADOPTION-AND-TERMINAL-ADMISSION-CLOSURE-01`

## Disposition

**D2 — `OPD01_C3_C8_TERMINAL_ADMISSION_QUALIFICATION_PARTIAL`.**

Useful bounded evidence with executed A1/A2 RED→GREEN causal repair, an executed
A3 producer-boundary exclusion control, a verified Dafny successor model with
three rejected semantic mutants, and executed regressions. One D1 gate is **NOT**
established: the versioned successor **A02 correspondence manifest + extended
executable correspondence corpus** was **NOT_EXECUTED** (see "Remaining blocker
/ reopen condition").

`OPD01_OVERALL=D2`; `CANONICAL_GATE=PENDING`;
`UI_RENDER_RESUME_ACTION_QUALIFICATION=PENDING`; `DURABILITY=NOT_DELIVERED`;
`INCIDENT_EXPORT=NOT_DELIVERED`; `LIVE_QUALIFICATION=PENDING_OPERATOR`.

## W0 — Custody

- Canonical checkout: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review`
  (`origin s1onique/clinemm`, branch `main`, clean tracked/staged at entry, no
  stash, no foreign worktree, no active Git merge/rebase).
- ENTRY_HEAD/TREE = `1024251fbd5525b6a84c4edb437536fa1dd17247` /
  `63bb0532903e598d7e7704c904c07661a32f9b65`.
- Predecessor C7 external SHAs (`64be7be4…`, `225164eb…`) are **absent** in this
  checkout (concurrent lineage); equivalence established **by actual bytes**: the
  committed C7 subject bytes (`36d4ded98` repair + `e4c79db04` evidence)
  reproduce C7-reported hashes: coordinator `06ddaf4b…`, C7 test `7b52aa1e…`,
  C7 route config `f0616330…` (verified byte-identical). C7 `SHA256SUMS`: all
  evidence files OK, `REPORT.md` `85d14368…` OK.
- The historical C3-C3 manifest expects coordinator `d74c4ac0…`, observed
  `06ddaf4b…`; the guard correctly rejects changed source. The old manifest was
  **not** modified; C3-C3 model remains `f0cda86b…` (70 verified, 0 errors).
- Toolchain observed: `dafny 4.11.0` (`/run/current-system/sw/bin/dafny`),
  `bun 1.4.4` (`~/.bun/bin/bun`, not on default PATH), `node` absent from
  default PATH (pinned `nodejs-22.22.3` / `z3-4.16.0` exist in `/nix/store`).
  Recorded as observed, not labelled "pinned" without evidence.

## W1 — Three discriminator families (real selected seam)

Route: `apps/vscode/vitest.config.opd01c3c8.ts` (versioned successor of the C7
route; C3-C5/C3-C7 configs preserved byte-exact), composing C3-C5 (8) + C3-C7
(12) + C8 (10) witnesses on one compiled `@cline/core` artifact. Real
`SdkController`, real `AgentRuntime` producer, real `RuntimeEventAdapter`,
read-only snapshots, deterministic producer events with distinct run identities.
Classification: `SYNTHETIC_REAL` through a `REAL_PRODUCTION_SEAM`; no live
provider, no physical cancellation claim.

- Incumbent baseline: C7 route 20/20 GREEN on ENTRY_HEAD
  (`evidence/w1-incumbent-c7-baseline.txt`).
- W1 RED (`evidence/w1-red.txt`, exit 1, 6 failed / 23 passed):
  - **A1** stale A terminal mutated the bound successor B's translator
    `interrupted`/`occurrence` (`translateSessionEvent` ran before the terminal
    guard; translator `done` writes `setTurnInterrupted`).
  - **A2** stale A terminal deposited a deferred marker stamped with B's
    `ownerGeneration` and release published interruption state.
  - **A3** coordinator-injection stress: a delayed older occurrence's
    `iteration_start` was adopted during pending-start (`displacedOwnerRunId` is
    single-slot). Resolved by the executed exclusion control below.
- A1 positive controls: stale aborted + ordinary + unidentified terminals leave
  the bound successor's translator/running/phase/seq/writer/publication untouched;
  duplicates remain no-ops; genuine B completes with its own occurrence; valid B
  without own evidence completes with `unavailable` (A1b).
- A2 positive controls: legitimate B marker (accepted generation, B occurrence)
  survives a stale A terminal and releases B's own
  `execution_stagnation_exhausted`/occurrence; pending-start terminal deposits
  nothing; carried-forward C7 T3 obsolete A marker is discarded.
- **A3 exclusion (executed control at the genuine earlier boundary):** the real
  producer emits `turn-started` (→ `iteration_start`) only while the occurrence
  is its CURRENT run; a successor's turn-started is emitted only after the
  predecessor run finished; the event snapshot identity equals the producer's
  live snapshot (`status=running`). The session-event route invokes
  `handleSessionEvent` synchronously at emit and bind/supersession execute before
  any `await` (`SdkController.ts:2956-2960,3164-3168`;
  `sdk-session-event-coordinator.ts:5750-5762,5885`). An older occurrence's start
  therefore cannot arrive after a successor activation: A3 is transport-excluded,
  not a reproduced production RED. Genuine-order controls A3a (displaced
  predecessor rejected), A3b (two supersessions), A3c (repeated same-run
  iteration) are GREEN.

## W2 — Bounded causal repair (conditional on RED)

One bounded repair in `apps/vscode/src/sdk/sdk-session-event-coordinator.ts`
(sha256 `d2802b7c…`): **terminal admission is enforced at ingress before
`translateSessionEvent`, before the Q5 deferred deposit and before any
current-owner mutation**, and the deferred marker's `ownerGeneration` is sampled
**at admission** (`admittedTerminalOwnerGeneration`), not at deposit. No new
state machine, no consumed-run cache, no history list. Legacy idle/unbound
compatibility and the existing interrupted/ordinary writer guards are preserved.

Causal ablation (`evidence/w2-ablation-gate.txt`): reverting only the admission
gate reproduces the exact RED (exit 1; 5 failed — A1a, A2a, A2b, A2c, A3a —
25 passed). Restored bytes: `evidence/w2-restore-green.txt` exit 0 (30/30).
C7 regression rerun inside the C8 route: 12/12 GREEN.

Conservation: runtime stagnation, approval, TWL accounting, recovery policy, Q5
policy, resume authority and selected publication are untouched; historical
record writes remain separate from current-owner mutation (model `F-A1`).

## W3 — Dafny successor model, audit, mutants, and correspondence

- Frozen C3-C3 kernel reused unchanged: `opd01c3c3.terminal-application-authority.dfy`
  sha256 `f0cda86b…`; re-verified `70 verified, 0 errors`.
- Minimal versioned successor: `tools/formal-verification/verification/opd01c3c8.terminal-admission-atomicity.dfy`
  sha256 `f3eee91e0e6e3257877b444287dc6c32e2a7c3b6b569897c1274bd1e3cbf6905`
  (includes the C3-C3 kernel, never modifies it).
- Theorem mapping:
  - `F-A1`: `FA1_RejectedTerminalPreservesCurrentOwner`,
    `FA1_AdmittedTerminalProgressesWithoutEvidence`,
    `FA1_HistoricalWriteSeparateFromCurrentOwnerMutation`.
  - `F-A2`: `FA2_RejectedTerminalDepositsNothing`,
    `FA2_AdmittedDepositBindsAcceptedGeneration`,
    `FA2_ObsoleteMarkerReleasePreservesCurrentState`,
    `FA2_SupersededMarkerCannotMutateSuccessor`, `FA2_CurrentMarkerReleases`.
  - `F-A3`: `FA3_TransportExcludesOlderStart`,
    `FA3_AdmittedArrivalBindsAuthenticSuccessor`,
    `FA3_DisplacedPredecessorRejected`, `FA3_RepeatedCurrentIterationValid`,
    `FA3_BoundSuccessorCannotBeRebound`. The independent premise is the executed
    producer-boundary control `A3-excl`; the transport constraint is modelled as
    `TransportAdmits`, not assumed as the conclusion.
  - `F-C`: `FC_DiagnosticNonInterference`, `FC_SelectedPublicationCoherence`,
    `FC_SelectedPublicationDegradesOnMismatch`, `FC_FieldwiseDetailConserved`
    (delegates to frozen `QF5_MixedValidityHeadlinePreserved`).
- `dafny verify` on the successor (`evidence/w3-dafny-verify.txt`):
  `32 verified, 0 errors` (module obligations). `dafny audit`
  (`evidence/w3-dafny-audit.txt`): `0 findings`. No unexplained assumptions.
- Targeted semantic mutants (`evidence/w3-dafny-mutants.txt`), each failing the
  intended obligation (not a driver/parse error), exit 4:
  - `opd01c3c8_m1.late_filter_after_translation.dfy` → `FA1_RejectedTerminalPreservesCurrentOwner`.
  - `opd01c3c8_m2.wrong_generation_marker.dfy` → `FA2_AdmittedDepositBindsAcceptedGeneration`.
  - `opd01c3c8_m3.single_predecessor_start_adoption.dfy` → `FA3_DisplacedPredecessorRejected`.
- Historical M1–M10 mutants of C3-C3 were not re-run in this ACT (frozen files
  and the frozen 70/0 verification are unchanged); recorded as NOT_EXECUTED here.
- **NOT_EXECUTED (D1 gate):** versioned successor
  `opd01c3c8.correspondence.manifest.json` and the extended executable
  correspondence corpus (29-row prior corpus + new A1/A2/A3 rows, A02
  negative/positive controls). No manifest/harness was created and the old
  manifest was not rewritten. This is the single unestablished D1 gate.

## W4 — Gates and artifacts

- Freshness (`evidence/w4-freshness.json`): compiled-dist route
  `@cline/shared,@cline/llms,@cline/agents,@cline/core` on the C8 config,
  outcome `FRESH_AFTER_REBUILD`, `ok: true`, subject HEAD `1024251fb`, tree
  `63bb0532…` (pre-commit subject; recorded honestly, not re-labelled as the
  final commit).
- C8 dedicated route (C3-C5 8 + C3-C7 12 + C8 10): 30/30 GREEN (exit 0).
- C3-C4 route (`evidence/w3-c3c4-route.txt`): 11/11 GREEN (exit 0).
- Prior OPD host suites (`evidence/w3-prior-opd.txt`): 29/29 GREEN (exit 0).
- Repository hygiene and extension typecheck receipts are recorded in
  `evidence/` on the committed subject.
- Lint: the pre-existing Biome nested-root config migration failure is
  NON-BLOCKING residue (reproduced identically by C7; no ACT-owned lint
  diagnostics introduced; root config not migrated).

## Remaining blocker / reopen condition

- D1 gate 4 (versioned successor A02 correspondence + executable correspondence
  corpus) is NOT_EXECUTED. Reopen condition: author
  `opd01c3c8.correspondence.manifest.json` bound to the qualifying committed
  source (model/oracle/harness/production subjects incl. the C8 admission gate
  and translator), add the A02 negative/positive control and the extended
  correspondence rows, and execute it GREEN. No further runtime change is
  required by the evidence recorded here.

## Evidence paths

`docs/acts/ACT-CLINEMM-OPD-01-C3-C8-TERMINAL-ADMISSION-ATOMICITY-AND-CORRESPONDENCE-CLOSURE-01/`
(`REPORT.md`, `SHA256SUMS`, `evidence/`).

## Ledger

Repository work-ledger children `repository-hygiene` and `extension-typecheck`
are executed on the committed subject; the root is truthfully attested as a
partial (D2) outcome. Settlement is not proof of D1 and does not fabricate
absent correspondence receipts.
