# STQ-01-C6 W4 — gates, narrow regression and custody

Subject: entry `b04f2a010acaf14362a4352f4c2fedd9bd005c78` (clean at entry).
C6 delta: one NEW test file (`task-work-ledger.c6.w1-connected-result-chain.test.ts`)
and this evidence directory — **PRODUCTION_DELTA = NONE** (no production source,
model, mutant, fixture, generated artifact or predecessor receipt touched).

## A. Repository hygiene — PASS

`~/.bun/bin/bun factory/scripts/check-repository-hygiene.ts` →
`repository-root hygiene gate PASS: 29605 tracked paths, 0 ephemeral root fixtures,
0 non-portable tracked paths (committed tree blobs=29604, tree entries=34115)`.

## B. Canonical extension typecheck — ACT-owned clean, MPS-04 residual

`PATH=~/.bun/bin:$PATH bun run --cwd apps/vscode check-types`

- **First run** reported ONE ACT-owned diagnostic:
  `src/sdk/__tests__/task-work-ledger.c6.w1-connected-result-chain.test.ts(225,22):
  error TS2352` (an `AgentMessagePart[]` → `readonly Record<string, unknown>[]`
  cast). It was repaired in the witness (cast through `unknown`) and the gate was
  re-run.
- **Second run**: only the two pre-existing baseline diagnostics remain:
  `src/sdk/skill-exposure-report.ts(337,50): error TS2554` and
  `src/sdk/skill-exposure-report.ts(443,61): error TS2339`. Both belong to
  **MPS-04** (`mps04c4`/`mps04c5`), are unchanged baseline on this subject, and
  are NOT edited by this ACT.
- **No ACT-owned diagnostic.** The gate still exits non-zero because of the
  MPS-04 owner residual; canonical typecheck is therefore **not** authorised as a
  pass on this subject. Hand off to the MPS-04 owner and requalify when it
  resolves. No global gate threshold was changed.
- Note: the `protos` pre-step (`biome format --write` on generated paths) runs
  inside `check-types`; it reported "Fixed 1 file" but `git status` shows no
  modified tracked file (the generated paths are already formatted in the
  committed tree).

## C. Biome obligation — pre-commit route, affirmative evidence

`bunx biome --version` → **Version: 2.4.5**.

The **repository's existing pre-commit Biome route** was exercised on the
ACT-owned changed file and is AFFIRMATIVE:

- config: the incumbent `lint-staged` entry for `*`:
  `biome check --write --staged --no-errors-on-unmatched --files-ignore-unknown=true --semicolons=as-needed`
- selection: the hook reported `* — 1 file` (the ACT-owned
  `src/sdk/__tests__/task-work-ledger.c6.w1-connected-result-chain.test.ts`) and
  `package.json — 1 file`; it EXECUTED the check on the selected file
  (`Checked 1 file`).
- the FIRST attempt reported four ACT-owned findings
  (`noUnusedVariables` ×2, `noUnusedImports`, `suppressions/unused`); all four
  were repaired in the witness and the check was re-run.
- the FINAL commit (`4ebf50bca`) shows
  `[COMPLETED] biome check --write --staged …` with **zero ACT-owned diagnostics**,
  and the committed bytes are the clean candidate bytes.

The standalone scoped invocation (`biome check <files>` with `--config-path`)
still fails on the nested-root configuration conflict
(`apps/vscode/biome.jsonc` vs repo-root `biome.json`) — that configuration change
is outside this ACT's authority and was NOT attempted, disabled or waived. This
is recorded, not hidden; the ACT-scoped lint obligation is discharged through the
incumbent pre-commit route on the evidence above.

## D. Regression suites executed on this subject

Config: `bunx vitest run --root apps/vscode --config vitest.config.stq01c3.ts <files>`

| batch | files | result |
| --- | --- | --- |
| C6 W1 + C5 W1 + C5 W2 + W3.2 + W3.3 comparators | 5 | **15 passed (15)**, 426 ms test time |
| parent STQ `stq01` + C4 `terminal-epilogue-conservation01.c4.w1` + W3.5 `completion-hold-dead-end05.host-lifecycle` | 3 | **24 passed \| 1 skipped (25)**, 8.94 s |
| E3.1 pinned `deferred-completion-barrier-elm-{coordinator-qualification,interop-discriminator,settlement-and-dupes,stale-decision,transport-correlation}` | 5 | **49 passed (49)** |

Observed comparator states (unchanged from C5 — the C6 extensions were NOT
added): W3.3 `{"oracleRows":512,"compared":128,...,"knownDivergence":[]}`;
W3.2 `compared:7` with its 5 documented residual rows and its harness-limitation
negative control. Parent STQ G06 passes as the EXISTING witness only.

## E. Binding / artifact

`shasum -a 256 apps/vscode/elm/deferred-completion-barrier/vendor/deferred-completion-barrier.js`
→ `7ad88bd8e62c452bd423762542caf7356b1aaf6d33409149581253cad101ff13`, which is
**byte-identical to the C5-reported vendor SHA-256**. The compiled E3.1 kernel
used by the witnesses is that repository artifact, loaded through the production
default loader. No hand editing of generated authority.

## F. Honest disposition

**D2 — STQ01_C6_BOUNDED_QUALIFICATION_OR_ENVIRONMENT_RESIDUAL.**

STQ-owned contracts established in this session: the connected actual-result
chain for C6-R1/R2/R4 (dispatch → real tool read → canonical consumption → roster
removal) and fresh Dafny verify/audit + C1/C3 fresh-oracle comparators.

Not closed: C6-R3 (genuine authorised normal completion), the W2.1 512-row and
W2.2 12×6 comparator extensions, the C5 E3.1/epilogue semantic mutants
(re-location), G06's genuine fresh-PASS recovery clause, scoped Biome, and the
MPS-04 typecheck residual. No D1 claim is made.
