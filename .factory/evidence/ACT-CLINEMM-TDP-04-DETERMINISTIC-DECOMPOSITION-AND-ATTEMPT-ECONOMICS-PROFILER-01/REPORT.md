# ACT-CLINEMM-TDP-04 — Deterministic Decomposition & Attempt-Economics Profiler

ACT_ID: ACT-CLINEMM-TDP-04-DETERMINISTIC-DECOMPOSITION-AND-ATTEMPT-ECONOMICS-PROFILER-01
TERMINAL_DISPOSITION: **D1 — TDP04_DETERMINISTIC_PROFILER_SOURCE_QUALIFIED**
FORMAL_QUALIFICATION: **PROVED_ABSTRACT_CONTRACT** (Dafny 4.11.0, 29 verified / 0 errors)
RUNTIME_CORRESPONDENCE: **EXECUTED_PASS** (F1–F6 mapped, Q01–Q09 green)
PRODUCTION_RUNTIME_DELTA: **NONE** (offline consumer + test/proof tooling only)

## 1. Usefulness

Answers the investigator's question — *why does a task appear to sit on one coarse
work item, and what can the committed evidence actually say?* — by reading an
already-captured incident offline (no model/provider/GUI/running extension/network)
and emitting:

- a versioned machine-readable **decomposition profile** (graph v2 shape, per-item
  structural rows, graph-local allocation concentration, evolution/settlement,
  attempt-owner economics, timing/cost);
- a short, diff-friendly **human report**;
- explicit **provenance, measurement basis, completeness, missing evidence and
  limitations** for every derived quantity.

It deliberately does **not** score models, claim causal repairs, infer wasted work
from absent settlements, or invent joins. Source-unobservable metrics are typed
`unavailable` with reason codes.

## 2. Offline CLI — actual command and example

```
bun scripts/tdp04/cli.ts <incident.zip-or-allocation.jsonl> [--record-index N] [--json]
```

Input is the incident ZIP (only the `evidence-twl-allocation.jsonl` member is
extracted, in memory) or a standalone raw JSONL member. `--json` emits the profile;
without it a short report is emitted. `--record-index` is required when more than
one record is present (never silently picks latest).

A deterministic example (synthetic v4 JSONL) is in `receipts/`:
`sample-input-allocation.jsonl` → `sample-profile.json` / `sample-report.md`.
Key lines from the report:

```
graph emittedNodes=3 maxDepth=1 (exact) rootShare=8/10 (exact)
attemptEconomics eligible=2 known=1 unknown=1 inputTokens knownSubtotal=10 (known_subtotal)
serviceDuration=120 (known_subtotal, sum_of_attempt_service_intervals_not_wall_time)
wallTime=unavailable  cost=unavailable  firstSettlement=unavailable
graphEconomicsJoin=unavailable  graphTimelineJoin=unavailable  sameCutJuxtaposition=true
```

Re-running identical bytes+options gives byte-identical JSON (`DETERMINISM_OK`).

## 3. What the evidence shows (Q01–Q09, F1–F6)

- **Real path (Q01):** a real current-v4 ZIP produced by the real host capture →
  inventory → ZIP writer is reopened, the raw member is SHA-256 hashed **before**
  parse, and the actual reader/profiler is run on those exact bytes; independent
  facts (2-node graph, depth 1, rootChildCount 1, eligibleAttempts 1, input 10,
  output 5, cacheRead 2, joins unavailable) are asserted unconditionally, plus
  byte-identical re-render and no child-identity leak. Evidence class:
  SYNTHETIC_REAL (offline provider; not LIVE).
- **Q02 shape, Q03 evolution, Q04 allocation, Q05 attempt economics, Q06
  scope/version, Q07 timing/censoring, Q08 input integrity & privacy:**
  discriminating controls assert unconditional expected values against the ACTUAL
  consumer functions.
- **Formal correspondence (Q09):** F1–F6 proved in
  `tools/formal-verification/verification/tdp04.decomposition-profiler.dfy`
  (29 verified / 0 errors, exit 0) and mapped to the runtime consumer and Q01
  artifact in `receipts/F1-F6-correspondence-map.md`.

## 4. Key correctness properties encoded

- **Version-first, never shape-first:** outer v1–v4; graph v1 legacy vs v2; timeline
  v1 legacy vs v2; attempt economics v1 is `non_comparable` (including the
  v2-shaped legacy submission marker) and is never promoted; unknown future
  versions are unsupported.
- **Distinct namespaces:** graph item aliases, timeline transition aliases,
  economics owner aliases and charged-round owners are never joined.
  `graphEconomicsJoin`/`graphTimelineJoin` are always `unavailable`.
- **Typed metric algebra:** `exact`, `known_subtotal`, `lower_bound`,
  `right_censored`, `non_comparable`, `unavailable`, `invalid`; known zero ≠ absent;
  zero denominator → undefined; overflow → typed unknown/invalid; ratios keep exact
  numerator/denominator.
- **Depth:** `exact` only when v2 + complete + valid + conserved + zero omitted;
  otherwise `lower_bound` with a path witness; `unavailable` (not 0) when root is
  absent/unresolved.
- **Attempt economics v2:** certified physical-submission population; inclusive
  input never augmented by the cache-read subset; omitted metric is `unavailable`,
  not zero; partitions conserve the population.
- **Timing/cost:** `serviceDuration` is a monotonic-process interval sum, not wall
  time; wall/overlap/logical totals, billed cost and first-settlement latency are
  `unavailable` when producer authority is absent.

## 5. Limitations

- The Dafny proof is over an **abstract normalized model** (unbounded `nat`/`int`).
  It does not prove TypeScript, ZIP/UTF-8, numeric runtime, cryptography, I/O, SDK,
  model behaviour or live semantics; those are exercised only as executed tests.
- `graphEconomicsJoin`/`graphTimelineJoin` are intentionally unavailable.
- Source-unobservable metrics remain typed unavailable by contract.
- Q01's transient ZIP is removed after its raw member digest was validated in-test;
  no digest value is claimed for the removed raw file. Sample JSONL/profile/report
  digests **are** retained and verified in `SHA256SUMS`.
- Format recognition is not an authenticity claim.

## 6. Custody / W0 authority mapping

- ENTRY_HEAD `89c6026ea713ea8bcf99297dcec1db9f5226894a` / ENTRY_TREE
  `0ae5dd89b502d260b94359f0bdd7e766c5ccda33`; branch `main`; origin
  `s1onique/clinemm`; clean tracked/staged; 0 protected stashes.
- Parents: TDP-01-C1 (graph v2) D1; TDP-02-C3 (timeline v2) D1; TDP-03-C9 D1
  (C8 stale declaration superseded by C9). Predecessor evidence preserved; no
  producer/authority/SDK path modified.
- SUBJECT_HEAD `dec236b6875d928396354e5a3ce218c770c809d1` / SUBJECT_TREE
  `a2c58cd7d099a531d74fa3f042a8b0319106d2a3` (ACT-owned source/test/proof only).
- Gates on the exact committed subject: repository-hygiene PASS, extension-typecheck
  exit 0, TDP-04 tests 47/47, focused regression 53/53 (8 files), scoped biome lint
  clean, `git diff --check` clean, Dafny 29/0 exit 0.

## 7. Disposition and next step

D1 closes source completion of the TDP capture + analysis track, not live efficacy.
NEXT = TDP-05 operator-owned comparative live evaluation (matched tasks, actual
operator captures). No push, release, VSIX, GUI or live execution was performed.
LIVE_QUALIFICATION = PENDING_OPERATOR.
