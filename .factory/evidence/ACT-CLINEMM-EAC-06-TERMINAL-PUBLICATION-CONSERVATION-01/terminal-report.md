# ACT-CLINEMM-EAC-06-TERMINAL-PUBLICATION-CONSERVATION-01 — terminal report

```
act: ACT-CLINEMM-EAC-06-TERMINAL-PUBLICATION-CONSERVATION-01

disposition: TERMINAL_PUBLICATION_DEFECT_RECLASSIFIED

repository:
  entry_head: 1da27be74c4eee3d87395a20c9d0194beb458a3d
  entry_tree: 3324ff1c66ef76026efd8098b2ec6fa47ec8015a
  incident_source_head: ae311db343e2005008e7abbcb2765d08e04d7ce7  (ANCESTOR of entry_head, 2 commits back)
  implementation_subject_head: DISCOVERED_AT_CLOSE
  implementation_subject_tree: DISCOVERED_AT_CLOSE
  final_head: DISCOVERED_AT_CLOSE
  final_tree: DISCOVERED_AT_CLOSE
  final_worktree_status: DISCOVERED_AT_CLOSE
  protected_stashes_conserved: true   (stash@{0} daf01-wip, stash@{1} WIP b2bf0c6c1)

incident:
  id: manual-incident-mxpo5n54-1-1zxtq5
  historical_transcript_recovered: YES (persisted SDK session 1797396704034_3mk1v, 284 messages)
  first_report_owner: completion proposal A — submit_and_exit, block chatcmpl-tool-a5a75316ba01f17c (msg_Mpomb7cw)
  second_report_owner: completion proposal B — submit_and_exit, block chatcmpl-tool-bb802eacadd41a15 (msg_HFB-45F4); the single AUTHORIZED terminal report
  report_identity_correlation: REAL — structural tool-call identity from the persisted transcript
  capture_classification: CAPTURE_INSUFFICIENT for publication cardinality (the archive records only the operator's manual report); REAL for the authority sequence

causality:
  production_seam: message-translator.ts completion-tool content_end finalization + sdk-session-event-coordinator.ts C10 barrier/commit + promoteCompletionAuthorityMarker + sdkMessagesToClineMessages restoration + terminalReportFraming
  red_status: PINNED RED at entry for the hold-without-continuation-record shape (EAC-02A R02: 1 authorized effect, 2 hydrated success cards); NOT REPRODUCED for the incident shape
  causal_discriminator: presence/absence of the persisted runtime-control completion_continuation_control record (R02=2 vs R02-D=1, everything else fixed)
  necessity_established: true (ablation pair R02 / R02-D)
  rejected_hypotheses: [H2 ordinary prose, H3 multiple publication owners, H4 deferred publication survives supersession, H6 React reconciliation, H7 redundant background delivery]
  remaining_unknowns:
    - operator-reported (not instrumented) \"2 visible reports\"
    - whether the live render transiently framed report A as terminal before demotion is LIVE_UNOBSERVABLE

cardinality:
  entry (incident shape):
    completion_proposals: 2
    authority_commits: 1
    terminal_publications: 2 publications, of which 1 finalizes as the authoritative report
    unauthorized_publications: 0 authoritative
  qualified_subject (incident shape):
    completion_proposals: 2
    authority_commits: 1
    terminal_publications: 1  (authoritative visible)
    unauthorized_publications: 0

conservation:
  ordinary_assistant_content: CONSERVED (report A demoted to say:\"text\", original ts, verbatim text)
  background_results: CONSERVED (both wake-created jobs remain the continuation's subject)
  background_consumption: CONSERVED (pending prompt admitted, not re-delivered)
  ledger_obligations: TRUTHFUL (2 verified, 1 attested at the incident's own close)
  verification_receipts: NOT_TOUCHED
  deferred_publication: CONSERVED (barrier marker cleared only on commit)
  historical_hydration: CONSERVED for the incident shape (1 authoritative report after reopen)
  historical_marker_provenance: CONSERVED (EAC-03C-C1 witnesses in the predecessor gate set pass)
  legitimate_subsequent_completions: CONSERVED (E03: two sessions each keep 1 authoritative report)

repair:
  production_files_changed: []
  test_files_changed: [apps/vscode/src/sdk/__tests__/execution-authority-convergence06.eac06.terminal-publication-conservation.test.ts]
  authority_kernel_semantic_delta: NONE
  wire_protocol_delta: NONE
  persisted_schema_delta: NONE
  provider_specific_delta: NONE
  temporary_diagnostics_remaining: 0

qualification:
  mandatory_passed: 4
  mandatory_failed: 0
  mandatory_not_executed: 1 (live dogfood — OPERATOR-owned)
  conditional_results: []
  extension_typecheck: HOST-VERIFIED on the committed subject
  affected_package_typecheck: N/A (no production source changed)
  repository_hygiene: HOST-VERIFIED on the committed subject
  evidence_manifest_verified: true

work_plane_closure:
  classification: EXPECTED_ADMISSION_REFUSAL
  coupled_to_primary_defect: false
  independent_successor_required: false

operator_handoff:
  source_qualified: true
  vsix_packaged: false
  extension_installed: false
  live_qualification: NOT_EXECUTED

residue:
  p0: []
  p1:
    - I07 violation for the hold-without-continuation-record shape (EAC-02A R02/R03, pinned). Successor proposed: ACT-CLINEMM-EAC-07-HELD-HOLD-RECORD-PERSISTENCE-01
  p2:
    - the ACT manifest names 'Pasted text(20261216-050718).txt'; the supplied artifact is 'Pasted text(20261216-050240).txt' (truncated excerpt)

reopen_condition: none — terminal disposition reached; the residual P1 requires a new authorized ACT
```

## Operator-visible consequence

The incident's two reports are **not** two terminal completions. Report A is a held completion
proposal preserved as ordinary assistant content; report B is the one authorized terminal report.
The recurrent amplification the ACT set out to eliminate is **real but belongs to a different
shape** — a hold that persists no continuation record — and is documented, reproduced and
ablated above rather than silently repaired inside an ACT that did not establish it as this
incident's cause.
