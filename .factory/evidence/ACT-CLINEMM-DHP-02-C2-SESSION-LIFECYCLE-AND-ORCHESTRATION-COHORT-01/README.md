# ACT-CLINEMM-DHP-02-C2 — Session lifecycle and orchestration cohort (cohort B)

Epic: EPIC-DHP — DeepSeek Harness Parity
Parent: ACT-CLINEMM-DHP-02-C1 (accepted D1 DHP02_C1_COHORT_A_SOURCE_REVIEW_CLOSED)
Epistemic purpose: STATIC_SEMANTIC_COMPARISON_COHORT
Mode: PINNED_SOURCE_ONLY / UPSTREAM_READ_ONLY / COMPARISON_DATA_AND_EVIDENCE_ONLY

TERMINAL_DISPOSITION: **D1 DHP02_C2_COHORT_B_SOURCE_REVIEW_CLOSED**
DHP02 overall: **D2 DHP02_SEMANTIC_COMPARISON_PARTIAL** (cohorts C-F pending)

## What this epoch establishes

Cohort B (18 IDs, one pre-existing reviewed row plus 17 previously pending) is substantively reviewed against the frozen DHP-02 comparison pins. The successor snapshot `factory/inventories/harness-parity/dsh/semantic.dsh02c2.json` is keyed to the same epoch (`dsh02-epoch-1`) with explicit C1 lineage and conserves the parent bytes: all 109 IDs, the 13 already-examined records (12 STATIC_REVIEWED + 1 REVIEWED_UNRESOLVED, including the conserved cohort-B `dsh.session.format.migration`), and the 79 remaining PENDING records are unchanged. Adoption intent is `UNREVIEWED` on every row; no adoption is promoted. The overall DHP-02 population stays D2.

## Pins (frozen; no pin advance)

| Side | Commit | Tree |
|---|---|---|
| ClineMM comparison | `f53b976a1c92ebdb8b5c46627863230267dfefa2` | `106c808d43845e331a75b7d0e705dd6e63db909b` |
| DSH | `9e7a0955611d0ce6ad198b8b750cbb90ee1d120b` | `50ec9a28326696d59225d524c65c8470f795f14d` |

PROFILE_SCOPE: DSH rows are component-level at the shipped `headless` profile (`dsh-base` + `dsh-headless`); web-app-only features (session-controller history, schedule, api-remotes, multi-session control) are scoped to the `web-app` profile explicitly. No DSH runtime profile was exercised.

ENTRY (work/evidence commit baseline, not a comparison pin): `521f9190e014e52cb27aa675f963ea263484a055` / tree `d632d6cec3e96b90aa12aa2584b0d7dd2b07009c`.

## Cohort B decisions (17 new reviewed; pre-existing conserved)

| ID | Comparison | Verdict basis |
|---|---|---|
| `session.persistence` | DIFFERENT_SEMANTICS | DSH event-sourced append-only Session log + separate header + single-writer handle + flush barrier vs ClineMM sqlite row + manifest v1 + messages artifact with OCC |
| `session.admission` | DIFFERENT_SEMANTICS | DSH durable inbox projection (agent/inbox/spliced events, step-boundary claim) vs ClineMM in-memory pending-prompt queue/steer |
| `session.lifecycle` | DIFFERENT_SEMANTICS | DSH ReactLoopAgent turn/step + cancel causes + maintenance/wake vs ClineMM LocalRuntimeHost ActiveSession map + status row transitions |
| `session.recovery` | DIFFERENT_SEMANTICS | DSH deterministic synthetic open-turn closers (TOOL_NOT_STARTED / TOOL_OUTCOME_UNKNOWN) vs ClineMM stale-session reconciler + durable job lifecycle store |
| `session.history` | DIFFERENT_SEMANTICS | DSH history pagination + fork-cut resolution over stored events vs ClineMM fork metadata + history-origin + graph ids |
| `cm.admission.durable` | DIFFERENT_SEMANTICS | DSH durable admission events vs ClineMM HAA-02 in-memory admission (NO_RECORDED_ADMISSION, admissionFact NotEstablished) + separate job lifecycle store; outcome uncertainty explicit, no equivalence |
| `dsh.session.projection.cache` | DIFFERENT_SEMANTICS | DSH validated projection checkpoint cache (identity/version guard, per-row ver discard) vs ClineMM snapshot with checkpoint metadata embedded |
| `agent.custom` | DIFFERENT_SEMANTICS | DSH declarative Cordis agent-preset composition + registry default/session-fixed selection vs ClineMM YAML-frontmatter configured-agent config + ToolPresets |
| `agent.plan` | DIFFERENT_SEMANTICS | DSH plan/mode event + exit_plan_mode review gate (never changes sandbox/approval) vs ClineMM plan ToolPreset + command-guard hook |
| `agent.subagent` | PARTIAL_OVERLAP | Both parent-owned child agent with independent context, lifecycle and result handoff; DSH subagent tree/catalog/stop-reason vs ClineMM team/multi-agent coordinator |
| `agent.subagent.depth` | DSH_STRONGER | DSH persisted monotone delegationDepth header + maxDepth cap vs ClineMM bounded negative search locating no depth accounting/cap |
| `agent.parallel.sessions` | PARTIAL_OVERLAP | Both independent concurrent sessions in one host; DSH per-session control/projection baseline + owner-fenced jobs vs ClineMM LocalRuntimeHost session map |
| `session.background` | PARTIAL_OVERLAP | Both user-requested long-running work with identity/status/cancel/owner; DSH JobRegistry + output ring vs ClineMM CommandJobManager deadline/containment |
| `session.background.result` | DIFFERENT_SEMANTICS | DSH log-only job/settled events + tool-jobs completion notice vs ClineMM ephemeral notification markers + durable store settlement/delivery separation |
| `cm.background.elm` | DIFFERENT_SEMANTICS | ClineMM Elm-kernel-governed terminal-consumption authority (SEAM04 default) vs DSH TypeScript job settlement; state machine is not formal correspondence |
| `session.automation` | DIFFERENT_SEMANTICS | DSH host-wide durable reminder schedule vs ClineMM file-based cron specs + sqlite + claim/lease runner |
| `session.remote` | DIFFERENT_SEMANTICS | DSH host method-level non-owner remote access control + gateway/forwarded events vs ClineMM SSH remote-environment profiles + remote runtime host |

## Key session-and-orchestration differences (decision-useful)

- Durable admission: DSH admission is durable only as a projected Session-log event (`agent/inbox/spliced`); ClineMM HAA-02 admission is in-memory with no recorded durable admission fact (`NO_RECORDED_ADMISSION`), and its durable store covers job lifecycle disposition. No equivalence is claimed.
- Settlement vs delivery: DSH settles a job first-wins (`job/settled` log-only event) and delivers the result once on the next model read plus an uncollected completion notice; ClineMM separates durable receipt settlement from model-facing delivery in `durable-job-lifecycle-store` and enqueues a bounded wake via process-ephemeral notification markers.
- Recovery and unknown effects: DSH appends deterministic synthetic closers with conservative retry wording (`TOOL_OUTCOME_UNKNOWN`); ClineMM records containment verdicts (gone/alive/eperm/unknown) and never promotes unknown to success. Neither infers exactly-once effects.
- Genuine orchestration differences: DSH has a persisted monotone subagent delegation depth with a host-supplied maxDepth cap and a plan/mode session-event review gate; ClineMM has no located subagent depth cap and models plan mode as a tool preset + frozen snapshot/fork metadata rather than an event-sourced fork-cut resolver.

## Candidate crosswalk / defer (no adoption authorized)

- Durable admission and job-lifecycle disposition → candidate queue for existing HAA-02 (durable admission) and BWA/EAC (background observation/settlement) work.
- Settlement-versus-delivery separation and the Elm-kernel background authority → candidate queue for EAC/Elm work.
- Subagent depth accounting, monitorable child lifecycle and plan/mode event logging → candidate queue for TWL/Factory orchestration work.
- No adoption is authorized by this ACT; the candidate queue is a pointer, not an implementation ACT.

## Cumulative counts (109 conserved)

| Cohort | STATIC_REVIEWED | REVIEWED_UNRESOLVED | PENDING |
|---|---|---|---|
| A | 9 | 0 | 0 |
| B | 18 | 0 | 0 |
| C | 0 | 1 | 21 |
| D | 0 | 0 | 24 |
| E | 2 | 0 | 14 |
| F | 0 | 0 | 20 |
| **Total** | **29** | **1** | **79** |

Reviewed + reviewed-unresolved = 30; pending = 79. Remaining cohorts: C (21), D (24), E (14), F (20).

## Limitations (honest)

- No DSH code, CLI, service, test, plugin or installer was executed; no network operation or dependency install. Static source comparison is not runtime qualification and awards no LIVE / TEST_EXECUTED / REAL_PRODUCTION_SEAM / FORMAL_* evidence.
- DSH cohort-B rows are scoped at component level to the shipped headless profile composition, with web-app-only features scoped to the web-app profile; no effective DSH runtime profile was exercised.
- `DSH_STRONGER` (`agent.subagent.depth`) and PARTIAL_OVERLAP claims rest on bounded negative searches / pinned source reads; they are not universal absence claims.
- Adoption intent is `UNREVIEWED` on every row (validator INTENT_GUARD).
- No tooling change was required and no new fixture suite was added: the incumbent validator accepted the honest successor data via its existing optional path parameters.

## Evidence files

- `subjects.json`, `qualification.json` — frozen subjects/custody and executed commands.
- `raw/source-chain-map.md` — shared source-chain maps (B1 authority map, B2/B3 maps).
- `raw/dsh02c2-validator-receipt.json` — production validator output.
- `raw/harness-parity-tests.log` — parity suite (115 pass, 0 fail, 8 files).
- `raw/render-hashes-run1.txt`, `raw/render-hashes-run2.txt` — determinism.
- `raw/canonical-hashes.txt` — successor snapshot + projection + frozen inputs.
- `raw/dhp02-custody-sha256.txt`, `raw/dhp01-custody-sha256.txt` — parent custody.
- `raw/gate-repository-hygiene.log`, `raw/gate-extension-typecheck.log` — gates.
- `SHA256SUMS` — manifest of this evidence root.

NOT_LIVE / NO_DSH_RUNTIME_EXECUTION / NO_PRODUCT_DELTA / NO_PUSH_RELEASE_VSIX.
