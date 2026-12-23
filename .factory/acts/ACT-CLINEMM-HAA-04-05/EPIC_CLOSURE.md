# HAA-04 — Context economics and projection integrity — BOUNDED EPIC CLOSURE

ACT: `ACT-CLINEMM-HAA-04-05-BOUNDED-EPIC-CLOSURE-AND-DOGFOOD-HANDOFF-01`
Classification: QUALIFICATION / EVIDENCE CONSOLIDATION ONLY — PRODUCTION DELTA = NONE.
This is a bounded closure of the DELIVERED SOURCE guarantees only. It is not a live,
installed-VSIX, or cost/savings qualification.

## 1. Delivered source guarantees, authorities, proofs, witnesses, limits

| # | Delivered source guarantee (bounded) | Actual production authority | Selected proof / theorem + executed correspondence | Actual runtime / export witness | Declared limits |
|---|---|---|---|---|---|
| **HAA-04-01 / C1** | Shape-invariant eligible ordinary all-text tool-result cap: UTF-16 code units, marker inside the cap, deterministic head/tail, exact omission accounting, surrogate-safe; an infeasible eligible result stops BEFORE provider dispatch through the incumbent refusal authority | `sdk/packages/core/src/session/services/message-builder.ts` (bounded projection + refusal); `sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.ts` (dispatch/refusal ordering) | `tools/formal-verification/verification/haa0401.shape-invariant-tool-result-projection.dfy` + `haa0401.projection-harness.dfy` + `haa0401.projection-cross-check.ts` — C1 **52 verified / 0 errors**, 17-row model↔TS correspondence; offline admission witness | `message-builder-shape-invariant.haa0401.test.ts` (12), `message-builder-refusal-authority.haa0401c1.test.ts` (5) — re-executed 17/17 this ACT | **NOT a token cap; NOT a whole-request bound.** Eligible all-text domain only |
| **HAA-04-02 / C1 / C2** | Eligible structured operation-result aggregate cap: protected identity/facts/order, feasible marker floors, per-slot AND composed late-shaping omission conservation, revision invalidation, no silent erase when the soft byte target is infeasible; the hard refusal authority is conserved | structured operation-result projection in `message-builder.ts` and its composition with the C1 text cap | C2 include set **176 verified / 0** (supersedes the 04-01 projection source via the composed model); actual oracle, revision and dispatch controls | `message-builder-structured-aggregate.haa0402.test.ts` (9), `message-builder-composed-omission.haa0402c2.test.ts` (7) — re-executed 16/16 this ACT | Eligible structured domain only. **Not** arbitrary/mixed media; **not** serialized wire bytes. Original partial HAA-04-02 is NOT retroactively re-attested — successors qualify the bounded scope |
| **HAA-04-03 / C1–C5** | E1–E5 bookkeeping kernel; truthful signed stage estimate and known/unknown usage; distinct certified physical attempts and receipt identity; actual dogfood capture; exact preparation/attempt/usage binding and incident export; observer/privacy conservation | `apps/vscode/src/sdk/dogfood-feature-profile.ts` (`haa0403-context-economics-attribution-capture`), `dogfood-feature-activation.ts`, the incident archive export | Kernel **49/0**; C5 **100/0**, 29 oracle rows / 30 tests, 13 mutants rejected; actual adversarial archive witnesses | `haa0403c3-dogfood-activation-and-projection.witness.test.ts` (6), `haa0403c4-dispatch-identity-binding.witness.test.ts` (2) — re-executed 8/8 this ACT | No all-provider normalization; no causal cost/cache claim |
| **HAA-04-03 / C6–C8** | Conservative exact scope relation; actual eligible FINAL-SUBMISSION predecessor authority (not the preparation); physical-admission ordering; exact session/task/preparation binding at runtime AND archive; equal/differs/unknown whole final-client representation; truthful UNKNOWN on missing scope/history | final-submission lineage + archive scope qualification (runtime + export) | C6-C1 **100/0** (430 oracle rows); C7 **130/0**; C7-C1 **158/0**; C7-C2 **200/0**; C7-C2-C1 13-row archive oracle / 14 tests + explicit namespace witness; C8 **7/7 + 19/19**, 200/0, **no production delta** | `haa0403c7c2-archive-scope-qualification.witness.test.ts` (11) — re-executed 11/11 this ACT | Richer E3 (final-prefix/supersession observation) deliberately DEFERRED |
| **HAA-04-04** | Compaction decision/candidate estimate restored to the EXISTING sanitized trace; decision / installation / submission / attempt and estimate / usage provenance properly distinguished; existing compaction economics facts suffice for the bounded question | one allowlist literal `"requestInputTokens"` in `LATENCY_METADATA_ALLOWLIST` (`sdk/packages/core/src/observability/latency/latency-trace.ts`) — the producer already published it; only the sanitizer dropped it | Composition model `haa0404.compaction-economics-composition.dfy`: **239 verified / 0 errors** (includes the C6-C1→C7-C1→C7→C7-C2→C8 chain), `dafny audit` **0 findings**, no-bypass scan clean, **6/6 mutants rejected**, correspondence **21 rows / 26 oracle rows / 0 failures**; RED→repair→GREEN ablation on the allowlist literal | `compaction.economics-composition.haa0404.test.ts` (7) — re-executed 7/7 this ACT; actual `createContextCompactionPrepareTurn` → `LatencyTraceSink` sanitized-trace readback | A signed composite estimate delta is a **proved contract**, not a new consumer output. **No causal savings claim.** |

Counts are inherited per-stage obligations and are **NOT summed** as unique obligations.

## 2. Source-to-proof identity, supersession, custody

* Predecessor evidence roots verify byte-for-byte — `haa0405-predecessor-manifest-verify.log`:
  02-C2 25/25, 03-C5 32/32, 03-C6-C1 42/42, 03-C7-C2-C1 24/24, 03-C8 13/13, 04-04 23/23.
* **HAA-04-01-C1**: 20/22 entries match. The 2 mismatches are the **repo-root projection/refusal
  source files** (`message-builder.ts`, `session-runtime-orchestrator.ts`) that HAA-04-02-C1/C2 and
  later stages composed. This is expected supersession, not missing evidence: the 04-01 evidence files
  themselves are byte-identical (16/16), and the current bytes are bound by the later 04-02-C2
  manifest (25/25). The predecessor theorem is conserved through the accepted composed models rather
  than by a blind current-hash match.
* **HAA-04-04 identity**: recorded custody hints (subject `4c8cf884084ff971c194fa37163a007a258ede3c`
  / tree `b63c2fa360c7557e894cf850c7f891c36337b2b7`, final `f93f26d7cd26d41760727f5ecff2eda7d587c68c`
  / tree `90b9b5d8e447a8e617a5e5b4323ada183554878b`) are **NOT present as Git objects in this
  checkout** — they come from the clone in which 04-04 was qualified. The evidence bytes themselves
  are conserved here: the 04-04 evidence root verifies 23/23 against its own `SHA256SUMS`, and the
  two commits that carry it in this checkout (`071ec8a60` source + `1ceba7df2` FINAL_HEAD/SHA256SUMS)
  are ancestors of ENTRY_HEAD `1ceba7df2f244379510262b1b2dd1e50fd741887`. **Content custody, not
  ancestry**, is the basis of conservation — recorded honestly, not converted into an ancestry claim.
* **04-04 audit receipt scope**: the executed receipt is `haa0404-dafny-audit.log`
  (sha256 `c40b7394c6b9c33baae94cdd718de528c1db1ce60d663d1601a016c2aa00d9ed`) — the actual
  `dafny audit haa0404.compaction-economics-composition.dfy` run returning 0 findings. The static
  no-bypass scan is reported SEPARATELY and is NOT presented as an executed audit. Both receipts are
  retained at their immutable paths; this ACT re-verifies their hashes, it does not duplicate the
  historical proof runs.

## 3. Kept non-claims of the bounded closure

* No new model, feature, telemetry store, policy, budget or compaction engine was authorized or added.
* HAA-01/02/03, VTK-CFP, CCC, DHP context pressure and unrelated OPD campaigns were NOT reopened.
* Historical partials, absent evidence roots and lineage/custody incidents remain disclosed as
  recorded; successors are **forward-scoped qualification**, never fabricated historical evidence.
* A source-qualified control is **not** a live provider or installed-VSIX qualification.
