# ACT-CLINEMM-IWAD-01-C14 — F4B/F4C runtime negative witnesses + compiled C7 correspondence

Short ID: IWAD-01-C14 | Date: 2026-12-27
Verdict: **D1 IWAD01_C14_F4B_F4C_EXECUTABLE_CORRESPONDENCE_CLOSED** (this bounded slice only;
NOT overall IWAD SOURCE D1).

## 1. Custody (actual, observed)

| Fact | Value |
| --- | --- |
| Repository | s1onique/clinemm, origin `git@github.com:s1onique/clinemm.git` |
| Branch | `main` |
| ENTRY HEAD / TREE | `4ea4e9b05654ced702b041d908b7a3ef9e978dbe` / `3687090b3cc8b0c946f963f412ec65f28f2ee3de` |
| Frozen C7 model | `git log -1 -- iwad01c7.commit-identity-binding.dfy` = `d05b59d21d1b0f37ed375b19029dd452cdf29442` tree `edc82438…`; NOT modified |
| No fetch / switch / reset / rebase / clean / pop / push | yes |
| Toolchain | bun `~/.bun/bin/bun` 1.4.4, node `/opt/homebrew/bin/node`, dafny `4.11.0` |

PRODUCTION_DELTA = NONE. FORMAL_MODEL_DELTA = NONE.
Only qualification adapters changed: the incumbent C8 runtime correspondence test, the
incumbent C11 oracle-harness generator, the incumbent C11 strict comparator, and the
generated harness artifacts (`.dfy` / compiled `.js`) they produce.

## 2. Allowed qualification paths touched (SHA-256)

| Path | SHA-256 |
| --- | --- |
| apps/vscode/src/sdk/__tests__/task-work-ledger.initial-work-allocation-determinism01.c8-runtime-correspondence.test.ts | `d54fc1a619b33fb970e066f4471952cd0b48b58453c1cf9256c8cf3bb4589a9c` |
| tools/formal-verification/verification/iwad01c10.runtime-oracle-harness-generator.ts | `e0e96632bede6221f67c43c0b589f3e52459877e525134a0ca665c703b33b541` |
| tools/formal-verification/verification/iwad01c10.runtime-comparison.ts | `e14b32de8d4061a677ce386ad5ac8ae9e849578144a91f7cb16da82a5350f903` |
| tools/formal-verification/verification/iwad01c10.runtime-correspondence.harness.dfy (generated) | `738912494cc39cced84b9ca57b39cab0ead0700556f0e0dc9f64f891f154d40e` |
| tools/formal-verification/verification/iwad01c10.runtime-correspondence.harness.js (compiled) | `cbd20cc9c90ac0392fce453b31ce5e1d0cc668c320c99bad42d294e08fcd4458` |

Unchanged dependencies actually used (SHA-256):

| Dependency | SHA-256 |
| --- | --- |
| tools/formal-verification/verification/iwad01c7.commit-identity-binding.dfy (frozen C7 `EnsureInitialC7`) | `8d5ef53221dc08f119c6ad128e28c2bcda5373c526d70c506a858d911b64a48c` |
| tools/formal-verification/verification/iwad01c6.initial-allocation-correspondence.dfy (C6 closure) | `77c7f6d33ef1bb348d16302c7f6403ea31557e938e83018a58a263f83a7a6a4d` |
| apps/vscode/src/sdk/task-work-ledger/session-host.ts (real feed/latch seam) | `bef2fdbc9e23a7b029c861a36c00d4aac5644945879ced702b38694a7569e658` |
| apps/vscode/src/sdk/task-work-ledger/coordinator.ts | `6a29a48268cf989349ed5e965b0a2db5d50ddc845d7261c49e89db5d871a2476` |

## 3. Executed witness chain (actual exits)

1. Focused incumbent witness (real attach, compiled Elm/coordinator, real dispatch/admission,
   transparent `selectItem` observation, raw exclusive corpus export):
   `IWAD_C8_RUNTIME_OUT=<EV>/c14-runtime-corpus.json bun run test:vitest
   src/sdk/__tests__/task-work-ledger.initial-work-allocation-determinism01.c8-runtime-correspondence.test.ts`
   → **exit 0**, 14 tests passed (14). Log `c14-witness-run.log`; raw corpus
   `c14-runtime-corpus.json` (`schema=iwad01c14.runtime.corpus.v1`, declaredRoster 13,
   declaredSyntheticRoster 8).
2. Generator over the ACTUAL raw corpus → **exit 0**,
   `wrote verification/iwad01c10.runtime-correspondence.harness.dfy rows=13 syntheticRows=8`
   (`c14-generator.log`).
3. Verify + JS compile of the generated harness with unchanged C6/C7: `dafny build --target:js`
   → **exit 0**, `Dafny program verifier finished with 1 verified, 0 errors` (`c14-dafny-build.log`).
4. Execution of the COMPILED unchanged C7 harness under Node → **exit 0**, 21 `IWAD01C10|id=…`
   rows between the BEGIN/END markers, empty stderr (0 bytes). Oracle `c14-runtime-oracle.txt`
   SHA-256 `ddc6bd8435d5c1652dd7e1622820b07624223bd2b75277c5e36e48a77a68b2fb`.
5. Strict comparison with mandatory provenance hashes (`--corpus-sha256
   2a2f3685c536f020bce8201fd7e3818aa3afd2ab4bc99741398a30da9eb8d465`, `--oracle-sha256
   ddc6bd84…68b2fb`) → **exit 0**, `{"verdict":"GREEN","rowCount":13,"failureCount":0}`;
   receipt `c14-comparison-receipt.json` (`iwad01c14.runtime.comparison.receipt.v1`,
   `syntheticRowCount=8`), log `c14-comparator.log`.

## 4. Declared ordered roster and case classification

Runtime rows (13; declared in order before capture):

| # | rowId | evidenceClass | case / phase | latchBefore→latchAfter |
| --- | --- | --- | --- | --- |
| 1 | R-F4A-P1 | SYNTHETIC_REAL_PRODUCTION_SEAM | retained C8/C11 positive baseline | false→true |
| 2 | R-F4A-P2 | SYNTHETIC_REAL_PRODUCTION_SEAM | retained C8/C11 positive baseline | false→true |
| 3 | R-F4C-bind | SYNTHETIC_REAL_PRODUCTION_SEAM | retained C8/C11 binding | false→true |
| 4 | R-F4D-owned | SYNTHETIC_REAL_PRODUCTION_SEAM | retained C8/C11 already-owned | false→false |
| 5 | R-N1 | SYNTHETIC_REAL_PRODUCTION_SEAM | retained C8/C11 disabled/negative | false→false |
| 6 | R-N2 | SYNTHETIC_REAL_PRODUCTION_SEAM | retained C8/C11 disabled/negative | false→false |
| 7 | R-F4B-refusal | SYNTHETIC_RECEIVING_CONTROL | F4B refusal at the unique initial consideration (§5) | false→true |
| 8 | R-F4B-repeat-same-round | SYNTHETIC_RECEIVING_CONTROL | same activation/run/round re-delivered via production round feed after refusal | true→true |
| 9 | R-F4B-repeat-next-round | SYNTHETIC_RECEIVING_CONTROL | same activation, next turn after refusal (latch conserved, no retry) | true→true |
| 10 | R-F4B-positive-replay | SYNTHETIC_REAL_PRODUCTION_SEAM | committed allocation + same-round replay (delta 0/0) | false→true |
| 11 | R-F4C-independent-bindings | SYNTHETIC_REAL_PRODUCTION_SEAM | two distinct attached sessions/activations, cross-credit refused | false→true |
| 12 | R-F4C-stale-foreign | SYNTHETIC_REAL_PRODUCTION_SEAM | restored revision-1 snapshot + foreign-session feed guard | false→false |
| 13 | R-F4C-cancel | SYNTHETIC_REAL_PRODUCTION_SEAM | real kernel cancel to terminal before the turn | false→false |

Invalid qualification receipt controls (8, explicitly SYNTHETIC_INVALID_RECEIPT; not production
commits), each built over a REAL committed before-state projection with only the receipt input
synthetic: `R-F4CQ-absent-binding`, `-foreign-binding`, `-stale-binding`, `-wrong-proposed`,
`-outcome-owner-mismatch`, `-readback-owner-mismatch`, `-readback-revision-mismatch`,
`-refused-vs-committed`.

## 5. Premises and honest limitations

- **Refusal at the unique-candidate seam is not naturally representable.** The frozen selector
  excludes unresolved candidates, so an IWAD unique initial consideration cannot naturally
  receive a kernel refusal. R-F4B-refusal is therefore an explicitly labelled
  `SYNTHETIC_RECEIVING_CONTROL`: a test-only synthetic non-committing refusal at the existing
  transparent `selectItem` DI wrapper, with real attached ledger/runtime, no committed state
  mutation and no kernel call; the wrapper is restored in `finally`.
- **Separate real kernel refusal premise** (`realKernelRefusalPremise()`): unresolved dependency
  `spec-a`→`spec-b`; the real `selectItem` refuses, revision stays 1, ownerless, and
  `selectUniqueInitialTarget` = `{kind:"ambiguous", eligible:2}`. Recorded in the corpus as a real
  production-seam observation independent of the synthetic receiving control.
- Attempt/commit attribution is per-turn through a raw runtime listener registered before the
  canonical subscription; `latchBefore`/`latchAfter` are observed at the existing safe boundary.
  The oracle's `AllocState.attempted` derives from observed `latchBefore`, the modeled post-state
  from observed `latchAfter` — never from commit counts.
- Receiving binding for non-committing rows is built from the attempt's own turn context (session
  from the returned transition id), never copied from `expectedBinding`.
- Compiled (unchanged C7) oracle outcomes for the C14 rows: `R-F4B-refusal`,
  `R-F4B-repeat-same-round`, `R-F4B-repeat-next-round` → `genuine=true, select=unique:root,
  attempted=true, credited=none, admits=false`; `R-F4C-stale-foreign`, `R-F4C-cancel` →
  `genuine=false, attempted=false, credited=none, admits=false`; `R-F4B-positive-replay`,
  `R-F4C-independent-bindings` → `attempted=true, credited=owner:root, admits=true`; all 8
  invalid-receipt controls → `genuine=true, select=unique:root, attempted=true, credited=none,
  admits=false`.

## 6. Bounded sensitivity controls (SYNTHETIC comparison-only fixtures)

`probe/c14-comparator-negatives.ts` (bun, **exit 0**, 17 cases, `allAsExpected=true`;
`schema=iwad01c14.comparator.negatives.report.v1`; `c14-comparator-negatives.log`,
`probe/c14-comparator-negatives-report.json`):

- intact baseline over the ACTUAL corpus+oracle bytes → GREEN;
- semantic rejects: oracle owner/credit injected, oracle attempt flag wrong, oracle admits wrong,
  corpus `latchAfter` flipped, corpus foreign binding made valid (control-input admission),
  corpus refused disposition changed (control-input admission);
- structural/admission rejects: corpus runtime row missing, corpus runtime row duplicated,
  synthetic row missing, declared synthetic roster wrong, oracle row missing, oracle duplicate,
  oracle reordered, oracle trailing data, provenance corpus hash mismatch, provenance oracle hash
  mismatch.

Baseline GREEN is restored by the intact-baseline case, which uses the unmodified raw bytes.
Boundary recorded: control-shape violations (foreign binding made valid, refused disposition
changed) are rejected at input admission before the model; outcome/attempt/credit mutations enter
the unchanged compiled C7 model and are rejected semantically.

## 7. Verdict

**D1 IWAD01_C14_F4B_F4C_EXECUTABLE_CORRESPONDENCE_CLOSED** — the F4B refusal/at-most-once and F4C
binding-negative runtime witnesses executed against the real attached production seam, the
unchanged compiled C7 `EnsureInitialC7` oracle executed over the actual raw corpus, strict
comparison is GREEN (13/13 runtime rows, 8/8 synthetic invalid-receipt controls, 0 failures), the
bounded sensitivity controls are 17/17 as expected, and the positive baseline is retained and
rebound to the actual corpus.

Scope limits (explicit): this closes only the bounded C14 slice. Q01–Q12 map, full canonical
proof/audit/mutation/current and full source gates remain required for overall IWAD closure.
ARTIFACT / INSTALL / LIVE are NOT_EXECUTED and operator-owned. The historical effective bit is
UNAVAILABLE_FROM_TRACE and is not a blocker. No push was performed.

## 8. Evidence inventory

SHA-256 of every file in this directory is recorded in `SHA256SUMS` (generated last, over the
final raw bytes of each file).

## 9. Pre-commit formatting and post-format rerun

The repository pre-commit `lint-staged` biome check reformatted the C8 test file (formatting only)
while committing, and a TypeScript type error in two replay assertions was corrected afterwards
(`replay?.disposition?.quantumAdvanced` instead of `replay?.quantumAdvanced`), which makes those
assertions read the real nested disposition field. The witness was re-executed against the final
bytes: `c14-witness-rerun-after-format.log` → **exit 0**, 14 tests passed (14).
The re-run corpus differed from the committed corpus in 70 JSON leaves. Every differing leaf is a
nondeterministic run identifier or a leaf whose key or value embeds one (the run identifier field
itself, the charged round identifier list, the per-turn attempt map keys, and the replay
charged-round before/after lists). No semantic field differed. The raw corpus, generated harness,
compiled oracle and comparison receipt are the bytes from the original run and remain the evidence
of record.



