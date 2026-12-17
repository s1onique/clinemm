# ACT-CLINEMM-VTK-TOCA-01 — W0 Recon

Date: 2026-12-17. Status: RECON COMPLETE (no production modification).

## 1. Source identity

- Branch: `main`, upstream `origin/main`.
- ENTRY_HEAD: `392fb03cbdc0c1cfc0641ba484e5e931401f0cf8`
- ENTRY_TREE: `e96671df6cbae68c7fb131f8773d440499fc1e42`
- Working tree: clean (`git status --porcelain=v1 --untracked-files=all` empty).
- Protected stashes preserved (untouched, not popped):
  - `stash@{0}` = `cb839fdfc7e47df720c924c98b9ec6a744b0226d` (`On main: daf01-wip`)
  - `stash@{1}` = `7e501263a5a52a1793458e4d273ab29f9622461d` (`WIP on main: b2bf0c6c1 …`)
  Both identities equal the protected stash identities reported by C5-C2.
- No push performed.

### Ancestry reconciliation with the reported historical subject

Reported historical qualification subject:
`HEAD=448ee6f2eb9ab08f75b41d4be51de1c501afe5d8`, `TREE=420a0e71a8f79bed203e46f204e52c582dd29713`.

- `git merge-base --is-ancestor 448ee6f2 HEAD` => FALSE. `448ee6f2` is **not** an ancestor of the
  current HEAD: both descend from `4358585fe7bb8e1cceef92bcf031cd64f9724946`.
- Divergent histories (no reset/rebase/cherry-pick performed): `448ee6f2` line =
  `4358585fe → ca90c5dcc → 448ee6f2` (C5-C2 witnesses); current line =
  `4358585fe → 1168bbad4 (VTK-BWA-02) → f7143b579 → ec3f45de3 → 642c0e67d → 392fb03cb`
  (the same C5-C2 witness content re-landed plus VTK-BWA-02 production delta and the C5-C2 evidence).
- Conservation evidence for the C5-C2 predecessor witnesses: the four predecessor witness files
  (`terminal-recovery-authority-c5c1.d08.probe.test.ts`, `…k11.probe.test.ts`, `…f03.probe.test.ts`,
  `terminal-disposition-pressure-c4.probe.test.ts`) are **byte-identical** between `448ee6f2` and
  the current HEAD (`git diff --quiet … -- <file>` => identical for all four).
- Intervening source delta vs the reported subject: only VTK-BWA-02 —
  `apps/vscode/src/sdk/vscode-run-commands-tool.ts` (+50), `apps/vscode/src/sdk/vscode-runtime-builder.ts`
  (+19/−1), `…/structured-command-wait-authority02.bwa02.w1.test.ts` (+356) — plus the C5-C2 evidence root.
  No terminal-authority seam changed. `tools/` delta = none.
- Conclusion: predecessor witnesses are conserved verbatim at the current subject; the historical
  receipts remain historical and are NOT relabelled as fresh execution.

## 2. Predecessor evidence inventory (verified present; not re-executed)

Root `.factory/evidence/ACT-CLINEMM-EAC-TOCA-C5-C2-TERMINAL-AUTHORITY-COMPOSITION-CONVERGENCE-01/`
(manifest.md, terminal-report.md, experiment-matrix.md, 4 reports, 4 working-tree receipts,
6 frozen-subject receipts, SHA-256SUMS). Reported frozen-subject receipts are historical and bound to
`448ee6f2` / `420a0e71`; they are cited, not reused as fresh evidence.

| Predecessor | Reported | Reference |
| --- | --- | --- |
| D08-B2 successor fencing | 8/8 | `receipt-c5c2-d08b2-vitest.full.log` |
| D05/K10 bounded recovery | C5 | C5-C2 terminal report references |
| D05/D08 intervention publication | C5/C5-C2 | C5-C2 terminal report |
| Observation obligation conservation | C2–C5-C2 | C5-C2 evidence root |
| F03-B2 / K12 receipt vs snapshot | 14/14 | `receipt-c5c2-f03b2-vitest.full.log` |
| D02-C protected reservation | W4 | `receipt-c5c2-w4-c4pressure-vitest.full.log` |
| D03 containment precedence | W4 | same |
| K11-C2 canonical ownership | 8/8 | `receipt-c5c2-k11c2-vitest.full.log` |
| C5-C2 W4 pressure composition | 8/8 | same W4 receipt |
| Regression | 139/139 | `receipt-c5c2-frozen-regression-vitest.log` |

Actual witness locations discovered (consumers verified by import path):
- `apps/vscode/src/sdk/__tests__/terminal-recovery-authority-c5c1.d08.probe.test.ts` (1054 lines)
- `apps/vscode/src/sdk/__tests__/terminal-recovery-authority-c5c1.k11.probe.test.ts` (1111 lines)
- `apps/vscode/src/sdk/__tests__/terminal-recovery-authority-c5c1.f03.probe.test.ts` (1494 lines)
- `apps/vscode/src/sdk/__tests__/terminal-disposition-pressure-c4.probe.test.ts` (1012 lines)

C4 evidence root located: `.factory/evidence/ACT-CLINEMM-EAC-TOCA-C4-TERMINAL-DISPOSITION-AND-RECOVERY-COMPOSITION-01/`.

Reconciled outstanding rows from C5-C2 (recorded, not inherited blindly):
- `D08 witness static typecheck`: excluded from `apps/vscode/tsconfig.json` (TS6059) and absent from
  `tsconfig.c2-4-c-bridge.json` include — PARTIAL gap (documented by C5-C2). Current-subject
  `cd apps/vscode && bun run check-types` is re-executed in this ACT (Q11).
- `C3 necessity ablation`: NOT EXECUTED in C5-C2; no C5-C2 production repair exists, so for THIS ACT
  (no production repair) the repair-ablation question is again `NOT_APPLICABLE_NO_REPAIR`, and the
  predecessor C3 ablation remains outstanding (recorded in Q07).
- `hbop01` baseline 8 failed / 4 passed: admitted C4 baseline; unchanged by this ACT.

## 3. Production call chain discovered (authoritative writers/readers)

Observation ledger and settlement — `apps/vscode/src/sdk/background-notify-coordinator.ts`:
- `MAX_TERMINAL_RECEIPTS = 128` (:111), `MAX_CAPACITY_DROPPED_RECEIPTS = 128` (:129),
  `MAX_TERMINAL_DISPOSITIONS = 128` (:147), `MAX_DEFERRED_CANONICAL_INVOCATIONS = 12` (:179).
- `TerminalDisposition` union (:404-447): `containment_failed | capacity_refused | terminal_fact_unretained`.
- `recordTerminalReceipt` (:4397): owner resolved from the held marker / non-notify observation (caller
  owner fields are FALLBACK only — K11-C2); mutual exclusion primary/secondary (:4476-4493);
  primary cap → secondary with `recoveryAvailabilityRevision += 1` (:4625-4646); both caps → job-specific
  `capacity_refused` disposition + obligation stays held (:4577-4617); duplicate primary replaces in
  place without revision advance (:4678).
- `retainTerminalFactForLaterObligation` (:4191) records `terminal_fact_unretained`.
- `orphanedObligationDisposition` (:5566) returns typed `observation_unavailable` without consuming the
  disposition (idempotent).
- `recordTerminalDisposition` (:5766) bounded by `MAX_TERMINAL_DISPOSITIONS` with oldest-first eviction.
- `resolveContainmentRequirement` (:5970) validates recorded ownership + ORIGINAL PGID; never consumes
  the observation obligation.
- `commitDeferredCanonicalObservations` (:7311): invocation-keyed committed handoff for deferred
  snapshot-backed observations.
- `recordTerminalReceiptFromLifecycle` (:8153): lifecycle ingestion seam; `command_job_terminal_committed`
  → `recordTerminalReceipt` (:8326); `command_job_containment_failed` → disposition (:8213-8257);
  `command_job_containment_reconciled` → `resolveContainmentRequirement` (:8289-8295).

Deferred settlement wiring:
- `apps/vscode/src/sdk/command-status-tool.ts:321` `createCommandStatusTool`, `:305/:392`
  `deferCanonicalObservationSettlement`.
- `apps/vscode/src/sdk/vscode-runtime-builder.ts:360` selects deferral when a BCB is present.
- `apps/vscode/src/sdk/vscode-session-host.ts:1103` `onToolResultCommitted` →
  `commitDeferredCanonicalObservations(handoff)`.

Successor generation and intervention publication — `apps/vscode/src/sdk/sdk-session-event-coordinator.ts`:
- `bcbSuccessorAdmissionGeneration` (:1263), advanced at the `pending_prompt_submitted` admission
  (:5690), captured at the decision boundaries (:3616, :4199, :6908, :6974), fenced at
  `applyBlockedCompletionContinuationOutcome` (:5239).
- Intervention publication idempotence: per-marker `reason === reason` refusal; counter
  `recordBlockedOutcomeStalledNoProgress`; marker epoch binding; one-shot publication per marker.
- `checkElmCompletionAuthority` (:2747-2805) accepts only `kind === "authorize"`.

Completion authority — `apps/vscode/elm/completion-authority/src/Authority.elm`:
- `computeHoldReasons` (:542-640): `active_run`, `pending_prompt`, `scheduled_continuation`,
  `unconsumed_terminal_observation`, `running_background_job`.
- `completionAuthorized` (:645) = `List.isEmpty computeHoldReasons`.

Recovery budget — `apps/vscode/src/sdk/cline-session-factory.ts`:
- `PRODUCTION_EXECUTION_STAGNATION_POLICY` (:1099-1104): `unproductiveRoundThreshold: 5`,
  `maxRecoveryInstructions: 2`, `maxTotalRecoveryInstructions: 4`, `enabled: true`.
- The terminal authority consumes the SAME policy object (:2021, :2078).

## 4. VTK canonical gate / toolchain discovered

- Gate: `tools/formal-verification/gate/vtk-qualify.ts` (4210 lines) + manifest
  `gate/kernels.ts` (1251 lines: `KERNELS`, `OVERLAYS`, `CORRESPONDENCE`, `VTK_RID_TARGET` of
  `RidTargetSpec`, `PRODUCTION_AUTHORITY`, `EXTERNAL_GATE` pattern), `gate/outcome.ts`,
  `gate/declarations.ts`, `gate/caseKeys.ts`, regression `gate/vtk-qualify.test.ts`.
- Scoped target selection: `--target <targetId>` (only `VTK_RID_TARGET.targetId` is registered today;
  unknown target refused at `MANIFEST`). Unscoped (default) qualification includes the RID target
  exactly once.
- Pinned toolchain: `tools/formal-verification/flake.nix` (pinned nixpkgs, Dafny, Node 22, Z3);
  effective verifier on this host: `/run/current-system/sw/bin/dafny` → `dafny 4.11.0.0`.
  Invocation-related env honoured by the incumbent RID gates: `DAFNY_BIN`, `BUN_BIN`; the TOCA
  formal-verify gate follows the same convention.
- Reusable production-correspondence precedent: `vtk_rid.correspondence.ts`, `vtk_rid.seam-bridge.ts`
  (ANSI-invariant vitest summary parsing), `vtk_rid.mutants.ts` + `vtk_rid.mutation-classifier.ts`
  (shared strict semantic mutant classifier), `vtk_rid.evidence-out.ts`,
  `vtk_rid.formal-verify.ts`.
- Incumbent VTK-RID-C3 convention verified in source: fresh execution, invocation-owned evidence,
  scoped and unscoped canonical gates, RID adversarial controls A01–A11.

## 5. Scope recorded for this ACT

- Production runtime delta target: ZERO. No production source/test/config change is authorized.
- New artefacts are development-only formal-verification tooling + evidence (never runtime deps).
- Live dogfood evidence: NOT REQUIRED and NOT CLAIMED.
// END-RECON-3
