# ACT-CLINEMM-HAA-04-03-C6 — E3 FINAL-SURFACE LINEAGE AND SUPERSESSION: COMPARABILITY SCOPE ROSTER

ACT_ID=ACT-CLINEMM-HAA-04-03-C6-FINAL-SURFACE-LINEAGE-AND-SUPERSESSION-01
TERMINAL_DISPOSITION=D2 HAA04_03_C6_FINAL_SURFACE_LINEAGE_PARTIAL
HAA04_03_OVERALL=D2
OPERATOR_POLICY=DOGFOOD_DEFAULT_ON_PUBLIC_STABLE_OFF
ENTRY_HEAD=272818ad212bce0b87f4530136c2d901f73f9a06
ENTRY_TREE=5a6413cda61e1c6bfe309fee06581843f3167a60
PREDECESSOR_KERNEL_CONSERVATION=context-economics-attribution.ts::classifyRequestSeries REUSED UNCHANGED (E3 kernel D1 preserved)

## Scope of this bounded pass (honest)

This ACT is a large multi-layer qualification. This pass delivered a BOUNDED,
REAL subset and stops with D2 rather than claiming D1. Delivered with executed
evidence:

- W0 custody established.
- W1.1 RED reproduced: the comparability gate's union-of-keys defect. Witnessed
  both as a pure seam probe AND as an integration witness through the real
  capture -> reader -> archive path (two distinct actual requests in one scope
  under incomplete comparability facts).
- W2 (first bullet only): smallest production repair — explicit exhaustive
  REQUIRED_SCOPE_DIMENSIONS roster at the incumbent comparability gate.
- Controlled ablation + exact-byte restore + GREEN.
- Affected suites, core typecheck, extension typecheck, repository hygiene, lint,
  SDK dist rebuild + freshness witness.

NOT delivered in this pass (the honest D2 remainder):

- W2 second/third bullets: binding E3 to the ACTUAL final client-side submitted
  surface via the existing preparation identity + final submission/trace
  authority; separating an unsubmitted preparation's E2 observation from eligible
  E3 lineage; scratch update only from eligible observations.
- W1.2/W1.3: later-beforeModel transform, pre-submit stop/refusal/supersession
  between preparation and dispatch, history loss/re-arm/eviction probes.
- W3: the executable C6 Dafny model proving L1..L6, the mandatory negative
  discriminators, the translated-oracle correspondence runner, and predecessor
  Dafny re-execution (C2 176/0, HAA-04-03 49/0, C5 100/0, C5 13 mutants).
- W4: the 20-row executable integration matrix.

Because W3/W4 are mandatory for D1, D1 is NOT claimed.

## W0 — Custody and scope admission

- Repo: /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm, branch main,
  origin git@github.com:s1onique/clinemm.git.
- ENTRY HEAD/TREE: 272818ad212bce0b87f4530136c2d901f73f9a06 /
  5a6413cda61e1c6bfe309fee06581843f3167a60. Tracked tree clean before edits; two
  protected stashes untouched (stash@{0} daf01-wip, stash@{1} WIP on main). No
  active Git operation.
- Predecessor evidence roots preserved read-only: .factory/acts/
  ACT-CLINEMM-HAA-04-03{,-C2,-C3,-C4,-C5}/. No predecessor file modified.
- E3 kernel (`classifyRequestSeries`) reused unchanged; only the BRIDGE
  comparability gate (`classifyScopeComparability`) was repaired.

## W1.1 — Executed RED (absent-both comparability)

Pure seam probe on the assigned subject (pre-repair):

    ABSENT_BOTH=compatible            # {taskId,modelId,requestedProviderId} both sides
    MODEL_DIFF=changed                # positive comparator control
    EMPTY_EMPTY=unknown
    ONE_SIDED=unknown
    GATED_CLASS=fresh-identical-surface   # positive classification from absent evidence
    SURFACE_APPEND=append
    SURFACE_REPLACED_SHORTER=replaced

Integration witness (real route, SYNTHETIC_REAL):
`apps/vscode/src/sdk/__tests__/haa0403c6-final-surface-lineage.witness.test.ts`
- C6-RED-1: two distinct actual requests in one task/session scope. r1 =
  first-observation; r2 has predecessor=observed, identity=distinct,
  surface=equal, and (after repair) scope=unknown, classification=unknown. The
  ACTUAL archive member `cache-evidence-projection-attribution.jsonl` reflects
  scope=unknown / classification=unknown; retained length = 2.
- C6-CONTROL-1: a KNOWN model boundary => scope=changed, classification=
  scope-changed (changed wins over absences).

## W2 — Smallest production repair (comparability roster)

`sdk/packages/core/src/observability/pck-cache-latency/context-economics-bridge.ts`:
added the explicit exhaustive `REQUIRED_SCOPE_DIMENSIONS` roster and iterate it
instead of `Object.keys({...previous, ...current})`. Semantics preserved: known
disagreement wins over absences (`changed`); a required non-invariant dimension
absent on either or BOTH sides => `unknown`; `compatible` requires all required
dimensions established and equal (nonvacuous). `taskId` remains the one declared
invariant ("the scope itself"), as in the incumbent contract.

Core contract test: `context-economics-bridge.haa0403c6.test.ts` — 11/11 PASS.

## Controlled ablation

- Ablation (union-of-keys restored): 3 tests FAIL (absent-both returns
  `compatible`) — `haa0403c6-ablation-red.log`.
- Restored exact repaired bytes (sha256 e5c52e6b…): 11/11 PASS —
  `haa0403c6-ablation-restored-green.log`.

## Gates executed on the assigned subject

- Affected witness suites: 5 files / 22 tests PASS — `haa0403c6-affected-witness-suites.log`
  (C3 dogfood activation, C4 dispatch identity binding, C5 binding adversarial, C6
  final surface lineage, tdp03c4 adapter lifecycle).
- Core E2/E3 + C6 bridge tests: 2 files / 28 tests PASS —
  `haa0403c6-core-e2e3-and-bridge-tests.log`.
- Extension typecheck `tsc --noEmit`: EXIT=0 — `haa0403c6-extension-typecheck.txt`.
- Repository hygiene `bun run verify:repository-hygiene`: PASS —
  `haa0403c6-repository-hygiene.txt`.
- Biome lint (changed files): exit 0 — `haa0403c6-lint-core.txt`,
  `haa0403c6-lint-extension.txt`.
- SDK dist rebuild `bun run build:sdk`: EXIT=0. Freshness note: the consumed
  `@cline/agents` dist was STALE (built 13:19, before the C4 source change at
  15:29 that added `preparationRequestId` to the beforeModel hook at
  agent-runtime.ts:9167). Rebuilding restored the real C4 identity handoff; both
  C4 and C6 witnesses passed afterwards.

## Honest limitations

- SYNTHETIC_REAL only; no live/paid provider execution; VSIX not installed;
  nothing pushed.
- The actual production scope fact seam (`scopeFactsFor`) supplies only
  taskId/modelId/requestedProviderId. After the roster repair the real route
  classifies comparability as `unknown` where the required dimensions are
  unobservable — the intended FAIL-CLOSED outcome, not a positive classification.
  Positively establishing the remaining dimensions (serving provider, context
  epoch, route, request format, instruction digest, tool schema digest) from
  actual authoritative facts at the final submitted surface is the outstanding
  work (W2 bullet 2 / L2).
- No Dafny C6 model, no translated-oracle correspondence, no 20-row matrix in
  this pass.

