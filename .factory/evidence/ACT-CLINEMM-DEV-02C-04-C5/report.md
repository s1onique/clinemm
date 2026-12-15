# ACT-CLINEMM-DEV-02C-04-C5 — Single-Session Failure, Recovery and Final Source Closure

## Disposition

**D2_DEV02_PRODUCT_SOURCE_CLOSURE_PARTIAL**

The principal deliverable (one controlled ordinary product session demonstrating a genuine
verification failure, a real completion hold, and a same-session legitimate repair producing a
fresh applicable settlement) was **established by execution**. Several mandatory reconciliation
items (W3 paired authority populations, F129, the completed focused regression population, and
the six-gate aggregate) were **not** completed. No requirement is claimed that was not observed.

## What was established (measured)

### W1 — the red DEV-02C-01 fixture

Executed `apps/vscode/src/sdk/__tests__/task-work-ledger.dev02c01.ordinary-product-verification.test.ts`
in a per-file fresh process at ENTRY_HEAD `6cf47b1b`.

**Result: 4/4 PASS, exit 0.** The reported failing test *"verifies BOTH obligations in ONE session
with two independent bound receipts"* **passed** (51953ms), producing two distinct bound receipts
(`cmd_mxouhia5w5gtuxas`, `cmd_mxouhitypiz36tu2`) and `verifiedCount=2`.

`DEV02C01_ENTRY_FAILURE=NOT_REPRODUCED`. No source defect was demonstrated, so no correction was
made. A green active-checkout typecheck was **not** used to infer this — the fixture itself was run.

### W2 — the single-session failure-and-recovery witness

New permanent witness: `task-work-ledger.dev02c04c5.single-session-failure-recovery.test.ts`
**PASS, 1 test, exit 0.**

ONE product session, ONE explicitly owned disposable subject (`git clone`, HEAD/TREE verified equal
to entry, 24 workspace `node_modules` plus `sdk/packages/*/dist` linked read-only, removed in
`afterEach`). The operator checkout HEAD was asserted unchanged at the end.

| Observation | Measured value |
| --- | --- |
| Erroneous subject | `7f5206e8bb44f18c22d19e0b0dadc9009dc5ec09` |
| P04 verdict / cause | `unverified` / `fail` |
| P04 receipt | `executable-evidence:cmd_mxov1q98uy80v5fa` |
| P04 verified settlement | **false** (`mandatoryOutstanding` still included `extension-typecheck`) |
| Intended diagnostic | `src/main.tsx(13,14): error TS2322: Type 'number' is not assignable to type 'string'.` |
| Diagnostic termination / line count | `exited(2)` / **1** (no unrelated diagnostic) |
| Trusted policy | **unchanged** (byte digest of all six policy files) |
| Premature completion | `not_persisted` — a real hold, not an inferred label |
| Repaired subject | `edee52ca46276a545c62f02e10bc93544a01281f` |
| P07 verdict | `verified`, fresh receipt `executable-evidence:cmd_mxov3hlagu82sga3` |
| P07 applicability | applicable (`verifiedCount=2`, outstanding `["root"]` only) |

### W4 — bounded tool requirements

- **F136 CORRECTED and verified.** The oracle driver now refuses the operator's active checkout as
  a mutable subject by comparing canonical git top levels:
  `CANONICAL_ORACLE_DRIVER=REFUSED_OPERATOR_CHECKOUT_AS_SUBJECT` (exit 2). Dirty-subject refusal is
  preserved. A **latent defect was found and fixed**: the module-level `git()` helper does not trim,
  so the comparison initially never matched.
- **F137 conserved.** Termination is classified (`exited` / `signalled` / `spawn_error` / `timeout`);
  only a normal exit can carry a predicate verdict.
- **F129 NOT EXECUTED.**

## Causal findings worth keeping

1. **A bare clone is not a valid qualification subject.** `sdk/packages/*/dist` are gitignored, so
   `tsc` fails with an unrelated `TS2307` in `src/sdk/w-carrier-runtime-trace-bridge.ts` before the
   webview project is evaluated. Linking the incumbent build outputs is required, and an unrelated
   diagnostic must never be scored as a negative control.
2. **The real failure vocabulary differs from the assumed one.** A failed executed predicate is
   `verdict: "unverified"`, `cause: "fail"`, with a **non-empty** `receiptId` naming the real job.
   "No verified settlement" is established by verdict plus item state, not by an absent receipt.
3. **A failed "repair" can be a correct observation.** `git checkout --` restores the *committed*
   erroneous bytes, so the error persists; only restoring the pre-injection content clears it.
4. **Re-requesting a settled obligation is refused** (`item_not_eligible:<id>`) and emits no
   verification block, so current applicability must be read from the kernel projection.
5. **Regression measurements require a clean tree.** Fixtures whose predicates run against the
   operator checkout measure that checkout, so running them before committing this ACT's own files
   produces tree-state artefacts, not regression signal.

## Retained limitations (explicit)

- `TASK_LEVEL_QUALIFICATION=SATISFIED` and `COMPLETION_EFFECT=authorize_parent_completion` were
  **not** re-derived in the new witness: its task-level *local* qualification contract is not
  recorded for the disposable workspace root, so the kernel correctly declined to authorize. The
  witness asserts the measured hold rather than fabricating authority. That composition is owned by
  the reused incumbent `dev02c03.ordinary-completion` witness.
- The five-control canonical oracle driver was not run to 5/5 in this ACT; only the webview
  application control was driven to a measured observation.
- The mandatory focused regression population was not completed on a clean committed tree.
- Sandbox-enabled containment qualification is **NOT** claimed (`CLINEMM_EXPERIMENTAL_SANDBOX=off`,
  the documented break-glass opt-out; this host denies a nested `sandbox_apply`).

## Process guarantees

`VSIX_PACKAGED=false`, `EXTENSION_INSTALLED=false`, `GUI_LAUNCHED=false`. No history rewrite, no
reset, no rebase. Both protected stashes conserved. No new verification architecture, predicate,
ledger, receipt store, sandbox backend or kernel protocol introduced. The only production correction
made was the demonstrated F136 defect in the oracle driver script.
