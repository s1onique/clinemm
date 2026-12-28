# STQ-01-C5 W4 — narrow incumbent regression and exact-subject gates

ACT: ACT-CLINEMM-STQ-01-C5-MARKER-INDEPENDENT-OWNED-RESULT-ENTITLEMENT-AND-QUALIFICATION-CLOSURE-01
Qualified subject: HEAD `564c67736` (the W3.3 marker-bound owner-drift repair; working tree clean).
All suites below were run on that committed subject with the incumbent STQ qualification config
(`vitest.config.stq01c3.ts`, the corrected `@cline/core` stub) via
`bunx vitest run --root apps/vscode --config vitest.config.stq01c3.ts <files>`.

## A. Executed and PASSED

| suite | files | result |
| --- | --- | --- |
| C5 W1 (connected owned-result RED/GREEN, R1–R4, necessity discriminator) | 1 | **6 passed** |
| C5 W2 (E3.1 entitlement GREEN, R5–R7 conservation) | 1 | **4 passed** |
| W3.2 epilogue correspondence comparator | 1 | **1 passed** (7 arms, 0 mismatches, negative control) |
| W3.3 entitlement correspondence comparator | 1 | **1 passed** (128 of 512 rows, 0 mismatches, 0 divergence, negative control) |
| C4 `terminal-epilogue-conservation01.c4.w1` (C3 C-TOOL/C-TEXT stale abort, fresh positive control, P04/P05/P08, E1–E5) | 1 | **13 passed \| 1 skipped** |
| W3.5 `completion-hold-dead-end05.host-lifecycle` | 1 | **5 passed** |
| parent STQ `stale-terminal-qualification-dead-end01.stq01` (R01/G01, HEAD-only, G05, G06, G07, G08) | 1 | **6 passed** |
| `local-qualification-recovery-containment01.lqra01c1` | 1 | **10 passed** |
| `executable-qualification-producer-authenticity01.eqisc01.w0` | 1 | **4 passed** |
| `executable-qualification-scope-containment01.eqisc01.w1w2` | 1 | **12 passed** |
| `runtime-completion-authority` (R2-TWL) | 1 | **6 passed \| 1 failed** (see §B) |
| E3.1 pinned `deferred-completion-barrier-elm-{coordinator-qualification,interop-discriminator,settlement-and-dupes,stale-decision,transport-correlation}` | 5 | **49 passed** |
| `eqi03c1` + `eqi02c1` qualification-authority / truthful-termination suites | 7 | **28 passed** |

Totals: 6 + 4 + 1 + 1 + 13 + 5 + 6 + 10 + 4 + 12 + 49 + 28 = **139 passed**, 1 skipped, 1 failed (§B).

## B. The single failure — C3 unrelated "ambiguous" hold-text diagnostic (P2, unchanged baseline)

`task-work-ledger.runtime-completion-authority.test.ts > an AMBIGUOUS durable state cannot authorize
successful completion` fails at line 384: the assertion requires the produced hold text to contain
`"ambiguous"`, but the current hold text reads
`"[TASK WORK LEDGER] Completion is HELD (hold_parent_completion). The durable ledger still owes work: …"`.

Baseline proof (unchanged by this ACT): `git log --oneline -3 -- <that test file>` returns only
`dc85f9470 ACT-CLINEMM-R2-TWL-RUNTIME-COMPLETION-AUTHORITY-01` (an unrelated older commit), and the
repair commit `564c67736` touched exactly two files —
`apps/vscode/src/sdk/sdk-session-event-coordinator.ts` and the W3.3 comparator test — neither of which
is the hold-text producer or that test. The hold text is produced by an unrelated surface; the ACT
forbids changing unrelated hold text ("do not change unrelated hold text"). Classification: **P2
documentary diagnostic, non-blocking, unchanged baseline, no relevant semantic divergence.**

## C. Scoped Biome — D2 (gate cannot run; config out of scope)

`bunx biome check <ACT files>` (from the repo root, with `--config-path biome.json`, with
`--config-path apps/vscode/biome.jsonc`, and with the canonical lint-staged flags
`--no-errors-on-unmatched --files-ignore-unknown=true`) all exit 1 with:

> "Found a nested root configuration, but there's already a root configuration."
> (`apps/vscode/biome.jsonc` vs the repo-root `biome.json`)

Fixing that requires a nested-root repository configuration change, which the ACT explicitly forbids
("No broad nested-root config change or zero-selection PASS"). The pre-commit hook's Biome task DID run
on the ACT-owned staged files for every commit of this ACT (`biome check --write --staged
--no-errors-on-unmatched --files-ignore-unknown=true --semicolons=as-needed` → COMPLETED per file), but
that is the hook route, not the scoped gate. **Scoped Biome = D2** with this exact reason; no new
ACT-owned diagnostics were observed on the hook route.

## D. Repository hygiene — PASS

`bun factory/scripts/check-repository-hygiene.ts` →
`repository-root hygiene gate PASS: 29604 tracked paths, 0 ephemeral root fixtures, 0 non-portable
tracked paths (committed tree blobs=29603, tree entries=34113)`.

## E. Canonical extension typecheck — BLOCKED (out of scope)

`extension-typecheck` remains blocked on two pre-existing errors in
`apps/vscode/src/sdk/skill-exposure-report.ts` (337 TS2554, 443 TS2339) introduced by unrelated
mps04c4/mps04c5 commits; repairing unrelated software is outside this ACT's authorized scope.

## F. Residual not executed

Parent STQ **G10** (bounded repeat) was not located/executed as a separate witness in this session;
G06/G07/G08 executed and passed (§A). Exact reopen condition: run the G10 bounded-repeat witness on the
same subject with the same config.
