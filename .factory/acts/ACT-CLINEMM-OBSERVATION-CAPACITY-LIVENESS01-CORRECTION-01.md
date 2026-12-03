# ACT-CLINEMM-OBSERVATION-CAPACITY-LIVENESS01-CORRECTION-01

**Title:** Observation Capacity Runtime-Control and Terminal-Evidence Conservation — Bounded Correction

**Status:** Source-qualified (live/native qualification delegated to the operator).
Terminal disposition: `PARTIAL_CAUSAL_REPAIR` — see §8 for the precise reasons and
the remaining limitations.

**Repository:** `s1onique/clinemm`
**Branch:** `main` (existing working branch — no new branch created)
**Priority:** P0
**Class:** Bounded production correctness repair (correction of a predecessor repair)

---

## 1. Identity

| Field | Value |
|---|---|
| ENTRY_HEAD | `80af6f886d0bdd69f9112c5379141bc0d68766b1` |
| ENTRY_TREE | `3bc8046a6c421a696b2a10fd45fa72eb49b110c2` |
| ACTIVE_BRANCH | `main` |
| WORKTREE_STATUS | ACT-owned delta only (7 production/test files, 7 witness files, the predecessor's ACT + ledger records, this ACT document) |
| STASH_IDENTITIES | none (`git stash list` empty) |
| LEDGER_AUTHORITY | `LEDGER_AUTHORITATIVE` — Leamas work ledger under `.leamas/ledger/`; `leamas --version` → `0.1.0+dev.2b8587fa8d6f.20261130T235101Z` |
| ACT location | `.factory/acts/` (canonical). The forbidden `factory/acts/` path was NOT created. The retired Markdown board was NOT resurrected. |
| Predecessor | `ACT-CLINEMM-OBSERVATION-CAPACITY-LIVENESS01` (preserved; its accepted disposition was premature and is reconciled in §7) |

---

## 2. Entry disposition and what this ACT corrected

The predecessor closed with `OBSERVATION_CAPACITY_SOURCE_QUALIFIED_LIVE_PENDING`
while its own RED witnesses were still failing. This ACT re-opened the work at
`HALT_RECOVERY_AND_CONSERVATION_UNPROVEN` and closed the two gaps that made the
predecessor's qualification false:

1. **The typed observation-capacity condition never reached the runtime control
   authority.** The condition was thrown by the VS Code shell executor, but the
   SDK shell-tool result handling flattened it into an ordinary failed command
   result, and the agent continued its autonomous loop.
2. **The terminal-evidence settlement path stranded credits.** The canonical
   receipt-fallback observation (`command_status` on a job whose heavy snapshot
   was evicted) deleted the compact receipt but left the reserved (in-decision)
   marker and the attached reservation permit in place, so the credit stayed
   outstanding forever and a previously refused admission could never succeed
   again.

---

## 3. Production changes (bounded)

### 3.1 The typed runtime-control condition (`@cline/shared`, `@cline/core`, `@cline/agents`)

- `sdk/packages/shared/src/agents/recovery/types.ts` — the cross-package contract:
  `AgentRuntimeControlCondition` (`kind` / `disposition` / `progressRevision` /
  `reason`), the `AgentRuntimeControlConditionCarrier` shape, the structural
  recogniser `isAgentRuntimeControlConditionCarrier` (discriminant-based, never
  message parsing), and the new `observation_capacity_exhausted` member of
  `ControlPlaneOutcome`.
- `sdk/packages/core/src/extensions/tools/definitions.ts` — the SDK shell-tool
  result handling re-throws a runtime-control carrier **unflattened** instead of
  converting it into an ordinary failed command result.
- `sdk/packages/agents/src/agent-runtime.ts` — the runtime recognises the typed
  carrier at the tool boundary and routes it to a NEW runtime control authority
  (`applyObservationCapacityControlCondition`): at most ONE bounded recovery
  episode per capacity revision, escalation to the blocked disposition when the
  state did not change, and the stop enforced at the existing model-stream entry
  seam (`ControlledStopError("observation_capacity_exhausted")`). The rejected
  command is never re-executed and no model tool call is manufactured.
- `apps/vscode/src/sdk/background-notify-coordinator.ts` —
  `ObservationCapacityExhaustedError` now carries the typed `controlCondition`.

### 3.2 Terminal-evidence settlement and credit conservation

- The canonical receipt-fallback drain (`consumeTerminalReceipt`) now settles the
  obligation through the SINGLE authoritative settlement path
  (`settleObligationCredit`): every representation of the obligation (live
  marker, reserved marker, non-notify observation, compact receipt, secondary
  capacity-drop receipt, attached permit) is released together and the progress
  revision advances exactly once, only when a credit was genuinely released. A
  duplicate callback and a refused admission advance nothing.
- The progress revision is corrected across every proven credit-release path
  (the predecessor measured the outstanding count AFTER the caller had already
  deleted some representations, so a genuine release did not advance it).
- A new `recoveryAvailabilityRevision` exposes the transition the credit
  revision cannot express: a terminalization makes a terminal fact recoverable
  WITHOUT releasing a credit. The unchanged-state guard now considers both
  revisions, so a new recoverable fact is no longer misread as "no progress".
- The plan no longer classifies notification-marker presence as proof of a
  running PROCESS (`runningJobIds` → `outstandingOwnerJobIds`; process liveness
  is the CommandJobManager's authority), and the foreign-owner occupancy is now
  the count of DISTINCT foreign owners rather than foreign representations.

### 3.3 The capacity diagnostic in the existing consolidated export

- `diagnosticObservationCapacitySnapshot()` is now a typed, bounded export
  (`ObservationCapacityDiagnosticSnapshot`) carrying the real capacity and
  recovery state (including both revisions), published for the EXISTING
  consolidated export.
- `completion-incident-bundle-runtime.ts` — the snapshot is carried by the
  existing bundle export as `observation-capacity.json` plus a manifest source
  entry. **No new dump command and no new telemetry subsystem.**

---

## 4. Executable evidence

### 4.1 RED baseline (before the repair, in this ACT)

`apps/vscode/src/sdk/__tests__/observation-capacity-correction01.red.test.ts`
(renamed to `.../observation-capacity-correction01.runtime.test.ts` after the
repair) FAILED 4 of its 20 witnesses against the unrepaired tree:

| Witness | Observed failure |
|---|---|
| R1.1 | the tool seam did not throw the typed condition |
| R1.2 | the SDK shell-tool handling flattened the typed condition |
| R1.3 | the non-cooperative provider kept the autonomous loop running (7 model requests, expected < 6) |
| R2.2 | a repeated refusal on the UNCHANGED actionable state stayed `actionable` (expected `blocked`) |

R3/R4/R5/W2 passed at baseline.

### 4.2 GREEN witnesses (after the repair)

| File | Tests | Content |
|---|---|---|
| `observation-capacity-correction01.runtime.test.ts` | 20 | the runtime-control seam (R1/R2) driven through the REAL `run_commands` tool, the REAL SDK `createShellTool` and the REAL `AgentRuntime` |
| `observation-capacity-correction01.settlement.test.ts` | 12 | the wake-acknowledgement settlement boundary, the primary/secondary receipt exclusivity, the revision accounting, disposal safety |
| `observation-capacity-correction01.p1.test.ts` | 7 | the bounded P1 corrections (genuine vs duplicate release, recovery-availability revision, distinct-owner count, outstanding-not-running classification, the published snapshot) |
| `observation-capacity-correction01.discriminators.test.ts` | 20 | the mandatory discriminators Q01..Q14, two ABLATION witnesses, the RED-A/RED-C2 reconciliation, the INTERLEAVED saturation scenario and the REAL PROCESS witness |
| `observation-capacity-conservation01.test.ts`, `.red.test.ts`, `observation-capacity-recovery01.test.ts`, `observation-capacity-stress01.test.ts` | 24 | the predecessor's conservation, recovery and 1,024-lifecycle stress witnesses |

All 83 observation-capacity tests pass together (8 files).

### 4.3 Evidence repair (false-green removal)

- The predecessor's stress witness asserted `unauthorizedSettlements === 0`
  while NEVER incrementing the counter — a vacuous assertion that could not
  fail. It is replaced by an INDEPENDENT observation of settlement authority:
  every lifecycle performs exactly one authorized settlement, and the progress
  revision must have advanced exactly that many times.
- The predecessor's "RED-A"/"RED-C2" baseline outcomes were mutually
  inconsistent. They are reconciled here with exact executable receipts (the
  discriminators file): RED-A is charged once and released by the acknowledged
  delivery; RED-C2 makes the fact known while the credit stays outstanding, and
  the canonical observation then releases exactly one credit.

### 4.4 Ablation (necessity)

An ORDINARY tool failure in the SAME runtime and with the SAME provider does
NOT produce the capacity stop: the published reason is never
`observation_capacity_exhausted`. The capacity stop is produced ONLY by the typed
condition.

### 4.5 Real-process witness

A real child process is executed, its REAL exit status (7) is delivered through
the PRODUCTION lifecycle seam (`recordTerminalReceiptFromLifecycle`), the fact is
conserved and recoverable, and the canonical observation releases the credit
exactly once.

---

## 5. Qualification gates (executed)

| Gate | Command (in `apps/vscode`) | Result |
|---|---|---|
| Load-bearing witnesses | `bun node_modules/vitest/vitest.mjs run --config vitest.config.ts <the 8 observation-capacity files>` | 83 passed / 8 files |
| Canonical typecheck | `bun run check-types` | clean (0 `error TS` lines) |
| Scoped lint | `bun run lint` | clean (3491 files checked, no findings) |
| SDK agents suite | `bun run test` in `sdk/packages/agents` | 39 failed / 712 passed — **identical at the ENTRY_HEAD baseline** (verified by restoring the ENTRY_HEAD `agent-runtime.ts` and re-running: same 8 files, same 39 failures). Pre-existing, in tracing/provider suites unrelated to observation capacity. |
| apps/vscode notification/BCB/command regression suites | the `background-notify*`, `background-completion-barrier*`, `bcb-observation-unavailable*`, `command-status*`, `command-job-manager*` files | 9 failing test names — **identical set at the ENTRY_HEAD baseline** (verified by restoring the ENTRY_HEAD production files and re-running: the failing-test-name sets are IDENTICAL). Pre-existing; the suites are timing-sensitive (two runs of the SAME code produced 7 and 9 failures), which is why the comparison is made at the failing-TEST-NAME level, not by count. |

No assertion-level regression was introduced by this ACT's production changes.

---

## 6. Qualified subject

| Field | Value |
|---|---|
| SUBJECT_HEAD | `5798e1e260491782428ac75dfe8a8d1d3e01fdf1` (the commit that carries this ACT's production and witness delta) |
| SUBJECT_TREE | `b0450e466cc39441886bcd8ad06a5755e37c4edb` |
| PRODUCTION FILES | `sdk/packages/shared/src/agents/recovery/types.ts`, `sdk/packages/core/src/extensions/tools/definitions.ts`, `sdk/packages/agents/src/agent-runtime.ts`, `apps/vscode/src/sdk/background-notify-coordinator.ts`, `apps/vscode/src/sdk/vscode-run-commands-tool.ts`, `apps/vscode/src/sdk/completion-incident-bundle-runtime.ts` |
| WITNESS FILES | `apps/vscode/src/sdk/__tests__/observation-capacity-correction01.{runtime,settlement,p1,discriminators}.test.ts`, `apps/vscode/src/sdk/__tests__/observation-capacity-{conservation01,conservation01.red,recovery01,stress01}.test.ts` |
| CONFIG | `apps/vscode/tsconfig.json` (excludes the two SDK-source-importing witnesses from the base typecheck, the established pattern) |

The bounded load-bearing gates were re-run against the committed subject (see §9).

---

## 7. Ledger reconciliation (W0)

The predecessor ACT's accepted disposition
(`OBSERVATION_CAPACITY_SOURCE_QUALIFIED_LIVE_PENDING`) was premature: its own RED
witnesses were failing at the moment it was accepted. The predecessor's ACT
document and every one of its ledger evidence records are PRESERVED verbatim in
this commit — no history was rewritten and no record was deleted. The
reconciliation is recorded as a corrective record against the same ledger item,
naming the two proven defects this ACT closed and the corrected terminal
disposition.

---

## 8. Terminal disposition

**`PARTIAL_CAUSAL_REPAIR`** — selected because the load-bearing P0 is closed at
the source level, but the ACT's own qualification bar is not fully met:

- The load-bearing P0 is closed by executable evidence: the typed
  observation-capacity condition now reaches the runtime control authority
  (R1.1/R1.2/R1.3 GREEN), the unchanged-state guard escalates an actionable
  state to blocked (R2.2 GREEN), and the canonical observation now releases the
  credit it consumed (Q03 GREEN).
- `OBSERVATION_CAPACITY_SOURCE_QUALIFIED_LIVE_PENDING` is NOT claimed: native
  live qualification (VSIX packaging, installation, dogfood) is delegated to the
  operator and was NOT executed by this ACT.
- The original incident's complete causal identity is still not claimed.

### Limitations and reopen conditions

- Live/native qualification is outstanding and blocks a LIVE verdict.
- The recovery stop publishes the blocked disposition through the runtime's
  existing abort/recovery projection; no NEW user-facing surface was added.
- The `blocked` disposition deliberately does not cancel legitimately running
  jobs to free capacity.
- Reopen if: (a) the operator's live qualification surfaces a capacity symptom
  this repair does not explain; (b) the incident's original runtime facts become
  available and contradict the proven mechanisms; or (c) a future change
  introduces a second representation of an observation obligation outside the
  identity scheme.

---

## 9. Operator handoff (W7)

**Do not** package or install a VSIX as part of this ACT — that is the
operator's step.

1. **Qualified source HEAD / TREE** — §6 / the commit recorded in the ledger
   evidence for this ACT.
2. **Bounded production changes** — §3.
3. **RED/GREEN and ablation results** — §4.
4. **Real runtime-loop termination witness** — §4.2 (`observation-capacity-correction01.runtime.test.ts`, R1.3) and §4.4 (ablation).
5. **Terminal-evidence conservation witness** — §4.2 (settlement + p1 files).
6. **Saturation and reclamation results** — §4.2 (Q06..Q08, INTERLEAVED).
7. **Regression and typecheck receipts** — §5.
8. **Remaining limitations** — §8.
9. **Native dogfood qualification steps** — pack and install the extension, run a
   background-command workload until the observation budget is saturated, then
   confirm: (a) the runtime publishes the blocked disposition instead of looping
   on the rejected command, (b) `command_status` still observes the outstanding
   terminal facts, (c) the observation budget recovers after the owner observes
   its facts, and (d) the exported incident bundle carries
   `observation-capacity.json` with the real capacity and recovery state.
