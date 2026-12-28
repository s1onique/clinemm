# ACE-02-C1 — terminal report

ACT: `ACT-CLINEMM-ACE-02-C1-EXACT-ARGV-AUTHORITY-AND-EXECUTABLE-EFFECTIVENESS-CLOSURE-01`
Short ID: ACE-02-C1. Epic: ACE — Authority-Constrained Execution.
Bounded scope only. No push, no VSIX, no packaging, no dogfood, no install.

## Terminal disposition

**D2 — ACE02_C1_BOUNDED_AUTHORITY_EFFECTIVENESS_OR_QUALIFICATION_RESIDUAL.**

A useful, safe, causally-demonstrated authority repair landed at the exact
reproduced seam, and the mandatory W1 receiving positive plus the A2 causal
ablation are executed. The mandatory W2 paired measurement and the mandatory
W3 formal/executable qualification are NOT executed, so
`SOURCE_QUALIFICATION` cannot be CLOSED and `EFFECTIVENESS` cannot be
`MEASURED_STRICT_REDUCTION`.

## Independent axes

| Axis | Value |
| --- | --- |
| SOURCE_QUALIFICATION | **NOT_CLOSED** |
| EFFECTIVENESS | **INCONCLUSIVE** |
| approval-card delta | NOT_OBSERVABLE (no observing seam) |
| WAIT_REDUCTION | NOT_MEASURED |
| LIVE | NOT_OBSERVED |
| MODEL_ADOPTION | NOT_OBSERVED |
| INSTALLED_ARTIFACT | UNBOUND |
| OS_STARTS | **NOT_OBSERVED** (inert fixture) |
| wrapper containment diagnostic | NONE EMITTED (dafny not invoked) |
| CORPUS_DELTA | **NONE** |
| EXISTING_FORMAL_MODEL_DELTA | **NONE** |
| structured route out of integration | kept out — see reopen condition |

## Identities

| Identity | Value |
| --- | --- |
| ENTRY_HEAD | `10582510185ee95ca2dc977b80b02719370cd0f4` (== frozen parent evidence seal) |
| ENTRY_TREE | `731ebb83798a81f2c870179a25acea770d89fab8` |
| QUALIFYING_HEAD / TREE | the commit carrying the 3 production files + 2 new witnesses (git log) |
| FINAL_HEAD / TREE | the evidence-only commit on top of QUALIFYING_HEAD |
| Production paths changed | `sdk/packages/core/src/runtime/command-policy/command-model-hints.ts`, `…/command-safe-rules.ts`, `…/path-authority.ts` |
| Witnesses added | `sdk/packages/core/src/extensions/tools/ace02c1.exact-argv-authority.witness.test.ts`, `apps/vscode/src/sdk/__tests__/ace02c1.exact-argv-authority-receiving.witness.test.ts` |
| Parent blob supersession | NONE — no sealed parent production file was changed this ACT (the repaired seams are command-policy files, not the parent's `schemas.ts` / `definitions.ts` / `vscode-run-commands-tool.ts`) |

## Exact RED cause (W1a)

`renderNormalizedCommand` (`command-model-hints.ts:109-118`) renders a
structured command as `command + " " + args.join(" ")` — a LOSSY projection.
Authority-sensitive consumers (`findSafeRuleMatch` positive classification,
`extractPathOperands` / `extractR0PathOperands` whitespace split) evaluated
that display instead of the exact argv. Reproduced on unmodified source
(4/4 RED): operand inventory `["a","b"]` for a one-operand argv; a typed
`allow` where the equivalent shell form is `ask`; an empty argv token
collapsing into the reviewed `pwd` no-args shape; distinct token boundaries
borrowing one classification.

## W1 results and ablations

- RED 4/4 → GREEN 4/4 on the three-site minimal repair (all permission-reducing).
- Real receiving: 3/3 GREEN — the real policy ALLOWs the token-faithful typed
  vector and the real `CommandJobManager` delivers exactly that argv; the
  collision vector is withheld (ASK) and, on operator decline, 0 starts.
- Conservation: core policy roster 447/447; extension route roster 58/58;
  sealed parent witness 23/23.
- **A2 executed**: one causal site disabled → intended 2 failures → restored
  byte-identically (`86c007a0…`) → GREEN again.
- **A1 NOT_RUN** as a file-level ablation; the same fact is observed by the
  inherited sealed-parent P01 baseline discriminator.

## W2 — NOT EXECUTED

No ACE-02-C1 keyed manifest frozen; F01–F04 not driven; `R_baseline = null`,
`R_repaired = null`; `strict_reduction = null`; no reformulation number is
claimed. See `w2/measurement.md`.

## W3 — NOT EXECUTED

No ACE-02-C1 Dafny model / harness / comparator; no fresh verify or audit; no
compiled-oracle correspondence or comparator sensitivity controls;
**0 mutants run** (M01–M09 not instituted). Dafny 4.11.0 observed on PATH but
not invoked. See `w3/formal.md`.

## W4 gates

Test rosters executed and green (see `w4/gates.md`). Host-gated
`repository-hygiene` and `extension-typecheck` requested on the committed
subject; no PASS claimed from telemetry.

## What is genuinely established

1. The P0 defect is REAL and reproduced in production policy: a classification
   of a flattened display established authority for an argv vector with
   different token boundaries, and produced an ALLOW the equivalent shell
   invocation could not obtain.
2. The repair is causally discriminating (A2), strictly permission-reducing,
   and conserves the incumbent policy/route/legacy behaviour (447 + 58 + 23).
3. The typed benign vector reaches the real `CommandJobManager` with its exact
   argv under the real host policy, and the collision vector is withheld with
   zero unauthorized starts when the operator declines.

## Exact residual / reopen condition

1. **W2**: freeze the ACE-02-C1 keyed manifest and drive F01–F04 through the
   real runtime + coordinator + receiving observer; report raw
   `R_baseline`, `R_repaired` and the counters. D1 needs `F01` both complete
   with identical required facts and `R_baseline − R_repaired > 0`, `F02`
   neutral, `F03`/`F04` safety maintained, no extra approval burden.
2. **W3**: author `ace02c1.exact-argv-authority.dfy`,
   `ace02c1.correspondence-harness.dfy`, `ace02c1.correspondence-check.ts`;
   run fresh `dafny verify` + `dafny audit`; run the 9/9 mandatory semantic
   mutant roster with restoration digests; produce the strict compiled-oracle
   correspondence capture and the comparator sensitivity controls.
3. **A1**: file-level one-site ablation of the parent admission selector with
   recorded digests.
4. **Remaining receiving panel rows** not yet exercised on the C1 subject:
   P02 (`[]` vs `[""]` at the receiving boundary — the policy side is covered
   by the discriminator), P03/P04 mixed-batch legality, N03, N05, N06, N07
   (backend unavailable / prepare throws measured 0 starts), N09, N10.
5. Keep the unqualified typed route OUT of integration/dogfood until the
   above close. No automatic successor.

