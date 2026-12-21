# ACT-CLINEMM-TDP-03-C1 — Dispatch Authority, Accounting Contract Correction and Composed Qualification

- ACT_ID: `ACT-CLINEMM-TDP-03-C1-DISPATCH-AUTHORITY-ACCOUNTING-CONTRACT-AND-COMPOSED-QUALIFICATION-01`
- TERMINAL_DISPOSITION: **D2 TDP03_C1_ATTRIBUTION_PARTIAL**
- TDP03_OVERALL: **PARTIAL** (parent D2 stands; D1 NOT established)
- Repository: s1onique/clinemm, branch `main`, single worktree.

## Custody

- ENTRY_HEAD `2196b7f927899219d4ce3d46e7af0063bfdad318` / ENTRY_TREE `21136df626c65bdeb0d9b960e0c9e188e9189482`
- WORKTREE clean tracked/staged, PROTECTED_STASHES none, no active git op.
- Predecessor FINAL_HEAD `bd11eed08fb5941d061ad91ca30d621a8ce8edde` exists but is NOT an ancestor of ENTRY_HEAD (rebased); identity reconciled by content.
- PREDECESSOR_BLOBS recomputed and MATCH the parent report: TS `0522037feb7070781f94ade64a5af8ff5e4093e9`, Dafny `65bde9ddd2bf7c08f65305de5056b59735bfe242`. Parent evidence root and archives preserved untouched.
- SUBJECT_HEAD `b38ad53d68fb9ad33768d755f79e582824635ef7` / SUBJECT_TREE `f8626c950c3890af1a30e1bd15be43814ebb4cc7`.
- Subject blobs: TS `04b05c8eb88a48930e361025faafe448561eab5e`, Dafny `c08b27b33cc2e3ff741e432a3753d5c709119453`, contract test `c64f068846113293d4b29821a874415ee7f05529`, correspondence test `f60d52337de06a30fdae8533649213aaa52ff0e3`, discriminator test `a7f31856f483cf6a01b19e2a7d4cbdd78d01f5a2`.

## W0 — Actual dispatch authority (established)

SHIPPED SEAM: `sdk/packages/agents/src/agent-runtime.ts`.

- LOGICAL request identity = `preparationRequestId` (minted once per `prepareModelRequest`, stable across provider retries).
- PHYSICAL attempt identity = `providerAttemptId` (`modelRequestId`, re-minted per attempt in `streamPreparedRequest`).
- ACTUAL dispatch instant = `streamPreparedRequest` calls `observeProviderRequestSubmitted(request)` immediately BEFORE `config.model.stream(request)`; sink is reachable from production (`vscode-session-host.ts` wires `modelBehaviorTraceSink` into the real SDK config); observation is synchronous and failure-isolated.
- TWL committed owner is read synchronously from the session-host binding (`connection.coordinator.model().activeItemId`, `.revision`).
- `feedTaskWorkLedgerRuntimeRound` (turn-started tick) and `before-model-composition` are NOT dispatch.
- W0_REAL_DISCRIMINATOR: `tdp03c1.dispatch-authority.discriminator.test.ts` 2/2 PASS on the real AgentRuntime + deterministic offline held fake provider + real sink + real TWL ledger: dispatch under item A, later REAL selection of item B (live owner becomes B), delayed completion of the original result, frozen record stays owned=A with revisionKnown=true; negative witness: a before-model STOP leaves beforeModel evidence but ZERO dispatch observations and zero provider invocations.

## W1 — Contract correction (repaired, R01–R05)

Rewritten `dispatch-attribution.ts`: validated collision-free JSON-tuple identity with authoritative `preparationRequestId` + separate attempt identity; explicit unknown revision; detached/frozen receipts and projections; validated/bounded caps (NaN/Infinity/negative safe); bounded eviction with bounded tombstone ring and disclosed `identityCoverage: degraded` (evicted replay refused); scoped admission; duplicate-vs-conflict via content fingerprint; multiple-logical-receipt ambiguity; source-authorized revision semantics (cumulative_replacement / disjoint_delta / unsupported); attempt-basis separation with mandatory attempt identity; safe-integer checked addition with exact/null subtotal on overflow; per-semantics partitions; truthful coverage; privacy-allowlist export with exact UTF-8 budget and typed `unavailable` below the minimum envelope.

## W2 — Corrected Dafny + correspondence

- DAFNY_VERSION 4.11.0; `dafny verify`: **67 verified, 0 errors, exit 0** (receipts/dafny-verify.log).
- Corrected non-vacuity: `CountUnknown([a,b,u,at]) == 1`, `LogicalRows([a,b,u,at]) == [a,b,u]`; preserved negative witness `PredecessorExpectationsAreFalse()`.
- Abstract admission model mirrors the repaired TS transitions (dispatch transition, immutable binding, duplicate/conflict/multiple-logical/authorized update/attempt guard, eviction/coverage loss).
- Correspondence harness `tdp03c1.correspondence.test.ts` (13 tests PASS) maps I01–I08 to the actual TS admission/normalization/projection/export functions with positive and negative controls.

## Evidence classes and remaining gaps (why D2)

- W0 discriminator: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (real runtime/sink/ledger; offline fake provider transport).
- Contract + correspondence: SYNTHETIC (isolated). Dafny: abstract proof.
- NOT EXECUTED: production composition wiring into allocation evidence / incident export ZIP/JSONL; Q02–Q09 full witness matrix (duplicate/conflict over the real receipt producer, incumbent CE parity, timing/overlap, retained pair, legacy compatibility, noninterference matrix across normal/absent/throwing observer at the export boundary); physical-attempt/cost provenance (unavailable in the incumbent producer); graph join (unavailable).

## Gates

- tests: 3 files, 40 tests, 40 passed, exit 0 (receipts/vitest-tdp03c1.log)
- repository-hygiene: PASS exit 0 (receipts/repository-hygiene.log)
- extension-typecheck: PASS exit 0 (receipts/extension-typecheck.log)
- biome check on the 4 owned TS files: clean. git diff --check: clean.

## Source qualification terminal values

FORMAL_QUALIFICATION=PROVED_ABSTRACT_CONTRACT
DAFNY_ERRORS=0 / DAFNY_EXIT=0
RUNTIME_CORRESPONDENCE=EXECUTED_PASS (I01–I08 mapped to actual TS functions)
NONVACUITY=EXECUTED_PASS
LIVE_QUALIFICATION=PENDING_OPERATOR
PUSH_RELEASE_VSIX_GUI_LIVE_EXECUTION=NOT_EXECUTED
NEXT=TDP04_ELIGIBILITY_REVIEW_ONLY_AFTER_D1_ACCEPTANCE

EXACT_REOPEN_CONDITION: wire the observational seam into the incumbent allocation-evidence / incident-export composition as a versioned optional subrecord; execute Q02–Q09 (real receipt producer duplicate/conflict, CE parity, timing/overlap, retained pair, legacy compatibility, noninterference matrix at the export boundary, real ZIP/JSONL member comparison); record receipts here and attest D1 only when all pass.
