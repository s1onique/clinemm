# ACT-CLINEMM-CHP-02-C6 — terminal report

ACT_ID=ACT-CLINEMM-CHP-02-C6
TERMINAL_DISPOSITION=D1 CHP02_C6_EXTENSIBILITY_COHORT_SOURCE_CLOSED
ENTRY_HEAD/TREE=6a57788c1dcb96b851a22979d2028d8904e6a58f / 12d0f148f04441674c616b3fd2414c961ee32ac7
SUBJECT_HEAD/TREE=4c9b152f5c0db7892eb6eded320ca69a8efafaa8 / caeb82180e5074ff0e02efbbf028695012702230
FINAL_HEAD/TREE=the evidence commit containing this evidence tree (ACT-only substrate subject
  above; no production change); actual hash reported in the terminal answer
PARENT_CUSTODY_AND_MANIFEST_VERIFICATION=C5 report/receipts byte-preserved (17/17 OK); C4 14/14,
  C3 13/13, C2 11/11, CHP-02 6/6, CHP-01 12/12 OK; C1 10/16 OK with the 6 documented superseded
  canonical-substrate references (not damage). C5 external commit ids (48fae420/2ce28d7e/5026168c)
  are absent from this object DB (external replay) and are not an ancestry floor.
ACTIVE_COMPARISON_PINS_AND_HISTORICAL_CONSERVATION=clinemm-current 20a7e051/05bc7738,
  clinemm historical b7898382/a6d30518 conserved, opencode-v2.6.6 bd15a6c2/2ecf21f6; opencode-dev
  285ae0a4 observed only. No pin advanced.
W0_C5_SEMANTIC_NAVIGATION_HOVER_AND_PROVIDER_SCOPE_CORRECTION=DONE — cm.semantic.navigation narrowed:
  editor-backed definition/reference only; hover deliberately refused (hover_not_authorized, zero
  dispatch); LSP-backed provider NOT claimed; enum/constant not availability; gated host
  registration (resolveCodeIntelligenceEnabled). ID/CLINEMM_ONLY/KEEP/negative scope preserved.
W0_C5_BACKGROUND_COMPACTION_LATENCY_SCOPE_AND_COUNTS=DONE — context.compaction.background split:
  arm/start non-waiting (forkIn scope) vs possibly-waiting promotion (Fiber.await, pending/wait_ms);
  compaction-background.ts reassigned to background-job checkpoint metadata; "turn is not blocked"
  removed. C5 cohort subtotal corrected in successor summary: 14 PARTIAL + 5 OPENCODE_ONLY + 2
  CLINEMM_ONLY = 21 (not 16 partial); KEEP 16 consistent.
W1_EXTENSIBILITY_REGISTRATION_CONSUMER_MAP=extensibility-source-map.md (5 group chains both pins)
W2_A_AGENT_CONFIGURATION_WORKFLOWS_4_ROWS=agent.custom, agent.plan, agent.skills, agent.commands —
  all PARTIAL_OVERLAP / KEEP, bilateral REACHABLE_GATED / STATIC_PRODUCTION_PATH
W2_B_PLUGIN_LIFECYCLE_1_ROW=agent.plugin — PARTIAL_OVERLAP / KEEP
W2_C_MCP_INTEROPERABILITY_4_ROWS=agent.mcp.local, agent.mcp.remote, agent.mcp.oauth (PARTIAL/KEEP),
  agent.mcp.resources (PARTIAL/ADAPT)
NEW_OR_ATOMIZED_IDS_AND_LINEAGE=NONE added; 97 IDs conserved; discovered mechanisms linked not atomized
CANONICAL_BEFORE_AFTER_COUNTS=UNQUALIFIED 37->28; PARTIAL 47->56; CLINEMM_ONLY 6->6; OPENCODE_ONLY 7->7;
  UNREVIEWED 36->27; KEEP 54->62; ADAPT 4->5; ADOPT 3->3; total 97->97
CLINEMM_ADVANTAGES_AND_DISTINCT_SEMANTICS=see operator-decision-summary.md
OPENCODE_ADVANTAGES_AND_ADOPTION_CANDIDATES=see operator-decision-summary.md (ADAPT mcp.resources)
COVERAGE_DELTA_AND_SCOPE_LIMITS=coverage.json act_id C6; registration.* notes extended; 22 rows,
  statuses unchanged; leaf accounting distinct. Limits: static only; several ClineMM seams untraced.
UNRESOLVED_DIMENSIONS_AND_EXACT_REOPEN=agent.skills skills-tool body; agent.mcp.resources model-facing
  resource/prompt/instructions; agent.commands command-level agent/model override.
VALIDATOR_TESTS_AND_REAL_CLI=36 pass / 0 fail (36 conserved); validate.ts PASS capabilities 97
  coverageRows 22 failureCount 0
RENDER_DETERMINISM=render-matrix.ts run twice: stdout identical; 4 projection hashes identical
MANDATORY_HOST_GATES=repository-hygiene exit 0 (PASS, 22699 tracked paths, 0 ephemeral root fixtures);
  extension-typecheck exit 0 (bun run check-types)
EVIDENCE_ROOT_AND_MANIFEST=.factory/evidence/ACT-CLINEMM-CHP-02-C6/ (SHA256SUMS)
WORKTREE_AND_PROTECTED_STASHES=clean tracked/staged at FINAL; stash@{0}/stash@{1} preserved
PRODUCTION_DELTA=NONE
NO_PUSH_NO_RELEASE_NO_VSIX=true
NO_UPSTREAM_EXECUTION_NO_LIVE_MCP_OR_PLUGIN_CONNECTIONS=true
CHP03_SELECTIVE_EXPERIMENT_LEADS=see chp03-shortlist.md (5 leads)
NEXT_ACT_ADMISSION=CHP-02-C7 — Interfaces, integrations and user experience (keep C5 instruction
  ownership and C3 orchestration lineage)

D1 is bounded: source-closed for this cohort, not comprehensive parity and not live qualification.
