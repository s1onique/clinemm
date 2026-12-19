# W4 — FROZEN QUALIFICATION CONTRACT (subject for VTK-10-02)

Status: FROZEN for the successor proof ACT. No formal proof is claimed here.

## 1. Subject binding

Production source (Elm, NOT TypeScript):

    apps/vscode/elm/task-work-ledger/src/Transition.elm
      eligibilityRefusal : Model -> WorkItem -> Maybe EligibilityRefusal   (436-452)
      isOpen             : WorkState -> Bool                                (397-399)
      isEligible         : Model -> WorkItem -> Bool                        (455-456)
      EligibilityRefusal / Violation constructors                           (Domain.elm:418-421, 890-906)
    apps/vscode/elm/task-work-ledger/src/Domain.elm
      WorkState (205), hasTerminalDisposition (1096), applicabilityApplies (1113),
      findItem, unresolvedDependencies (1291), dependenciesSatisfied (1277)
    apps/vscode/elm/task-work-ledger/src/Codec.elm  violationLabel (434-...)

Source identities (sha256, read at ENTRY):
  Transition.elm  bf7685a6a3310973ef3e0bd2ab5b0a913df7f5ed2bb924bfc98b219ddfabd0e1
  Domain.elm      d567d748caf8d76dfc8bac9aa8ae8424927a48d7e6e82cbada6d40d13fd69b6c
  Codec.elm       c2da29dbd910eff51d35d94be300f4f03424bc59c0ce025205ed2ba50e405ed5
  Main.elm        4f1954dc35baf25ebf61c8c851fa88dcb03a65ef29041dae258104d278e1461e
  vendor/task-work-ledger.js 3df8edf81ea4003cd4f9eb6c621a635c6a803904e47304f21280ebd00eb3f15c

Consumer boundary (the ONLY production consumer of the result):
  `Transition.selectItem` (Transition.elm:1042, refusal mapping 1053-1063) and
  `breakdown` ownership handoff (`isEligible`, ~1013)
  -> host: `coordinator.ts:833 selectItem` -> `run({tag:"select_item"})`
  -> kernel load: `elm-bridge.ts loadTaskWorkLedgerKernel` under
     `kernel-integrity.ts validateTaskWorkLedgerKernelIntegrity`
  PROXIES (NOT subject, NOT authority): `before-tool-admission.ts:378
  probeTwlEligibleWork`, `allocation-advisory.ts:331 advisoryCandidateFor`,
  `session-host.ts:5335 eligible`.

Explicit decision: the subject is the **Elm kernel declaration closure**, not a
TypeScript predicate. The TypeScript eligibility predicates are proxies and are
excluded from the proof subject. Correspondence to the compiled artifact is
already gated by `kernel-integrity.ts` (digest + protocol + capabilities) and by
the production-seam witnesses.

## 2. Mathematical domain (supported)

    S   : WorkState = Pending | InProgress | Blocked | AwaitingVerification
                    | Verified | Attested | Decomposed | Withdrawn
    t   : S -> Bool    where t(s) <=> s in {Verified, Attested, Withdrawn}
    a   : Item -> Bool where a(x) <=> x.qualificationApplicability = Applicable
    Item :: { itemId : String, state : S, blockers : Seq<String>,
              dependencies : Seq<String>, applicable : Bool }
    M    :: { suspended : Bool, items : Id -> Option<Item> }

Decision relation (total on the domain):

    refused(m, i) = RefusedSuspended   if m.suspended
                  = RefusedClosedState  else if not isOpen(i.state)
                  = RefusedBlocked      else if i.state = Blocked and i.blockers /= []
                  = RefusedDependency   else if exists d in i.dependencies . not resolved(m, d)
                  = None                else
    eligible(m, i) <=> refused(m, i) = None
    resolved(m, d) <=> exists x . m.items[d] = Some x and t(x.state) and a(x)

  Preconditions (established by production admission, NOT by eligibility):
    P1  every dependency id in a committed model resolves (contracts.ts
        snapshotValid:692; Transition.validateSpecs) — eligibility itself
        still handles a missing id as unresolved (Domain 1291-1300);
    P2  admitted graphs are acyclic and self-dependency-free
        (validateSpecs / cycleViolation / reachableFrom);
    P3  no duplicate item ids; the root item `"root"` exists.
  Excluded inputs: malformed models (schema-invalid), unknown work states,
  duplicate ids, cyclic graphs that bypassed admission.

## 3. Independent specification

    Eligible(m, i) <=> not m.suspended
                       and isOpen(i.state)
                       and not (i.state = Blocked and i.blockers /= [])
                       and forall d in i.dependencies . resolved(m, d)

Justification: derived from the accepted contract in Transition.elm:418-452 and
the Domain predicates, confirmed by the exercised production seam (w3). Outputs:
exact refusal constructor vocabulary in §1 and host labels in Codec 434+.

## 4. Candidate theorems

| id | theorem | applicability | assumptions |
| --- | --- | --- | --- |
| T1 | Eligibility soundness: `eligible(m,i)` ⇒ every dependency `d ∈ i.dependencies` is resolved and the item is not blocked-refused and not suspended | all valid models | P1-P3 |
| T2 | Eligibility completeness: if ¬suspended ∧ isOpen(state) ∧ ¬(Blocked ∧ blockers≠[]) ∧ all deps resolved, then eligible | all valid models | P1-P3 |
| T3 | Identity integrity: `resolved(m,d)` depends only on the item stored at id `d` (a fact cannot be attributed to an unrelated obligation) | all models | — |
| T4 | Irrelevant-state conservation: changing any item outside `{i} ∪ i.dependencies` (and not the suspension flag) leaves `eligible(m,i)` unchanged | all models | — |
| T5 | Order/duplicate invariance: `eligible` is invariant under permutation and duplication of `i.dependencies` (set-like: `List.isEmpty unresolved`) | all models | — |
| T6 | Decomposed is NOT terminal: a dependency on a `Decomposed` item is unresolved | all models | t() excludes Decomposed |
| T7 | Missing dependency ⇒ ineligible: `findItem d = Nothing ⇒ unresolved dozen` | all models | — |
| T8 | Determinism: eligibility is a pure function of (m, i); no ordering input | all models | — |
| T9 | (conditional, optional) applicability revocation: a dependency whose qualification applicability becomes `NotApplicable` stops satisfying | only if applicability modelled | DEV-03 |

NOT asserted (outside the declared contract): acyclicity of arbitrary graphs,
"every terminal status satisfies" (attestation/host-verification policy is
separate), "eligibility ⇒ execution permission" (active-slot check, revision
guard, admission gate are downstream), scheduler liveness/progress.

## 5. Correspondence plan

- Existing qualification path: `tools/formal-verification/qualify.sh` + the
  `gate/` TypeScript roster (`gate/kernels.ts`). Pinned toolchain at ENTRY:
  Dafny 4.11.0, LemmaScript 0.6.21, z3 NOT on PATH (nix-provided by the flake).
  The incumbent roster registers TypeScript overlays only; an **Elm** kernel is
  NOT yet registered. The successor must add a source-bound mechanical
  representation (or an Elm→Dafny overlay) for the closure in §1.
- Executable production oracle: the compiled kernel driven through
  `TaskWorkLedgerCoordinator` at the production seam
  (`vendor/task-work-ledger.js`, already integrity-gated), as in the w3 witness.
- Finite domain / bounded sampling: the successor declares a bounded finite
  domain (bounded item sets, states in S, dependency subsets) and distinguishes
  exhaustive finite coverage from proof over arbitrary valid graphs. The w3
  production-seam witness is the minimal oracle seed.

## 6. Adversarial plan (NOT executed in this recon ACT)

| id | mutation | expected discriminator |
| --- | --- | --- |
| A1 | `eligibilityRefusal` omits the dependency clause | T1 fails (kernel admits an unresolved-dependency item) |
| A2 | dependency clause becomes OR instead of ALL | T1 fails on a 2-dependency case |
| A3 | `hasTerminalDisposition` adds `Decomposed` | T6 fails; V5 witness fails |
| A4 | `isOpen` drops `Blocked` or adds a terminal state | T2 fails |
| A5 | missing dependency treated as resolved | T7 fails |
| A6 | dependency id swapped to another item | T3 fails |
| A7 | `resolved` ignores `applicabilityApplies` | T9 fails (revocation) |
| A8 | order/duplicate sensitivity introduced | T5 fails |
| A9 | suspension check removed | T1/T2 fail |

Each mutation must fail at the semantic boundary (proof/correspondence), NEVER
at syntax or infrastructure.

## 7. Qualification boundary

In-scope V3 candidate: T1–T8 (optional T9) over the declared domain with the
production-seam oracle seed. NOT proved here and NOT in-scope: caller provenance
(what the host passes in), downstream dispatch/admission, concurrent/temporal
behaviour, system-wide composition (selection ordering, continuation selector,
work-plane admission).
