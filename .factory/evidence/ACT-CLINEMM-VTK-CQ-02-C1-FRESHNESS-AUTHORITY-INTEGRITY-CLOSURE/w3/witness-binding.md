# W3 — Genuine end-to-end CURRENT witness

## Selected subject and scope (least expensive real route)

- Subject: `vtk-kernel.editor-auto-approval` (`GATE_KERNEL`).
- Declared scope: `EDITOR_AUTO_APPROVAL_PROOF_RECEIPT`.
- Registered required scopes: `BASE_PROOF_QUALIFICATION`,
  `EXECUTABLE_QUALIFICATION`, `FINAL_COMPOSED_QUALIFICATION`.
- Entry point: `bash tools/formal-verification/qualify.sh --kernel editor-auto-approval`
  (the incumbent registered requalification entry).

## Qualified source subject (frozen)

| Fact | Value |
| --- | --- |
| Qualified subject HEAD | `56ed97478cfc0a2a56cb1973c44075e720e795a1` |
| Qualified subject TREE | `6c4c3aa50894448f1a600b86eebb6704207cb3a5` |
| Clean tracked worktree at run | yes (only foreign untracked residue present) |

## Observed selected toolchain identity (from the genuine receipt)

| Identity | Observed |
| --- | --- |
| dafny | `4.11.0` |
| solver kind | `z3` (observed by executing the binary) |
| solver version | `4.16.0` (== `GATE_PINNED_SOLVER_VERSION`) |
| solver path (context only) | `/nix/store/0zi7hwqgyplqa2acwrwpy3hlbrz1jgly-z3-4.16.0/bin/z3` |
| node | `v22.22.3` (major 22 == `GATE_PINNED_NODE_MAJOR`) |
| bun | `1.4.4` |
| lemmascript | `0.6.21` |
| pinned environment rev | `8c91a71d13451abc40eb9dae8910f972f979852f` |
| flake.lock whole-file sha256 | `28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8` |

Environment limitation (honest): `nix develop path:./tools/formal-verification`
cannot run here because `~/.cache/nix` is read-only (fetcher write denied). The
pinned store derivations already materialized for this lock (dafny 4.11.0,
nodejs 22.22.3, z3 4.16.0) were invoked directly; no tool upgrade or repin.

## Genuine gate invocation and results

- Exit status: `0`; `QUALIFICATION_VERDICT=PASS`, `RESULT=PASS` (see `qualify-run.log`).
- Receipt scope verdicts: `BASE_PROOF_QUALIFICATION` PASS,
  `EXECUTABLE_QUALIFICATION` PASS, `FINAL_COMPOSED_QUALIFICATION` PASS; all
  three carry `schema_version: vtk-gate-receipt-v2` and the exact subject
  `act_id` token pair (`ACT-CLINEMM-VTK-03-VERIFIED-RENEWAL-DECISION-CORE+ACT-CLINEMM-VTK-04-HOST-EXECUTION-POLICY-FORMAL-QUALIFICATION-01`).
- F2 strict parse: `acceptanceValid=true`, no acceptance reasons; every
  EXECUTABLE required result present (differential 12/12, domain_rejections 7,
  conservation `mismatches=0`, normalization `not_rejected=0`, correspondence
  12/12, bwa_correspondence 32/32).
- Scoped composition exclusion RECORDED (not inferred as qualified):
  `FINAL_COMPOSED_QUALIFICATION:composition:SCOPED_SELECTION_EXCLUDES_COMPOSITION_MEMBERS: kernel 'editor-auto-approval' does not include vtk07.multi-target-authorization; composition is NOT QUALIFIED by this scoped run`.
  Composed (multi-target aggregation) and adversarial qualification are NOT
  claimed by this scoped kernel run.

## Immutable receipt identity

- Receipt path: `.factory/evidence/ACT-CLINEMM-VTK-CQ-02-C1-FRESHNESS-AUTHORITY-INTEGRITY-CLOSURE/w3/qualify-receipt.json`
- Whole-file sha256: `b66afb3e1ee0a1d99701f0427df5bcacd8ba372c6bd15d0c60f8b8c7234d43ef`
  (see `qualify-receipt.sha256.txt`).
- Input-closure fingerprint (sorted `path:sha256` over the registered required
  inputs): `aad2360292ed390ba0aeba0a7b56f0af953b3547360f088b1af2cf092bfa30b0`.
- All six registered required inputs were verified equal between the receipt
  and the committed snapshot at `56ed9747`.

## Accepted-receipt selection binding

`tools/formal-verification/status/accepted-receipts.index.json`
(`cq02c1-accepted-receipts-index-v1`) — ONE entry:

- `acceptanceId`: `ACC-CQ02C1-EDITOR-AUTO-APPROVAL-001`
- `subjectId`: `vtk-kernel.editor-auto-approval`
- `qualificationScope` / `requestedScope`: `EDITOR_AUTO_APPROVAL_PROOF_RECEIPT`
- `receiptPath`: the `w3/qualify-receipt.json` above
- `receiptSha256`: `b66afb3e…`; `inputFingerprint`: `aad23602…`
- `requiredScopes`: the three registered scopes
- `acceptanceState`: `ACCEPTED`
- `acceptedByAct`: `ACT-CLINEMM-VTK-CQ-02-C1-FRESHNESS-AUTHORITY-INTEGRITY-CLOSURE`
- `qualifiedSubjectCommit`: `56ed97478cfc0a2a56cb1973c44075e720e795a1`
- `qualifiedSubjectTree`: `6c4c3aa50894448f1a600b86eebb6704207cb3a5`

## Read-only status observation (genuine CURRENT)

Command: `bun tools/formal-verification/status/freshness-status.ts --subject vtk-kernel.editor-auto-approval --out w3/status-observation.json --human`
(EXIT=0; `status-observation.json` / `status-observation-human.txt`).

| Field | Observed |
| --- | --- |
| evaluatedCommit / evaluatedTree | `e6226d64dcd3988bc95c1b291a566afadeb26ad3` / `33a4d4f6174fb3a2b315d80de1528d714075e802` |
| registrationPolicy.established | `true` (live policy sources == evaluated snapshot) |
| baseline.valid | `true` |
| baseline.selection.source | `ACCEPTED_INDEX_ENTRY` |
| baseline.selectedReceiptPath | `w3/qualify-receipt.json` |
| baseline.receiptIdentity | `b66afb3e1ee0a1d99701f0427df5bcacd8ba372c6bd15d0c60f8b8c7234d43ef` |
| baseline.scopeExclusions | the SCOPED_ composition exclusion above |
| sourceFreshness | `MATCHED` / `COMPLETE_WHOLE_FILE` |
| toolchain | `MATCHED` (dafny, solver, pinned_environment, pinned_environment_lock, node, lemmascript; historical_tool_path NOT_APPLICABLE) |
| readiness | `REGISTERED` / executionReadiness `NOT_ESTABLISHED` |
| **applicability** | **`CURRENT`** |
| applicability.scope | `EDITOR_AUTO_APPROVAL_PROOF_RECEIPT` |
| applicability.reasons | `[]` |
| action | `REUSE` |

The evaluated commit `e6226d64` differs from the qualified subject `56ed9747`
(evidence-only publication); the scope is reused because the exact required
inputs agree.

## Changed-input negative control (isolated fixture; no mutation)

In-memory fixture over the committed snapshot with
`apps/vscode/src/sdk/editor-auto-approval-policy.ts` changed →
`applicability=STALE`,
`reasons=["INPUT_CHANGED:apps/vscode/src/sdk/editor-auto-approval-policy.ts"]`,
freshness `CHANGED`, baseline still valid, selection still
`ACCEPTED_INDEX_ENTRY`. Genuine receipt sha256 before == after (unchanged).

## Unrelated-input reuse control

- In-memory fixture with an unrelated file changed → `CURRENT`.
- REAL evidence-only commit `e6226d64` (required inputs unchanged) → `CURRENT`
  across the commit change.

## Post-publication inventory (21 subjects)

`subjects=21`: applicability **CURRENT 1 / STALE 6 / UNKNOWN 13 /
NOT_QUALIFIED 1**; freshness MATCHED 1 / CHANGED 6 / INCOMPLETE 14; readiness
REGISTERED 14 / BLOCKED 0 / UNKNOWN 7; reconciliation census=21 current=21
added=0 removed=0. Only the genuine witness scope is CURRENT; the historical
and VTK-10 compiled-artifact boundaries remain UNKNOWN/STALE as before.

