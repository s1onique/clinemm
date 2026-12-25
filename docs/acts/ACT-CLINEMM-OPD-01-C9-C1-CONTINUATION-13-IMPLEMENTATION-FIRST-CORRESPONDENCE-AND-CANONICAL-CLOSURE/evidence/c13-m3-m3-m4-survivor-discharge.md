# C13 M3/M4 survivor discharge (reachability / redundancy / effective-kill mapping)

ACT: ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-13. Qualification-only, `PRODUCTION_DELTA=NONE`.
Both survivors were **reproduced on the current subject** on disposable scratch copies
(repository bytes untouched); this document records the discharge the ACT demands:
"show actual relation invokes them or prove redundancy/unreachability and map to
effective corresponding kill; reachable survivor must be killed, not mislabelled".

## M3 — `C8.Admits` always-true

*Mutant*: body of `function Admits(st: State, arriving: OptRun): bool` in
`opd01c3c8.terminal-admission-atomicity.dfy` replaced by constant `true`
(`evidence/c13-m3-mutant-M3-admits-always-true-c8.log`, **31 verified, 0 errors**).

**Invocation is real, not dead code.** `Admits` is called from the transition itself:
`opd01c3c8.terminal-admission-atomicity.dfy:95` and `:106` both read
`if !Admits(st, arriving) then st` — i.e. the terminal-write effect is gated on
`Admits` before any current-owner mutation (the C8 A1 property). It is also referenced
25 times in the c4 model, 16 times in c5 and 7 times in c6.

**Why it nevertheless survives — vacuity of the rejection lemmas (proved by source
structure, not assumed).** Every lemma that states the *rejection* behaviour is
guarded by the negation:

- `FA1_RejectedTerminalPreservesCurrentOwner` — `requires !Admits(st, arriving)` (L168)
- `FA1_HistoricalWriteSeparateFromCurrentOwnerMutation` — `requires !Admits(...)` (L192)
- `FA2_RejectedTerminalDepositsNothing` — `requires !Admits(...)` (L205)

under `Admits ≡ true` these premises are unsatisfiable, so those theorems hold
**vacuously** and produce no verification error. The complementary lemmas
(`FA1_AdmittedTerminalProgressesWithoutEvidence` L181, `FA2_AdmittedDepositBindsAcceptedGeneration`
L214, `FC_DiagnosticNonInterference` L315) require `Admits(st, arriving)` and remain
true, since `true` implies them.

**Classification (honest)**: reachable-and-invoked, but **not killable by the proof as
stated**, because the property it would violate is only ever stated under `!Admits`.
It is therefore recorded as a **vacuity survivor**, never as a kill.

**Effective kill for the M3 family**: the inherited canonical mutant
`M3-admit-non-aborted-terminal` (`c11-w3c-mutant-M3-admit-non-aborted-terminal.log`,
**69 verified, 1 error**) which *does* contradict an unconditionally stated property.
Real-seam discriminator for the same authority question in this ACT: the **F3**
terminal-admission rejection-before-mutation witness (commit `75cc69e06`), which shows
stale/mismatched, foreign and missing terminals leave translator/marker/running/phase/
cause/authority/publications unchanged while a matching admitted genuine terminal DOES
mutate.

## M4 — `ReleaseEligible` generation equality

*Mutant*: the generation-equality conjunct `c.base.marker.m.generation == c.base.generation`
removed from `function ReleaseEligible(c: Comp, bc: BlockerContext): bool`
(`opd01c9c1c4.composed-owner-lifecycle.dfy:155`) — leaving marker presence plus
scope/authority/blocker
(`evidence/c13-m3-mutant-M4-releaseeligible-not-invoked-{c4,c10,harness}.log`,
**c4 58 verified/0 errors, c10 22 verified/0 errors, C13 harness 9 verified/0 errors**).

**Redundancy/unreachability established by exhaustive reference search.** Across the
whole C13 closure the identifier `ReleaseEligible` occurs at exactly **one** site: its
own definition at `opd01c9c1c4.composed-owner-lifecycle.dfy:155`. There is **no call
site** in c4, c5, c6, c10 or the C13 harness
(`grep -rn ReleaseEligible <closure>` → the definition only). The predicate is
therefore **not invoked**: removing a conjunct from it cannot change any proof
obligation, which is exactly the observed 0-error outcome. This is
**SURVIVED–NOT-INVOKED (dead predicate)**, not a kill and not a proof of safety.

**Effective kill for the M4 family**: the inherited canonical mutant
`M4b-authority-generation-ignored` (`c11-w3c-mutant-M4b-authority-generation-ignored.log`,
**21 verified, 1 error**), which mutates a predicate that *is* on the proof path.
Real-seam discriminator for the same generation/authority question in this ACT: the
**F6** source-ordered release-branch witness (commit `2cd5ccb7a`) plus the **M1**
abandoned-transfer/dispatch kill recorded in this ACT.

## Summary table

| Mutant | Reproduced on current subject | Invoked? | Classification | Effective kill |
| --- | --- | --- | --- | --- |
| M3 `C8.Admits` always-true | 31 verified / 0 errors | yes (C8:95, :106) | vacuity survivor (rejection lemmas guarded by `!Admits`) | inherited `M3-admit-non-aborted-terminal` (69v/1e); this ACT's F3 witness |
| M4 `ReleaseEligible` generation equality | c4 58/0, c10 22/0, harness 9/0 | **no** (definition only, no call site) | survived — NOT INVOKED (dead predicate) | inherited `M4b-authority-generation-ignored` (21v/1e); this ACT's F6 branch witness |
| M1 `TrustedActivation` omits committed streaming | c5 41v/7e, c10 21v/1e | yes | **KILLED** (semantic VC failure) | killed in this ACT |
| M2 displaced slot wrongly rejects older run | c6 40v/1e | yes | **KILLED** (semantic VC failure) | killed in this ACT |

Ancillary observation carried into the closure-identity binding: `dafny verify` on a
harness file verifies only its own module and does **not** re-verify the included
modules (the M1 mutant left the C13 harness at 9 verified / 0 errors while c5 and c10
failed). The final receipt must therefore bind the verify results of the **included
model modules**, not only the harness module.
