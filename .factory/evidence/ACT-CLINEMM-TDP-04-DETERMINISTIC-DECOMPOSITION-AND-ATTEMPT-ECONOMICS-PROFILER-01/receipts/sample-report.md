# TDP-04 decomposition profile

act=ACT-CLINEMM-TDP-04-DETERMINISTIC-DECOMPOSITION-AND-ATTEMPT-ECONOMICS-PROFILER-01
profileSchemaVersion=1

## Capture / coverage
inputType=jsonl member=evidence-twl-allocation.jsonl memberBytes=4688 memberSha256=db032dd03707f1a509f1e45f2394adde32bb131f19385d4672387b8e628134b9
recordIndex=0 recordCount=1 recordSha256=ade94cecaec1d7158dfa004b0083a7d1a95b0cc21b55b9149c8a6c93a0e1382b
capturedAt=2026-01-01T00:00:00.000Z captureOrigin=live ledgerRevision=5
scope.sessionId=s1 scope.taskId=t1 scope.observationEpoch=evo-epoch-1
versions: outer=4(supported=true) graph=v2(2) timeline=v2(2) attemptEconomics=v2(2)

## Committed shape
graphClass=v2 coverageGraph=complete coverageComplete=true valid=true
emittedNodes=3 (exact; basis=graph_emitted_nodes; pop=emitted_graph; unit=nodes)
parentChildEdges=2 (exact; basis=graph_parent_child_edges; pop=emitted_graph; unit=edges) dependencyEdges=0 (exact; basis=graph_dependency_edges; pop=emitted_graph; unit=edges)
rootPresent=true rootChildCount=2 (exact; basis=graph_root_child_count; pop=emitted_graph; unit=children) maxFanout=2 (exact; basis=graph_max_validated_direct_fanout; pop=emitted_graph; unit=children) maxDepth=1 (exact; basis=graph_root_reachable_parent_child_depth; pop=whole_emitted_graph; unit=depth) [path_witness]
nodesConservation={"observed":3,"unique":3,"emitted":3,"omitted":0,"duplicate":0,"malformed":0,"conserved":true}
edgesConservation={"observed":2,"emitted":2,"omitted":0,"conserved":true}
states={"in_progress":1,"pending":2} assurance={"host_verification":3}
validation={"endpointsResolved":true,"edgesUnique":true,"rooted":true,"parentConsistent":true,"acyclic":true,"valid":true}

## Graph-local allocation concentration (charged rounds: scheduling accounting)
rootCharge=8 (exact; basis=graph_root_charged_rounds; pop=emitted_graph; unit=charged_rounds)
top1=root 8 (exact; basis=graph_top1_node_charged_rounds; pop=emitted_graph; unit=charged_rounds) tieBreak=highest_charged_round_count_then_lexicographically_smallest_alias
emittedSetTotal=10 (exact; basis=graph_emitted_charged_round_sum; pop=emitted_graph; unit=charged_rounds)
rootShare=8/10 (exact; basis=charged_round_share_denominator; pop=whole_emitted_graph)
committedTotal=10 (exact; basis=committed_charged_rounds; pop=committed_ledger; unit=charged_rounds) breakdownOmittedItems=0
ownerlessRounds=1 (exact; basis=runtime_ownerless_rounds_binding_lifetime; pop=binding_lifetime; unit=charged_rounds) window=binding_lifetime

## Observed evolution / settlements
timelineClass=v2 exactHistory=true
eventClassCounts={"committed_acknowledged":1,"committed_reconciled":0,"refused":0,"not_persisted":0,"commit_unresolved":0,"reconciliation_not_applied":0,"reconciliation_unresolved":0,"baseline_loaded":0}
familyCounts={"initialize":0,"restore_snapshot":0,"propose_breakdown":1,"decompose_item":0,"admit_relative_obligation":0,"select_item":0,"yield_quantum":0,"block_item":0,"unblock_item":0,"withdraw_item":0,"observe_progress":0,"checkpoint_item":0,"request_verification":0,"consume_verification":0,"record_qualification_evidence":0,"invalidate_qualification_evidence":0,"attest_semantic_completion":0,"record_round":0,"suspend":0,"resume":0,"evaluate_completion":0,"cancel":0,"other":0}
counts={"deliveries":1,"duplicates":0,"conflicts":0,"uniqueEvents":1,"uniqueCommits":1,"commitsWithoutIdentity":0,"retained":1,"emittedEvents":1,"omittedForExport":0,"evicted":0}
coverage={"timelineObservation":"complete_window","taskHistory":"complete","emittedHistory":"complete","eventFamilies":"observed","uniqueCommits":"exact"}
snapshot={"revision":5,"origin":"live","startRevision":1,"endRevision":5,"observationEpoch":"evo-epoch-1"}
reasons=[]
settled.hostVerified=0 (exact; basis=graph_state_verified; pop=emitted_graph; unit=nodes) settled.semanticAttested=0 (exact; basis=graph_state_attested; pop=emitted_graph; unit=nodes)
checkpoint.nodesWithCheckpoint=0 (exact; basis=graph_nodes_with_checkpoint; pop=emitted_graph; unit=nodes) checkpoint.events=0
boundaries.expiries=2 (exact; basis=committed_expiries; pop=committed_ledger; unit=expiries) renewals=1 (exact; basis=committed_renewals; pop=committed_ledger; unit=renewals) yields=0 (exact; basis=committed_yields; pop=committed_ledger; unit=yields)
firstSettlement=unavailable [no_certified_settlement_boundary_clock,no_comparable_start_end_clocks_in_capture]

## Attempt-owner economics (physical-attempt basis)
attemptEconomics.class=v2 attributable=true comparableAsSubmittedAttemptDenominator=true populationSemantics=certified_submissions
versionReason=null schemaVersion=2 eligibleAttempts=2 coverage=complete_relative_to_retained replayDetection=exact
emittedMetrics=1 omittedMetrics=0 costProvenance=unavailable logicalBasisIncluded=false logicalAggregate=unavailable
- metric=inputTokens known=1 unknown=1 eligible=2 conserved=true knownSubtotal=10 (known_subtotal; basis=attempt_metric_known_subtotal; pop=certified_attempts; unit=tokens) coverage=complete_relative_to_retained
    partition[provider_reported] knownCount=1 subtotal=10 (known_subtotal; basis=attempt_partition_subtotal; pop=certified_attempts; unit=tokens) ownerlessKnown=0 (known_subtotal; basis=attempt_partition_ownerless_known; pop=certified_attempts; unit=tokens) unattributedKnown=0 (known_subtotal; basis=attempt_partition_unattributed_known; pop=certified_attempts; unit=tokens) conserved=true
      owner[owner-1] knownCount=1 subtotal=10 (known_subtotal; basis=attempt_owner_bucket_subtotal; pop=certified_attempts; unit=tokens)

## Timing / cost
serviceDuration=120 (known_subtotal; basis=attempt_service_duration_ms_sum; pop=certified_attempts; unit=milliseconds) [sum_of_attempt_service_intervals_not_wall_time] clockDomain=monotonic_process_clock overlapMeasured=false impliesLogicalWallTime=false
wallTime=unavailable [overlap_not_measured_or_incomparable_clocks,service_duration_sum_is_not_task_or_logical_wall_time]
cost=unavailable [no_cost_or_price_provenance_in_capture,never_extrapolated_from_tokens_or_subscription_price]

## Joins
graphEconomicsJoin=unavailable [no_source_qualified_owner_to_graph_node_join_authority,aliases_are_distinct_namespaces]
graphTimelineJoin=unavailable [no_source_qualified_transition_to_graph_node_join_authority,aliases_are_distinct_namespaces]
sameCutJuxtaposition=true

## Unknowns and limitations
- read-only offline consumer of an already-captured allocation-evidence record; no live capture, no SDK/model/provider
- graph node aliases, timeline transition aliases, economics owner aliases and charged-round owners are DISTINCT namespaces and are never joined
- graphEconomicsJoin and graphTimelineJoin are unavailable: no source-qualified exact join authority exists
- charged rounds are scheduling accounting, not requests, tokens, elapsed time or useful work
- no semantic score, no model good/bad label, no causal repair claim
- attempt economics logical totals, billed cost and whole-task wall/overlap time are unavailable by contract
- format recognition is not an authenticity claim; schema version is interpreted version-first, never by shape
