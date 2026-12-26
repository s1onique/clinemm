# ACT-CLINEMM-ESPC-03-C1-C14-C1-STALE-FIXTURE-AND-RESIDUAL-CORRESPONDENCE-EVIDENCE-CLOSURE-01

Disposition: **D1 — ESPC03_C1_C14_C1_FIXTURE_AND_CORRESPONDENCE_EVIDENCE_CLOSED_CQ_CONSERVED**
(CLOSED_CLEAN for this bounded residual only)

Epic ESPC-03 / C1 — bounded test/evidence closure only. NO production, formal,
registered-input or accepted-receipt change.

## What C1 changed

Path | Kind
--- | ---
`tools/formal-verification/status/selective-requalify.espc.test.ts` | bounded test fixture fix (test-only, outside the 564-input closure)
`.factory/evidence/ACT-CLINEMM-ESPC-03-C1-C14-C1-STALE-FIXTURE-AND-RESIDUAL-CORRESPONDENCE-EVIDENCE-CLOSURE-01/**` | additive C1 evidence root (this root)

Nothing else. No production/runtime file, no proof input, no registered runner,
no package manifest or lockfile, no accepted index, no C14 evidence byte.

## W1 — stale post-publication fixtures (genuine RED → bounded GREEN)

- Baseline RED reproduced at ENTRY before any edit: focused `W3b-09` failed with
  `Expected: "UNKNOWN"` / `Received: "CURRENT"` (line 336, exit 1). Test-only RED,
  not a production defect: the released case evaluated the LIVE post-publication
  accepted index as if it were the historical predecessor and asserted the obsolete
  owner-mismatch applicability code.
- W3b-11 was confirmed as wrong-fixture coverage (it passed while tampering the new
  C14 row), corrected to tamper the HISTORICAL predecessor tuple.
- Fixture correction: the historical predecessor row is read from the IMMUTABLE
  committed index blob at `QUALIFYING_HEAD 2f8630b0ae9c13f5810eaee50cbb971b7cf591a6`
  and ONLY the ESPC subject row is substituted, in memory, over the real committed
  snapshot. No index byte written.
- W3b-09 (historical): status UNKNOWN (not CURRENT), action ACQUIRE_EVIDENCE,
  baseline.selection.source REFUSED, acceptanceId 54911181481b, EXACTLY 2 selection
  reasons (ACCEPTED_RECEIPT_INPUT_CLOSURE_INCOMPLETE detail 54911181481b;
  ESPC_BINDING_ACCEPTANCE_NOT_INDEXED detail espc02.epistemic-progress-authority);
  with the authoritative evaluated historical index → RUN_CANDIDATE /
  willExecute=true / SELECTION_RUN_SELECTED_UNKNOWN_UNDERSTOOD (fixture-only, nothing
  accepted or executed); without index context → DIAGNOSE / willExecute=false /
  SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD.
- W3b-09b (new explicit post-publication positive): the LIVE C14 row (32773f95ab24 /
  receipt d3c43d42… / fingerprint b191bad5… / supersedes 54911181481b) is CURRENT,
  action REUSE, selection.source ACCEPTED_INDEX_ENTRY, plan REUSE / willExecute=false /
  reasons exactly ["SELECTION_REUSE_CURRENT"], and no subject entry willExecute — a
  plan with execute intent is NOT execution and requests no candidate.
- W3b-11 (historical tamper + isolated tuple-authority guard): coherent tampered
  historical fixture → UNKNOWN/DIAGNOSE/no execution; intact historical refusal
  observation + only the supplied evaluated tampered index tuple → DIAGNOSE /
  willExecute=false (the guard withdraws the admission on the altered tuple alone).
- Suite: focused 2 pass; full affected suite **12 pass / 0 fail / 112 expect()**
  (was 10 pass / 1 fail). No skip, no weakened assertion.

## W2 — per-branch P/R/G/M crosswalk (evidence-first)

- Complete crosswalk written: `W2-CORRESPONDENCE/CORRESPONDENCE-CROSSWALK.md`
  with 23 row headers covering P01–P07, M1–M7, G01–G08 groups, R21a/b, R22a/b,
  R23a–e, R24/Q07 and R04. Each row records seam, independently stated expected vs
  actual observed data, evidence class, artifact relative path + SHA256 + row
  pointer, and status.
- Classification: ESTABLISHED_BY_ACCEPTED_ARTIFACT for P01–P07, M1–M4, M6, R23a–e,
  R24/Q07, G01/G02, G05/G06, G07/G08. NEEDS_FOCUSED_EXISTING_WITNESS (absent from
  the accepted campaign) executed fresh: R21a/b(+M5), R22a/b(+M7 controls), R04,
  G03/G04 — all GREEN, labelled SUPPLEMENTARY (never a registered C14 phase).
  No row UNESTABLISHED.
- Focused runs: R21 2/2, R22 7/7, R04 5/5, G03/G04 8/8, all exit 0
  (`W2-CORRESPONDENCE/FOCUSED-RUN-LOG.md`).
- The 14 named semantic mutant rejections and the three frozen model hashes are
  recorded and mapped without mislabelling (MG01/MG02/MG03, MF01/MF02 preserved;
  MG03 mapped to P06_PotentialDecreases). P06 does not claim runtime liveness;
  R04 is deterministic incident-shaped, not LIVE.

## W3 — gates, seal, strict CURRENT conservation

- Host gates run fresh on the committed C1 subject and host-verified:
  repository-hygiene PASS (`executable-evidence:cmd_my4psdu83giwzwa1`),
  extension-typecheck exit 0 (`executable-evidence:cmd_my4ptwp68g1zvlh6`).
  See `W3-CONSERVATION/HOST-GATE-RECEIPTS.md`.
- Conservation: 564/564 registered inputs byte-identical at the C1 subject;
  committed delta 8 paths with **0** intersection with the 564 closure; accepted
  index SHA256 `8dacf8f3…` unchanged; C14 receipt SHA256 `d3c43d42…` unchanged;
  original C14 seal **87/87** verified; frozen models unchanged.
  See `W3-CONSERVATION/CONSERVATION-PROOF.md`.
- `SHA256SUMS` in this root seals every C1 evidence member (excluding the manifest
  itself); every checksum verified.

## Post-publication verification (recorded separately, not a self-referential commit hash)

The actual FINAL_HEAD is discovered only AFTER the seal commit. The strict
CURRENT read is a read-only post-publication result retained in the ledger
attestation and tool observation, not baked into this file:

`bun tools/formal-verification/status/freshness-status.ts --ref FINAL_HEAD --subject espc02.epistemic-progress-authority --strict --require espc02.epistemic-progress-authority --human`

Required and observed: exit 0, CURRENT, MATCHED / COMPLETE_WHOLE_FILE, 564
registered inputs, action REUSE, same accepted ID
ACC-CQ03-ESPC02-EPISTEMIC-PROGRESS-AUTHORITY-32773f95ab24, clean worktree.
No `--execute` and no canonical requalification was run.
