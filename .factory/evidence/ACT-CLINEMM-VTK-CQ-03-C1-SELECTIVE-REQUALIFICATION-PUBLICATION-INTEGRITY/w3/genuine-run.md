# W3 — Genuine single-subject qualification (REAL_PRODUCTION_SEAM, not a fixture)

## Selected subject and route

- SUBJECT=vtk-kernel.renewal-budget (existing registered, supported gate-kernel route; lowest-cost route)
- SCOPES: declared `RENEWAL_BUDGET_PROOF_RECEIPT`; required `BASE_PROOF_QUALIFICATION`,
  `EXECUTABLE_QUALIFICATION`, `FINAL_COMPOSED_QUALIFICATION`
- ROUTE: `tools/formal-verification/qualify.sh --kernel renewal-budget` (fixed repository-owned argv)
- PRIOR STATUS (committed, observed): UNKNOWN, reasons `LEGACY_UNRECORDED_REQUIRED_INPUTS` +
  `TOOLCHAIN_IDENTITY_INCOMPLETE`, readiness REGISTERED. No genuine supported STALE subject existed
  (all six STALE subjects are unsupported gate targets), so the genuine transition is UNKNOWN → CURRENT.

## Execution subject

- EXECUTION_SUBJECT_HEAD=b0108faa9bb9615b846db095f4d13f70e23db74e
- EXECUTION_SUBJECT_TREE=4388c5a50d54e464a9cd28f6a796d29199cb7b0a
- Clean tracked worktree at that commit (git status --short empty before the run).

## Command (one attempt, no retry, no manual substitute)

    PATH=/opt/homebrew/bin:$PATH XDG_CACHE_HOME=/tmp/cq03c1-nixcache \
    /opt/homebrew/bin/bun tools/formal-verification/status/selective-requalify.ts \
      --execute --select vtk-kernel.renewal-budget \
      --receipt-dir .factory/evidence/ACT-CLINEMM-VTK-CQ-03-C1-SELECTIVE-REQUALIFICATION-PUBLICATION-INTEGRITY/w3

- CLI exit: 0, reported stage `CANDIDATE_PREPARED` (committedAcceptance=false)
- Invocations: 1 (exactly one)
- Gate: `tools/formal-verification/qualify.sh --kernel renewal-budget` inside the pinned devShell
  (`nix develop --offline path:./tools/formal-verification`)
- Gate exit: exitStatus=0, signal=null, timedOut=false
- Gate stdout/stderr: `gate-stdout.txt` / `gate-stderr.txt` (raw)
- Raw report: `report-w3.json`; plan: `plan-w3.json`; stage: `stage-w3.json`; `gate-exit.txt`

## Acceptance binding (from the ACCEPTED outcome — not from a fixture)

- ACCEPTANCE_ID=ACC-CQ03-RENEWAL-BUDGET-4c934ed61388
- RECEIPT_PATH=.factory/evidence/ACT-CLINEMM-VTK-CQ-03-C1-SELECTIVE-REQUALIFICATION-PUBLICATION-INTEGRITY/w3/vtk-kernel.renewal-budget.4c934ed61388.qualify-receipt.json
- RECEIPT_SHA256=4c6c5b12563394ddcc2fdf051508936e64d0134ae71d8cffa2f6b2128c1cdb64
- INPUT_FINGERPRINT=aac51d2a01a1faf227148141b883c0523403582737005164a5564a1a1bfe533c
- qualifiedSubjectCommit=b0108faa9bb9615b846db095f4d13f70e23db74e
- qualifiedSubjectTree=4388c5a50d54e464a9cd28f6a796d29199cb7b0a
- acceptanceStage=INDEX_PUBLISHED (working tree; committed CURRENT is a separate re-evaluation)
- supersedesAcceptanceId=null (no previous active acceptance for this subject)
- Observed receipt identity: schema `vtk-gate-receipt-v2`, verdict PASS, dafny 4.11.0, z3 4.16.0,
  node v22.22.3, bun 1.3.14, lemmascript 0.6.21.

## Post-run / pre-publication conservation (F1, observed)

- postRunConservation = { ok: true, reasons: [] } → HEAD/tree unchanged, tracked tree clean, and every
  registered required input recorded by the receipt equalled the committed blob at the executed subject.
- indexCustodyProbe passed immediately before publication (live index bytes == evaluated snapshot index).

## Publication commit and committed re-evaluation

- PUBLICATION_COMMIT=e7bd8c7007ca04590a2b7176ee069149d9d118b1
- PUBLICATION_TREE=e43b5357302a8ceb6700d020e0c94722b499b167
- Committed snapshot re-evaluation (`freshness-status.ts` over `e7bd8c70`):
  vtk-kernel.renewal-budget = CURRENT (`RENEWAL_BUDGET_PROOF_RECEIPT`), no reasons, selected from
  `ACCEPTED_INDEX_ENTRY` ACC-CQ03-RENEWAL-BUDGET-4c934ed61388.
- Inventory: CURRENT 1→2, UNKNOWN 13→12, STALE 6 (unchanged), NOT_QUALIFIED 1 (unchanged).
  Only `vtk-kernel.renewal-budget` changed (see w4/inventory-before-after.json).

## Genuine repeat invocation (REUSE, no churn)

Same CLI, same subject, on the COMMITTED evidence successor e7bd8c70:

- exit 0, stage `REUSE_CURRENT`, invocations=0, changes=0
- receipt SHA-256 and index SHA-256 identical before/after (`w3/repeat-before.sha` vs
  `w3/repeat-bytes-conservation.sha`; `REPEAT_BYTES_UNCHANGED=YES`)
- raw: `w3/repeat-run.out`

## Editor-auto-approval conservation control

ACC-CQ02C1-EDITOR-AUTO-APPROVAL-001 (receipt SHA-256
b66afb3e1ee0a1d99701f0427df5bcacd8ba372c6bd15d0c60f8b8c7234d43ef) remains CURRENT, still selected from
`ACCEPTED_INDEX_ENTRY` at its unchanged receipt path; its index entry is byte-preserved in the published
index (the successor was appended, existing entries untouched). No legitimately changed input was observed
for that subject: its receipt's recorded input closure still matches its qualified subject.

## Exclusions / not claimed

- No composed/adversarial assurance beyond the gate's own scope is claimed.
- Automatic requalification remains explicit single-subject only; batch execution is NOT supported.
- Gate-target subjects and VTK-10 compiled scope are NOT covered by this witness:
  VTK-10's source qualification remains historically V3 and its compiled-scope freshness remains
  UNKNOWN/unobservable (`ARTIFACT_INPUT_UNOBSERVABLE`), unchanged by this ACT.
- No genuine STALE → CURRENT transition was executed (no supported STALE subject exists).
