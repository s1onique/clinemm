# ACT-CLINEMM-STQ-01-C3 — controlled non-success completion authority and qualification closure

Disposition: **D2 — STQ01C3_BOUNDED_QUALIFICATION_RESIDUAL** (see §7: two pre-existing
incumbent failures, the pre-existing MPS-04 typecheck baseline, and the scoped biome
lint gate that could not be established in this environment). All production,
witness, regression and formal gates the ACT names were executed and passed on the
committed subject; the residuals are recorded, not hidden.

## 1. Custody (W0)

- root `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm`
- ENTRY_HEAD (ACT) `ac5a8db98889728510eeb48bc6659583c106a02b`; the delivered repair was
  already committed locally as `def20aadbe1d409de738c2b9ec915ad503615ba6`
  (tree `547a2868e2fb7437313a7be59e3df7810a8edd1c`), no push.
- Frozen STQ-01 repair blobs re-hashed, unchanged: `completion-hold-dead-end.ts`
  `ccf9a09bc408acf8b9a2e7a222e4df75e3aad589`, `session-host.ts`
  `b9ce41e33027b2cbb450c254efed49ddbce774fb`, `stq01.test.ts`
  `69867cce022d7e457a76054d830f36d491a817b4`.
- C2 evidence byte identity verified: the discriminator SHA-256 is exactly the
  reported `61c60364515617b6ccadd69d735dbb7870a095bfc636b8024d842a02a65e27b1`.
- Production delta = exactly the 11 files of `def20aadb`
  (`git diff --name-only ac5a8db98 HEAD`): the pure withhold-only helper
  `apps/vscode/src/sdk/completion-commit-eligibility.ts`, its two call sites in
  `SdkSessionEventCoordinator`, the qualification-only witness/config/stub, and the
  four `tools/formal-verification/verification/stq01c3.*` files.
- Dafny executable route resolved (the C2 missing-Node clause): `dafny translate js
  --include-runtime --output <relative>` (4.11.0), artifact executed by bun with
  `NODE_PATH=tools/formal-verification/node_modules` (bignumber.js). No Node shim,
  no hand translation, no reuse of an old artifact.

## 2. W1 — exact production capture RED / controls

Witness `apps/vscode/src/sdk/__tests__/task-work-ledger.stale-terminal-qualification-dead-end01.c3.exact-capture.test.ts`
under `vitest.config.stq01c3.ts`: 8 passed / 1 opt-in skipped.

- Real capture chain only: production `task_started` capture; the real AgentRuntime
  `run-started` canonical event through `subscribeCanonicalRuntimeEventsToShadow` to
  `run_turn_started` carrying the FACTUAL runtime runId (asserted `!== "run-1"`);
  production `pendingPromptCapture.onAgentTurnDone` to `recordAgentTurnDone` to
  `agent_turn_done`; real production completion tool/executor, real translator and
  coordinator, real compiled Elm completion-authority provider.
  `enqueueTrajectoryRecords` occurs 0 times in the witness and the order
  `run_turn_started < submit_and_exit_seen < agent_turn_done` is asserted.
- Controls: fresh/current genuine completion PASS; C-TEXT stale no-tool abort PASS.
- DECISIVE RED: with only the new eligibility guard ablated in isolated scratch the
  same harness fails 3 of 9 — C-TOOL stale abort publishes phase `completed`
  (the original false success) and P04/P08 retain a deferred completion marker.
  Candidate bytes restored byte-exact (`git diff` empty).

## 3. W2 — bounded repair + connected GREEN

| ID | Result on the committed subject |
| --- | --- |
| P01 C-TOOL stale abort | runtime `aborted` with the TWL stale-terminal dead-end reason, submitCalls >= 1, doneCount 1, terminalReason `aborted`, phase `resumable`, completedWrites 0 |
| P02 C-TEXT stale | aborted, 0 submit calls, report text retained, phase `resumable`, no submit_and_exit_seen record |
| P03 direct positive | real Elm authorize + real completion tool gives one successful terminal phase |
| P04 deferred negative | aborted occurrence deposits no marker; real reevaluation resurrects nothing |
| P05 deferred positive | genuinely held success released exactly once |
| P06 correlation | foreign/stale occurrence neither vetoes nor authorizes the current occurrence |
| P07 | carried by the incumbent affected suites (§4), not by a dedicated C3 witness |
| P08 owned drain | no continuation enqueue; owned obligation conserved |
| P09 content/ledger | distinctive report/tool payload retained; terminal ledger status, revision, snapshot bytes and subject digest unchanged |
| P10 necessity | guard-ablated scratch reproduces the original false completion (§2) |

## 4. W3 — connected conservation and regressions

- Original terminal-stale gate ablation (scratch; only the `terminate` decision
  suppressed, veto/freshness/ledger intact, file restored byte-exact):
  `gateCalls 32`, `modelRequests 32`, status `failed`
  ("Agent runtime exceeded maxIterations (32)"), phase `error`, no controlled stop,
  no fabricated success.
- Parent STQ suite 6/6 (R01/G01, HEAD-only advancement, G05, G06, G07, G08).
- Incumbent suites: completion-hold-dead-end01 2/2, 04 3/3, 05 4/5;
  work-plane-admission01 5/5; runtime-completion-authority 6/7;
  completion-authority-elm-real-provider01 5/5; deferred-completion-barrier
  dcbesd01 5/5, dcbr01 15/15, dcbsd01 8/8;
  post-run-completion-authority-reevaluation01 5/5; terminal-completion-drain01 8/8;
  terminal-observation-completion-release 2/2.

## 5. W4 — formal qualification (Dafny 4.11.0)

Frozen C1 (hashes still matching the inherited manifest): `dafny verify` 24 verified /
0 errors; semantic-rejection lemmas 8 verified / 0 errors; FRESH executable rebuild
produced `stq01c3-c1rebuild.js` (SHA-256 `85021955…`, identical to the frozen
`stq01c1.js`) whose 54 rows hash to `76ffe987…` (identical to the frozen
`stq01c1.oracle-rows.txt`); executed comparator: 54/54, mismatches 0, partition
`{incumbent 27, incumbent_hold 25, terminate 1, defer_to_drain 1}`, negative control
detected.

Changed-contract model `stq01c3.completion-commit-eligibility.dfy`: 12 verified /
0 errors, no assume/axiom/verify-false. `stq01c3.semantic-mutants.dfy` rejected as
designed: 0 verified / 10 errors covering N1, N2, N3 (x2), N4a, N4b (x2), N5, N5b, N6.
Rebuilt oracle `stq01c3-c3rebuild.js` (SHA-256 `57266cd7…`) emitted 54 rows
(36 decisions + 18 releases); executed comparator against the real production
`decideCompletionCommitEligibility`: ok true, 21 production-reachable rows compared,
mismatches 0, invariants 0, partitionOk true, negative control detected.

## 6. W5 — sealing

Evidence artifacts retained here: `stq01c3-c1rebuild.js` / `-js.dtr`,
`stq01c3-c3rebuild.js` / `-js.dtr`, `stq01c3-w4-c1rows.txt`,
`stq01c3-w4-c3rows.txt`, `stq01c3-w4-c1comp.log`, `stq01c3-w4-c3comp.log`.
The pending `apps/vscode/tsconfig.json` stub exclusion (the qualification-only
`cline-core-vitest-stub.stq01c3.ts`, needed because that stub re-exports the
out-of-rootDir MPS-04 skill-exposure module) is sealed together with this evidence.

## 7. Honest residuals (reopen conditions)

1. `task-work-ledger.completion-hold-dead-end05.host-lifecycle` W3.5 fails
   (enqueued `[]`): reproduces identically with the C3 eligibility guard ablated, so it
   is pre-existing and not caused by the C3 delta. Reopen if a future change to the
   all-blocked/owned-result-consumption seam is authorized.
2. `task-work-ledger.runtime-completion-authority` "an AMBIGUOUS durable state…" fails
   on incumbent hold text lacking the word `ambiguous`; subject untouched by the C3
   diff. Reopen with the incumbent ledger-hold-text owner.
3. Scoped typecheck `tsc --noEmit -p apps/vscode/tsconfig.json` exits 2 with 7 errors,
   all in the pre-existing MPS-04 `skill-exposure-report.ts` `@cline/core` exports;
   zero diagnostics in any C3 file. Reopen when the incumbent `@cline/core` type
   resolution for the vitest stub is reconciled.
4. Scoped biome lint NOT ESTABLISHED: biome aborts in this environment on a
   pre-existing nested-root-configuration conflict (root config vs
   `apps/vscode/biome.jsonc`) before linting any file. Reopen by running the
   `apps/vscode` lint script from a shell whose cwd is `apps/vscode`.
5. VSIX packaging/install and GUI/live dogfood: NOT_EXECUTED (operator-only).
6. Historical concurrent rebase attribution: INFERRED only, unchanged.


