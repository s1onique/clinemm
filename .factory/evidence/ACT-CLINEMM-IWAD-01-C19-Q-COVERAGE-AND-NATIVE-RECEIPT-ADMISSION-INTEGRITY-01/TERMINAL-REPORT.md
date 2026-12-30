# ACT-CLINEMM-IWAD-01-C19 — Q01–Q12 coverage and native receipt-admission integrity

Owner: ACT-CLINEMM-IWAD-01-C19-Q-COVERAGE-AND-NATIVE-RECEIPT-ADMISSION-INTEGRITY-01
Date: 2026-12-30
Terminal decision: **D2 — IWAD01_C19_BOUNDED_Q_OR_RECEIPT_INTEGRITY_RESIDUAL**
Residual (exactly one, recorded separately, no scope creep): the mandatory external
source gate `extension-typecheck` exits 2 with 5 PRE-EXISTING TypeScript errors in
`apps/vscode/src/sdk/...` files that C19 never touched (`git diff --name-only
6688dd3edffce476c0fceb292190ea961585947a..HEAD -- apps` is EMPTY). Every C19
substantive requirement is met (Q coverage, semantic validation, native campaign,
independent receiver agreement, negative controls, repository-hygiene PASS) and no
promotion was performed.
IWAD_NATIVE_CQ = THREE_PHASES_SEMANTICALLY_VALIDATED_NOT_CURRENT
OVERALL_SOURCE_QUALIFICATION = NOT_QUALIFIED (ADVERSE deferred to C20)

## Subject identities (actual)

- ENTRY_HEAD `6688dd3edffce476c0fceb292190ea961585947a` / tree `f138cc39c741f658c52d9f8c04c7d7c184ec5747`
- First C19 native candidate (receiver refuted, preserved as the P1 refusal):
  `7a707581ae26100357c42f4ff5af595341964cbd` / tree `f89165e71518742fd6f047ac6de547488e69d4b1`
  → `invocation-7a707581ae26/`
- Corrected C19 native candidate (the accepted-for-C19 candidate):
  `9870cd95d2acd8d425229144fa2b39b1e8da349d` / tree `56525cdd1a58a3e408307889b46ef8a617eebf60`
  → `invocation-9870cd95d2ac/`
- C18 predecessor `76ae63277a7b7f07d05d7ed61821c6ce8c576d68` read-only sealed; its
  `SHA256SUMS` re-verified 49/49 OK.

## W1a — reproduced defect (unchanged validator)

`w1a-red/w1a-red-result.json` (SYNTHETIC fixture over actual immutable C18 artifact
bytes, labelled SYNTHETIC, C18 final acceptance never claimed): the actual C18
`q-coverage.json` carries no Q01–Q12 rows and the old `semanticArtifactFailures`
reported **zero** reasons; a corrupted correspondence summary / oracle row under a
recomputed consistent digest also evaded the old helper; middle-argv substitution
retaining first and last basename evaded the command roster check.

## W1b — Q01–Q12 exact coverage (runner AND receiver)

Predeclared 12 identities independent of receipt output; each row derives only
from observed incumbent Vitest assertion results (`--reporter=json`), bound to
source path+sha256, command/exit and result-artifact digest. The runner emits
`CORRESPONDENCE_Q_UNMET:*` into the phase failures; the receiver independently
re-parses the bound Vitest JSON and refuses PASS on any unmet row.
Native result in `invocation-9870cd95d2ac/phases/CORRESPONDENCE_WITNESS/q-coverage.json`:
`qRowsMet = 12`, `qRowsUnmet = []`.

## W1c — independent semantic validation + exact command descriptors

`iwad01.composed.receipt.ts` now re-reads ORACLE_GENERATION and
CORRESPONDENCE_WITNESS artifacts (exact ordered oracle rosters 15/10/10/21 under
envelope lines 17/12/12/23, build-log re-parse 2/2/6/1 verified with zero
errors/timeouts, corpus↔oracle digest pairing, C7 admission 15+10 and C15 13+8
with recomputed digests, F4 10 discriminating model-level rows, Q map
completeness) and replaces the first+last-basename command check with exact
ordered semantic descriptors (tool, all argv, normalized cwd, exact exit,
signal, timedOut/spawnFailed).

## W2 — negative controls

`w2-negative-controls/w2-admission-suite.log`: **13 pass / 0 fail, 193 expect()**
(IWAD01-A1..A7 retained + N1..N6 negative/positive controls).

## W3 — native campaign (committed subject, pinned toolchain)

`selective-requalify.ts --ref 9870cd95d2ac… --execute --select iwad01.initial-work-allocation-determinism`
into the C19-owned invocation root: exit 0, runner stage `EXECUTE`.

| Phase | Status | Commands | Artifacts |
| --- | --- | --- | --- |
| MODEL_VERIFY_AUDIT | PASS | 4 | 5 (c6 54/0, c7 22/0, audit findings 0) |
| ORACLE_GENERATION | PASS | 14 | 18 (builds 2/2/6/1 verified, 0 errors) |
| CORRESPONDENCE_WITNESS | PASS | 5 | 12 (Q 12/12 met, F4 10 model-level rows) |
| ADVERSE | NOT_EXECUTED | 0 | 0 (deferred to C20) |
| FINAL_COMPOSED_QUALIFICATION | INCOMPLETE | — | — |

`verdict = COMPOSED_INCOMPLETE`, receipt reasons exclusively the ADVERSE
deferral family: `PHASE_NOT_PASS:ADVERSE:NOT_EXECUTED`,
`PHASE_NOT_EXECUTED:ADVERSE`, `MISSING_COMMAND_IDENTITY:ADVERSE`,
`PHASE_FAILURE_REASON:ADVERSE:PHASE_DEFERRED_BY_C18_SCOPE`.

### P1 defect found by the independent receiver on the first invocation

`invocation-7a707581ae26` passed all three phases in the runner, but the
independent receiver (`w3-native-invocation/receiver-validation-7a707581ae26.json`)
refused the actual receipt: the ORACLE_GENERATION phase verified the three
witness-exported raw rows files existed but never declared them as receipt
artifacts → `ARTIFACT_DECLARED_FILE_ABSENT` ×3, `ORACLE_RAW_ROWS_ABSENT` ×3,
`CORRESPONDENCE_{C7,C7_SUPPLEMENTAL,C15}_CORPUS_DIGEST` ×3. This was the same
omission present in C18 (12 artifacts). Bounded fix: declare the rows file in
`iwad01.composed.campaign.ts` after the witness run; admission suite stayed
13 pass / 193 expect; committed as `9870cd95d2ac…`; re-ran the native route.

### Independent receiver validation of the corrected receipt

`w3-native-invocation/receiver-validation-9870cd95d2ac.json`
(receipt sha256 `84ff3285ce077e393fedaa4f349a22bae16c9fef79904adda8d438ad87d7ab71`):
`receiverAcceptanceValid = false`, `acceptanceRefused = true`,
`refusalIsAdverseOnly = true`, `unexpectedReasons = []`,
`registeredRosterEvidenceViewOk = true`; reasons exactly
`COMPOSED_AGGREGATION_NOT_PASS:PHASE_NOT_PASS:ADVERSE:NOT_EXECUTED`,
`FINAL_VERDICT_NOT_PASS:INCOMPLETE`, `FINAL_VERDICT_REASONS_PRESENT`,
`RECEIPT_VERDICT_NOT_COMPOSED_PASS:COMPOSED_INCOMPLETE`.
Independent observations: build verified 2/2/6/1 with 0 errors, oracle row
lines 17/12/12/23, Q rows met 12 / unmet 0, F4 modelLevel=true
productionCaptureClaim=false with 10 discriminating row values.

## Read-only status and conservation

`bun tools/formal-verification/status/selective-requalify.ts --ref 9870cd95d2ac… --human`
is plan-only: `iwad01.initial-work-allocation-determinism supported=true ready=REGISTERED`
(not CURRENT). No accepted index change, no mandatory policy change; C18 evidence
and C17/C18 frozen anchors byte-identical. No final accepted receipt published.

## Mandatory host gates (on committed subject 139967017a47cb3dcb69cb2c56d8f32f40fcd956)

- `repository-hygiene` (`bun factory/scripts/check-repository-hygiene.ts`): **PASS, EXIT=0** —
  `31083 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths`.
  Log: `w4-host-gates/repository-hygiene.log`.
- `extension-typecheck` (`cd apps/vscode && bun run check-types`): **EXIT=2 — NOT PASS**,
  5 TypeScript errors in `apps/vscode/src/sdk/**` (command-job-manager.ts 2426/2522/2523,
  vscode-run-commands-tool.ts 1249, darwin-seatbelt-yolo-approval-friction-recon01
  c1-inventory.test.ts 190). `git diff --name-only ENTRY..HEAD -- apps` is EMPTY and the
  three files are byte-identical at ENTRY_HEAD, so these errors are PRE-EXISTING and
  unrelated to C19 (C19 source delta is confined to 5 files under
  `tools/formal-verification/`). Recorded separately per the contract; no scope creep,
  no repair attempted. Log: `w4-host-gates/extension-typecheck.log`.
- The `bun run protos` step inside the gate left no tracked change (`git status --short`
  clean afterwards).

## Honest limitations (NOT unblocked in C19)

- ADVERSE (C6 M1–M7, C7 M7a/b/c, comparator ablations/integrity, C15 controls) is
  NOT executed — owned by C20. Final canonical acceptance and strict CURRENT
  remain unreachable in C19 by scope.
- ARTIFACT/INSTALL/LIVE = NOT_EXECUTED (operator-owned); historical attribution
  UNAVAILABLE_FROM_TRACE.
- Broad lint and the full Vitest suite were deferred by scope.
