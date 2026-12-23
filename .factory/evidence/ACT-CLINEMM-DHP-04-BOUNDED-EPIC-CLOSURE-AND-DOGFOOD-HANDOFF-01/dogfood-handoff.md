# W3 — operator-read-only dogfood handoff

Read-only classification recorded at QUALIFYING_HEAD `5208c6b50` /
tree `d99e68fa…`. **No activation step, no flag change, no default change, no live
trial, no new diagnostic.** Effective *running* settings are UNOBSERVED (this ACT
ran no runtime).

Activation vocabulary: SOURCE_DEFAULT (incumbent source path, no feature gate),
SHADOW_ONLY (observation-only projection, decides nothing), QUALIFIED_DOGFOOD_PROFILE
(reachable through a registered dogfood-profile entry), EXPLICIT_OPT_IN,
NOT_APPLICABLE, UNKNOWN. In every row the "activation" is a *source* fact only —
there is no claim about an installed extension or an actual runtime.

| Unit | Status | Activation | Bounded guarantee / passive evidence | Limitations & stop/reopen | Compatibility | Future qualification |
| --- | --- | --- | --- | --- | --- | --- |
| DHP-03-01 | HISTORICAL_ONLY | NOT_APPLICABLE | historical reproduced gap (persisted canonical bytes survived reconstruction, volatile reference did not) | not a current negative expectation; superseded by 03-02/C1 | n/a | none under DHP-04 |
| DHP-03-02 + C1 | CURRENT_SOURCE_QUALIFIED | SOURCE_DEFAULT | occurrence-bound durable reference + retained canonical payload correspondence; same reference/content across reconstructed service, bounded cache and honest unavailable results; authoritative retention filters stale residency | reconstructed-service seam only; no OS/native restart, crash durability, arbitrary compaction, cross-session entitlement or producer reexecution | TS source at `tool-result-cache.ts`; occurrence identity = (session, tool_use_id, canonical content) | native restart / crash durability — needs a separately approved evaluation |
| DHP-03-03 + C1 | CURRENT_SOURCE_QUALIFIED | SHADOW_ONLY (reachable only when a compaction-shadow sink is installed; the sink feature `hep-compaction-shadow` is `DOGFOOD_DEFAULT_ON` with `dogfoodDefault=true`, env `CLINEMM_EXPERIMENTAL_HEP_SHADOW`, per the source registry — effective running value UNOBSERVED) | additive predictive context-pressure projection with explicit provenance (`CERTIFIED_PRIOR_RECEIPT / UNJOINED_PRIOR_OBSERVATION / UNKNOWN`); correct current preparation scope; threshold arithmetic `B=max(0,W−R−H)`, R=0 at the observed seam; independently certified physical submission lineage | shadow-only, decides nothing; unjoined observations never acquire current route identity; no actuation; no tokenizer/accuracy/economics claim | additive fields on the observation payload; absent-safe when no sink is installed (no allocation, no I/O) | provider estimate calibration or tokenizer exactness — separate evaluation required |
| DHP-03-04 + C1/C2/C3 | CURRENT_SOURCE_QUALIFIED | SOURCE_DEFAULT | bounded independent admission / terminal / settlement facts; committed-reader boundary (independent read of committed `globalState.json`); complete retained identity; Elm authority separation; C2 classification repaired; C3 acknowledgement-before-handoff conserves retained acknowledged facts for the incumbent single serialized writer | recorded facts confer no new execution authority; no automatic replay; no native durability; advisory writes (`persistSafely()`), external writers, unknown commit outcomes and OS crash consistency not generalized | durable key `clineDurableJobLifecycles`, incumbent `maxRecords` bound (default 256) | advisory-write/external-writer interleavings, stronger durability — separate evaluation |
| DHP-03-05 | CURRENT_SOURCE_QUALIFIED | SOURCE_DEFAULT | version-1 messages decoder + supported bare-array legacy interpretation; unsupported/malformed data refused; read does not rewrite | `VERSION_BOUNDARY_SOURCE_QUALIFIED_NO_LEGACY_TRANSITION`; no invented migration chain, no artifact-format rollout | `version: 1` in the session artifact contract | any real legacy migration — separate approved policy |
| DHP-03-06 | DEFERRED (D2) | NOT_APPLICABLE | none — `DEFER_UNESTABLISHED_RESTRICTION`; bounded production change NONE; no model, no proofs, no claimed safeguard | no implemented limit; no new delegation behaviour | n/a | prerequisite policy (see `deferred-backlog.md`) |
| DHP-03-07 | CURRENT_SOURCE_QUALIFIED (historical-cut helpers; no product delta) | SOURCE_DEFAULT | exact ordered history projection, user-run ordinal convention, truthful refusal, immutable source | `READ_ONLY_PROJECTION`; the ordinal is a convention, not a durable revision-stable point identity; no artifact publication/readback; no active fork functionality | incumbent `checkpoint-restore.ts`, `fork-metadata.ts`, `user-run-messages.ts` | durable point identity / active fork — separate evaluation |

## Operator-visible passive evidence already present (labels only; no new workflow)

- `hep-compaction-shadow` registry entry exists in
  `apps/vscode/src/sdk/dogfood-feature-profile.ts` (`DOGFOOD_DEFAULT_ON`,
  `dogfoodDefault=true`, override `CLINEMM_EXPERIMENTAL_HEP_SHADOW`); its sink is the
  only carrier of the DHP-03-03 shadow projection (`compaction.ts`
  `publishCompactionShadowObservation`). With no sink installed the block does no
  work. Whether an actual running host has the sink active is **UNOBSERVED** here.
- Every other delivered unit (03-02, 03-04, 03-05, 03-07) is incumbent source with
  **no** feature gate or dogfood flag in its load-bearing files (grep for
  `DOGFOOD_FEATURE`/dogfood gating over those files returns nothing at QUALIFYING).

## What HANDOFF_READY does and does not mean

HANDOFF_READY means only that the source-qualified scope and the operator-facing
boundaries are accurately recorded. It does **not** mean installed, activated,
live-qualified, packaged or released.

## Unobserved runtime boundaries (explicit)

- OS/native restart, crash/power-loss/fsync durability.
- Real provider estimate calibration and tokenizer-exact token accounting.
- Full host readback of a durable store across a real process restart.
- Active fork artifact publication / readback.
- Actual library of external simultaneous writers.
- Effective running dogfood profile values (unobserved).

