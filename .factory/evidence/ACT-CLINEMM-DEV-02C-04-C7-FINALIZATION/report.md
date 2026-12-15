# ACT-CLINEMM-DEV-02C-04-C7-FINALIZATION — terminal record

MODE=TERMINAL_EXECUTION_ONLY. ARCHITECTURAL_DEVELOPMENT=FROZEN.
PLANNED_SOURCE_DEVELOPMENT=FROZEN (the only source change is a demonstrated
test-fixture correction; no production file was touched).

**TERMINAL DISPOSITION: D1 — DEV02_ORDINARY_PRODUCT_VERIFICATION_SOURCE_QUALIFIED.**
Predecessor D2 (`D2_DEV02_PRODUCT_SOURCE_CLOSURE_PARTIAL`) is preserved as the
historical disposition of the C6 evidence, unchanged.

## W0 — Reconciliation (reported, never rewritten)

| | authorized | actually observed |
| --- | --- | --- |
| HEAD | `cc5a9bedc4a7265c2fbe65834cdb357980bab609` | `ae7c949ce5f5bccf1d78871348784c76a503693a` |
| TREE | `bcc800836b873b48ed67609bb680160b49378397` | `55c5cafb59ff300a140fb2452b9a9b96543465f1` |

The expected entry commit still exists, is **not** an ancestor, and its tree
still equals the authorized `ENTRY_TREE`. The reflog shows an operator-initiated
`git pull --rebase` that replayed the C7 W2 commit onto upstream `5fd52351f`
under the identical commit subject. This continuation performed **no** reset,
rebase or history rewrite; it reconciled and reported the delta instead.

The tracked worktree was clean at entry. Both protected stashes were conserved
and remain present: `daf01-wip`, `durable-job-observation-01-correction-02`.

The rebase delta is additive upstream BJCC-01/BJCC-02 work (18 files, +1666/-8).
Only two of those files are production source: `task-work-ledger/session-host.ts`
and `background-notify-coordinator.ts`.

No C7 evidence directory or C7 ACT document existed in the tree; the committed C7
artifact is the three test files in `ae7c949ce`. `HEAD`/`TREE` above, the C6
evidence tree under `.factory/evidence/ACT-CLINEMM-DEV-02C-04-C6/`, and the two
committed test deltas are the existing C7/predecessor evidence that was preserved.

## W1 — The designated C04 target: NOT_REPRODUCED

`task-work-ledger.dev02b02.trusted-predicate-catalog.test.ts` executed **alone**
in a genuinely separate runner process on the actual subject:

```
19 passed (19)   exit 0
```

Disposition retained: **NOT_REPRODUCED**. Measurement stopped at attempt 1 of the
3 authorized. No correction was made, no verification predicate was weakened and
no operator-wide Git configuration or protection was touched.

## W1/W2 — The DEV02C01 failure DID reproduce, and is causally closed

While obtaining the missing core observation, `core-03`
(`task-work-ledger.dev02c01.ordinary-product-verification.test.ts`) reproduced the
C6 residual exactly: `3/4`, `expected 'unverified' to be 'verified'`, receipt
minted `executable-evidence:cmd_mxozq1r68apvptun`, `cause=fail`.

Because it reproduced, W1's clause authorizing investigation of the historical
DEV02C01 failure is engaged. **Causal classification: FIXTURE_TOOLCHAIN_SUBSTITUTION.**

Three independent observations, not a hypothesis:

1. a probe executed inside the same vitest worker printed
   `execPath=/opt/homebrew/Cellar/node/26.0.0/bin/node`, `bun=ABSENT`, `node=26.0.0`;
2. the fixture built its `bunx` shim as `exec "${process.execPath}" x "$@"`, so the
   canonical dispatch `bunx tsc` became `node x tsc`, which dies with
   `Cannot find module '.../apps/vscode/x'` — demonstrated directly;
3. the canonical gate `cd apps/vscode && bun run check-types` exits **0** on the
   same subject, so the subject was type-clean all along.

Production was therefore **correct**: it executed the check, observed a real
non-zero exit and honestly reported `unverified`/`fail` with a genuine bound
receipt. It was the fixture that supplied a broken `bunx`.

Correction (authorized: W1 permits only a *demonstrated* fixture-level correction)
— the identical rule the sibling DEV-02C-03 and DEV-02C-04-C5 harnesses already
carry: leave `PATH` untouched when the host's own `bunx` is executable, otherwise
shim to the host-resolved Bun runtime from `resolveBunExecutable()`.
**No assertion changed** (`DEV02C01_ASSERTIONS_CHANGED: 0`).

After committing that fixture correction, the same suite on the clean committed
subject: `4/4 passed`, `verdict=verified`, `cause=executed_check`, exit 0.

An intermediate run on a **dirty** tree produced
`executable_evidence_unavailable:tracked_source_dirty` — the qualification
correctly refusing an uncommitted subject. That is why every observation below was
taken on a clean committed subject.

## W2/W3 — Terminal observations

Qualified code/test subject: commit `da5adc698cd37dded7b86aa14215f72dd2416393`,
tree `f7467610307862cfd573f4d234d15e61d59a5586`.

| id | file | tests | result | basis |
| --- | --- | --- | --- | --- |
| core-01 | dev02b02.trusted-predicate-catalog | 19/19 | PASS | executed (entry subject `ae7c949ce`) |
| core-02 | dev02c01.execution-substrate-controls | 5/5 | PASS | reconciled (C6) |
| core-03 | dev02c01.ordinary-product-verification | 4/4 | PASS | executed (after correction) |
| core-04 | dev02c02.subject-applicability | 3/3 | PASS | reconciled (C6) |
| core-05 | dev02c02.trusted-predicate-policy | 4/4 | PASS | reconciled (C6) |
| core-06 | dev02c03.task-level-policy-composition | 4/4 | PASS | executed |
| core-07 | dev02c03.individual-applicability | 3/3 | PASS | executed |
| core-08 | dev02c03.ordinary-completion | 1/1 | PASS | executed |
| core-09 | dev02c04.trusted-policy-authority | 3/3 | PASS | reconciled (C6) |
| core-10 | dev02c04c5.single-session-failure-recovery | 1/1 | PASS | executed |
| tool-01 | dev02c04c6.provenance-and-oracle-driver-protection | 4/4 | PASS | executed (F129/F136/F151) |
| auth-01 | dev03c1.w2-completion-pair | 3/3 | PASS | executed (A03/A07) |

Core population: **10 files, 47 tests, 0 failures** (6 files / 32 tests currently
executed here; 4 files / 15 tests reconciled on unchanged identity).

Reuse basis for the reconciled four: their test identity is unchanged since the C6
subject and none of them reference the only two production files changed since
then. The affected six all reference `session-host` (or were themselves modified by
C7), so they were re-observed rather than reused.

Canonical gates, currently executed: `cd apps/vscode && bun run check-types` exit 0;
`bun test ./factory/scripts/repository-hygiene.test.ts` 9 pass / 0 fail / exit 0.

## W3 — Inherited evidence, honestly classified

* **DEV02C01 4/4** — the inherited three clean executions remain the historical
  record; on this subject the suite was re-established with one clean 4/4 run, and
  the C6 3/4 residual is now *causally explained*, not merely observed.
* **A03 / A07** — currently executed via auth-01. The A07 synthetic
  task-qualification input stays classified as synthetic model-behaviour input; it
  is never reported as live product qualification.
* **P04/P07** — reconciled plus executed: core-10 passes 1/1 here.
* **Canonical oracle 5/5** and **generated-kernel qualification** — reconciled on
  byte-identical artifact identity: `canonical-oracle-controls.ts`, `factory/scripts`
  and `apps/vscode/package.json` are unchanged since the C6 subject. The kernel
  result is **checksum/provenance verification** of six generated kernel artifacts;
  it is **not** build-provenance production and **not** runtime admission, and it is
  not claimed as either.

PSC gates derived from cumulative evidence: **6 PASS / 0 FAIL / 0 PARTIAL**.
`PSC-G06` is the one that changed: the C6 `FAIL` is closed.

## W4 — Delivery

* Evidence committed; fixture correction committed separately as `da5adc69`.
* Fixture cleanup: the throwaway probe was deleted; no scratch root or shim remains.
* Patch hygiene: one file changed, biome-checked; the canonical gate's protos+biome
  step left the tracked worktree clean.
* Protected stashes conserved; no operator-wide Git configuration modified.
* `UNRESOLVED_MANDATORY_FAILURES: []`, `UNOBSERVED_MANDATORY_RESULTS: []`.

No VSIX was packaged, no extension installed and no GUI launched.
