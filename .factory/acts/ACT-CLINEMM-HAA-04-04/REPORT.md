# ACT-CLINEMM-HAA-04-04 — COMPACTION ECONOMICS COMPOSITION AND SUBSUMPTION

- **ACT_ID**: ACT-CLINEMM-HAA-04-04-COMPACTION-ECONOMICS-COMPOSITION-AND-SUBSUMPTION-01
- **EPIC**: HAA-04 — Context economics and projection integrity
- **OPERATOR POLICY**: DOGFOOD_DEFAULT_ON_PUBLIC_STABLE_OFF unchanged

## TERMINAL_DISPOSITION

**D1 HAA04_04_COMPACTION_ECONOMICS_BOUNDED_REPAIR_FORMALLY_SOURCE_QUALIFIED**

A real correctness defect was reproduced at the selected consumer and repaired
with the smallest possible change, then qualified formally and by the real
route. The candidate estimate — the FIRST quantity of the bounded compaction
economics question — was published by the producer but DROPPED by the trace
metadata allowlist, so no consumer could read it. One allowlist literal fixes
it. Everything else in the bounded contract is SUBSUMED by incumbent facts.

## ENTRY_HEAD/TREE

- ENTRY_HEAD = `b9deb78634cf680169b2e593c605c1f047e1e85a`
- ENTRY_TREE = `f9559aaa6346032a620da918e1343bd48350bcea`
- branch `main`, tracked/staged clean, no active Git operation (the stale
  `AUTO_MERGE` ref is not an in-progress op), no worktrees, no protected stashes.

## PREDECESSOR_HAA04_C8_AND_COMPACTION_CUSTODY

- HAA-04-03-C8 evidence root intact and unmodified: `SHA256SUMS` verified
  (`shasum -a 256 -c` → all OK). C8 FINAL_HEAD `bff107abe1afb4d46d6dd3559cbb9516b0ef5d1d`,
  FINAL_TREE `cc50ce7cafd7c694f4c118a8752eaf0c982ccf6d`.
- Incumbent compaction witnesses re-executed GREEN on the repaired subject:
  `compaction.decision-capture.matrix.test.ts` (18), `decision-capture.conservation`
  (2), `compaction.token-evidence-capture01` (5),
  `latency-sink.compaction-token-evidence-capture01` (5), `latency-trace.test.ts`
  (42) — **72/72 passed** (`haa0404-predecessor-witness-conservation.log`).
- No production source other than the one allowlist literal was modified.

## ACTUAL_COMPACTION_DECISION_INSTALLATION_DISPATCH_USAGE_AND_CONSUMER_ROUTE

| # | Seam | Symbol / file | What crosses the boundary |
|---|---|---|---|
| 1 | eligibility decision | `compaction.ts:1351` `shouldCompact = requestInputTokens >= requestTriggerTokens` | the estimator's candidate estimate |
| 2 | decision identity | `compaction.ts:1411-1412` `decisionOrdinal` / `decisionId = sessionId#iteration#ordinal` | per-session monotonic decision identity |
| 3 | join authority | `compaction.ts:1427`, `:1506-1511` | `preparationRequestId` forwarded verbatim; `decisionJoinAuthority` AUTHORITATIVE iff present else UNAVAILABLE |
| 4 | initiation | `compaction.ts:1531` `compactionInitiated = effectiveMode !== "auto" \|\| shouldCompact` | initiation ≠ eligibility |
| 5 | no-op return | `compaction.ts:1635` auto && !shouldCompact → `return undefined` | no installation, no dedicated attempt |
| 6 | completion outcome | `compaction.ts:2006/2116/2214` `compactionOutcome` completed/failed/cancelled | observed terminal outcome |
| 7 | sanitized consumer | `LatencyTraceSink.onCompactionDiagnostics` → `recordPoint("compaction_decision")` → `sanitizeLatencyMetadata` | `compaction` span ONLY when `compactionInitiated !== false` |
| 8 | final estimate | `agent-runtime.ts:10636` `buildProviderDispatchRecord.estimatedFinalInputTokens` — the SAME estimator over the FINAL provider-visible projection | published on provider submission/completion |
| 9 | confirmed usage | HAA-04-03 E1/E4/E5 certified physical attempts, joined by `preparationRequestId` | per-attempt provider-reported usage |

**Actual consumer**: the sanitized latency trace (`LatencyTraceSink.getTrace()`),
and through it the incident archive export. No new dashboard was added.

## EXECUTED_C01_C07_AND_ACTUAL_TRACE_OR_ARCHIVE_READBACK

`haa0404-c01-c07-witness.log` — **7/7 passed**, SYNTHETIC_REAL, real
`createContextCompactionPrepareTurn` → real `LatencyTraceSink` → sanitized trace readback.

| Row | Result |
|---|---|
| C01 | auto no-op: 1 `compaction_decision` POINT, 0 `compaction` spans, `shouldCompact=false`, `compactionInitiated=false`, returns `undefined` |
| C02 | the repaired decision record carries `requestInputTokens` (>0) with provenance; `shouldCompact === (requestInputTokens >= requestTriggerTokens)` verifiable from consumer fields; `maxInputTokens` derivable as `rawMaxInputTokens / underestimateFactor` |
| C03 | missing preparation → `decisionJoinAuthority=UNAVAILABLE`; two decisions for ONE preparation → same preparation, DISTINCT `decisionOrdinal`/`decisionId` (ambiguous, not resolvable by chronology) |
| C04 | manual mode: `shouldCompact=false` while `compactionInitiated=true`, execution span present with OBSERVED `compactionOutcome="completed"` |
| C05 | distinct certified attempts / known-zero / unknown are HAA-04-03 E1/E5 territory (conserved, 72/72) — no per-logical charge inferred |
| C06 | `actualPreviousInputTokens=123456` is a PRIOR provider value; the candidate estimate is a separate quantity; no `inputTokens` published for the candidate |
| C07 | observer OFF / ON / THROWING sink produce IDENTICAL compaction outcome; sanitized trace contains no message content |

## DECISION_PREPARATION_ATTEMPT_IDENTITY_AND_AMBIGUITY

Decision identity is `(sessionId, iteration, decisionOrdinal)`; the preparation
identity is `preparationRequestId`; the attempt identity is `modelRequestId`.
They are NOT interchangeable. The ordinal is allocated for EVERY decision, so two
eligibility decisions inside one preparation are distinguishable, and a consumer
joining by preparation identity alone finds TWO eligible candidates → AMBIGUOUS
(K1-c). A retry keeps the preparation identity and receives a different attempt
identity, so retries cannot double-count decisions. When the host supplies no
preparation identity the authority is `UNAVAILABLE`, never `AUTHORITATIVE`.

## CANDIDATE_FINAL_ESTIMATE_PROVENANCE_SIGNED_DELTA_AND_SCOPE

- **Candidate estimate**: `requestInputTokens` — the production
  `estimateRequestInputTokens` value at the decision boundary, unit = client
  token estimate, provenance = `compactionStrategy`/`compactionMode`/
  `inputBudgetSource`/`rawMaxInputTokens`/`underestimateFactor`/
  `effectiveMaxInputTokens`. It is NOT provider-reported usage.
- **Final request estimate**: `estimatedFinalInputTokens` — the SAME estimator
  over the FINAL provider-visible projection (after compaction, every
  `beforeModel` transform and budget enforcement), published by
  `buildProviderDispatchRecord`. Same estimator, same unit → directly
  comparable in arithmetic, but a COMPOSITE client delta.
- **Signed delta**: no incumbent consumer computes `candidate - final`
  (grep for a signed-delta consumer returns nothing). The ACT therefore does
  NOT add one; the practical question is answered from the two truthful
  published facts. The model (`CompositeDelta`) proves the sign contract that a
  consumer would rely on: growth stays negative, missing → UNKNOWN,
  incompatible unit/estimator/representation/scope → INCOMPATIBLE.
- **Scope/provenance**: comparability requires EXACT equality of
  unit+estimator+representation and a POSITIVELY ESTABLISHED scope identity.
  An absent scope (`IdentityAbsent`) is not an equality, so no delta is
  produced — matching the fail-closed production semantics.

## INSTALLATION_REFUSAL_NOOP_AND_AUXILIARY_WORK_CONSERVATION

- CHECK ≠ INITIATED ≠ COMMITTED ≠ SUBMITTED. Auto no-op leaves a decision POINT
  and NO execution span, and returns `undefined` (no installation, no charge).
- Manual/overflow initiation happens whatever `shouldCompact` says; the terminal
  outcome is OBSERVED (`compactionOutcome`) and never assumed.
- Auxiliary checkpoint/summarizer work is REAL incurred work: the model proves
  its charge is conserved across installation outcomes
  (`Theorem_K3_AuxiliaryChargeConservedOnFailure`), so a failure does not erase
  a receipt that actually exists.
- A no-op invents no attempt (`Theorem_K3_NoOpInventsNoAttempts`).

## ACTUAL_CERTIFIED_USAGE_KNOWN_ZERO_UNKNOWN_REPLAY_AND_PARTIAL_ROLLUP

Reuses HAA-04-03 E1/E4/E5 unchanged. Known zero is `Present(0)`, distinct from
absent; a partial population is never exact; a duplicated receipt identity is a
CONFLICT, not a silent merge; an identical replay adds no charge. The observed
charge is `Rollup` over certified receipts — the client estimate delta is not an
input (`Theorem_K4_ChargeIndependentOfEstimateDelta`).

## COMPACTION_ISOLATION_PROVIDER_WIRE_AND_COUNTERFACTUAL_LIMITS

NOT established, and the model proves the non-claims from the modelled
observations: no counterfactual savings, no monetary cost, no provider-WIRE
cache-hit, no semantic preservation
(`Theorem_K5_NoCounterfactualSavingsClaim`, `..._NoMonetaryCostClaim`,
`..._NoProviderWireCacheHitClaim`, `..._NoSemanticPreservationClaim`).
The delta is attributed COMPOSITE whenever another transform intervened
(`Theorem_K2_NoIsolationWhenTransformIntervened`). A client content fingerprint
is not provider-wire identity.

## SUBSUMPTION_OR_RED_REPAIR_ABLATION

**RED reproduced → bounded repair.** The producer published the candidate
estimate; the trace allowlist dropped it. A raw-payload-vs-allowlist probe
returned `DROPPED = ["maxInputTokens","requestInputTokens","usedFallbackBudget"]`
and the witness C02 failed on `requestInputTokens === undefined`.
Repair: ONE literal, `"requestInputTokens",`, added to
`LATENCY_METADATA_ALLOWLIST`. Ablation: removing it restores the RED
(2 failed / 5 passed); restoring it returns GREEN (7/7). No other production
change, no new telemetry store, no policy/threshold change.

Everything else is SUBSUMED: the decision/initiation/outcome facts, the final
estimate, and the certified usage already answer the bounded question.

## K1_K5_DAFNY_PROOF_AUDIT_MUTANTS_AND_EXECUTABLE_CORRESPONDENCE

See `formal-coverage.md`. `dafny verify --verify-included-files` → **239
verified, 0 errors**; `dafny audit` → **0 findings**; no-bypass scan clean;
mutants **6/6 rejected** (pristine green before/after); correspondence **21
rows / 26 oracle rows / 0 failures** via `dafny translate js` + Bun.

## PREDECESSOR_FORMAL_CONSERVATION_AND_AFFECTED_GATES

- C8 proof closure preserved: the composition model `include`s the incumbent
  chain and re-verifies it in the same closure (239 verified includes the HAA-04
  kernels). C8 evidence manifest verified unchanged.
- Predecessor witnesses: 72/72 passed.
- Gates: `repository-hygiene` PASS (25461 tracked paths, 0 ephemeral root
  fixtures, 0 non-portable paths); extension typecheck (`bunx tsc --noEmit`)
  exit 0.
- Pre-existing unrelated archive-growth fixture residue (482 vs 481) reported,
  not repaired.

## PRODUCTION_DELTA_AND_UNCHANGED_POLICY_PRIVACY

PRODUCTION DELTA = one allowlist literal in
`sdk/packages/core/src/observability/latency/latency-trace.ts` (a token COUNT —
the same class as `apiMessageTokens`, `requestOverheadTokens`,
`requestTriggerTokens` already admitted). DOGFOOD_DEFAULT_ON_PUBLIC_STABLE_OFF
unchanged; no feature flag touched; raw candidate capture NOT armed; no private
request content gathered; sanitized trace verified content-free (C07).

## DECISION_TABLE (practical questions)

| Question | Disposition | Evidence |
|---|---|---|
| did compaction merely CHECK, do WORK, or COMMIT? | **already qualified / subsumed** | `shouldCompact` + `compactionInitiated` + `compactionOutcome` + span presence; C01/C04 |
| what candidate estimate was observed, with provenance? | **bounded repair** | `requestInputTokens` now admitted to the allowlist; C02, ablation |
| what final-request estimate was observed? | **already qualified / subsumed** | `estimatedFinalInputTokens` (same estimator), already allowlisted |
| is a signed candidate−final delta required? | **deliberately deferred** | no consumer computes or needs one; two truthful facts suffice; model proves the sign contract if one is ever added |
| what actual invocation/usage is attributable? | **already qualified / subsumed** | HAA-04-03 E1/E4/E5 certified attempts joined by `preparationRequestId` |
| is provider-wire cache hit / factual preservation / quality / counterfactual savings established? | **declared non-goal (NOT_ESTABLISHED)** | `Theorem_K5_*` non-claims; a future empirical benchmark would be needed, out of this ACT |

## SUBJECT_HEAD/TREE

Recorded in `FINAL_HEAD.txt` at commit time.

## FINAL_HEAD/TREE

Recorded in `FINAL_HEAD.txt` at commit time.

## EVIDENCE_ROOT_AND_SHA256_MANIFEST

`.factory/acts/ACT-CLINEMM-HAA-04-04/` — `shasum -a 256 -c SHA256SUMS`.

## HOST_LEDGER_SETTLEMENT

`repository-hygiene` and `extension-typecheck` settled on the committed subject;
`root` settled by evidence-backed semantic attestation; outstanding=0.

## Mandatory invariants

- TOKEN_OR_COST_SAVINGS=NOT_ESTABLISHED
- LIVE_QUALIFICATION=NOT_EXECUTED
- VSIX_INSTALL=NOT_AUTHORIZED
- PUSH=NOT_PERFORMED

## NEXT_SINGLE_STEP

Recommend operator acceptance of HAA-04-04 (D1) and then **HAA-04-05 — close the
bounded epic** with explicit delivered guarantees, deferred capabilities and
operator-owned dogfood validation. Not begun autonomously. STOP.
