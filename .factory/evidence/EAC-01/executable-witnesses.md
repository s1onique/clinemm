# EAC-01 — Executable witnesses

ACT: ACT-CLINEMM-EXECUTION-AUTHORITY-CONVERGENCE-01 (EAC-01), work item W4.
Inspected HEAD: `4a349f02b47758d9d37ced143ff666e461571442` (branch `main`).

## Environment and runner

- Worktree: clean at ENTRY_HEAD (`git status --short` printed nothing).
- `bun` is NOT on the default `PATH` in this host, `bunx` is not executable, and
  `node` is absent. The usable interpreter is `~/.bun/bin/bun`.
- Canonical focused invocation used for every witness below:

```bash
cd apps/vscode
~/.bun/bin/bun run test:vitest <relative-test-path>
# expands to: vitest run --config vitest.config.ts <relative-test-path>
```

- `apps/vscode/package.json` → `"test:vitest": "vitest run --config vitest.config.ts"`.
- Every witness is an EXISTING suite at the inspected HEAD. **No probe, no
  fixture and no production file was created or modified for this ACT.** The
  production semantic delta is therefore ZERO by construction.

## Result summary

| # | Required witness | Suite (relative to `apps/vscode/`) | Exit | Tests |
|---|---|---|---|---|
| 1 | Ordinary legitimate continuation | `src/sdk/__tests__/completion-continuation-control-authority01.ccca01.test.ts` | 0 | 35 passed |
| 2 | Operator-stop conservation | `src/sdk/__tests__/post-terminal-working-cancel-correction01.ptwcr01c01.test.ts` | 0 | 10 passed |
| 3 | Budget / stall exhaustion → continuation denial | `src/sdk/__tests__/completion-continuation-stall-enforcement01.ccse01.test.ts` | 0 | 5 passed |
| 4 | Background terminal observation consumption | `src/sdk/__tests__/host-owned-job-observation01.hojo01-q3-conservation.test.ts` | 0 | 6 passed |
| 5 | Ordinary work-plane admission (ownerless denial + ablation) | `src/sdk/__tests__/task-work-ledger.work-plane-admission01.test.ts` | 0 | 5 passed |
| 6 | Qualification admission authority (non-repairable direction) | `src/sdk/__tests__/task-work-ledger.executable-qualification-admission-authority01.csq01.w0.test.ts` | 0 | 5 passed |
| 7 | Terminal settlement, then no further continuation | `src/sdk/__tests__/bcb-blocked-terminal-liveness01.bctl01.test.ts` | 0 | 13 passed |
| 8 | Stale / late decision rejection across an identity boundary | `src/sdk/__tests__/bcb-blocked-terminal-liveness01-c1.delayed-verdict-ownership.test.ts` | 0 | 4 passed |
| 8b | Stale Elm decision rejection | `src/sdk/__tests__/deferred-completion-barrier-elm-stale-decision.dcbesd01.test.ts` | 0 | 5 passed |

**9 suites executed, 9 passed (exit 0), 88 tests passed, 0 failed.**

Two attempted suites returned `No test files found, exiting with code 0` because
they are listed in the `exclude` set of `vitest.config.ts` (they belong to the
`vitest.config.c2-4-c-bridge.ts` configuration):

- `src/sdk/__tests__/post-terminal-working-cancel-b2po01-s4-cancel-fence.test.ts`
- `src/sdk/__tests__/async-terminal-wake-reconciliation01.atwr01.test.ts`

Both are reported as **NOT_EXECUTED under the default suite**, and substitutes
(rows 2 and 8b) were executed instead. They were not run under the bridge
config in this ACT, so their outcomes remain **NOT_EXECUTED**.

## Per-witness detail

### Witness 1 — ordinary legitimate continuation (LC01, D02)

Command: `~/.bun/bin/bun run test:vitest src/sdk/__tests__/completion-continuation-control-authority01.ccca01.test.ts`
→ exit `0`; `Test Files 1 passed (1)`; `Tests 35 passed (35)`.

Observed seam: the real `completion-continuation-control` Elm authority and the
production enqueue seam; one observed case asserts that "production enqueue
delivers a prompt stamped with runtime-control provenance". This is the only
witness in the set that exercises the Elm continuation kernel through the
production enqueue path.

Classification: **REAL_PRODUCTION_SEAM** (real coordinator + real Elm kernel +
real enqueue callback; no live model request).

### Witness 2 — operator-stop conservation (LC04, D11)

Command: `~/.bun/bin/bun run test:vitest src/sdk/__tests__/post-terminal-working-cancel-correction01.ptwcr01c01.test.ts`
→ exit `0`; `Tests 10 passed (10)`.

Observed seam: the cancel path's post-terminal working-state conservation — a
cancelled run does not remain advertised as Working, and the cancel does not
overwrite a newer committed phase.

Classification: **REAL_PRODUCTION_SEAM**.

Note: the SPECIFIC "cancel while a background dependency is outstanding"
composition (`post-terminal-working-cancel-b2po01-s4-cancel-fence.test.ts`) is
excluded from the default suite and was **NOT_EXECUTED**, so LC04's
dependency-outstanding sub-case is only partially witnessed.

### Witness 3 — stall-budget exhaustion → continuation denial (LC05, D02/D09)

Command: `~/.bun/bin/bun run test:vitest src/sdk/__tests__/completion-continuation-stall-enforcement01.ccse01.test.ts`
→ exit `0`; `Tests 5 passed (5)`.

Observed seam: the continuation stall enforcement authority — when the stall
budget is exhausted the continuation is not re-armed.

Classification: **REAL_PRODUCTION_SEAM**.

Honest limitation: this witnesses the CONTINUATION stall budget. It is **not** a
witness of a spend/token budget denial, and no executed suite asserts a
monetary/token budget denial of execution. The "budget-denial conservation"
requirement is therefore **partially witnessed**; a token/spend budget denial
path is **NOT_EXECUTED**.

### Witness 4 — background terminal observation consumption (LC02, D05)

Command: `~/.bun/bin/bun run test:vitest src/sdk/__tests__/host-owned-job-observation01.hojo01-q3-conservation.test.ts`
→ exit `0`; `Tests 6 passed (6)`.

Observed seam: host-owned job observation conservation — the terminal facts of a
host-owned background job are consumed exactly once and are not lost or double
counted across the continuation boundary.

Classification: **REAL_PRODUCTION_SEAM**.


### Witness 5 — ordinary work-plane admission (LC01/LC08, D07/D09)

Command: `~/.bun/bin/bun run test:vitest src/sdk/__tests__/task-work-ledger.work-plane-admission01.test.ts`
→ exit `0`; `Tests 5 passed (5)`.

Observed assertions: "two ownerless ordinary proposals reach admission, both are
DENIED, and none is implemented"; an ABLATION where "the SAME fixture and
composition with the policy DISABLED preserves existing behavior"; "a mixed
response denies its ordinary work at admission"; and the recovery path
"recovered via propose_breakdown + select, finalized through real dispatch, root
host-verified, terminal completed committed".

Classification: **REAL_PRODUCTION_SEAM**.

Honest limitation: this suite does NOT assert the REPAIR-TOOL EXEMPTION
(`isQualificationRepairTool`) directly, so the repairable-recovery ADMISSION path
(D08) is source-verified only (**STRUCTURAL**) and its direct executable witness
is **NOT_EXECUTED** in this ACT.

### Witness 6 — qualification admission authority (LC07, D08/D09)

Command: `~/.bun/bin/bun run test:vitest src/sdk/__tests__/task-work-ledger.executable-qualification-admission-authority01.csq01.w0.test.ts`
→ exit `0`; `Tests 5 passed (5)`.

Observed assertions: the admission "has no defaulted profile parameter"; "an
explicitly experimental admission carries exactly that profile"; "a
non-experimental admission is NOT silently upgraded to the experiment"; "the
profile is the caller's decision, not a value the admission invents"; "the
generic qualification requirement is conserved".

Classification: **REAL_PRODUCTION_SEAM**.

Honest limitation: this suite pins the ADMISSION PROFILE decision, not the
repairable/non-repairable CLASSIFICATION of a failed qualification. LC07 is
therefore **partially witnessed**.

### Witness 7 — terminal settlement, then no further continuation (LC09/LC11, D12/D13)

Command: `~/.bun/bin/bun run test:vitest src/sdk/__tests__/bcb-blocked-terminal-liveness01.bctl01.test.ts`
→ exit `0`; `Tests 13 passed (13)`.

Observed seam: the real coordinator + Elm verdict + `TurnStateTracker`. The suite
is incident-shaped against `manual-incident-mxmjs2yo-2-3ljps6` and pins that the
exhausted-stagnation verdict settles the EXISTING `error` phase rather than
leaving a stale `streaming`/`resumable` with no autonomous continuation left.

Classification: **REAL_PRODUCTION_SEAM** (derived from a LIVE incident record but
executed synthetically here — not itself LIVE evidence).

### Witness 8 — late-verdict ownership fence (LC09/LC10, D14)

Command: `~/.bun/bin/bun run test:vitest src/sdk/__tests__/bcb-blocked-terminal-liveness01-c1.delayed-verdict-ownership.test.ts`
→ exit `0`; `Tests 4 passed (4)`.

Observed seam: the BCTL01-C1 late-verdict ownership fence — a delayed
stalled-verdict publication may not settle a phase the run has already moved on
from.

### Witness 8b — stale Elm decision rejection (D14)

Command: `~/.bun/bin/bun run test:vitest src/sdk/__tests__/deferred-completion-barrier-elm-stale-decision.dcbesd01.test.ts`
→ exit `0`; `Tests 5 passed (5)`.

Observed seam: the deferred-completion-barrier Elm boundary rejects a STALE
decision belonging to a superseded request identity.

Classification: **REAL_PRODUCTION_SEAM**.

## What these witnesses establish

- The continuation authority (Elm) and its enqueue executor both function at the
  real seam, and the stalled verdict is enforced (1, 3).
- The operator-stop path conserves a truthful post-terminal working state (2).
- Background terminal observations are consumed once and conserved (4).
- Ordinary work-plane admission denies ownerless ordinary work, with a
  policy-disabled ablation, and blocked work is recoverable through the ledger's
  own propose→select→dispatch path (5).
- The blocked terminal state is SETTLED rather than left in a stale active phase
  (7), and a late or stale verdict cannot override the current run (8, 8b).

## What these witnesses do NOT establish

- **No LIVE model behaviour.** Every result is a source-level production-seam
  witness; no live model request was made and no LIVE qualification is claimed.
- The repairable repair-tool admission path (D08) as an executable witness.
- The repairable / non-repairable CLASSIFICATION itself (D08/D09) beyond the
  admission-profile pin.
- Cancel-while-dependency-outstanding (LC04 sub-case) and the obsolete-wake
  reconciliation suite (LC10): both excluded from the default suite,
  **NOT_EXECUTED**.
- A token/spend budget denial path (as opposed to the stall budget).

## Preserved defect / incident evidence

No executed witness failed, so this ACT reproduced **no new defect**. The
pre-existing LIVE incident record `manual-incident-mxmjs2yo-2-3ljps6` (cited by
BCTL01) is preserved as the incident evidence for the stale-phase strand; it is
cited here, not re-derived.

