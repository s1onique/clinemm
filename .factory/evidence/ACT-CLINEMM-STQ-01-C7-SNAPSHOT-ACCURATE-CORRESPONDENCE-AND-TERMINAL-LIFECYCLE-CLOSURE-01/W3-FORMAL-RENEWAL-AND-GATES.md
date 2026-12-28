# STQ-01-C7 W3 — executable Dafny renewal, comparators and gates on the bound subject

ACT: `ACT-CLINEMM-STQ-01-C7-SNAPSHOT-ACCURATE-CORRESPONDENCE-AND-TERMINAL-LIFECYCLE-CLOSURE-01`
`PRODUCTION_DELTA = NONE`. Evidence class **REAL_PRODUCTION_SEAM**, NOT LIVE.

## 1. Bound subject

| role | commit | tree |
| --- | --- | --- |
| ENTRY_HEAD | `e7521db8322e2b03192a06ca7130ab0b1c2b6701` | `395633ade70e8cec239be4cb7d8bd43c535ebeea` |
| QUALIFYING_HEAD (W1 qualification commit) | `da138dc36665567f9162067dcd5dc7af843c2625` | `4d6e67053e993f682bc1bfd992d2694fb66943fc` |

Toolchain observed: `dafny --version` = **4.11.0**; `~/.bun/bin/bun` = Bun 1.4.4.
`node`/`bunx` absent in this environment (see §6).

## 2. `dafny verify` (fresh, canonical frozen models)

| command | exit | output |
| --- | --- | --- |
| `dafny verify --cores 1 tools/formal-verification/verification/stq01c5.e31-entitlement-conservation.dfy` | 0 | `Dafny program verifier finished with 22 verified, 0 errors` |
| `dafny verify --cores 1 tools/formal-verification/verification/stq01c5.c4-epilogue-conservation.dfy` | 0 | `Dafny program verifier finished with 20 verified, 0 errors` |

Identical counts to the C6 observation (22 + 20). The frozen models were NOT modified; no
`assume`, `{:axiom}` or disabled verification was added.

## 3. `dafny audit` (fresh, per file — one file at a time)

`dafny audit` was run per file: passing several files at once produced cross-file name
collisions (`Duplicate member name: Spec` / duplicate top-level harness members) and type
errors. That is an audit-invocation artifact, not a finding about any single file. Per file:

| file | finding count |
| --- | --- |
| `stq01c5.e31-entitlement-conservation.dfy` | `Dafny auditor completed with 0 findings` |
| `stq01c5.c4-epilogue-conservation.dfy` | `Dafny auditor completed with 0 findings` |
| `stq01c5.e31-entitlement-conservation.c7-realization-harness.dfy` | `Dafny auditor completed with 0 findings` |
| `stq01c5.e31-entitlement-conservation.c7-composed-harness.dfy` | `Dafny auditor completed with 0 findings` |

Zero unapproved audit findings; zero proof errors.

## 4. Fresh oracle generation and execution

All oracle rows were generated FRESH from hashed inputs through the incumbent compiler target
(`dafny translate js --include-runtime --output <artifact> <harness>.dfy`, then
`~/.bun/bin/bun <artifact>.js`). No previously compiled artifact and no hand-generated row was
used. Compiled artifacts and their `.dtr` files were removed before the commit.

| harness | translate | observed |
| --- | --- | --- |
| `stq01c5.e31-entitlement-conservation.oracle-harness.dfy` (frozen, original inventory) | — | C6 fresh rows retained unchanged (512 rows) |
| `stq01c5.e31-entitlement-conservation.c7-realization-harness.dfy` (NEW) | exit 0, `1 verified, 0 errors` | `STQ01C7_E31_REALIZED_TOTAL=512 ADMIT=6 DENY_STALE=344 DENY_ENTITLEMENT=128 DENY_EMPTY_HELD=4 DENY_GUARD=30` |
| `stq01c5.e31-entitlement-conservation.c7-composed-harness.dfy` (NEW) | exit 0, `1 verified, 0 errors` | `STQ01C7_E31_COMPOSED_TOTAL=512 ADMIT=6 DENY_STALE=344 DENY_ENTITLEMENT=128 DENY_EMPTY_HELD=4 DENY_GUARD=30` |

Rows stored under `./w1/stq01c5.e31.c7-realized-rows.fresh.txt` and
`./w1/stq01c5.e31.c7-composed-rows.fresh.txt` (both 512 rows, both committed).

The C1 54-row (27/25/1/1) and C3 21-production-projection comparisons, and the C4 epilogue
12-row oracle, are retained from C5/C6 unchanged; no denominator was shrunk.

## 5. Targeted comparators (fresh, on the qualifying committed subject)

Command:
`~/.bun/bin/bun run --cwd apps/vscode test:vitest src/sdk/__tests__/task-work-ledger.c7.w1.1-two-snapshot-discriminator.test.ts src/sdk/__tests__/task-work-ledger.c7.w1.3-snapshot-accurate-correspondence.test.ts src/sdk/__tests__/task-work-ledger.c5.w3.2-correspondence.test.ts`

Result: **Test Files 3 passed (3), Tests 4 passed (4)**.

* `c7.w1.1` — two-snapshot discriminator: stable control `delivered` / enqueues 1; R6
  `request_superseded` / enqueues 0; empty precheck `not_held`.
* `c7.w1.3` — 512-key correspondence: `projectionMismatch []`, `admissionMismatch []`,
  `effectMismatch []`, `unresolved []`, `flipAliasAllModelSame true`; negative control detected
  (`heldEqual` + `heldNonEmpty` diffs, safe `request_superseded`).
* `c5.w3.2` — epilogue comparator (predecessor, re-run): `oracleRows 12, compared 7,
  mismatches []`, negative control detected, and the 5 residual arms reported explicitly.

Also re-run green in this pass: `c5.w3.3` (predecessor E3.1 comparator, 256 rows,
`mismatches []`, `knownDivergence []`).

## 6. Gates

| gate | command | outcome |
| --- | --- | --- |
| repository hygiene | `~/.bun/bin/bun factory/scripts/check-repository-hygiene.ts` | **PASS** — `29616 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths (committed tree blobs=29615, tree entries=34128)` |
| extension typecheck | `~/.bun/bin/bun run --cwd apps/vscode check-types` | **exit 127 — ENVIRONMENTAL**. The script runs `bun run protos && bunx tsc --noEmit && ...`; the protobuf step completed (25 proto files, no tracked delta), then `/run/current-system/sw/bin/bash: line 1: bunx: command not found`. NO TypeScript diagnostic was produced at all in this environment, so the C6-observed MPS-04 `skill-exposure-report.ts` TS2554/TS2339 baseline could not be re-observed here. |

`check-types` also ran `biome format --write` over the generated/proto directories; `git status`
confirmed no tracked file changed as a result.

**Truthful classification of the typecheck gate.** The command outcome is an ENVIRONMENTAL
prerequisite failure (`bunx` absent), not a host verification receipt and not an STQ-owned
defect. It is D2-external: hand off to the owner for an integrated-subject recheck in an
environment where `bunx` (or the equivalent `tsc`) is available. No STQ-owned TypeScript
diagnostic was observed.

## 7. Semantic mutants

The C5 inline semantic rejection lemmas are part of the FROZEN model
`stq01c5.e31-entitlement-conservation.dfy` (8 E3.1 mutants M1-M8, each a `*Rejected` lemma) and
`stq01c5.c4-epilogue-conservation.dfy` (the inline epilogue rejection lemmas). They are present
and verified by the §2 `dafny verify` runs (22 and 20 verified, 0 errors) — none was removed,
relaxed or added. The C1 M1-M6 and C3 N1-N6 mutant files are incumbent and were NOT re-executed
by this ACT (they belong to the C1/C3 receipts and this ACT added no mutant family for them).
No new mutant family was introduced for an unrelated axis.

## 8. Evidence classification

**REAL_PRODUCTION_SEAM**: the connected witnesses combine the real
`SdkSessionEventCoordinator`, the real compiled E3.1 Elm kernel, the real `CommandJobManager`
job and the real `BackgroundNotifyCoordinator`. **NOT LIVE**: no live runtime, no VSIX, no
installation, no GUI/dogfood. VSIX build/package/install and live dogfood are NOT_EXECUTED and
operator-owned.

## 9. W3 disposition

Formal renewal and the applicable gates are CLOSED on the qualifying subject, EXCEPT the
extension-typecheck gate which fails on an environmental prerequisite (`bunx` absent) and is
handed to the owner. W3 records: 22 + 20 verified / 0 errors, 0 audit findings per file, fresh
oracle generation and execution for both new harnesses, three fresh comparator runs, hygiene
PASS, and the exact typecheck blocker.
