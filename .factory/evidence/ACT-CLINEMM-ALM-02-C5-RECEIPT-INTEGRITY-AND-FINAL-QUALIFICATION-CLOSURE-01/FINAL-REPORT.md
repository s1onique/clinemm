# ACT-CLINEMM-ALM-02-C5 — FINAL REPORT

ACT: ACT-CLINEMM-ALM-02-C5-RECEIPT-INTEGRITY-AND-FINAL-QUALIFICATION-CLOSURE-01
Date: 2026-12-30. Authority: operator-authorized qualification-only continuation of ALM-02-C4.
Outcome: **SOURCE_QUALIFICATION achieved; HOST_TERMINAL_SETTLEMENT reported separately below.**

## Identity

| axis | value |
| --- | --- |
| ENTRY HEAD / tree | `d3d77c13161f8edd9d3fdfe2ca7b6f0417cdcc63` / `457e63257064499ff31b0dc540de475d114b71b0` (sealed C4 anchor) |
| Qualifying code head | `50fe1f0f14196f31df1ab8f0cd5f25a9903e32c5` (tree `a2bfd0ee38b96cccd0fd8254049257ce8ca55393`) |
| QUALIFYING commit (code) | `e8e1fa8e8` → `8e1245444` → `fd0291c1d` → `50fe1f0f1` (all ACT-owned qualification TS) |
| W4 capture subject | `55b4b6b7660b97cc40c829eea36bc831a67bee0d` (tree `0481e7bb6cbfe46dd85cae79508881968eefd699`) |
| Pre-seal HEAD / tree | `4a63f242863ccf998873d9e6dba9d4effb7c63de` / `51b9dbf91867266fb18d6a2bece0754418905268` |
| FINAL HEAD (evidence-only) | the commit of this report; readback in `SHA256SUMS` verification log |

## Permitted path delta (only five ACT-owned qualification TS files)

`tools/formal-verification/verification/alm02c4.correspondence-runner.ts`,
`alm02c4.trace-admission.ts`, `alm02c5.control-roster.ts`,
`alm02c5.necessity-ablation.ts`, `alm02c5.receipt-controls.ts`.
`.gitleaksignore` gained only reviewed exact inert row-key fingerprint lines (3 batches,
no scanner policy widening, no allowlist broadening, no `--no-verify`).

## Frozen conservation (verified by `git diff ENTRY..HEAD`)

- `.dfy` files changed: NONE. Corpus path in delta: NONE.
- Frozen formal sha256 (worktree = blob): c2 model `21f46d71…`, c2 harness `0e2f2e61…`,
  c2 correspondence-harness (E oracle) `04612e63…`, c3 model `f685b992…`,
  c3 harness `8558ab04…`, c4 model `570b3884…`, c4 relation-harness `885c53cd…`.
- C4 predecessor seal re-verified: `shasum -a 256 -c` on C4 `SHA256SUMS` → all OK.
- C4 manifest, C2/C3 runners/witnesses/control catalogs unchanged.

Required vocabulary:
PRODUCTION_DELTA=NONE; CORPUS_DELTA=NONE; EXISTING_FORMAL_MODEL_DELTA=NONE;
NEW_FORMAL_MODEL_DELTA=NONE; FORMAL_HARNESS_DELTA=NONE; LIVE=NOT_OBSERVED;
MODEL_ADOPTION=NOT_OBSERVED; OS_STARTS=NOT_OBSERVED (inert fixture receiver only; ordinary
qualification tools did execute); LIVE_RESTART=NOT_OBSERVED; WAIT_REDUCTION=NOT_MEASURED;
INSTALLED_ARTIFACT=UNBOUND; CONTAINMENT=existing policy plus measured receiving
obligation, not kernel containment proof;
EFFECTIVENESS=INHERITED_SYNTHETIC_REAL_ONLY on the original C2 subject (no new
friction/approval/wait claim).

## W0–W5 status and receipts

| step | status | receipt |
| --- | --- | --- |
| W0 admission | DONE | `w0/admission.md`; custody clean, C4 anchor, host children admitted (`repository-hygiene`, `extension-typecheck`), toolchain Bun/Dafny 4.11.0 |
| W1 receipt RED→GREEN | DONE | `w1/r1r3-red.json` (RED), `w1/r1r3-green-v2.json` (GREEN 4/4), `w1/c4-12-controls-postrepair-v2.json` (12/12); repair commits `e8e1fa8e8`, `8e1245444`, `fd0291c1d` |
| W2 structural controls + necessity | DONE | `w2/control-roster.json` (39 declared / 30 physical / 39 intended / 0 not-intended / 0 survivors), `w2/control-roster-red.json`, `w2/necessity-ablations.json`; commit `50fe1f0f1` |
| W3 formal qualification | DONE (attested) | `w3/W3-RECEIPT.md`, `w3/campaign-run.log`, `w3/verify-*.txt`, `w3/audit-*.txt`, `w3/*-mutants*.txt`, `w3/postrestore-*`, `w3/immutable-bytes.txt`; evidence commit `55b4b6b76` |
| W4 capture + correspondence | DONE (attested) | `w4/W4-RECEIPT.md`, `w4/runtime-capture.log`, `w4/rows-c5-w4.jsonl`, `w4/correspondence-receipt.json`, `w4/correspondence-run.log`, `w4/e-raw-stdout.txt`, `w4/c2c3-witness-recheck.log`, `w4/rows-vs-c4-diff.txt`; evidence commit `4e7aa8a5b` |
| W5 gates + seal | DONE | `w5/W5-RECEIPT.md`, `w5/biome-*.log`, `w5/repository-hygiene.log`, `w5/extension-check-types.log`, `w5/host-gates.txt`; host receipts below |

## W1 — R1–R3 baseline RED and post-repair GREEN (through the same admission path)

RED on unchanged C4 admission at `e8e1fa8e8` (`w1/r1r3-red.json`; normal PASS ok=true 24 checks):
all four receipt discriminators were NOT rejected — actualOk=true, cause=null,
rejectedByIntendedCause=false:

- `R1_input_digest_drift` (mutated `relation.receipt.inputSha256` → zeros) expected `R1_input_binding` → actual null (RED reproduced);
- `R2_output_digest_tamper` (mutated `relation.receipt.stdoutSha256` → ones) expected `R2_output_binding` → actual null (RED reproduced);
- `R3_stale_invocation_receipt` (stale prior invocation id) expected `R3_current_occurrence` → actual null (RED reproduced);
- `R3b_cross_role_child_substitution` expected cross-role rejection → actual null (RED reproduced).

Repair: parent-owned launch expectations (invocation allocated BEFORE launch, argv/cwd,
independently expected input digest, raw stdout + digest, generated trace sha) validated in
`finishEval`; strict enum/type guards in trace-admission.

GREEN on `fd0291c1d` (`w1/r1r3-green-v2.json`; normal PASS ok=true 24 checks): 4/4 rejected
tested by intended cause, including `R1_input_binding`, `R2_output_binding`,
`R3_current_occurrence`, cross-role substitution rejection. Post-repair C4 executed-path
controls re-run: 12/12 rejected by intended cause (`w1/c4-12-controls-postrepair-v2.json`).

## W2 — control denominator, mapping, necessity

- Declared roster: 39 declared identities / 30 physical executions / 39 intended / 0
  not-intended / 0 survivors (`w2/control-roster.json`). Declared count is independent
  from physical executions; identical interventions consolidated only by an explicit
  predeclared map; partial vs stale and missing vs extra run as separate branches.
- Provenance string preservation: C2 `false_card_counter` source target `F07g.glob` vs C2
  manifest `F07.exact` — both strings preserved in the mapping, the source-executed target
  predeclared.
- Necessary single-guard ablation (`w2/necessity-ablations.json`; pre/post runner sha
  `1bdec1057906…`, trace-admission `bb1276c25a12…` identical; model `570b3884…` and harness
  `885c53cd…` restored byte-identical): 9 runner ablations → 6 SURVIVOR, 3 MASKED, 0
  UNEXPECTED. Survivors: `ABL_PROV_R1_input_digest`, `ABL_PROV_R2_output_digest`,
  `ABL_PROV_R3_current_occurrence`, `ABL_PROJ_prepare_count`, `ABL_PROJ_reservation_truth`,
  `ABL_T_duplicate_key_guard`. Masked (documented, mutually masked by
  `V_within_bound:C3-AP2.decline`): `ABL_V_runner_within_bound`,
  `ABL_V_runner_permitted_below_observed`, `ABL_V_runner_trace_inbound`. Compiled-model
  ablation `ABL_COMPILED_PermittedStarts_bound` on an owned temp `.dfy` copy = SURVIVOR
  (frozen model bytes unchanged pre==post); C2 duplicate-property and C3 X guard
  conservation recorded.

## W3 — fresh Dafny verify/audit and 28/28 semantic mutants

Dafny 4.11.0 on committed bytes (`w3/W3-RECEIPT.md`).

| unit | verify | audit |
| --- | --- | --- |
| alm02c2.cwd-noop-composition.dfy | 37 verified, 0 errors, exit 0 | 0 findings |
| alm02c2.cwd-noop-composition.harness.dfy | 23, 0, exit 0 | 0 findings |
| alm02c2.correspondence-harness.dfy (compiled E oracle) | 5, 0, exit 0 | 0 findings |
| alm02c3.approval-relation.dfy | 16, 0, exit 0 | 0 findings |
| alm02c3.correspondence-harness.dfy | 3, 0, exit 0 | 0 findings |
| alm02c4.observed-relation.dfy | 25, 0, exit 0 | 0 findings |
| alm02c4.relation-harness.dfy | 4, 0, exit 0 | 0 findings |
| dependency closure alm02c1.global-learn-activation / alm02 / alm01c2.receiving-consent / alm01c1.learn-admission | 38 / 50 / 35 / 19, all 0 errors | all 0 findings |

Six reported C4 units conserve 37+23+16+3+25+4 = 108 verified; E-harness denominator discovered = 5.
Semantic mutants renewed fresh: C2 M01–M11 11/11, C3 MC01–MC07 7/7, C4 M4 catalog 10/10 =
**28/28 killed**, 0 survivors (each fails verification on semantic obligation, `model_exit=4`).
Mutants applied only to owned /tmp copies; repository bytes never mutated; fresh post-mutant
restore verify+audit re-ran all seven mandatory units GREEN (37/23/5/16/3/25/4, 0 errors,
0 findings) with hashes byte-identical to frozen manifest.

## W4 — fresh exact-subject R/E/V/T correspondence (`w4/W4-RECEIPT.md`)

Subject at capture: HEAD `55b4b6b7660b97cc40c829eea36bc831a67bee0d`, tree
`0481e7bb6cbfe46dd85cae79508881968eefd699`; subjectBound=true (13 LOAD_BEARING members).

- R (incumbent Vitest route `apps/vscode/src/sdk/__tests__/alm02c4.w1.observed-trace.test.ts`):
  true exit 0, 4/4 tests; 19 `[alm02c4-w1-row]` rows extracted from raw stdout →
  `rows-c5-w4.jsonl` (sha256 `9bc3668b07d3…`); 19/19 frozen keys; rows semantically
  identical to C4 capture modulo the owned temp dir (empty diff `rows-vs-c4-diff.txt`).
- E (compiled `dafny run --target:py alm02c2.correspondence-harness.dfy`): exit 0, signal
  null, timeout false, 10 lines, 9 `ALM02C2_ROW` rows, stdout sha256 `48794efc…`
  (independent raw re-run `e-raw-stdout.txt` matched). E denominator: 8 autonomous keys ×
  4 fields = 32 comparisons + F07.exact reconciliation (oracle starts 0 vs observed 1;
  requires explicitApprovals≥1 and compiled human=true).
- V (compiled C4 relation over generated trace input, `generatedTraceSha256` bound):
  exit 0, 19 relation rows, trace summary `19,true,8,8` (conserves C4 `19,true,8,8`),
  input sha = rows sha, stdout sha256 `b44a5613…`, every row withinBound=true,
  observed/permitted totals 8/8.
- T: 19/19 rows admitted; exact roster (16 parents + 3 extras), occurrence identity bound,
  policy sha bound, typed-projection fidelity.
- Normal: ok=true, cause=null, 24 checks; 12/12 sensitivity controls rejected by intended
  cause through same path on copies of fresh evidence: X01→V_within_bound:C3-AP2.decline,
  X02→T_type, X03→T_duplicate_or_decode, X04→E_extra_oracle_row,
  prepare-count→T_projection_fidelity, reserve-true→T_projection_fidelity,
  subject-drift→subject_blob_drift, child-substitution→child_substitution,
  child-nonzero→child_receipt_invalid, child-partial→V_missing_or_extra_relation_row,
  foreign-approval→T_occurrence_identity, missing-Learn-reserve→
  V_within_bound:C4-EX2.learn-reserve-refused.
- Frozen C2/C3 witness suites re-run: `alm02c2.w3.paired-panel` + `alm02c3.w2.approval-capture`
  8/8 passed, exit 0.

## W5 — local vs host gates, seal, ledger state

Local (diagnosis support, on committed HEAD `4a63f2428`): scoped Biome (root) on 5
qualification TS files exit 0; scoped Biome (apps/vscode) on witness test exit 0;
`bun test ./factory/scripts/repository-hygiene.test.ts` 9 pass / 0 fail exit 0;
`bun run --cwd apps/vscode check-types` exit 0 (protos + tsc + compat + webview app/node),
no tracked drift.

Actual host verification (`request_verification`, canonical executable children):
`repository-hygiene` → verdict **verified**, cause executed_check, receiptId
`executable-evidence:cmd_myae8za6u2xz9lvn`; `extension-typecheck` → verdict **verified**,
cause executed_check, receiptId `executable-evidence:cmd_myae94owdqm9jubh`. Subject at
request time `4a63f2428` / tree `51b9dbf91…` (host returned only verdict/cause/receiptId;
no unexposed field is claimed).

Ledger state at reporting: verified 2 (both canonical host children); attested 3 (W1/W2,
W3, W4); `c5-final-seal` attested by this report; `root` remains for final attestation.

Seal: `SHA256SUMS` (non-self-referential; every entry verified against worktree AND
committed Git blob at FINAL_HEAD). Clean final evidence-only HEAD.

## Residual / honesty classification

- SOURCE_QUALIFICATION: complete on the recorded qualifying subject with the evidence above.
- HOST_TERMINAL_SETTLEMENT: both canonical executable children host-verified; root
  attestation attempted after this evidence commit; if the host returns
  `unresolved_children` naming already-verified children (the C4 defect), the exact ledger
  state is recorded below without re-opening settled children.
- Not executed / not claimed: live dogfood, model adoption, OS process starts other than
  qualification tools, packaging/VSIX/install/push; WAIT_REDUCTION not measured.

## Terminal host settlement (recorded after the seal commit)

The root `attest_completion` was attempted at ledger revision 414 after all evidence was
durable and was **refused** with `unresolved_children:root`, `blockedBy:
["repository-hygiene", "extension-typecheck"]` — the two canonical children that are
themselves host-verified (`verifiedCount: 2`). The same refusal recurred at the same
revision with no state change; no further retry was made and no forced transition,
re-open, assurance downgrade or alias was attempted. Full record:
`w5/ledger-terminal-state.md`. Classification: SOURCE_QUALIFICATION complete;
HOST_TERMINAL_SETTLEMENT unresolved by the host (bounded D2 residual: host TWL root
completion contradiction, external host action required). Terminal D1 is not claimed.
