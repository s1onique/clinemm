# ACT-CLINEMM-OPD-03-C8 — TRUTHFUL D2 RESIDUAL (no C8 qualification)

ACT: ACT-CLINEMM-OPD-03-C8-W1-FIRST-NATIVE-QUALIFICATION-AND-EVIDENCE-RECONCILIATION-01

**OPD03_C8_DISPOSITION = D2**
(`OPD03_C8_W1_DELIVERY_OR_INDEPENDENT_EXECUTABLE_NATIVE_CURRENT_RESIDUAL`)

This ACT is **not** source-qualified. No qualified-success claim is made, no root
attestation is claimed, no ledger item was falsely settled and no predecessor
report or seal was altered. Qualification-only: **PRODUCTION_DELTA = NONE**,
**TWL_POLICY_DELTA = NONE**, PUSH = NONE, DEDICATED_TESTBED = NONE,
VSIX_ARTIFACT_QUALIFICATION = NOT_EXECUTED_OPERATOR_OWNED,
LIVE_QUALIFICATION = NOT_EXECUTED_OPERATOR_OWNED.

## Identity

| Fact | Value |
| --- | --- |
| ENTRY_HEAD | `d69993525cc998dc82355f4be3be08b7d6244df4` |
| ENTRY_TREE | `c5da7f63f5842e2e2323667966cca757b26da527` |
| Branch / origin | `main`, `git@github.com:s1onique/clinemm.git` |
| Entry custody | clean tree, no stash, one worktree |
| W1 commit 1 | `9dea864aa60e7cbbb93d9dc8b9595b637da60b87` (declaration + independent validator + 22 controls) |
| W1 commit 2 | `2a37d5f33fdcea9009ad36fe1b80739895c4fd39` (composed-family adapter registration) |
| W1 commit 3 | `72bad909f00205756683d2c2f406211237fdedb1` (campaign entrypoint + collector + 7 controls) |
| LOCAL-TOOLS commit | `dfa62f68783b8b73deec30b8d0bb4ccf5d6601e2` (R3 evidence + frozen lint baseline) |
| QUALIFYING_HEAD | **NONE** — no qualifying subject was frozen |
| RECEIPT_ATTACHMENT_HEAD | **NONE** — no receipt was accepted or attached |
| Predecessor seals | C6 4/4 OK, manifest `7b3e22fc194a17b2d0fe20b7396ea82d792f7a86a2d38e6ca856d2b4e4104bed`; C7 1/1 OK, manifest `d661ce53539653a40ab95f0dc2821f88d179d921ce7f4aaac096a13e834d4dd2` — both preserved byte-exact |

## What was actually delivered

### W1 (PARTIAL — completion gate NOT met)

Committed, qualification-only development machinery, zero production/TWL change:

1. `tools/formal-verification/verification/opd03c8.composed.roster.ts` — the
   trusted denominator: exact subject
   `opd03c8.full-native-lifecycle-qualification`, scope
   `OPD03_C8_FULL_NATIVE_LIFECYCLE_QUALIFICATION`, schema
   `OPD03C8_COMPOSED_PROOF_RECEIPT`/1.0.0, ordered 7-phase roster + derived
   final phase, pinned tool identities, the independently enumerated whole-file
   required input closure (including the load-bearing
   `apps/vscode/src/sdk/message-translator.ts` that the narrow C6 15-input
   manifest omitted), the frozen E01–E26 subkey denominator and the frozen
   M01–M24 obligation/layer roster.
2. `tools/formal-verification/status/opd03c8.composed.receipt.ts` — independent
   fail-closed validator deriving acceptance from recorded structure versus the
   frozen denominator and the ACTUAL snapshot, never from a top-level verdict.
3. `tools/formal-verification/status/composed-proof-family.ts` — the tenth
   composed-family adapter (`opd03c8-composed-proof-receipt`); incumbent
   families unchanged.
4. `tools/formal-verification/verification/opd03c8.composed.campaign.ts` — the
   repository-owned campaign entrypoint with the fail-closed
   `collectOpd03C8ComposedReceipt` collector.

Executed controls (real parser / collector / dispatch, bun 1.4.4):

- `opd03c8.composed.receipt.test.ts`: **22 pass / 0 fail** — Q09 positive
  coherent `TEST_FIXTURE` acceptance; **Q02** reproduces the C6 blind spot
  (only the omitted `message-translator.ts` drifts → refused with
  `OPD03C8_RECEIPT_INPUT_DIGEST_MISMATCH`); Q03 extra/role/forged/malformed;
  Q04 artifact + solver pin; Q05 subject/scope/schema/invocation-root custody;
  Q06 E-roster subkey integrity.
- `opd03c8.composed.campaign.test.ts`: **7 pass / 0 fail** — collector → parser
  integration, omitted-role refusal, unconfined out-dir, survivor refusal, and
  Q01 dispatch admission (registered adapter resolution, unknown/empty
  discriminator refusal, exact-roster closure matching with omission refusal).

### LOCAL-TOOLS (delivered)

R3 RED reproduced (`./node_modules/.bin/bunx --version` → exit 127, missing
sibling `node_modules/.bin/bun`); GREEN via pinned `bunx` 1.4.4 and installed
Biome 2.4.5 (`--no-install`); preconditions verified (ignored, absent, not a
link); one authorized non-overwriting symlink created; GREEN through the
canonical local path; `git status` empty afterwards (no tracked delta).
Root-lint baseline captured: canonical `bun run lint` raw **exit 1** —
3183 files, **5 errors / 203 warnings / 1131 infos** — plus a structured
untruncated baseline (`diagnosticsNotPrinted: 0`) whose five error identities
and four committed file digests were independently verified equal to the
operator-authorized R4 set. Details:
`local-tools/root-lint-baseline.md`, `local-tools/root-lint-errors.json`.

## Exact missing predicates (W1 is NOT complete)

W1 remains **blocked**, with the blocker recorded on the ledger item:

- **Canonical registration / selector route not landed.** The C8 registration
  (`buildOpd03C8Registrations` + imports + `buildRegistrations` inclusion) was
  implemented, measured and then **reverted** because it flipped seven incumbent
  tests in `tools/formal-verification/status/freshness-status.test.ts`
  (ORIGINAL registrations.ts: **70 pass / 20 fail**; with the C8 registration:
  **63 pass / 27 fail** — same environment, decisive A/B). Observed failure:
  `IT4 live inventory reconciles the 21-subject CQ-01 census` — `Expected: 25,
  Received: 28`. A **+3** discovered-subject delta from **one** added
  registration is itself unexplained, so no expectation update was admissible
  without first establishing the cause; the other six flipped tests
  (C09, IT1, IT2, IT3, C1-05, C1-07) need the same individual diagnosis.
  Consequently `--select opd03c8.full-native-lifecycle-qualification` is **not**
  admitted and the real selector route does not yet exist.
- **Q07 and Q08 refusal controls** are implemented inside the validator but the
  dedicated test block was never appended/executed.
- **No fresh native campaign** was selected or run
  (`NATIVE_SELECTED_SUBJECT = NONE`, `INVOCATION_COUNT = 0`).
- **No independent acceptance**, no accepted receipt, no receipt index entry.

## Lanes not started

`RECONCILE`, `NATIVE`, `EXECUTABLE`, `FORMAL`, `GATES` all depend on the
undelivered W1 and are untouched. Therefore:

- `E01_E26_TOTAL=26; EXECUTED=0; REUSED_PROVEN_UNCHANGED=0; UNRESOLVED=26`
- `DAFNY_VERIFY/AUDIT=NOT_EXECUTED`
- `M01_M24_N_EXECUTED=0; J_REUSED=0; N+J=0; SURVIVORS=UNKNOWN`
- `ORACLE_COMPILED_ROWS/PRODUCTION_ROWS/CORRESPONDENCE_CONTROLS=NOT_EXECUTED`
- `REGENERATED/COMMITTED/ACTUAL_LOADED_ARTIFACT=NOT_ESTABLISHED`
- `STRICT_STATUS=NOT_EXECUTED` (no registered C8 subject exists to require)
- `ROOT_LINT_RAW_EXIT=1; LINT_BASELINE_DISPOSITION=CAPTURED_NOT_ADJUDICATED; NEW/WORSENED=NOT_COMPARED`
- Host gates `repository-hygiene` and `extension-typecheck` were **not** run.

## Honest evidence classification

- W1 `Q01–Q06/Q09` controls are **structural/integration controls over the real
  parser, collector and dispatch with clearly-labeled synthetic fixtures**. They
  are **not** a full real positive campaign and they never assert CURRENT.
- R3 RED/GREEN and the root-lint baseline are **actual executed observations**
  on the real repository and the installed pinned toolchain.
- The root-lint baseline is a **capture**, not an accepted R4 conservation: no
  candidate run has been compared against it, and the 203 warnings / 1131 infos
  were not normalized into a separate frozen non-error set.
- Nothing in this ACT demonstrates or refutes any production OPD-03 defect; a
  failure to qualify is **not** evidence of a production failure.
- C7 post-seal claims (69 tests, Dafny 59/0 + 4/0 audit, comparator 32/30) were
  **not** reconciled in this ACT — that is the `RECONCILE` lane, which W1
  blocked. They are neither affirmed nor denied here.

## Smallest lawful reopen condition

Establish the causal explanation of the +3 discovered-subject delta
(`Expected: 25`, `Received: 28`) produced by a single added C8 registration,
diagnose each of the seven flipped incumbent status tests (C09, IT1, IT2, IT3,
IT4, C1-05, C1-07), reconcile their census expectations **faithfully** (never
by weakening incumbent gate semantics), re-land the C8 registration, then append
and execute the Q07/Q08 controls. Only after that can the W1 completion gate be
re-evaluated and the RECONCILE → NATIVE → EXECUTABLE/FORMAL/GATES → strict
CURRENT sequence begin.

