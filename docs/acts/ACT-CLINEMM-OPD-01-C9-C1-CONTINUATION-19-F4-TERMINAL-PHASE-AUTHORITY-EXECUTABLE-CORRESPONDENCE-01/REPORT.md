# ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-19-F4-TERMINAL-PHASE-AUTHORITY-EXECUTABLE-CORRESPONDENCE-01

Bounded **F4 only** ACT. **Production delta: NONE.** Dedicated testbed: none
(prohibited). Overall OPD remains **D2**; this bounded ACT is D1 for F4 only.

## 1. Entry custody

- Entry HEAD `7f8964accdc21983f43f82fdc437e7e0512ccc62`, tree
  `4ff05c3dfdaa89bb5154c6957b5f2de0ab3d5fe0` (accepted C18 final) — observed,
  matched, clean tree, branch `main`.
- `SEP01-baseline-vscode` stash preserved; foreign/prunable worktrees untouched;
  no reset / rebase / cherry-pick / push.
- Frozen C4/C10 model bytes, C11 witness bytes, C15/C17/C18 evidence and all
  runtime bytes unchanged.

## 2. The model gap that was closed (versioned successor)

The frozen `opd01c9c1c4.composed-owner-lifecycle.dfy` truth-phase domain is
`TIdle | TStreaming | TAwaitingFollowup | TResumable | TCompleted` and has **no
`Error` constructor**. Production commits a distinct `error` phase through
`session-event-turn-complete-error` when `messageTranslatorState.wasErrorSeen()`
(non-recoverable errors only).

New versioned artifacts (all NEW; predecessors byte-exact):

- `tools/formal-verification/verification/opd01c9c1c19.f4.terminal-phase-authority.dfy`
- `tools/formal-verification/verification/opd01c9c1c19.f4.harness.dfy`
- `tools/formal-verification/verification/opd01c9c1c19.f4.strict-correspondence.ts`
- `tools/formal-verification/verification/opd01c9c1c19.f4.comparator-controls.ts`
- `tools/formal-verification/verification/opd01c9c1c19.f4-receipt.ts`
- `apps/vscode/src/sdk/__tests__/opd01c9c1c19.f4-terminal-authority.test.ts`
- `apps/vscode/src/sdk/__tests__/opd01c9c1c19.f4-completed-authority.test.ts`
- `apps/vscode/vitest.config.opd01c9c1c19.ts`

Successor phase domain: `F4Phase = F4Inherited(C4.TruthfulPhase) | F4Error`.
`Error` is never folded into `Completed`/`Resumable`; its C8 projection is an
explicit, first-class absence (`NoC8`). AwaitingFollowup/Resumable are **not**
re-modelled: the successor delegates the state effect to the frozen C10
`Release10` through `ComposedStep10` and proves conservation.

Model→source map (guard order):

| Outcome | Source predicate (`SdkSessionEventCoordinator`) | Writer |
|---|---|---|
| AwaitingFollowup | `reevaluateDeferredContinuation` eligible, `!marker.interrupted` | `session-event-turn-complete-resumable-straggler-preserve` |
| Resumable | eligible, `marker.interrupted`, occurrence `marker.interruptionOccurrence` | `session-event-turn-complete-interrupted-resumable` |
| Completed | `wasAttemptCompletionSeen && wasTerminalResponseCommittedThisTurn`, barrier clear | `session-event-turn-complete-completed` |
| Error | `!straggler && wasErrorSeen() && !recoverable` | `session-event-turn-complete-error` |

**Error scope (honest):** the real `run-failed` → legacy `{type:"error", error,
errorClass, recoverable:false, iteration}` object carries **no** `runId`; the
committed `error` write passes **no** pause cause. The ACT represents the absent
occurrence as `srcOcc=0` / `cause=none` and proves that absence from the route
premise — no runId, sourceOccurrence or pause cause is invented.

**Completed scope (honest):** a declaration (`content_start`) and partial content
are NOT an authoritative committed response; the commit requires
`wasTerminalResponseCommittedThisTurn`. Classification of the Completed/CP route
is **SYNTHETIC_REAL / REAL_PRODUCTION_SEAM** (real Elm kernel, real coordinator,
real translator, real `TurnStateTracker`, real reducer), never LIVE. The
recoverable stimulus is explicitly labelled SYNTHETIC (its only synthetic
property is `recoverable: true`).

## 3. Roster — 15 declared boundaries, 19 compared fields + `stamp` diagnostic

| Trace | Rows | Fields | Result |
|---|---|---|---|
| A ordinary deposit/hold/release | 3 | 57 | GREEN |
| R interrupted deposit/hold/release | 3 | 57 | GREEN |
| C completed probe (no-response/submission/commit) | 3 | 57 | GREEN |
| CP partial/requested no-false-completed control | 2 | 38 | GREEN |
| E genuine failing-producer error | 2 | 38 | GREEN |
| ER recoverable no-terminal control | 2 | 38 | GREEN |
| **TOTAL** | **15** | **285** | **285/285, 0 mismatches, 0 problems** |

Compared schema (per row): `phase`, `c8phase`, `ownerBound`, `ownerRun`, `gen`,
`markerBound`, `markerInterrupted`, `errSeen`, `recov`, `committedResp`,
`cause`, `srcOcc`, `writerTag`, `pubsDelta`, `rawPubs`, `effDelta`, `effCount`,
`completionCommits`, `authRows`. `stamp` is printed and declared
**diagnostic-only** (never equated to the shared minter seq).

Delta columns and `writerTag` are the effect of the SINGLE declared operation
producing the boundary (real pre/post samples). One run-identity bijection per
trace; declared absence is compared as a value (`none` / `0`).

## 4. First executable comparison and the three genuine premise gaps it found

First comparison against the compiled oracle **rejected** 3 model/premise gaps
(all MODEL errors, none a production defect):

1. the Completed route's Q5 deferral deposits a marker (`markerBound=true`);
2. `wasTerminalResponseCommittedThisTurn()` is a carried premise (`C_01`,
   `C_02`, `E_01` observe `true`);
3. the ER ordinary `done` does NOT overwrite the live interrupted marker
   (`markerInterrupted` stays `true`).

Only the versioned model + harness premises were corrected; the exact witnesses
were re-run to GREEN: `required=15 executed=15 compared=285 passed=285
expectedCompared=285 green=true problems=[] mismatches=[]`.

## 5. Formal qualification (committed bytes)

Transitive include closure = **10 unique modules**, each `dafny verify` AND
`dafny audit` under pinned `nix develop path:./tools/formal-verification`
(Dafny 4.11.0 / Z3 4.16.0 / Node v22.22.3 / bun 1.4.4):

| Module | verified | errors | audit findings |
|---|---|---|---|
| C19 F4 harness | 9 | 0 | 0 |
| C19 F4 model | 30 | 0 | 0 |
| C10 composed | 22 | 0 | 0 |
| C7 | 5 | 0 | 0 |
| C6 | 41 | 0 | 0 |
| C5 | 46 | 0 | 0 |
| C4 | 59 | 0 | 0 |
| C1 accepted-owner | 49 | 0 | 0 |
| C8 admission-atomicity | 32 | 0 | 0 |
| C3 terminal-application | 70 | 0 | 0 |

Zero assumptions/axioms added; inherited invariants unweakened. F4 lemmas over
the SAME executed operations: ordinary release ⇒ AwaitingFollowup (≠ Completed,
≠ Error); interrupted release ⇒ Resumable with its own occurrence;
withheld/retained/discarded release commits nothing; Completed requires a
committed response (declaration without it ⇒ awaiting_followup, never
Completed); Completed commit promotes exactly one authoritative row; hold
commits nothing; non-recoverable error ⇒ distinct `Error` with `NoC8` and
`srcOcc=0`; recoverable error ⇒ no terminal authority; straggler-preserved ⇒ no
error; four authorities pairwise distinct; C10 conservation on the delegated
route.

## 6. Compiled oracle and complete receipt

Fresh `dafny build --target:js` + `node` run of the compiled oracle inside the
pinned shell; the ACT-owned receipt runner binds the committed subject, the
model + transitive closure, comparator, controls, both witness files, the vitest
config, the toolchain, the compiled JS size/hash and the raw expected/observed
hashes:

`evidence/f4-receipt.json` — `requiredComplete=true`, build/node exit 0,
`expectedRows=15`, `green=true`, `compared=285`, `passed=285`, `controls 24/24`.

## 7. Affected F4 controls — 24/24 (`evidence/controls-summary.json`)

Comparator-level corruption controls (wrong expected/observed value, duplicate
model field/row, duplicate observed row within and ACROSS payload documents,
duplicate observed field, missing/extra row, missing/extra field, malformed
JSON, wrong type, zero rows, out-of-order rows, stale identity) **plus** six F4
semantic mutants: ordinary release mis-typed as Completed, Error as Completed,
partial promoted as Completed, recoverable becoming terminal, wrong writer, and
an invented occurrence where absence is declared. Baseline restored GREEN.

**Honest classification:** these are COMPARATOR-level controls. No Dafny
transition-mutant kill was executed (no admitted narrow F4 transition-mutation
route was used); reported as **NOT_EXECUTED**, never as a mutant kill. Raw
output corruption is comparator-level, never a Dafny mutant kill. The full
affected canonical mutation set remains globally pending.

## 8. Lint / diff / host gates (committed subject `33d1fc3d…`)

- biome check over the ACT TS delta: exit 0 (infos/warnings only, no errors).
- `git diff --check`: clean.
- `bun factory/scripts/check-repository-hygiene.ts`: exit 0, PASS (27935
  tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths).
- `cd apps/vscode && bunx tsc --noEmit`: exit 0.

## 9. Identities

- Qualifying source subject: HEAD `33d1fc3d88030f445cac1830b3a0d22f6943acc7`,
  tree `4fcea8ea10ca9187fae233785afc58c835f634ee`.
- First implementation commit: `f0e2689c3ae4ff8bb0ab6e4e66b8d3e24c702de4`.
- Final HEAD/tree: the evidence-only commit that adds this directory (see
  `git log` and the FINAL digest). No future SHA is guessed.
- `SHA256SUMS` covers every stored evidence artifact and the F4 source files.

## 10. Limitations / remaining global qualification

Bounded F4 only. NOT in scope: F6 marker scope/survival/barrier closure, general
P1, the corrected C11 ten-row final rebinding, the full 19-marker mapping, an
integrated roster, canonical admission/VTK/CQ and the affected full mutants.
Artifact qualification is operator-owned and NOT EXECUTED; live qualification
pending operator; no overall OPD qualified handoff.

