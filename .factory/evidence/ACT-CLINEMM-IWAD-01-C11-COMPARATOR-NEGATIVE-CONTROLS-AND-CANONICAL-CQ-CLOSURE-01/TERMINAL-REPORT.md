# Terminal report — ACT-CLINEMM-IWAD-01-C11

**Disposition: D2 — IWAD01_C11_BOUNDED_RESIDUAL_QUALIFICATION_GAP**

Qualification-only. PRODUCTION_DELTA = NONE. FORMAL_MODEL_DELTA = NONE (C6/C7 `.dfy` model and
proof bytes unchanged). Class: SOURCE only. ARTIFACT/INSTALL/LIVE NOT_EXECUTED — operator-owned.

## Custody (verified at entry)

- root `/Volumes/UserData/.../clinemm-fourth`, origin `git@github.com:s1onique/clinemm.git`, branch `main`.
- ENTRY HEAD `1e46c269ce0d435c1f2bbd4823cbfab531ef74af`, TREE `6023c63f76abf0217b972b51cdeed5e0bc593027`.
- `git status --porcelain` EMPTY at entry; protected stash `SEP01-baseline-vscode` preserved;
  4 pre-existing prunable stale worktrees untouched.
- Toolchain: bun 1.4.4 (`~/.bun/bin/bun`), Dafny 4.11.0, Node 26.0.0 (`/opt/homebrew/bin/node`, off PATH).
- Predecessor C10 evidence preserved byte-identically (never rewritten).

## W0/W1 — comparator integrity RED → GREEN (C10-1) — EXECUTED

**RED reproduced on the UNCHANGED C10 comparator** (SYNTHETIC six-row-shaped probe corpus +
actual C10 oracle bytes; probe fixtures only, NOT runtime evidence):

| probe | result |
| --- | --- |
| baseline probe | GREEN exit 0 (6 rows, 0 failures) |
| duplicate oracle row (`R-F4A-P1` twice, first with wrong values) | **GREEN exit 0 — FALSE GREEN** (last-wins overwrite) |
| corpus with incorrect EMPTY `declaredRoster` | **GREEN exit 0 — FALSE GREEN** (`declaredRoster` never validated) |

**One bounded qualification-only correction** to
`tools/formal-verification/verification/iwad01c10.runtime-comparison.ts`:
strict ordered oracle parse into a list with distinct-id rejection (no last-wins), strict value
typing (bool flags, `select`/`credited` shapes), unknown/missing/duplicate field rejection, single
BEGIN/END envelope with no leading/trailing data, mandatory `declaredRoster` as a distinct string
array exactly equal to the frozen roster, strict corpus id distinctness + exact ordered roster,
optional `--corpus-sha256` / `--oracle-sha256` provenance binding.

**GREEN restored + 10 negatives RED** (`probe/comparator-negatives.ts`, report
`probe/comparator-negatives-report.json`, 11 cases, `allAsExpected=true`):

intact-baseline GREEN exit 0; then RED exit 1 for each of: missing-corpus-row, extra-corpus-row,
reorder-corpus-rows, paired-deletion-corpus-and-oracle, duplicate-corpus-rowid,
duplicate-oracle-row (`oracle has duplicate id R-F4A-P1`), oracle-reorder, trailing-oracle-data,
foreign-provenance-corpus, wrong-semantic-value-valid-provenance (semantic rejection, not hash-only).

## C10-4 — raw measured corpus custody — EXECUTED

- Incumbent C8 real-seam F4 witness re-run on FRESH exclusive output → **vitest 6/6 exit 0**.
- Accepted raw measured corpus: `c11-runtime-corpus.json`
  sha256 `4894e9cd87b89a3b376485ad4d57d7dd6c9b0c9c592bf135b69371ad8030debe`.
- Full compiled pipeline (`probe/run-runtime-oracle-pipeline.sh`): generator rows=6 exit 0;
  `dafny build --target:js` → **1 verified, 0 errors**; node 26.0.0 execution exit 0 →
  `c11-runtime-oracle.txt` sha256 `6c66ce51e3559673eaffd899615851b5a89861b3b83f78a92fe360866f79b292`
  (byte-identical to the C10 oracle → compiled C7 `EnsureInitialC7` output is stable);
  corrected comparator with provenance binding → **GREEN exit 0, 6 rows, 0 failures**
  (`c11-runtime-comparison-receipt.json`).

## C10-2 / C10-3 — attempt semantics + receiving provenance — EXECUTED

- Witness now counts the ACTUAL host-owned selection ATTEMPT at invocation
  (`hostAllocationAttempts`) **separately from a successful commit**; observed values on the fresh
  run: 1 / 1 / 1 for R-F4A-P1, R-F4A-P2, R-F4C-bind and 0 for R-F4D-owned, R-N1, R-N2.
- Comparator derives `attempted` from `hostAllocationAttempts` (mandatory typed field; absence is a
  failure), never from `hostAllocationCommitsAtFirstDispatch > 0`.
- Generator no longer substitutes the expected binding: a row with an actual attempt / returned
  outcome / independent readback MUST carry its own well-formed `receivingBinding`
  (sessionId, taskId, activation>=1, runId, round>=1) or the generator throws; a committed row must
  carry numeric returned + readback revisions (no null-to-zero invention). Rows with NO attempt and
  NO receiving evidence use an explicitly-labelled inert non-committing sentinel
  `BindId("", "", 0, "", 0)` that the unchanged model ignores in that branch — no fabricated receipt.
- Pipeline + negatives re-run GREEN after the correction (same hashes above).

## W4 — mandatory gates on the current subject

- `bun factory/scripts/check-repository-hygiene.ts` → **PASS exit 0** (28845 tracked paths,
  0 ephemeral root fixtures, 0 non-portable tracked paths).
- `bun run check-types` → **FAIL exit 2**, UNRELATED pre-existing drift:
  `src/sdk/slash-command-expansion.ts(203,16) TS2339 Property 'invocationMode' does not exist on
  type 'AvailableRuntimeCommand'` — although
  `sdk/packages/core/src/extensions/config/runtime-commands.ts:15-27` DOES declare
  `invocationMode?: SkillInvocationMode`. No C11-modified file is imported there; the proto
  regeneration + biome format step ran as part of check-types and left no incident-baseline dirt.
  No unrelated production repair was attempted (ACT prohibition).

## Remaining C9 obligations NOT executed (why D2, not D1)

1. **W2 remaining runtime negatives** — F4B real kernel/coordinator refusal with latch-before/after
   and repeated-delivery/no-retry; F4C reachable stale/foreign/cancel binding plus
   invalid-commit-receipt qualification rows; the compact **Q01–Q12** coverage map.
2. **W3 canonical registration** — no bounded IWAD scope registered in
   `tools/formal-verification/status` (registrations.ts / composed-proof-family.ts /
   accepted-receipts index); no registered campaign run; no accepted exact-scope receipt; no
   `freshness-status --strict --require <id>` CURRENT.
3. **Formal campaign re-execution** — separate full C6 F1–F5 Dafny verify (C7 22/0 alone is not
   full separate C6 verification), C6 M1–M7 plus C7 M7a/b/c semantic mutants, C7 MC1/MC2
   admission ablations.
4. **W4 remainder** — full extension `lint`, full `test:vitest`; `check-types` blocked by the
   unrelated drift above (documented, not repaired).

## Allowed changed paths (qualification-only)

- `apps/vscode/src/sdk/__tests__/task-work-ledger.initial-work-allocation-determinism01.c8-runtime-correspondence.test.ts`
- `tools/formal-verification/verification/iwad01c10.runtime-comparison.ts`
- `tools/formal-verification/verification/iwad01c10.runtime-oracle-harness-generator.ts`
- `tools/formal-verification/verification/iwad01c10.runtime-correspondence.harness.dfy` (generated)
- `tools/formal-verification/verification/iwad01c10.runtime-correspondence.harness.js` + `.dtr` (build output)
- `.factory/evidence/ACT-CLINEMM-IWAD-01-C11-.../` (evidence)

No production or formal-model byte was changed by this ACT; no production defect was
demonstrated; no HALT. Operator owns ARTIFACT/INSTALL/LIVE.
