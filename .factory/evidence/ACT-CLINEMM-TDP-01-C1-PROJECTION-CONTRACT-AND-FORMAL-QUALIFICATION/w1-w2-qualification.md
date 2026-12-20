# ACT-CLINEMM-TDP-01-C1 — W1/W2 source qualification

## W1 projection repair (schema v2)

`apps/vscode/src/sdk/task-work-ledger/committed-decomposition.ts` enforces three contracts:

1. **Structural identity privacy.** Only the host-owned fixed identifier `root` is presented verbatim. Every other observed identifier (node, parent, child, dependency, active/root reference, unresolved target, omitted node identity, quantum owner) passes through `presentScopedIdentities()`: SHA-256 over `scope\0raw\0tag` -> `alias#<16 hex>`, with deterministic collision re-aliasing (`alias#<24 hex>` + bounded counter). The presentation map is injective over the observed identity universe; alias diagnostics contain `{alias, reason}` only (no raw value, no reverse dictionary). `qualificationIdentityDigest` is a qualification-only collision seam. Regex/shortness is no longer confidentiality. Kernel state/assurance values are allowlisted from the kernel vocabulary; unknown values become `"unknown"`/`null` with a safe reason code, never echoed arbitrary text.
2. **Whole-record UTF-8 byte budget.** Effective `maxBytes` (default 32768, ceiling 131072, documented minimum 1024) bounds `Buffer.byteLength(JSON.stringify(record), "utf8")` for the complete decomposition value, including envelope, metadata, aliases, omitted/unresolved lists, reason codes and optional text. A deterministic reduction loop trims alias diagnostics, omitted ids, unresolved references, edges, then nodes; a final exact serialized-byte guard returns `null` when the mandatory envelope cannot fit. `session-host.ts` maps `null` to `TWL_COMMITTED_DECOMPOSITION_BUDGET_UNAVAILABLE_REASON`; no oversize record is emitted.
3. **Truthful completeness/counts.** Coverage is `complete | truncated | invalid | unavailable`. `invalid` covers malformed/duplicate node records, malformed/duplicate/contradictory relations, unresolved references and missing root. Count partitions conserve: `nodesObserved = nodesUniqueObserved + duplicateNodeRecords + malformedNodeRecords`; `nodesUniqueObserved = nodesEmitted + omitted.nodeCount`; omitted nodes partition into node-limit + byte-limit; `edgesObserved = edgesEmitted + omitted.edgeCount`; omitted edges partition into omitted-endpoint + edge-limit + byte-limit. Reciprocal parent/child declarations of one edge dedupe by declaration class. `complete=true` only for valid, fully represented graphs.

Schema version was bumped to `2`; `classifyCommittedDecompositionSchema()` classifies `v2`, `legacy_v1` (weaker privacy/budget/completeness, never promoted) and `unreadable` explicitly.

## W2 executable coverage map

- **Q01** R01 RED->GREEN privacy: default structural node/reference canaries and omitted/unresolved/alias fields contain no raw model text; production default incident export uses the same default; opt-in text capture remains explicit, bounded and off by default.
- **Q02** scoped presentation uniqueness, deterministic same-scope equality, scope isolation, simulated colliding digest injectivity, edge joins, no raw leakage/reverse map.
- **Q03** R02 RED->GREEN complete JSON UTF-8 size within effective budget (R02 1024/2/60 case, metadata-heavy non-ASCII opt-in, exact-fit/one-over, minimum-envelope refusal); production test verifies actual exported subrecord bytes.
- **Q04** R03 RED->GREEN duplicate/malformed/missing-root/unresolved/mismatch invalidity, exact count partitions, valid complete vs valid truncated.
- **Q05** observed-only topology, endpoint joins, unique emitted ids, topology distinguishability, pending/zero-round nodes, explicit deterministic omissions.
- **Q06** canonical allocation totals/coverage and revision/identity conserved independently of truncation; unknown allocation counters stay `null`; snapshot unmutated; production test checks canonical TEL-03 totals.
- **Q07** production manual/automatic incident export, retained-after-disposal origin, unobserved explicit absence, legacy v1/v2/unreadable classification.
- **Q08** malformed snapshot/diagnostics and budget failure yield bounded explicit unavailable/invalid without throwing or mutating ledger/revision; production unobserved case remains explicit absence.
- **Q09** structural privacy audit distinguishes the new `committedDecomposition` subrecord from legacy incumbent TEL-03 `committed.breakdown` (which may still carry raw labels); no archive-wide anonymity claim; capture not widened.
- **Q10** formal correspondence cases and verifier receipt below.

## W3 formal model and correspondence

`tools/formal-verification/verification/tdp01c1.projection-contract.dfy` (Dafny 4.11.0) verifies with **42 verified, 0 errors**, no `assume`/axiom/`verify false`/extern/expect bypass. Named obligations: `NodePartitionConservation`, `EdgePartitionConservation`, `InjectivePresentedIdentity`, `NoInventedEdges`, `CompletenessIsSound`, `BudgetConservation`, `StructuralProvenance`, with non-vacuity examples. The model is an abstract specification only: it does not prove JavaScript JSON encoding, UTF-8 byte length, SHA-256 collision resistance, alias anonymity, runtime correspondence or the whole exporter. `tools/formal-verification/verification/tdp01c1.formal-verify.ts` binds the model to actual production projection fixtures and emits deterministic Q01–Q10 rows; its run was PASS with all rows green and formal status `PROVED` for the abstract contract.

## Separately tracked status and surviving limitations

- Source qualification: GREEN on the current working tree (40 focused + 60 affected tests; direct `tsc --noEmit`, compat and webview typechecks; repository hygiene).
- `FORMAL_QUALIFICATION=PROVED` for the finite abstract Dafny contract only; source-to-model correspondence is executable fixture evidence, not a proof of the serializer/runtime.
- `LIVE_QUALIFICATION=PENDING_OPERATOR`; no VSIX build/install, live provider call or push performed.
- Legacy archived TEL-03 records and legacy v1 decomposition subrecords retain their weaker privacy/budget/completeness properties; historical evidence was not rewritten.
- Scoped aliases do not provide a cross-version/raw reverse join; no reverse mapping was exported. Operator text opt-in is not newly wired to a runtime toggle.
- Repository delivery: the delivery session committed the exact ACT-owned set. Subject `c10afcb9aa4a59135a0827974776f7889e663f30` (tree `9aad88ae2ee9fb09bc53cd4e0737b405dc573b84`) carries source/tests/proof; the evidence commit is a child of it. Nothing was pushed or packaged.
