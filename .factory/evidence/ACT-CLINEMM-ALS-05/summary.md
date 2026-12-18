# ACT-CLINEMM-ALS-05 — Live Code Intelligence Economics (D2 preparation)

**Disposition: D2 — ECONOMICS_CAMPAIGN_PREPARED_OR_PARTIAL.**
S08 (real built-in TS/JS provider) remains **NOT_EXECUTED**; live economics was
not started or interpreted. No savings claim is made from registering a tool.

## W0 — Admission, reconciliation, ledger dependency

| Field | Value |
| --- | --- |
| Repository root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review` |
| Branch | `main` |
| Tracked status at entry | clean |
| Active Git operation | none |
| Protected stashes | NONE |
| ENTRY_HEAD | `2874b7c57f241b08e148f616eada7ab079f1b6d6` |
| ENTRY_TREE | `8d8bc321f9c6c26830cb05fd5d917b5ab06f51aa` |
| SUBJECT_HEAD / SUBJECT_TREE | same as ENTRY (production semantic delta NONE) |

**C3 reconciliation.** Reported C3 subject `4115644f522729241195afb960df380911e38cbd`
is in this object DB but is NOT an ancestor of ENTRY_HEAD. The C3 production
files are byte-identical at `4115644f` and ENTRY_HEAD:
`code-intelligence-tool.ts` (`4c5b2ea0…`), `code-intelligence-vscode-host.ts`
(`9ef2f119…`), `code-intelligence-session-authority.ts` (`a982b227…`),
`vscode-session-host.ts` (`360be3bb…`). `vscode-runtime-builder.ts` differs only
in a comment (registration condition unchanged). `ACT-CLINEMM-ALS-04-C3`
SHA-256SUMS verified OK.

**Dogfood-default reconciliation.** Reported D1 subject `524c264c…` and final
`f89fd3e7…` are absent from this object DB. The content-equivalent lineage
`28e5e7e68` is present and its code-intelligence blobs equal ENTRY_HEAD.
`ACT-CLINEMM-ALS-04-DOGFOOD-DEFAULT-01` SHA-256SUMS verified OK. Registry entry
at ENTRY_HEAD: `classification=DOGFOOD_DEFAULT_ON_QUALIFIED`,
`stableDefault=false`, `dogfoodDefault=true`, `overrideEnvVar=CLINEMM_CODE_INTELLIGENCE`;
hover refused before dispatch. No intervening change to semantic tool,
activation resolver or task read authority found; no new authority defect.

**Ledger dependency admission (constraint recorded, predecessor NOT rewritten).**
Canonical `EPIC-CLINEMM-ALS-01/ALS-05` is `open` / `pending` / `evidence_quality:
none`, `depends_on(requires): EPIC-CLINEMM-ALS-01/ALS-04`, blocker `dependency
EPIC-CLINEMM-ALS-01/ALS-04 is pending`. ALS-04 remains D2 by history: S08
NOT_EXECUTED and the original hover obligation deferred; the operator
authorization for dogfood default is NOT S08 evidence. Exact constraint:
ALS-05 live measurement requires the unestablished real-provider witness and a
fuller ALS-04 acceptance than the current authorized reduced scope; an operator
decision is requested before any live campaign. Predecessor acceptance was not
rewritten and ALS-05 was not marked ready.

**Seam/metrics table** (metric → production producer → canonical receipt → join
key → availability): `seam-metrics.md`. Highlights: provider-request capture
records (`requestId/sessionId/taskId/runId/iteration` + retry `attempt`, default
OFF), task-history token fields (`tokensIn/tokensOut/cacheWrites/cacheReads`;
inclusive input = tokensIn+cacheReads+cacheWrites), live task-telemetry tracker
(elapsed/total tools; durable per-task projection UNAVAILABLE), cache-usage ring
(GLOBAL_RING scope, armed only), transcript tool events for `code_intelligence`
invocation/status, and host work-ledger charged rounds explicitly NOT a
provider-request proxy.

## W1 — S08 prerequisite

**NOT_EXECUTED** (`s08-not-executed.md`). No operator-authorized isolated
Extension Development Host was launched; no provider consumed; `code` is not on
PATH in the agent shell (host binaries at `/Applications/Visual Studio Code.app/.../bin/code`
and `/Applications/VSCodium.app/.../bin/codium`). Provider identity and artifact
identity are NOT_ESTABLISHED / SOURCE_ONLY. No synthetic payload, editor double
or direct provider call is substituted.

## W2 — Pre-frozen campaign (before results)

`campaign-manifest.json`: 4 matched tasks (2 definition: DEF-1, DEF-2; 2
references: REF-1, REF-2) on the immutable snapshot `2874b7c5…`/`8d8bc321…`;
A = `dogfood + CLINEMM_CODE_INTELLIGENCE=0`, B = `dogfood + override absent`;
counterbalanced order P01 A→B, P02 B→A, P03 A→B, P04 B→A; 8 planned sessions;
binary independent oracles located by source inspection:
DEF-1 → `dogfood-feature-profile.ts:1214-1226` (`isDogfoodFeatureEnabled`);
DEF-2 → re-export `provider-request-capture-export.ts:78-81` →
`incident-evidence-inventory.ts:265` (`PROVIDER_REQUEST_CAPTURE_MEMBER`);
REF-1 → 3 production references (`extension.ts:97,948`,
`dogfood-feature-activation.ts:276`), test-file references excluded;
REF-2 → single production invocation `vscode-session-host.ts:965` with 9
non-invocation exclusions. Budgets: 180 s/run, operator-selected identical
provider envelope, incumbent retries, no silent reruns.

## W3 — Repeatable operator handoff

`operator-handoff.md`: preflight gates, build commands (`bun run protos`,
`bun run build:production`), snapshot materialization (`git archive 2874b7c5…`),
isolated Extension Development Host launch via
`/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code
--extensionDevelopmentPath=<repo>/apps/vscode --user-data-dir=<run profile>`,
arm environment (`CLINEMM_RUNTIME_PROFILE=dogfood`; A adds
`CLINEMM_CODE_INTELLIGENCE=0`, B omits the override), per-run receipt capture
(`CLINE_CAPTURE_PROVIDER_REQUEST=summary`, `CLINE_CAPTURE_DIR`, `CLINE_CAPTURE_CLEANUP=off`),
task prompts/oracles from the manifest, and the read-only aggregation helper
`scripts/als05-pair-economics.ts` (focused tests GREEN, 10/10). No live run was
performed in this ACT; actual IDE launch and provider consumption are
operator-controlled.

## W4 — Economics analysis

`analysis.md`. Executed pairs: **0**; comparable pairs: **0**;
CORRECTNESS_A=NOT_EVALUATED; CORRECTNESS_B=NOT_EVALUATED; SEMANTIC_ADOPTION not
observed; TOKEN/REQUEST/TOOL/WALL-TIME deltas UNAVAILABLE; BILLING_COST_STATUS=
UNKNOWN (flat subscription marginal cost; no nominal estimate without receipts).
`pair-rows.tsv` is header-only (no invented rows). ECONOMIC_SIGNAL=NOT_EXECUTED
(ECONOMICS_UNOBSERVABLE). No statistical/causal claim; no hypothetical savings
promoted. ALS-12 remains DEFERRED.

## W5 — Evidence classification, limits, gates

- REAL_PRODUCTION_SEAM (source observation): registry, activation resolver,
  `createVscodeExtraTools` registration seam, incumbent read policy, telemetry
  producer/receipt files read for the seam table; predecessor evidence manifests
  and blob identities verified.
- NOT_EXECUTED: S08 real built-in TS/JS provider; live paired campaign; provider
  identity; packaged artifact identity; monetary cost.
- SYNTHETIC (tests only): aggregation helper unit tests with synthetic
  observations — not live evidence.
- PRODUCTION_SEMANTIC_DELTA=NONE; stable default OFF; dogfood default ON; hover
  REFUSED; protected stashes NONE (conserved); VSIX packaging NOT_AUTHORIZED.
- Gate receipts: `gate-receipts.md`; raw logs under `raw/`; SHA-256SUMS verified.
- Ledger settlement: `EVIDENCE-ACT-CLINEMM-ALS-05-SUMMARY`, decision
  `DECISION-ACT-CLINEMM-ALS-05-DEPENDENCY-CONSTRAINT`, ACT close D2; predecessor
  ALS-04 status preserved.

## Required terminal values (exact)

ACT_ID=ACT-CLINEMM-ALS-05
EPIC_ID=EPIC-CLINEMM-ALS-01
DISPOSITION=D2
ENTRY_HEAD=2874b7c57f241b08e148f616eada7ab079f1b6d6 ENTRY_TREE=8d8bc321f9c6c26830cb05fd5d917b5ab06f51aa
LEDGER_DEPENDENCY_ADMISSION=CONSTRAINT_RECORDED_ALS04_PENDING_OPERATOR_DECISION_REQUESTED
REUSE_DISPOSITION=PREPARE_ONLY_OPERATOR_PENDING
S08=NOT_EXECUTED PROVIDER_IDENTITY=NOT_ESTABLISHED ARTIFACT_IDENTITY=SOURCE_ONLY_NO_PACKAGED_ARTIFACT
CAMPAIGN_MANIFEST=.factory/evidence/ACT-CLINEMM-ALS-05/campaign-manifest.json
A=dogfood+explicit_0 B=dogfood+override_absent
PLANNED_PAIRS=4 EXECUTED_PAIRS=0 COMPARABLE_PAIRS=0
CORRECTNESS_A=NOT_EVALUATED CORRECTNESS_B=NOT_EVALUATED
SEMANTIC_ADOPTION_AND_STATUS=UNOBSERVED_NOT_EXECUTED
INPUT_OUTPUT_CACHE_TOKEN_DELTAS=UNAVAILABLE
PROVIDER_REQUEST_DELTAS=UNAVAILABLE TOOL_CALL_DELTAS=UNAVAILABLE WALL_TIME_DELTAS=UNAVAILABLE
BILLING_COST_STATUS=UNKNOWN
ECONOMIC_SIGNAL=NOT_EXECUTED
EVIDENCE_CLASS=REAL_PRODUCTION_SEAM_SOURCE_PLUS_NOT_EXECUTED_LIVE
STABLE_DEFAULT=OFF DOGFOOD_DEFAULT=ON HOVER=REFUSED
PRODUCTION_SEMANTIC_DELTA=NONE
PROTECTED_STASHES_CONSERVED=NONE_PRESENT
VSIX_PACKAGING=NOT_AUTHORIZED
ALS12_DECISION=DEFERRED
NEXT_ACT=NONE_AUTOMATIC
