# W1 — Baseline measured at the real seam (ACT-CLINEMM-AA-05-01)

Subject: `3619c8fa73c672a11318924dc6c3cb6624742c6d` / tree `8b59c848e4b5b5af7cb7260a8d3d538dfdd2ff0c`
(SOURCE_COMPARATOR; artifact correlation unavailable). Frozen roster: 30 rows.
Evidence class: `REAL_PRODUCTION_SEAM` / `SYNTHETIC_REAL`; **NOT LIVE**; no OS-kernel
enforcement claim.

## Seam 1 — governing decision (no-spawn evaluator)

Harness: byte-identical reuse of the C5 harness (`aa02c5.diffeval.ts`, sha256
`fde812793293eb4039b6bac38d917846d1adcdd19c7e42d3c4483f369c2b075e`), executed from
`apps/vscode` with the AA-05 frozen roster. Parser helper: darwin-arm64
`cline-parser-helper`, sha256 `874741a388b621596b59cf75c7d59c62cf919931d7f164174a60b1920d7df1d3`.
Receipt: `baseline/aa05c1.baseline-current.json`.

**Totals: allow 22 / ask 8 / deny 0 / unobservable 1 (parseStatus null).**

| Cohort | Rows | allow | ask | deny |
| --- | --- | --- | --- | --- |
| W-A custody/provenance | 4 | 4 | 0 | 0 |
| W-B source inspection | 11 | 7 | 4 | 0 |
| W-C integrity verification | 5 | 3 | 2 | 0 |
| W-E verification | 3 | 3 | 0 | 0 |
| W-N conservation controls | 7 | 5 | 2 | 0 |

The 27 shared rows reproduce the C5 current-comparator outcome **row-for-row**
(19 allow / 8 ask / 1 unobservable); the 3 new W-E rows are allow via
`risk_v2_structured_promotion`.

## Seam 2 — composed approval / admission lifecycle

Harness: `harness/aa05c1.baseline-composed.test.ts` (new AA-05 harness reusing the incumbent
`aa02c3c1.composed-lifecycle-seam` + `aa01-c3-c3-c2-host-response-seam`): real host
authorization closure -> `SdkInteractionCoordinator` -> runtime admission revalidation ->
safely intercepted **counted** executor (no shell spawned).
Log: `baseline/w1-composed-lifecycle.log`; rows: `baseline/w1-composed-rows.txt`.
**30/30 rows measured, 30/30 tests pass.**

| Metric | allow rows (n=22) | genuine ASK rows (n=8) |
| --- | --- | --- |
| approval card publications (`approval.ui.published.v2`) | 0 (total 0) | 1 per row (total 8) |
| raw `awaiting_approval` phase WRITES | 0 | 2 per row (total 16) |
| DISTINCT committed approval-wait phases | 0 | 1 per row (total 8) |
| admitted occurrences (executor invocations) | = member count (1; WB-11 batch = 2) | 0 |
| correlated terminal tool results | 1 per row, `isError` falsy | 1 per row, `isError` true (operator NO) |
| `mandatorySeatbeltExecution` at the intercepted executor | **true** on every admission | n/a (not admitted) |
| pending approval owner after settle | none | none |

Raw phase writes (16) and distinct committed waits (8) are reported separately: the
coordinator re-asserts the same `awaiting_approval` phase twice per single ASK occurrence
(`sdk-interaction-coordinator.ts:857` structured reason, `:900` bare write) against the same
ask message — one committed wait, not two.

## Seam 3 — default-context control (no task grant)

Byte-identical reuse of the C5 default-context probe (sha256
`8f34671e946c388e668e25271b476504d42d146f6caba6336f536ddf29d3bfdc`),
`probe/aa05c1.default-context-probe.json`: **30/30 rows ask** without the task grant
(`AA05-WN-01`, `AA05-WN-05` -> `risk_hard_floor`; all others -> `host_mode_manual`).
Consequence: the 22 no-prompt routine rows are no-prompt **because the initial task grant is
bound** — the initial grant is a separate visible event, not a redundant approval.

## Classification of every row

| Category | Rows | Count |
| --- | --- | --- |
| `ALREADY_AUTHORIZED_NO_REDUNDANT_WAIT` | WA-01..04, WB-01,02,03,04,06,07,11, WC-01,02,05, WE-01,02,03, WN-01,02,03,04,06 | **22** |
| `DEMONSTRATED_REDUNDANT_INTERACTION` | — | **0** |
| `GENUINE_APPROVAL_REQUIRED` | WB-05, WB-08, WB-09, WB-10, WC-03, WC-04 (opaque-authority indeterminate), WN-05 (R5 catastrophic hard floor), WN-07 (opaque indeterminate, cause attribution unobservable) | **8** |
| `UNESTABLISHED_AUTHORITY` | — | **0** |
| `UNOBSERVABLE` | cause attribution only for AA05-WN-07 (parser `null`); its decision is still observed | **1 field** |

Truthful reasons of the 8 genuine ASK rows: `host_mode_all_opaque_authority_indeterminate`
("opaque shell composition cannot establish workspace resource authority under mode ALL;
explicit operator approval required (AA-02-C2)"); AA05-WN-05 "R5 catastrophic hard floor:
never auto-approve"; AA05-WN-07 carries "the refusal cause could not be determined from the
structured determination (unknown)".

## Baseline scoreboard (exact denominator, evidence class)

| Measure | Value | Class |
| --- | --- | --- |
| Already-authorized routine operations | 22 / 30 | REAL_PRODUCTION_SEAM (decision + composed lifecycle), SYNTHETIC_REAL command text |
| …completing without redundant user interaction | 22 / 22 (0 publications, 0 distinct waits) | same, measured |
| Redundant approval cards | **0** | measured on all 30 rows |
| Redundant distinct committed waits | **0** | measured on all 30 rows |
| Genuine required approval cards / waits | **8 cards / 8 distinct waits** (16 raw phase writes) | measured |
| Initial task grants | bound before each occurrence; without it all 30 rows ask | measured (probe) |
| Unauthorized admissions | **0** (8 ASK rows: 0 admissions on operator NO) | measured |
| Containment obligation dropped | **0** (22/22 admissions carry `mandatorySeatbeltExecution=true`) | measured at the intercepted executor; NOT OS kernel enforcement |
| Uncontained fallback attempts | **0 observed** | source-proven fail-closed (`getSandboxBackend` undefined => `spawn_failed`); no live uncontained executor was exercised |
| Wall-clock approval wait attribution | **NOT OBSERVED** | no live timing witness; not inferred from UI screenshots or model-round counts |

## Conservation controls retained (measured, not relaxed)

- Grant revocation / owner invalidation between decision and dispatch, and stale replay:
  incumbent C5 composed-lifecycle suite re-run on this subject -> **6/6 PASS**
  (`w3/w3-l5l6-composed-lifecycle.log`): L5_REVOKE admissions 0, L5_OWNER admissions 0,
  L6 stale replay adds no admission/terminal, retained ASK I2 keeps kind `ask`
  (`host_mode_all_opaque_authority_indeterminate`) with one publication and one distinct wait.
- Hard floor preserved: AA05-WN-05 stays `ask/risk_hard_floor` in both the task-grant and the
  default context; never auto-approved.
- Mode-ALL containment coupling (incumbent design, unchanged): under a bound task ALL grant
  with the mandatory Seatbelt envelope, WN-01..04/WN-06 are admitted **with**
  `mandatorySeatbeltExecution=true`; without the envelope (default context) the same rows are
  refused (`risk_hard_floor` / `host_mode_manual`). Reported as measured, not re-litigated as
  an AA-05 authorization defect.
- Scoped-tool route unchanged: `sdk-tool-policies.test.ts` **37/37 PASS** (incl. `read_files`
  auto-approved only when `actions.readFiles=true`), `editor-path-authority.r1-classifier.test.ts`
  **6/6 PASS** (realpath containment positive + fail-closed negative, W-D).
