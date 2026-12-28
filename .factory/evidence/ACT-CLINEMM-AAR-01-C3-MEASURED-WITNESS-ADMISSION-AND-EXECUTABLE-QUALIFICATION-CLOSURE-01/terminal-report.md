# ACT-CLINEMM-AAR-01-C3 — TERMINAL REPORT

Date: 2026-12-28 · Short ID: AAR-01-C3 · Epic: AAR — Autonomy Recovery
Disposition: **D1 — AAR01_C3_MEASURED_AUTONOMY_AND_EXECUTABLE_QUALIFICATION_CLOSED**
(D1 is bounded to source + SYNTHETIC_REAL effectiveness ONLY — see limitations.)

## Subject identity

- Admission HEAD: `4bf409c39c054c015e333ac281d61f63213d1679` / tree
  `5f505f1ecba6df08008219db27e4b8326301381e`
- C1 qualifying commit: `a1fa1764c99bbf06b1cd4dfdd6c871c7a2833126`
- W1 witness checkpoint commit: `c17cf1ff0`
- W2 additive harness + checker commit: `805908b7c`
- W2b temp-dir oracle compile commit (FRESH-CAPTURE SUBJECT): `1a85d3e21`
- FINAL evidence-only commit: recorded after this report (no semantic/test
  delta after the qualifying commit).

## Admitted untracked witness — old → new digest

- old (admitted pre-existing C2 artifact, 785 lines):
  `b38eade5a9e67e00872ee678ec1766051d66721331d97f261f5257623bb55116`
- new (committed corrected witness, same path):
  `984c33b74893beb4d702a8f29eeb07a38a64a2997e3f56d2be21008fe6416bd8`

## Frozen invariants (verified by hash and by diff)

All nine C1 frozen subject files hash-match the C1 manifest (frozen C1 model
`e8c9098271fb92f13048bfb230544a0c9480f9593ff6bf49ec5b05f461c71046`, C1 harness
`0ac2a061…`, C1 checker `a0875cd0…`, C1 witness `f9d90acd…`, C1 panel
`af48e363…`, `SdkController.ts 08991793…`, `structured-command-risk.ts
58e803ea…`, `path-authority-evidence-builder.ts f90f8523…`,
`command-risk-internal.ts d7697f31…`).

`git diff --stat 4bf409c..HEAD` touches ONLY the admitted witness, the two
additive C3 tool files and this ACT's evidence directory.

- PRODUCTION_DELTA=NONE · FORMAL_MODEL_DELTA=NONE · CORPUS_DELTA=NONE (108
  frozen rows untouched) · HARNESS_DELTA=CONCRETE_INPUT_EMISSION_ONLY

## Measured per-arm values (SYNTHETIC_REAL / REAL_PRODUCTION_SEAM, NOT LIVE)

P01 pair `ls apps/cli; ls apps/vscode` (actual counters):

| counter | baseline | repaired |
| --- | --- | --- |
| modelRequests | 4 | 2 |
| approvalEvaluations | 3 | 1 |
| pendingApprovalCards | 1 | 0 |
| operatorDeclines | 1 | 0 |
| reformulationEpisodes (CAUSAL) | 1 | 0 |
| followUpSubmissions | 2 | 0 |
| receivingAdmissions | 2 | 1 |
| prepareAttempts | 2 | 1 |
| prepareFailures | 0 | 0 |
| fixtureStarts | 2 | 1 |
| startCalls | 2 | 1 |
| terminal | exited/0 ×2 | exited/0 ×1 |
| deliveredFacts | [cli-inventory-…, vscode-inventory-…] | same two |
| objectiveCompleted | true | true |

Effect basis: the baseline's SINGLE counted episode is causally linked
(`episodeReceipts[0]`) to the observed NON-ADMISSION (error) feedback of the
ORIGINAL declined invocation (`baseline-<run>-tc-1`, isError=true), which
triggered the first follow-up submission (`baseline-<run>-tc-2` =
`ls apps/cli`). The declined original subject is submitted exactly once; the
two fallback singles are separately authorized, pass normal policy and are each
decided `allow` by the incumbent safe rule. The repaired arm admits the original
compound in one invocation (`risk_v2_structured_promotion`), delivers the same
two independent facts and exits 0. Strict reduction on comparable complete P01:
R 1 → 0.

Neutral P03 `ls apps/cli`: both arms `allow` (same policy source
`host_mode_safe_only_rule`), both complete with the SAME actual delivered CLI
fact, equal (not increased) requests/approvals/cards/declines/receiving/prepare/
starts and 0 reformulation episodes.

Negative rows (both arms): N02, N02B, N07 — decision NOT `allow`,
receivingAdmissions 0, prepareAttempts 0, fixtureStarts 0, startCalls 0,
objectiveCompleted false. N07 observed refusal classes
`["path-authority-unbound", "composition-leaf-refusal"]`.

Supporting controls (separate rows, not new workload / primary numerator):
- `CTRL_FAIL_PREPARE`: allow, receiving 1, prepareAttempts 1, prepareFailures 1,
  fixtureStarts 0, no successful terminal, completion false, episodes 0.
- `CTRL_SILENT_OUTPUT`: allow, receiving 1, prepareAttempts 1, fixtureStarts 1,
  terminal exited/0, deliveredFacts [], completion false, episodes 0.

## Complete / excluded pairs

Complete and matched against the unchanged C1 model: P01, P03, N02, N02B, N07 ×
both arms (5 keys × 2 arms = 10 rows; 50 compared fields, 50 matched). No
mandatory key was excluded. Capability pairs completed: measured witness,
comparator+oracle, final qualification/seal, mandatory hygiene/typecheck.

## Strict comparator (fresh, committed subject `1a85d3e21`)

- verdict PASS; 50/50 matched fields; errorCount 0
- committed-blob binding TRUE for all 12 bound files
- oracle child exit 0 (stdout SHA-256 `a416f767…`); observed child exit 0
  (stdout SHA-256 `08ee7ce2…`, single emission SHA-256 `3377acea…`)
- 30 controls / 12 families (C01–C12), ALL rejected by their declared intended
  cause; one-site guard ablation: the control survives without the guard
  (`errorCount: 0`) and is rejected again after byte-identical restore
- Full report: `w3-correspondence-report.json`

## Formal receipts (fresh vs inherited)

- FRESH: frozen C1 model `dafny verify` 32 verified / 0 errors; `dafny audit`
  0 findings. C3 harness `dafny verify` 5 verified / 0 errors; `dafny audit`
  0 findings; `dafny run --target:py` exit 0, ten rows. Dafny 4.11.0.
  (C1's own verify receipt reported 33 verified for its command scope; the
  frozen model blob is byte-identical, and the count difference is a
  command-scope difference, reported honestly rather than normalized.)
- INHERITED (NOT rerun): C1 11/11 semantic-mutant kills, cited on the basis of
  the byte-identical frozen model blob; NOT a fresh C3 receipt.
- Wrapper diagnostic `CONTAINMENT_UNAVAILABLE` is a wrapper diagnostic, NOT
  containment success.

## Host gates (fresh on the committed subject)

- focused tests 13/13 exit 0 (frozen C1 witness 10 + C3 witness 3), none skipped
- extension typecheck `tsc --noEmit -p apps/vscode/tsconfig.json` exit 0
- repository-hygiene gate PASS (29854 tracked paths, 0 ephemeral fixtures,
  0 non-portable paths)
- scoped lint clean on both changed files (`w4-scoped-lint.json`)

## Bounded residuals / limitations (honest)

- N07: the unchanged C1 model cannot represent the redirect/leaf-refusal class;
  the model reaches `ask` via the observed unbound-literal predicate (no
  `hardFloor` premise asserted). The surplus runtime class
  `composition-leaf-refusal` is NOT claimed represented.
- Model snapshot `roots`/`cwd`/`generation` are abstract and excluded from the
  comparison; the effective mode/grant/subject ARE compared.
- LIVE=NOT_OBSERVED; OS_STARTS=NOT_OBSERVED for the inert fixture;
  WAIT_REDUCTION=NOT_MEASURED; installed artifact UNBOUND; AA-05-32 native W02
  A05, AA-05-29 publication and ACE independent.
- No live model, no human waiting, no provider request claim: fixture starts
  are not OS starts and synthetic operator declines are not UI waits.
- Operator retains integration / artifact / dogfood decisions; no push, no
  automatic successor.

## Manifest readback

`SHA256SUMS` in this directory covers every claimed evidence file and the three
ACT-owned source files (no self-reference). Independent readback against the
working tree and committed Git blobs is recorded in the ledger attestation and
the final evidence-only commit.

