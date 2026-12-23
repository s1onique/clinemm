# ACT-CLINEMM-AA-05-22-DOGFOOD-EDITOR-RECON-FOUR-OCCURRENCE-CORPUS-01

Status: bounded closure. **D2/A** — bounded corpus/coverage/formal closure COMPLETE;
the operator-owned integrated qualification (canonical gates, vscode:prepublish,
full adversarial qualification) is NOT claimed and remains operator-owned.

## Parent denominator and appended identities

- Parent denominator: **60** (AA-05-19 frozen ledger, manifest 29/29 OK, unmodified).
- Appended cohort P: **P01, P02, P03, P04** -> denominator **64** (per cohort I=7 J=7 K=25 L=5 M=5 N=6 O=5 P=4).
- Supporting observations (3) excluded from the positive denominator.
- P03 and P04 remain two distinct keys of one shared readiness family.

## Per-key outcome (source domain only; screenshot bytes UNAVAILABLE_FROM_TRACE)

| key | classification | outcome |
| --- | --- | --- |
| P01 | repository-local bounded editor-test inventory | material objective DELIVERED on inert authorized fixture (5/5 complete, stable-sorted, truncated distinct); EXACT case-insensitive filter NOT expressible (strict schema: caseInsensitive -> unsupported_input; substring filter is case-sensitive) = PROVEN GAP |
| P02 | repository-local Vitest/JSON config groups | material objective DELIVERED at group level (two separate typed calls; missing group -> no_matches; limit 20 honoured); EXACT glob suffix semantics NOT expressible (substring over-matches .js / .jsonc) = PROVEN GAP |
| P03 | external toolchain readiness listing | readiness boundary PROVEN: exit 127 + shell report = REPORTED_COMMAND_NOT_FOUND, readiness UNKNOWN; PATH/listing/found-executable UNKNOWN; host guidance = ACTIVATED_ONLY, not completion. Historical/live readiness UNKNOWN, NOT complete |
| P04 | external Nix profile dir | readiness boundary PROVEN: external path refused out_of_scope by repository inspection; unbound context UNKNOWN. Historical/live readiness UNKNOWN, NOT complete |

## Application delta (DOGFOOD_DEFAULT_ACTIVATION)

- `apps/vscode/src/sdk/dogfood-feature-profile.ts`: `repository-inspection` entry
  classification `EXPLICIT_OPT_IN` -> `DOGFOOD_DEFAULT_ON_QUALIFIED`, `dogfoodDefault` false -> true.
- Unchanged: stableDefault false, overrideEnvVar CLINEMM_REPOSITORY_INSPECTION (explicit disable wins),
  behaviour CHANGES, authorityImpact SECURITY_OR_AUTHORITY, host seam, every authority check.
- Registration control: dogfood profile alone reaches `list_repository_files` and `inspect_git` with no
  opt-in variable (witness 17/17). Stable profile absent. Explicit disable wins. Missing host binding refuses.
- Predecessor AA-05-21 witness expectation updated minimally for the amended default (3 assertions) —
  the only non-additive source edits in this ACT.
- A default-ON SOURCE CANDIDATE is not an admitted release artifact: integrated admission remains operator-owned.

## Artifact / runtime domain

- Artifact identity: UNBOUND (footer marker 4.1.26-ce3aa0cf1 is a version marker, not a digest).
- Evidence domains kept distinct: SCREENSHOT_OBSERVATION (four rows), SOURCE_WITNESS (17 fixture rows),
  MODEL_ONLY (4 oracle rows, labelled separately), NATIVE/LIVE (NOT_OBSERVED_IN_THIS_ACT).
- No corpus-wide or live friction-reduction claim; no approval-card reduction measured.

## Commands / statuses

- Dafny verify: 65 verified / 0 errors (`w2/dafny-verify.log`, exit 0).
- Dafny audit: 0 findings (`w2/dafny-audit.log`, exit 0).
- Mutants: 8/8 rejected at the intended theorem, RESTORED_GREEN (`w2/mutants.log`).
- Oracle (dafny run --target:py) + independent comparator: CORRESPONDENCE_PASS 17/17,
  0 problems, SELFTEST_ALL_REJECTED=True (`w2/correspondence-receipt.json`).
- Witness: `apps/vscode/src/sdk/aa0522.editor-recon.coverage.witness.test.ts` 17/17 passed (`w1/witness.log`).
- Repository hygiene: PASS (`w3/repository-hygiene.log`).
- Extension typecheck (`bun -F @cline/vscode typecheck`): exit 0 (`w3/extension-typecheck.log`).
- NOT RUN (operator-owned, explicitly excluded): dogfood-feature conservation, vscode:prepublish,
  full adversarial qualification, VSIX, live replay, LQA/Tart.

## Residual

1. P01/P02 exact shell-glob / case-insensitive semantics are NOT expressible by the bounded
   `list_repository_files` primitive; no production change was made for that gap (the material
   inventory objectives complete with declared fidelity limits).
2. P03/P04 historical and live readiness remain UNKNOWN: no context-matched approved readiness
   receipt was supplied, and none can be manufactured.
3. Integrated admission of the dogfood default-ON source candidate requires the operator-owned
   canonical gates and packaging.
4. No scope or authorization expansion: no shell policy, editor write, external filesystem,
   home-directory, protected path, device or network authority was added.
