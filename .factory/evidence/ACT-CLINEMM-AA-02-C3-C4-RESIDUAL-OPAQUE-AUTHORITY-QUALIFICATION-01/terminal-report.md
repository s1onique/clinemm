# ACT-CLINEMM-AA-02-C3-C4-RESIDUAL-OPAQUE-AUTHORITY-QUALIFICATION-01

ACT_ID=ACT-CLINEMM-AA-02-C3-C4-RESIDUAL-OPAQUE-AUTHORITY-QUALIFICATION-01
TERMINAL_DISPOSITION=D2 AA02_C3_C4_PARTIAL_QUALIFICATION
ENTRY_HEAD/TREE=22cc86ef2737996b7677b0bcfe25db0df7a44b14 / 21e85f2280095e071d1dc20d4c1393e69de627d4
QUALIFYING_COMMITTED_SUBJECT_HEAD/TREE=c038aa3019884107f501910c3ab907773ddbeceb / eb0f19a7f8d7d2c036a59aaa81373a858f57cd88

INCIDENT_BUILD_IDENTITY_AND_CUSTODY=

- Runtime build identity (capture.attach.v1 in
  `clinemm-v2-21e72d19-mxxu6l0w.jsonl`): `clineVersion=4.1.26-22cc86ef2`,
  `runtimeInstanceId=J1NC42SDQM`. The incident session's own `pwd` /
  `git rev-parse HEAD` result returned
  `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` at
  `22cc86ef2737996b7677b0bcfe25db0df7a44b14` — the same subject identity as this
  ACT's ENTRY.
- Capture file: `/Volumes/UserData/Users/chistyakov/.vscodium-clinemm/user-data/User/globalStorage/s1onique.clinemm/runtime-diag/clinemm-v2-21e72d19-mxxu6l0w.jsonl`
  (2356 lines, read-only observation; NOT copied into the repository).
- Incident session: `1797891575022_mfi0s` (read-only; raw messages not committed).
- Predecessor evidence verified present and untouched: `AA-02-C3-C3-C1`,
  `AA-02-C3-C2-C1`, `AA-02-C3-C1`, `AA-02-C2`, `AA-02-C2-C1`. No predecessor
  file was modified; no protected stash was touched (`stash@{0}` preserved).

PREDECESSOR_EVIDENCE_CUSTODY=.factory/evidence/ACT-CLINEMM-AA-02-C3-C3-C1-STATIC-ARGUMENT-AUTHORITY-FORMAL-LIFECYCLE-CLOSURE-01/, ACT-CLINEMM-AA-02-C3-C2-C1, ACT-CLINEMM-AA-02-C3-C1, ACT-CLINEMM-AA-02-C2, ACT-CLINEMM-AA-02-C2-C1 — present and byte-untouched at ENTRY (verified before any edit); no protected stash touched; frozen predecessor evidence preserved.

SELECTED_SAME_WORKSPACE_OCCURRENCES_AND_CORRELATION=

| Witness | correlationId | toolCallId | messageTs | local | batch |
| --- | --- | --- | --- | --- | --- |
| I1 | X8G39YYZBX | chatcmpl-tool-b57c347dce079a25 | 27 | 01:19:54 | 4 members, all `cd <ws> && ...` inspection |
| I2 | BYZR126GZ9 | chatcmpl-tool-b60a86277277c2d1 | 39 | 01:20:09 | 5 members, `cd ... && shasum -a 256 -c SHA256SUMS 2>&1 \| tail`, checksum |

Third screenshot (01:19:46) is `FRT9HK7XAV` / `chatcmpl-tool-b9c7ae2a2da635d0`
(messageTs 15): the broader inspection whose members also address
`clinemm-fourth` and `deepseek-harness`. OPTIONAL CONTEXT only; it is not the
governing cause of I1/I2.

OBSERVED_SAMPLING_DENOMINATOR=The supplied snapshot (15 run_commands decisions,
9 ASK, 6 ALLOW, 9 manual card publications) is an instant sample, not a session
denominator. The capture holds 65 `hostDecision.compose.v2` rows across the
sampled runtime; per-row attribution below is limited to the two witnesses.

## W0 — causal classification on the REAL seam (no shell spawn)

Test: `apps/vscode/src/sdk/__tests__/act-clinemm-aa-02-c3-c4.residual-opaque-authority.test.ts`
transcribes the incident command text onto a disposable fixture and drives the
REAL seam (`buildPathAuthorityEvidence` -> `getCommandHostAuthorization` ->
`resolveSessionHostAuthorization(ALL)` -> `applySeatbeltAuthorityEnvelope(seatbelt-experimental)`
-> real `MvdanShHelper` -> `evaluateCommandToolApprovalWithPlan`).

Aggregate for BOTH witnesses: `ask / host_mode_all_opaque_authority_indeterminate`,
`mandatorySeatbeltExecution=false` with `parserComplete=true`,
`pathAuthorityOk=true` — exactly the observed incident decision and source.

W0_RED_OR_CAPTURE_INSUFFICIENT=Not applicable: the exact incident requests were
recovered from the operator-authorized local capture and reproduced on the real
seam. No instrumentation was added.

Per-member (governing) outcomes:

- I1 member[0] `cd ws && git merge-base ... || echo ...; git log ...; echo ...; ls ... 2>&1 | head -60` -> **ask**
- I1 member[1] `cd ws && ls ... 2>/dev/null | head -80; echo ...; ls .factory/acts/ | grep -i -E 'DHP|HAR'` -> **ask**
- I1 member[2] `cd ws && ls .factory/evidence/ | grep -i -E 'DHP|HAR|CHP'` -> **allow** (`risk_v2_structured_promotion`)
- I1 member[3] `cd ws && ls .../dsh/ && echo '---' && head -c 2000 .../pins.dsh.json` -> **allow**
- I2 member[0] `cd ws/.factory/evidence/ACT-CLINEMM-DHP-01 && shasum -a 256 -c SHA256SUMS 2>&1 | tail -15` -> **ask**
- I2 member[1] same shape on the HAR-01 evidence dir -> **ask**
- I2 member[2] `cd ws && shasum -a 256 <6 files>` -> **allow**
- I2 member[3] `cd ws && cat .../raw/inventory-hashes.txt` -> **allow**
- I2 member[4] `cd ws && git status --short; echo ...; git diff --cached --stat; ...` -> **allow**

GOVERNING_MEMBER_AUTHORITY_AND_CAUSAL_DISCRIMINATOR=
Two authority classes are NOT established; each is isolated by an executed
ablation on the SAME authority context (row `AA02C3C4 W0 DISCRIMINATOR`):

1. **Non-authority-neutral redirect (`2>&1`).** `isAuthorityNeutralStderrDiscard`
   blesses only `fd=2`, `op=">"`, `path="/dev/null"`, static target. `2>&1` is a
   dup, so `classifyRedirect` returns `redirect-non-sensitive-write`; the leaf
   carries a non-`no-rule-match` ASK source, so `stmtModeAllAuthorized` refuses
   promotion. Discriminator: `CTL_I2_0_exact = ask` vs
   `ABL_I2_0_no_2>&1 = allow / risk_v2_structured_promotion`.
2. **cwd composition not a single `&&`-chain.** With a parser-proven absolute
   `cd` transition AND R0 read-only path-bearing leaves (`host_safe_ls`),
   `cwdCompositionEligible=false` (multi-statement `;`, `||`, pipe) refuses
   promotion. Discriminator: `CTL_I1_1_exact = ask` vs
   `ABL_I1_1_semicolons_to_and = allow / risk_v2_structured_promotion`.
   I1 member[0] carries BOTH refusals (`ABL_I1_0_no_2>&1` stays `ask`).

INCIDENT_DECISION_CLASSIFICATION_AND_SCOPE=
I1 and I2 are **correct ASK** under the frozen AA-02-C2/C3 authority contract.
The observed prompts are a legitimate permission requirement: not a parse
failure, not a false positive, not an authority-classification error. The
C3-C3 / C3-C3-C1 static-argument family is unaffected and remains closed. No
nick shell permission expansion, no broad allowlist, no opaque default-ALLOW
and no new eligibility is asserted or implemented. No false prompt was
corrected, and no friction-free claim is made.

NECESSITY_ABLATION_IF_APPLICABLE=Executed discriminator rows above (test-only,
isolated; the live policy is unchanged).

PRODUCTION_DELTA_OR_NONE=NONE. No production file was modified. The residual W0
finding that is NOT closed here is a DIAGNOSTIC one: the surfaced ASK reason is
the generic AA-02-C2 text ("opaque shell composition cannot establish workspace
resource authority under mode ALL") although the structured analysis holds the
exact governing refusal class and the workspace path authority IS bound+OK.
Correcting that surfaced reason is a diagnostic-surface change (it needs the
per-leaf refusal class surfaced from the structured analysis); it is named as
the D2 reopen condition below and was not implemented without that surfacing.

## W2 — mandatory Dafny proof qualification

- Model: `tools/formal-verification/verification/aa02c3c4.residual-opaque-authority.dfy`
  (sha256 `e9bbb6f6aad22acf1084a5e1b3d1b729a04bbbe9568cf6219157136f6168ab1d`).
- Harness: `tools/formal-verification/verification/aa02c3c4.correspondence-harness.dfy`.
- Producer: `tools/formal-verification/verification/aa02c3c4.formal-verify.ts`.

DAFNY_MODEL_PROOF_AUDIT_NONVACUITY=`dafny 4.11.0 verify`: **42 verified, 0 errors,
0 timeouts** (0 warnings); `dafny audit`: **0 findings**; no-bypass static scan
**CLEAN** (no `assume`, `{:axiom}`, `{:verify false}`, `expect`, `extern`,
bodyless declarations). Roster: 23 REQUIRED lemmas present (missing 0), 6
REQUIRED non-vacuity witness methods present (missing 0). Obligations A
(authority conservation: A1/A1b/A1c/A2), B (indeterminate evidence: B1/B2/B3),
C (composition: C1/C2/C3), D (lifecycle conservation: D1..D5), E (containment:
E1/E2/E3), F (diagnostic non-interference: F1/F2/F3); proof-sensitivity negative
controls NC1 (parse-completeness fallacy rejected) and NC2 (aggregate ALLOW
impossible with an ASK member); witnesses WitnessA..WitnessF.

EXECUTED_FORMAL_CORRESPONDENCE_AND_NEGATIVE_CONTROL=The harness was translated
with verification enabled and EXECUTED (`bun`), emitting 22 produced oracle rows
(`correspondence/model-oracle-rows.txt`): 10 AA02C3C4_REQ, 4 BATCH, 6 LIFE, 2 NC.
`apps/vscode/src/sdk/__tests__/act-clinemm-aa-02-c3-c4.formal-correspondence.test.ts`
compares those rows against the REAL production seam: **22/22 passed, 0 skipped**,
including exact kind+source matches for `I2_REDIRECT_EXACT` / `I2_NO_REDIRECT` /
`I1_MULTISTMT_EXACT` / `I1_SINGLE_AND_CHAIN` / `I1_PROMOTED_MEMBER` /
`HARD_FLOOR` / `MANUAL_MODE` / `ALL_NON_OPAQUE` / `PARSE_INCOMPLETE` / `WRAPPER`,
the four batch rows (including the two incident batches), the six lifecycle rows
(ASK admits 0 without operator authorization; ALLOW admits 1 and carries
containment 2; revocation/owner invalidation admit 0; relabelling changes
nothing) and the NC rows. Comparator negative control included (test
"COMPARATOR NEGATIVE CONTROL"). Model-only fields are declared honestly:
`published` / `distinctWaits` are model values; the real coordinator publication
count for these witnesses was observed in the incident trace (one
`approval.ui.published.v2` per ASK occurrence) and is not re-measured here. No
model-to-OS containment equivalence is claimed.

Fresh evidence in this root: `raw/gate-04-formal-verify.log` (producer PASS),
`formal/formal-verify-receipt.txt`, `formal-verify-receipt.json`,
`correspondence/fresh-harness-receipt.log` (harness verify 2 verified / translate
exit 0 / `bun` run exit 0 / artifact sha256
`25a46946c4b7107aab72b2f3f0e75501d7d045d6a25b1f225f15e0caa58d175a`),
`correspondence/model-oracle-rows.run.txt` (22 rows, byte-identical to
`correspondence/model-oracle-rows.txt`), `correspondence/correspondence-vitest.json`
and `correspondence/correspondence-vitest.log` (22 total / 22 passed / 0 failed /
0 skipped), `raw/gate-05-w0-residual-opaque-authority.log` (W0 incident trace +
discriminator, 2/2 passed).

AUTHORITY_SCOPE_AND_CONTAINMENT_CONSERVATION=No production source byte changed
(PRODUCTION_DELTA_OR_NONE=NONE); no new eligibility, allowlist, opaque
default-ALLOW or heuristic was added. W1-P: independently authorized
workspace-local inspection fixtures retain incumbent ALLOW with the Seatbelt
obligation (`I1_PROMOTED_MEMBER`, `I1_SINGLE_AND_CHAIN`, `ALLOW_ONLY_BATCH`,
`ALLON_NON_OPAQUE` = allow/risk_v2_structured_promotion; `ALLOW_AUTO` production
observation `approved=true`, `mandatorySeatbeltExecution=true`). W1-U: missing or
indeterminate authority keeps ASK regardless of parse completeness/path
evidence/UI mode label (`PARSE_INCOMPLETE`, `WRAPPER`, `MANUAL_MODE`,
`HARD_FLOOR`, both incident witnesses = ask). W1-N: hard-deny dominates
(`DENY_MIXED_BATCH` = deny/host_hard_deny), revocation and owner invalidation
admit 0, parse-completeness fallacy rejected (NC1), aggregate ALLOW impossible
with an ASK member (NC2). W1-C: containment is conserved separately from
authorization (model E1/E2/E3; production `mandatorySeatbeltExecution=true` on
allowed rows); NO OS-enforcement equivalence is claimed from interception.

REAL_HOST_COORDINATOR_EXECUTOR_LIFECYCLE_WITNESSES=Evaluated at the REAL
evaluator seam with the real `MvdanShHelper` and the real
`evaluateCommandToolApprovalWithPlan` (+ `resolveSessionHostAuthorization`,
`applySeatbeltAuthorityEnvelope`), no shell spawn: the genuine ASK occurrence
yields `approved=false` and admits nothing; the promoted ALLOW occurrence yields
`approved=true` with `mandatorySeatbeltExecution=true`. The six lifecycle rows
(ASK without operator authorization admits 0 / publishes 1 / waits 1; operator
authorization admits 1 with containment 2; revocation admits 0; owner invalidation
admits 0; ALLOW auto admits 1 with containment 2 and 0 publications; presentation
relabelling changes nothing) are MODEL-produced rows compared against the seam,
not an independently re-measured real coordinator/executor lifecycle. A real
coordinator/admission lifecycle witness beyond the evaluator seam remains OPEN
(see REMAINING_SCOPE_AND_REOPEN_CONDITION).

MANUAL_UI_PUBLICATION_AND_PHASE_COUNTS=Observed in the incident trace: 9 manual
card publications for 9 ASK decisions (1 per ASK occurrence) within the sampled
15 run_commands decisions (6 ALLOW, no card). Raw UI phase writes vs distinct
committed phases were NOT independently re-measured in this ACT; model values
(ASK published=1 distinctWaits=1; ALLOW published=0 distinctWaits=0) are model
values only. No zero-wait claim is made for a legitimate ASK; a completed
rejected result is not counted as an admitted terminal result.

## Executed gates on the qualifying subject

EXACT_SUBJECT_REGRESSION_GATES=

- `raw/gate-00-subject.log` — SUBJECT_HEAD `c038aa3019884107f501910c3ab907773ddbeceb`,
  tree `eb0f19a7f8d7d2c036a59aaa81373a858f57cd88`, evidence-root untracked.
- `raw/gate-01-repository-hygiene.log` — PASS exit 0 (24294 tracked paths, 0
  ephemeral root fixtures, 0 non-portable tracked paths).
- `raw/gate-02-extension-typecheck.log` — exit 2 with **21 pre-existing baseline
  errors** (`haa0403c6*`, `haa0403c7*`, `dispatch-attribution-runtime.ts`:
  missing `observeSubmittedRequestLineage` / `finalRepresentationRelation` /
  `submitted` / `FinalClientRepresentation`). 0 errors in any ACT file
  (grep `c3-c4` in the log = 0). All 21 are in files untouched since ENTRY
  (`git diff --name-only 22cc86ef2 HEAD` lists only the 5 ACT files).
- `raw/gate-03-aa02-regression.log` — exit 0: 7 files passed / 5 oracle-gated
  skipped; 53 tests passed / 93 skipped, 0 failed (includes the new C3-C4
  residual-opaque-authority suite).

## Ledger settlement

EVIDENCE_SHA256SUMS_VERIFICATION=SHA256SUMS in this evidence root covers every
evidence file (terminal report, formal receipts, correspondence oracle rows and
vitest report/logs, all raw gate logs) except SHA256SUMS itself; verified with
`shasum -a 256 -c SHA256SUMS` -> all entries OK after the evidence-only successor
commit tree was finalised. The committed evidence tree is byte-identical to the
verified one (no evidence file changed after verification).

FINAL_HEAD/TREE=the evidence-only successor commit on top of
QUALIFYING_COMMITTED_SUBJECT_HEAD=c038aa3019884107f501910c3ab907773ddbeceb /
eb0f19a7f8d7d2c036a59aaa81373a858f57cd88 (recorded in FINAL_HEAD.txt; a commit
cannot embed its own object id; the exact hash is reported at ACT closure).

LEDGER_SETTLEMENT=root attested (semantic); children: `repository-hygiene` PASS
(executable verification); `extension-typecheck` NOT passing on this subject
because of the pre-existing baseline errors recorded above (0 ACT-owned).

ARTIFACT_IDENTITY=NOT_PRODUCED
LIVE_QUALIFICATION=NOT_PERFORMED

REMAINING_SCOPE_AND_REOPEN_CONDITION=
D2. The bounded W0/W2 obligations are met on the committed subject; the mandatory
items still open are:
1. `extension-typecheck` cannot pass on this subject while the pre-existing
   baseline errors remain (they are unrelated to this ACT; needs a separate
   authorized repair).
2. The diagnostic-surface correction of the surfaced ASK reason (name the
   governing refusal class — non-neutral redirect vs cwd-composition
   ineligibility — instead of the generic AA-02-C2 text) is NOT implemented; it
   requires surfacing the per-leaf structured refusal class and a separate
   reviewed explanation-only change. Reopen condition: a bounded ACT that
   surfaces the governing refusal class with the F1/F2/F3 non-interference proofs
   re-run and the C3-C4 correspondence suite re-executed.
No new authorization policy, no shell permission expansion and no change to the
frozen latent ASK behaviour is proposed.

## Addendum (evidence-only)

- `raw/gate-06-repository-hygiene-final.log` — repository-hygiene re-verified on the
  committed working copy at HEAD `28414f8f37ca7fb64630251100e045af7274f7bb`
  (tree `42ff59f2ab660332ca17207efa775efcb5bcc226`, the evidence-only successor of
  QUALIFYING_COMMITTED_SUBJECT_HEAD): PASS exit 0, 24310 tracked paths, 0 ephemeral
  root fixtures, 0 non-portable tracked paths.
- SHA256SUMS regenerated to include this addendum log; `shasum -a 256 -c SHA256SUMS`
  re-verified OK after the addendum commit.
