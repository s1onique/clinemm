# W3 — Formal and executable qualification (ACT-CLINEMM-AA-05-01)

Everything below was **re-executed on this subject** (`3619c8fa7` / tree `8b59c848e`).
No historical receipt was substituted for a current one and no proof bypass was used.

## Incumbent Dafny producer (authority-conservation / baseline-relative model family)

`AA02C5_FORMAL_RECEIPT=w3/aa02c5-formal-verify-receipt.json bun tools/formal-verification/verification/aa02c5.formal-verify.ts`

| Field | Observed |
| --- | --- |
| Toolchain | Dafny **4.11.0** (repo-pinned; `--version` recorded in the log) |
| Model | `tools/formal-verification/verification/aa02c5.baseline-relative-conservation.dfy` sha256 `e43285864217f9fc80a04c566cb33ab6c0b3caeba13dc3c48d63d9e771f37e14` |
| Producer | `aa02c5.formal-verify.ts` sha256 `6d012feb63d3fbc34702833548c94b1ee72da04c99b7f3eb8b5499e64a05964d` |
| Predecessor models | `aa02c3c4.residual-opaque-authority.dfy` `e9bbb6f6…` and `aa02c3c4c1.diagnostic-lifecycle.dfy` `187ea097…` — byte-identical, `predecessorMismatch=0` |
| Verify | EXIT 0, **VERIFIED=32 ERRORS=0 TIMEOUTS=0** |
| Audit | EXIT 0, **AUDIT_FINDINGS=0** |
| No-bypass static scan | **CLEAN** (assume / axiom / `{:verify false}` / expect / bodyless scanned) |
| Obligation / witness roster | successor 19 (missing 0), witnesses 6 (missing 0) |
| Receipt subject | `subjectHead=3619c8fa73c672a11318924dc6c3cb6624742c6d`, `subjectTree=8b59c848e4b5b5af7cb7260a8d3d538dfdd2ff0c` |
| Result | `AA02C5_FORMAL_VERIFY=PASS` |

The model family covers the exercised authority/lifecycle boundary: authority conservation
(H1/H2), representation invariance (H3), revocation / owner invalidation / exactly-once /
stale-replay (H4), publication-is-not-admission, containment obligation at admission and no
silent downgrade (H5), plus the invalid-control lemmas (NC5–NC8).

## Executed model–production correspondence (fresh)

1. Oracle harness executed: `dafny run --target js verification/aa02c5.correspondence-harness.dfy`
   from `tools/formal-verification` (EXIT 0; `bun`-independent, node 22.22.3) ->
   `w3/aa02c5-model-oracle-rows.txt`, **15 `AA02C5_ROW` lines**
   (12 paired corpus rows carrying the observed historical comparator observation + 3
   comparator-perturbation rows). The .NET target remains unavailable in this environment; the
   JS target is the incumbent procedure (same as C5).
2. Fresh production receipts for the C5 corpus on this subject:
   `w3/paired/current-04156c8f3.json` (label `aa05c1-c5corpus-current-3619c8fa`; the file name
   is the incumbent check's fixed convention, identity inside the JSON) and the preserved
   historical comparator receipt `w3/paired/baseline-2767b0f37.json`.
3. Fresh L5/L6 composed-lifecycle measurements on this subject (incumbent C5 suite, 6/6 PASS):
   `w3/w3-l5l6-composed-lifecycle.log`.
4. Check: `bun tools/formal-verification/verification/aa02c5.correspondence-check.ts <oracle> <paired> <l5l6log>`
   ->

| Output | Value |
| --- | --- |
| ORACLE_ROWS_PARSED | 15 |
| ROWS_COMPARED | 12 |
| PERTURBATION_PAIRS | 3 |
| L5L6_TAGS | L5_CONTROL, L5_REVOKE, L5_OWNER, L6_STALE_RESPONSE, L6_DUPLICATE_ASK, L6_DUPLICATE_ASK_AFTER_REPLAY, RETAINED_ASK_I2 |
| NEGATIVE_CONTROL | **DETECTED** (a deliberately wrong oracle claim is rejected) |
| ORACLE_SHA256 | `9bae722b3be2a482bbace1cc7236416aab72a656f209c02dbf951c2f84d7b355` |
| L5L6_LOG_SHA256 | `3cca0adff501f890e06438c1c28a80987b6e6efe0025b3eb42f0d56c75a27832` |
| Result | `AA02C5_CORRESPONDENCE=PASS` |

## Honest limitations of this W3 result

- The Dafny model is a model of the observed decision/authority/lifecycle seam, **not** a whole
  Bash grammar/effect verifier and **not** a kernel proof.
- No new lemma was added and no new-capability proof is claimed: this ACT adds **no capability**.
  The successor proof obligations for AA-05-02/03 are recorded below, not discharged here.
- The composed measurements are intercepted-executor `mandatorySeatbeltExecution` observations —
  containment obligation **presence**, not OS kernel enforcement. Live kernel confirmation
  remains unavailable from inside this session's nested containment (inherited AA-04-01 limit).
- The historical comparator receipt is the preserved C5 one (VSIX bytes unavailable); no
  historical ALLOW is used as security ground truth.

## Mandatory successor proof contract (AA-05-02/03) — recorded, not discharged

AA-05-02/03 must include: (a) verified Dafny authority conservation; (b) **no redundant
publication for an independently established authorized operation**; (c) preservation of
genuine approval and denial; (d) no stale or duplicate admission; (e) containment conservation;
(f) executed model–production correspondence for any new lemma. It must not infer zero prompts
from model-only counts and must not equate OS sandbox existence with user consent. Real macOS
product/artifact validation and isolated OS witnesses are separately required in AA-05-04.
