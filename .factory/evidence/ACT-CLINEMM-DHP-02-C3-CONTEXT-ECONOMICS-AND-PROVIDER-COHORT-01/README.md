# ACT-CLINEMM-DHP-02-C3 — Context economics and provider cohort (cohort C)

Epic: EPIC-DHP — DeepSeek Harness Parity
Parent: ACT-CLINEMM-DHP-02-C2 (accepted D1 DHP02_C2_COHORT_B_SOURCE_REVIEW_CLOSED)
Epistemic purpose: STATIC_SEMANTIC_COMPARISON_COHORT
Mode: PINNED_SOURCE_ONLY / UPSTREAM_READ_ONLY / COMPARISON_DATA_AND_EVIDENCE_ONLY

TERMINAL_DISPOSITION: **D1 DHP02_C3_COHORT_C_SOURCE_REVIEW_CLOSED**
DHP02 overall: **D2 DHP02_SEMANTIC_COMPARISON_PARTIAL** (cohorts D/E/F pending)

## What this epoch establishes

Cohort C (22 IDs = 21 previously PENDING + 1 previously REVIEWED_UNRESOLVED) is
substantively reviewed against the frozen DHP-02 comparison pins. The successor
snapshot `factory/inventories/harness-parity/dsh/semantic.dsh02c3.json` is keyed to
the same epoch (`dsh02-epoch-1`) with explicit C2 lineage and conserves the parent
bytes: all 109 IDs, the 29 already STATIC_REVIEWED records and the 79 other PENDING
records are unchanged. `dsh.context.spill` was reexamined and resolved against a
counterpart located at the same frozen ClineMM pin. Adoption intent is `UNREVIEWED`
on every row; no adoption is promoted.

## Pins (frozen; no pin advance)

| Side | Commit | Tree |
|---|---|---|
| ClineMM comparison | `f53b976a1c92ebdb8b5c46627863230267dfefa2` | `106c808d43845e331a75b7d0e705dd6e63db909b` |
| DSH | `9e7a0955611d0ce6ad198b8b750cbb90ee1d120b` | `50ec9a28326696d59225d524c65c8470f795f14d` |

PROFILE_SCOPE: DSH rows are component-level at the shipped `headless` composition
(`dsh-base` + `dsh-headless`); `context.references` is scoped to `web-app` because the
reference packages are composed only in that bundle; `context.search` and the two
bounded-negative rows carry profile `null` because the model-facing search layer is
opt-in and the absent features have no profile. No DSH runtime profile was exercised.

## Cohort C decisions (21 newly reviewed; 1 reexamined)

| ID | Comparison | Verdict basis |
|---|---|---|
| `provider.catalog` | DIFFERENT_SEMANTICS | DSH adapter-owned route/model catalogues (LlmRuntime adapter registry + advisory DeepSeek catalogue + credential-gated /models decoder) vs ClineMM static built-in provider manifests + ConfiguredProviderRegistry |
| `provider.custom` | DIFFERENT_SEMANTICS | DSH explicit per-route wire protocol through the single pi-ai adapter vs ClineMM client-type selection (openai-compatible/custom/fetch) over a configured baseUrl |
| `provider.local` | DIFFERENT_SEMANTICS | DSH no named local provider (local endpoint only as a configured compatible route) vs ClineMM named ollama/LM Studio handlers with discovery endpoints; neither owns an engine |
| `provider.auth` | DIFFERENT_SEMANTICS | DSH credential references resolved per operation and authorised per destination (x-api-key) vs ClineMM concrete credential fields persisted per provider + provider-auth registry |
| `provider.switch` | DIFFERENT_SEMANTICS | DSH per-request route header rebinding with explicit carry-over rules (reasoning effort never carried, output cap only when caller set it) vs ClineMM per-mode provider/model commit + model-slot normalisation |
| `provider.reasoning` | DIFFERENT_SEMANTICS | DSH route-catalogue-declared thinking support + DeepSeek off/low/high/max vs ClineMM per-provider reasoning settings with a default sentinel stripped at persistence |
| `provider.discovery` | DIFFERENT_SEMANTICS | DSH draft-scoped capability-gated listing (LISTABLE_PROTOCOLS, 4 MiB cap, offline fallback, never writes config) vs ClineMM per-provider refresh handlers returning ids to the catalogue surface |
| `policy.provider` | EQUIVALENT | bounded two-sided negative: no enforcing provider allow/deny policy at either pin; ClineMM has only non-enforcing surfaces (providerSettings config, providerAllowsCustomModelIds eligibility, a lockdown comment) |
| `provider.cache` | DIFFERENT_SEMANTICS | DSH per-route declared cache capability + build-time prefix identity (signed-thinking prefix digest, replayed prefix) vs ClineMM classified cache observation export (availability classes, request-shape fingerprint, receipt identity) |
| `provider.usage` | DIFFERENT_SEMANTICS | DSH disjoint per-attempt buckets + separate reported-pressure and estimated-next projections (non-atomic last-wins) vs ClineMM session accumulator + normalised single context-size figure |
| `provider.warming` | EQUIVALENT | bounded two-sided negative: no dedicated model/prompt-cache warming feature located at either pin |
| `cm.capture.provider` | CLINEMM_ONLY | ClineMM provider-request capture + bounded allowlisted export (raw payload excluded, 500-record cap, provenance carrier validated); no DSH capture contract in the searched scope |
| `context.attachments` | DIFFERENT_SEMANTICS | DSH durable attachment identity with validate-then-commit and text-model projection vs ClineMM bounded inline mention enrichment + tool-result media placeholder |
| `context.references` | DIFFERENT_SEMANTICS | DSH typed reference address with local search and session-URI spill promotion (web-app) vs ClineMM mention resolution that inlines captured content under caps |
| `context.compaction` | DIFFERENT_SEMANTICS | DSH first-class compaction engine with durable start/end region replacement and per-provider policy vs ClineMM manual coordinator preparing a compaction sidecar without replacing the canonical transcript + extension strategies |
| `context.compaction.background` | PARTIAL_OVERLAP | neither pin runs a concurrent background compactor; DSH idle maintenance task + durable lock vs ClineMM turn-running refusal + rebuild mutex |
| `context.compaction.objective` | CLINEMM_STRONGER | DSH objective/next-step preservation is summariser prompt guidance only vs ClineMM frozen fact-authority contract over mechanism-retained fact classes + closed-vocabulary checkpoint gate (narrative summary unregistered on both) |
| `context.media` | DIFFERENT_SEMANTICS | DSH committed image attachment with text-model projection and image-offload placeholder vs ClineMM media list split out of the text budget with a placeholder |
| `context.search` | DIFFERENT_SEMANTICS | DSH session query store in base + optional model-facing cross-session tool (opt-in layer) vs ClineMM host-side FTS5 session-history search |
| `cm.policy.shadow` | CLINEMM_ONLY | ClineMM default-off observe-only compaction-policy shadow (no adopt capability) vs DSH active pressure policy with no shadow path located |
| `cm.instructions.provenance` | DIFFERENT_SEMANTICS | ClineMM consumed-content instruction digest bound into the provider-request capture vs DSH baseline instruction load with content digest for change detection only |
| `dsh.context.spill` | DIFFERENT_SEMANTICS | reexamined: DSH durable private spill store (locator + retrieval hint + notice, 0700/0600, cleanup sweep, inline fallback) vs ClineMM session-owned volatile tool-result cache (cline:// URI, 16 MiB, idle LRU eviction, read_files-only retrieval) |

## Spill reexamination (was REVIEWED_UNRESOLVED at DHP-02-C1)

The C1 unresolved finding was a missing ClineMM counterpart at the frozen pin. At the
same pin `f53b976a` the counterpart exists: `session/services/tool-result-cache.ts`
(session-owned in-memory result cache with a `cline://cache/<session>/<id>...` URI,
16 MiB cap, idle LRU eviction after a bounded number of iterations, writable only by
the tool-result path and readable only through the file-reading tool) plus the
message-builder recovery notice that keeps a middle-truncated preview and points at
the full result, with a miss message when the entry is gone. The comparison is
concrete: both sides provide a preview plus a recoverable address; only the DSH store
is durable (private host files with a retention sweep) while the ClineMM cache is
volatile and bounded. The row therefore leaves REVIEWED_UNRESOLVED and is reviewed as
DIFFERENT_SEMANTICS at bounded component scope. No spill implementation or testbed was
created; DHP-03 remains a separate, not-yet-admitted ACT.

## Key provider and context economics differences (decision-useful)

- Catalogue and route authority: DSH's catalogue is adapter-owned and its route
  protocol is explicit per route; ClineMM's is manifest-owned with client-type
  selection. Any compatibility claim must say which side's notion of a model id it uses.
- Credentials: DSH settings carry references resolved per operation and authorised per
  destination; ClineMM persists concrete credential fields per provider. This is a
  blast-radius difference for settings export, not a superiority claim.
- Reasoning carry-over: DSH states carry-over rules at the request header (effort never
  carried, cap only when caller set it); ClineMM states them at the persisted selection
  slot. A silent inheritance bug would be located differently on each side.
- Usage and pressure: DSH keeps reported prompt pressure and estimated next prompt as
  separate typed projections with an explicit non-atomic last-wins statement and a fixed
  4-chars-per-token heuristic; ClineMM aggregates a session accumulator and one
  normalised context size that treats input as already including cache. Displayed
  context occupancy is not provider billing on either side.
- Cache: DSH enforces prefix identity at build time (signed-thinking prefix digest,
  replayed summariser prefix); ClineMM classifies what can be observed about cache with
  availability classes and a request-shape fingerprint. Neither yields a cache-hit rate
  here.
- Compaction authority: DSH replaces a selected region under a durable transaction;
  ClineMM's manual path does not replace the canonical transcript. Objective and fact
  preservation is summariser prompt guidance on the DSH side and, on the ClineMM side,
  a frozen fact-authority contract over mechanism-retained fact classes plus a fail-closed
  closed-vocabulary checkpoint gate — with narrative summary prose explicitly
  unregistered. No model-guaranteed narrative preservation is claimed for either side.
- Capture and provenance: ClineMM binds instruction provenance (consumed-content
  digest, workspace-relative identity) into a bounded provider-request capture; DSH has
  a content digest for change detection and no located capture/export contract.
- Spill durability: recoverable preview plus address exists on both sides, but only the
  DSH store survives the session; the ClineMM `cline://` cache is volatile.

## Candidate crosswalk / defer (no adoption authorized)

- Provider catalogue/route protocol and reasoning-carry-over rules -> candidate queue for
  the provider-compatibility track (route economics, provider switch normalization).
- Disjoint usage buckets and the reported-pressure vs estimated-next separation ->
  candidate queue for the cache-economics and token-accounting tracks.
- Classified cache observation export and the request-shape fingerprint -> candidate
  queue for cache-economics; a warming capability is explicitly NOT a candidate
  (absent on both pins).
- Provider-request capture with allowlisted metadata, bounded export and validated
  instruction provenance -> candidate queue for the provider-capture track.
- Fact-authority contract over mechanism-retained facts, the closed-vocabulary
  checkpoint gate, and the durable-vs-volatile spill comparison -> candidate queue for
  VTK-CFP and HAA-04 (recoverable result representation).
- Manual compaction without canonical replacement and the observe-only shadow path ->
  candidate queue for CPB and the Factory/HEP shadow track.
- No adoption is authorized by this ACT; the candidate queue is a pointer, not an
  implementation ACT.

## Carried scope clarification (C2)

Cohort B's `cm.admission.durable` compares the selected historical-admission audit and
job-lifecycle store at the frozen pin: `NO_RECORDED_ADMISSION` / admission fact
NotEstablished for an occurrence does not establish that every host or admission route
lacks durable facts. C2 stays as reviewed at its bounded scope; this ACT records the
limitation and does NOT reopen cohort B, does NOT clarify the successor row, and does
NOT relitigate the historical HAA-02 track. No inference from job-lifecycle persistence
to admission durability, or the reverse, is made anywhere in cohort C.

## Cumulative counts (109 conserved)

| Cohort | STATIC_REVIEWED | REVIEWED_UNRESOLVED | PENDING |
|---|---|---|---|
| A | 9 | 0 | 0 |
| B | 18 | 0 | 0 |
| C | 22 | 0 | 0 |
| D | 0 | 0 | 24 |
| E | 2 | 0 | 14 |
| F | 0 | 0 | 20 |
| **Total** | **51** | **0** | **58** |

Reviewed = 51; pending = 58. Remaining cohorts: D (24), E (14), F (20).

## Limitations (honest)

- No DSH code, CLI, service, test, plugin or installer was executed; no network
  operation, provider request, credential read, endpoint probe or warming call. Static
  source comparison is not runtime qualification and awards no LIVE / TEST_EXECUTED /
  REAL_PRODUCTION_SEAM / FORMAL_* evidence.
- Cohort-C DSH rows are scoped at component level to the shipped headless composition,
  with `context.references` scoped to `web-app` and the experimental search layer
  recorded with profile null; no effective DSH runtime profile was exercised.
- The `EQUIVALENT` verdicts are bounded two-sided negative results (no enforcing
  provider allow/deny policy; no dedicated warming feature) and rest on explicit
  negative-search scopes recorded per row. They are not universal absence claims.
- The `CLINEMM_STRONGER` and `CLINEMM_ONLY` verdicts rest on pinned source reads and
  bounded negative searches on the DSH side; they are scoped to the searched trees.
- The fact-authority contract cited for `context.compaction.objective` is a frozen
  specification artifact at the pin; this ACT does not claim its theorems are proved
  or that its enforcement is active beyond the cited seams, and it explicitly notes that
  narrative summary prose is unregistered on that side.
- The ClineMM tool-result cache is volatile; no durable retention beyond the session is
  claimed for ClineMM, and no spill behaviour was observed.

## How to reproduce

    export PATH="$HOME/.bun/bin:$PATH"
    bun factory/scripts/harness-parity/render-dsh02-matrix.ts \
      --sidecar factory/inventories/harness-parity/dsh/semantic.dsh02c3.json \
      --md docs/upstream-parity/dhp-dsh-semantic-c3.md \
      --csv docs/upstream-parity/dhp-dsh-semantic-c3.csv
    bun factory/scripts/harness-parity/dsh02-validate.ts \
      --sidecar factory/inventories/harness-parity/dsh/semantic.dsh02c3.json \
      --rendered docs/upstream-parity/dhp-dsh-semantic-c3.csv

See `qualification.json` for the exact commands, exit statuses and receipt paths, and
`raw/source-chain-map.md` for the shared chains used across the 22 records.
