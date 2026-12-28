# ACE-02-C5 W2c — fresh formal receipts (frozen C2 model + frozen C4 harness)

Executed in this session with the incumbent route `dafny` 4.11.0
(`/run/current-system/sw/bin/dafny`), **explicitly per file** (not relying on default
`include` traversal). No frozen formal byte was modified.

| Command | Exit | Verifier output |
| --- | --- | --- |
| `dafny verify tools/formal-verification/verification/ace02c2.argv-authorization.dfy` | 0 | `Dafny program verifier finished with 40 verified, 0 errors` |
| `dafny verify tools/formal-verification/verification/ace02c4.correspondence-harness.dfy` | 0 | `Dafny program verifier finished with 1 verified, 0 errors` |
| `dafny audit tools/formal-verification/verification/ace02c2.argv-authorization.dfy` | 0 | `Dafny auditor completed with 0 findings` |
| `dafny audit tools/formal-verification/verification/ace02c4.correspondence-harness.dfy` | 0 | `Dafny auditor completed with 0 findings` |

Host toolchain diagnostic for the two `dafny verify` invocations reported
`CONTAINMENT_UNAVAILABLE` (the commands nevertheless ran and produced the verifier
output above); recorded verbatim rather than claimed as a contained execution.

## What this does and does not establish

- Establishes a **fresh** verification and audit of the frozen C2 authorization model
  (40 verified obligations) and the frozen C4 correspondence harness (1 verified
  obligation), with zero audit findings, independent of the inherited C4 receipts.
- Does **not** establish anything about the changed C5 premise: there is still no
  additive `ace02c5.*.dfy` successor encoding the actual V1 final reason/disposition and
  the three production V2 promotion paths, so the C4 divergences
  (`Q2_quote_token.decisionTypedEvidence`, `Q2_faithful_positive.source`) remain
  unresolved.
- Does **not** renew the 13 frozen C2 semantic mutants and does not add any new C5
  semantic mutant; no mutation was executed in this session.
- No compiled oracle (`dafny run --target:py`) over a C5 roster was produced.
