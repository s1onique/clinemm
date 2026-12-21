# ACT-CLINEMM-OPD-01-C3-C7 — Owner Adoption and Terminal Admission Closure

ACT_ID=ACT-CLINEMM-OPD-01-C3-C7-OWNER-ADOPTION-AND-TERMINAL-ADMISSION-CLOSURE-01
DATE=2026-12-21
PREDECESSOR=ACT-CLINEMM-OPD-01-C3-C6-STALE-TERMINAL-INGRESS-AUTHORITY-REPAIR-01

## Disposition

**D2 — OPD01_C3_C7_AUTHORITY_CLOSURE_PARTIAL**

OPD01_OVERALL=D2
CANONICAL_GATE=PENDING
UI_RENDER_RESUME_ACTION_QUALIFICATION=PENDING
DURABILITY=NOT_DELIVERED
INCIDENT_EXPORT=NOT_DELIVERED
LIVE_QUALIFICATION=PENDING_OPERATOR

The bounded owner-adoption / terminal-admission repair was reproduced (RED), repaired,
necessity-ablated, restored byte-exact and GREEN, and the frozen Dafny model was
re-verified/audited with M1–M10 rejected. One D1 gate is NOT established: the
source-bound executable correspondence could not be rebound to a versioned successor
manifest and extended with O2/O3/T1/T2 on the repaired subject within this cycle (the
historical manifest correctly refuses the changed coordinator hash — A02 FAIL, 28/29
rows pass). Exact reopen conditions are listed at the end.

## Source identity and custody

- ENTRY_HEAD = `4ba13289462f049e721d5c7a6ca5241439c7a2e9`
- ENTRY_TREE = `fb15b5794d5b0dceb4855739bdfeabffc9b94d68`
- SUBJECT_HEAD = `64be7be47b2166423e21e669372ed810fd2cc78b`
- SUBJECT_TREE = `51028e52b3e8fd0c50891fe03b71f0dcc6084f88`
- FINAL_HEAD/TREE recorded in the commit-identity receipt (`evidence/w5-commit.txt`).
- Branch `main`, origin `s1onique/clinemm`; tracked/staged clean at entry and subject;
  protected stash `SEP01-baseline-vscode` preserved; foreign worktrees untouched.
- Predecessor equivalence by bytes (reported C6 SUBJECT/FINAL SHAs are not objects in
  this store — concurrent history). Current source hashes at entry equalled the C6
  post-repair bytes exactly (coordinator `484c7e66…`, adapter `bee1149…`, types
  `3cb11ad…`, C3-C5 test `1616756…`); C6 source commit `8e0526e3e` is an ancestor of
  ENTRY_HEAD. Predecessor evidence dir preserved byte-exact.

## Authority source and admission boundary

- Real route: `SdkController.onSessionEvent` → `SdkSessionEventCoordinator.handleSessionEvent`
  (unawaited `.catch()`); `SessionRuntime` translates runtime events through the REAL
  `RuntimeEventAdapter` (`turn-started`→`iteration_start{runId}`, `run-finished`→`done{runId}`);
  the adapter always transports `result.runId` (AgentRuntime `createUID("run")`).
- Accepted-owner identity is bound from the INDEPENDENT `iteration_start.runId`
  publication at ingress — never from the terminal event, retained stop record, or phase.
- Activation boundary: every legitimate turn activation (resume/ask/regenerate/auto-continue
  and user prompts) drains/steers through `pending_prompt_submitted` (pending-prompt-service
  `emitSubmitted`), which is the supersession boundary (`supersedeAcceptedOwner`).
- Legacy compatibility: committed `idle` and the no-owner/no-pending route still admit
  terminal processing; an unidentified terminal is NOT admitted against a bound successor.
- Ordering premise: `handleSessionEvent` binds the owner synchronously at entry (before any
  await), so a bound owner always precedes its terminal; interleaving across awaited events
  cannot bypass the owner-bound terminal check.

## W1 — incumbent RED and mutation boundaries

Incumbent (pre-repair) dedicated route `vitest.config.opd01c3c7.ts` (evidence
`w1-incumbent-c3c7-RED.txt`, EXIT=1; C3-C5/C6 O1/R2 remained GREEN 8/8):
- O2 FAILED — `expected 'streaming' received 'resumable'`: `bindAcceptedOwnerOccurrence`
  overwrote `acceptedOwnerRunId` on any nonempty `iteration_start.runId`; a delayed A start
  re-acquired ownership during B's pending-start window.
- O3 FAILED — `expected 'streaming' received 'resumable'`: a bound successor B could be
  rebound by a displaced A start.
- T2b FAILED — `expected 'streaming' received 'resumable'`: `isTerminalOccurrenceAuthorized`
  admitted `occurrence === undefined` against a bound successor.
- T1a–T1d, T2c PASSED (identified stale interrupted/ordinary already rejected; legacy idle
  unidentified → unavailable conserved). (T2a initially failed due to a fixture setup error
  — tracing disabled after producing B — corrected before repair; see note in evidence.)

## W2 — bounded causal repair (source delta)

`apps/vscode/src/sdk/sdk-session-event-coordinator.ts` only (pre `484c7e66…` → post
`06ddaf4b…`; diff `evidence/w2-source.diff`):
1. `displacedOwnerRunId` field; `supersedeAcceptedOwner` remembers the displaced occurrence
   (`acceptedOwnerRunId ?? displaced`) and advances `acceptedOwnerGeneration`.
2. `bindAcceptedOwnerOccurrence` adopts a successor ONLY across a supersession boundary:
   same-run repeat stays valid (O4); a different occurrence cannot rebind while an owner is
   bound (O3); the displaced occurrence cannot take ownership back during pending-start
   (O2); first-bind preserved. Increments generation only on adopting a NEW owner.
3. `isTerminalOccurrenceAuthorized` owner-bound branch now requires
   `occurrence !== undefined && occurrence === acceptedOwnerRunId` (T2b); pending-start
   rejects; idle + legacy no-owner compatibility preserved.
4. `ownerGeneration` captured in `DeferredContinuation` at deposit;
   `reevaluateDeferredContinuation` discards an obsolete marker (no phase/seq) when the
   generation changed (T3).
No global consumed-run cache, no last-arrival-wins, no session-only/phase-only authority,
no terminal/retention-derived owner, no time threshold, no perturbation of stagnation/TWL/
approval policy, reason classification, detail linking, or manual cancel authority.

New tests: `apps/vscode/src/sdk/__tests__/opd01c3c7.owner-adoption-terminal-admission.test.ts`
and route `apps/vscode/vitest.config.opd01c3c7.ts` (versioned successor of C3-C5; C3-C5
config preserved byte-exact).

## W3 — authority matrix (committed subject, GREEN)

Command (apps/vscode): `bunx vitest run --config vitest.config.opd01c3c7.ts` → **20 passed
(20) EXIT=0** (`w3-c3c7-subject-GREEN.txt`): C3-C5/C6 8/8 + C7 12/12.
- O1 (C6 C2 + R2, incumbent fixture): GREEN — stale A after B activation cannot rewrite
  current lifecycle; authentic B produces B's own result.
- O2: GREEN — A accepted, B supersedes into pending-start; delayed A start + A terminal
  cannot acquire B's authority; authentic B start+done succeed with B's cause/occurrence.
- O3: GREEN — B bound; delayed A start then A done cannot rebind/publish B as A; B wins.
- O4a: GREEN — repeated iteration_start for the same run stays valid. O4b: GREEN — genuine
  successor (via pending_prompt supersession) closes its own lifecycle.
- T1a–T1d: GREEN — stale identified INTERRUPTED and ORDINARY terminals rejected, both
  bound and pre-bind; current B state survives (phase streaming, pauseReason undefined,
  seq unchanged).
- T2a: GREEN — identified current terminal without own applied diagnostic evidence completes
  the lifecycle (resumable) with cause `unavailable`. T2b: GREEN — unidentified terminal NOT
  admitted against a bound successor. T2c: GREEN — legacy/unbound (idle) unidentified
  terminal still degrades to `unavailable`.
- T3: GREEN — superseded deferred A marker cannot mutate current B; current marker release
  and C3-C5/C3-C4 deferred release conserved.
- T4/T5: duplicate-terminal idempotence, manual cancel (`controller-cancel-task`),
  `unavailable` unknown fallback and resume are conserved by O1/C3-C4/C3-C5 cases; no
  awaiting-ownership-swap window between admission and commit (synchronous owner-bound
  check; deferred release fenced by owner generation). Marked conserved-by-existing-route.

## Necessity ablations (committed subject, restored byte-exact each time)

Ablation edits removed before each next step; final restore hash `06ddaf4b…` == committed
(`w4-restore-final-GREEN.txt` 20/20):
- A (C6 terminal guard disabled, `isTerminalOccurrenceAuthorized`→true): **9 FAILED** incl.
  historical C2/O1, R2, O2, O3, T1a–d, T2b (`w4-ablation-A.txt`). C6 necessity carry-forward.
- B (bind rule → incumbent unconditional overwrite): **2 FAILED** (O2, O3) only
  (`w4-ablation-B.txt`).
- C (owner-bound branch → incumbent `occurrence===undefined||===`): **1 FAILED** (T2b) only
  (`w4-ablation-C.txt`).
- D (generation fence → `false &&`): **1 FAILED** (T3) only (`w4-ablation-D.txt`).

## Formal (frozen C3-C3 model, SHA `f0cda86b…` unchanged)

Toolchain: Dafny 4.11.0 (system `/run/current-system/sw/bin/dafny`), Bun 1.3.14,
Node v26.0.0 (discovered; historical pinned 4.11.0/4.16.0/22.22.3).
- `dafny verify` → **70 verified, 0 errors** EXIT=0 (`w3-dafny-verify.txt`).
- `dafny audit` → **0 findings** EXIT=0 (`w3-dafny-audit.txt`).
- M1–M10 → **10/10 reject** with postcondition errors, nonzero EXIT (`w3-dafny-mutants.txt`).
- Accepted-owner premise: the model's abstract accepted-owner/occurrence premise is realized
  at real ingress by the independent `iteration_start.runId` bind + owner-bound terminal
  authorization + deferred owner generation. The abstract model does not by itself prove
  the TS ingress — that is what the production-seam witnesses exercise.
- Source-bound correspondence: historical `opd01c3c3.correspondence.manifest.json` refuses
  the changed coordinator hash — **A02 FAIL, 28/29 rows pass**, all behavior/oracle rows
  (B01a–r, MV1–MV4, W2b, QF4a, D02a/b, QF7) PASS (`w3-correspondence-historical-manifest.txt`).
  Versioned successor manifest + O2/O3/T1/T2 correspondence extension: **NOT EXECUTED**
  (D1 reopen, see below).

## Gates and regressions

- Freshness (committed subject, route C7, 4 specifiers): `FRESH_AFTER_REBUILD` ok EXIT=0
  (`w3-freshness-receipt.json`).
- C3-C4 real producer route: **11 passed (11)** EXIT=0 (`w3-c3c4-subject-GREEN.txt`).
- Prior OPD host suites: **29 passed (29)** EXIT=0 (`w3-prior-opd-29.txt`).
- Shared typecheck (`sdk/packages/shared` `tsc --noEmit`): EXIT=0 (`w3-shared-tsc.log`).
- Extension `check-types`: EXIT=0 (`w3-extension-check-types.log`).
- Repository hygiene: **PASS** 23481 tracked paths EXIT=0 (`w3-repository-hygiene.txt`).
- Lint: `biome` exits nonzero on a **pre-existing baseline configuration error** (root
  `biome.json` requires `biome migrate` vs biome 2.4.5) — unrelated to this change; the
  commit hook's `biome check --write --staged --semicolons=as-needed` completed cleanly on
  the ACT files (`w3-lint.txt`).

## Conservation / positive controls

Manual cancel (`controller-cancel-task` → `operator_interruption`), valid current
completion, `unavailable` unknown fallback, existing resume/detail/selected-publication
behavior and stagnation/TWL/approval policy are conserved (O1, T1, T2a/T2c, C3-C4/C3-C5).

## Remaining blockers and exact reopen conditions (D2)

1. **Versioned successor source-bound correspondence** — create a new manifest (do NOT
   rewrite `opd01c3c3.correspondence.manifest.json`) binding the repaired coordinator hash
   `06ddaf4b…` (and current selected artifact route) and extend the harness with
   O2/O3/T1/T2 (+T3) evaluating independent expected accepted-owner/admission outcome and
   current-state conservation against actual Controller ingress; run to GREEN.
2. **Accepted-owner model refinement (if the successor distinguishes new notions)** —
   versioned successor model proving stale-start non-adoption, unidentified-terminal
   non-admission and post-mutation conservation, with targeted mutants; preserve prior
   artifacts/receipts.
3. **Relevant lint** — resolve the baseline biome configuration migration
   (`biome migrate --write`) outside this bounded ACT's scope, then run lint clean.

