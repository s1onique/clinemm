# W2 — measured real-seam lifecycle and paired approval-friction panel

Witness: `apps/vscode/src/sdk/__tests__/alm02.w2.panel.test.ts`
Observed: **12 passed / 12** in one vitest run.

## Seam (real production path, inert fixtures)

* `SessionAutoApprovalStore.setGlobalLearnPreference(true)` — the only ingress
  for the persistent global Learn preference (operator settings boundary in
  production is `updateSettings`, proven separately in
  `w1/PERSISTENCE-ROUNDTRIP.md`).
* `peekArmed()` → `consumePendingOverride(taskId)` — the incumbent one-shot
  consumer now resolves the GLOBAL preference to `all-learn` per task.
* `SdkController.prototype.ensureGlobalLearnBinding` — the real host bridge,
  wired as the admission provider's `ensureCurrentLearnBinding` hook.
* `buildSdkControllerEvaluateCommandToolApproval` (real host authorization +
  Learn admission), real `SdkInteractionCoordinator` and
  `SdkMessageCoordinator` (card capture on `type:"ask", ask:"command"`),
  real `AgentRuntime`, real `CommandJobManager` with an INERT fixture sandbox
  backend and fixture supervisor (`spawnFactory` counts starts, never spawns),
  real `createVscodeRunCommandsTool`.
* The discretionary class is the incumbent `host_mode_all_argv_projection_indeterminate`
  (direct-argv `echo` with an argument bearing whitespace) — it stays an ASK
  under ordinary task-ALL, so the enforce arm publishes a REAL approval card.

## Collected rows (observed)

| Row | Observed result |
| --- | --- |
| P01 | global enable with NO session → `peekArmed()==="all-learn"`, first task bound, first eligible command admitted: cards 0, admissions 1, prepare 1, fixtureStarts 1, stdout delivered, `mandatorySeatbeltExecution:true`, learnRecords 1, no proposal ever minted |
| P02 | A → B → cancel (clearActiveOverride) → C: all three first eligible commands admitted with cards 0 and fixtureStarts 1 each; learnRecords 1→2→3; generation strictly advances (a≠b≠c); tokenA invalid; overrides A/B `none`, C `all-learn`; C's binding is its own (sessionId C, different generation) |
| P04 | workspace switch: binding digest for A equals identity(WORKSPACE); after switching to the other authorized workspace the digest equals identity(OTHER) and differs from A; tokenA invalid; override still `all-learn` |
| P05 | disable with an active task: override→`none`, `peekArmed()`→`none`, captured token invalid; next discretionary ASK publishes 1 REAL card, admitted only after the simulated operator approval (1 admission, stdout delivered), learnRecords unchanged |
| P06 | independent one-shot ordinary ALL arm + global Learn: pre-arm coexists, task resolves `all-learn`, cards 0, 1 start, next task still `all-learn` with no operator action. Control (Learn OFF): ordinary ALL-only arm → cards 1, learnRecords 0, 1 start |
| P07 | rebuilt store under global ON: own binding required (`getLearnEnvelopeBinding(task)` undefined before derivation), old captured token invalid (no token transplant) |
| N03 | global OFF during an in-flight envelope resolution: nothing bound, override `none`, next ASK publishes 1 card, 0 admissions, 0 starts, 0 learnRecords |
| N05 | missing sandbox backend: 0 learnRecords, 0 starts, 0 admissions (declined card); the persistent preference stays selected and the task override remains `all-learn` |
| N06 | explicit hard-DENY rule: 0 starts, 0 admissions, 0 learnRecords (never promoted) |
| N07 | registry capacity 0 (unavailable evidence reservation): 1 card, 0 starts, 0 learnRecords — no unrecorded suppression |
| F01 | paired friction: ordinary ALL → 1 card, 1 start, stdout; global Learn → 0 cards, 1 start, stdout, learnRecords 1; absolute delta = 1 (≥ 1) with identical delivered facts |
| F03 | neutral ordinary ALLOW (`echo ALM02`): both arms 1 start, 0 cards, 0 learnRecords — no new Learn suppression |

## Predeclared denominator and honest gaps

UPDATE (2nd round, committed 829a1a851) — the panel now also observes P03, N04,
N08, F02, F04, and `alm02.w1.persistence.test.ts` observes N09 (D5) and N02
(D6). Observed totals: panel **17/17 GREEN**, persistence **6/6 GREEN**.
Roster P01–P07 (7) + N01–N10 (10) + F01–F04 (4) = 21 rows, ALL with at least one
executed witness:

| Row | Witness |
| --- | --- |
| P01–P02, P04–P07 | `alm02.w2.panel.test.ts` |
| P03 | `alm02.w2.panel.test.ts` (real updateSettings → ClineFileStorage bytes → fresh storage read → rebuilt seam → first eligible command admitted) |
| N01, N10 | `alm02.w1.persistence.test.ts` D3 |
| N02 | `alm02.w1.persistence.test.ts` D6 (store ingress rejects `"true"`/`1`; settings boundary persists `false` for a non-boolean wire value) |
| N03–N08 | `alm02.w2.panel.test.ts` |
| N09 | `alm02.w1.persistence.test.ts` D5 (failed durable write leaves nothing persisted and the live store disabled) |
| F01–F04 | `alm02.w2.panel.test.ts` |

Paired metrics observed:
* F01 — ordinary ALL 1 card vs global Learn 0 cards on the same discretionary
  ASK, both 1 fixture start and the same delivered stdout → **absolute delta 1**.
* F02 — per-task Learn workflow (host preview + operator confirm × 3 tasks incl.
  rebuilt host) = **6** operator interactions; one global enable = **1**.

Honest qualifications that remain:
* Every row is SYNTHETIC_REAL / REAL_PRODUCTION_SEAM with inert fixtures; the
  `SdkController` constructor, the VS Code host and the real webview are NOT
  executed → LIVE_RESTART_NOT_OBSERVED, no GUI, no live model, no OS start.
* N08's "task-isolated dump" sub-clause is observed only as occurrence-registry
  duplicate refusal (no second record, ordinary card published), not as a
  cross-task dump-file inspection.
* P02's "cancel" is the incumbent `clearActiveOverride()` task-clear path, not a
  full agent-runtime cancellation.
* WAIT_REDUCTION=NOT_MEASURED.

Original round-1 record (12 observed rows, before the second round) is kept in
git history (commit 098c044b6).

Predeclared roster: P01–P07, N01–N10, F01–F04 (21 rows). **Observed here: 12.**
Rows covered by OTHER executed witnesses in this ACT (not re-run in this file):

* N01 / N10 (absent or malformed persisted value never enables) —
  `alm02.w1.persistence.test.ts` D3/D4.
* N02 (model/tool text cannot write the preference or mint consent) — the
  operator write path is only `updateSettings`; no model/tool surface exists
  (structural, see `w1/PERSISTENCE-ROUNDTRIP.md`), no executable witness here.
* P03 (restart against real persisted bytes) — W1 D2 reconstruction proves the
  restore + first eligible admission, but not through the W2 AgentRuntime panel;
  LIVE_RESTART_NOT_OBSERVED still stands.
* N04 (owner change while resolving), N08 (duplicate occurrence / task-isolated
  dump), N09 (preference write failure), F02 (two tasks + reconstructed host
  operator-interaction comparison), F04 (protected negative prepare failure) —
  **NOT OBSERVED** in this ACT.

Consequence: the item's done-when ("all required W2 rows and paired friction
cases") is NOT met. F01's strict card reduction IS observed (delta = 1) for the
supported positive sample, but the roster is incomplete → terminal decision D2.
WAIT_REDUCTION=NOT_MEASURED. No live model, no OS start.
