# ACT-CLINEMM-TDI-01-C4 — W3 formal verification evidence (F03/F04 freshness boundary)

Subject: ACT-CLINEMM-TDI-01-C4-RECEIVING-BINDING-FRESHNESS-AND-NATIVE-ACCEPTANCE-01
Entry subject: HEAD 720b2b758a127d8754497a06f139d23695dfa7ad / tree a66d3ec0e66ff5972858e1d6a61915b16a686313.
W2 repaired source committed at 5a88bb233a366f23c3e893f629492d60e2ddcf8c.

## What was strengthened (bounded, additive, reuses the C1/C3 vocabulary)

`tools/formal-verification/verification/tdi01.toolchain-dependency-injection.dfy`
gained a C4 layer AFTER the C3 layer. No F01–F06 or C3 contract was redefined,
weakened or deleted. The C4 layer models the FRESHNESS-AWARE effective-context
provider (`execution-context-binding.ts` observeConfiguredEnvironment branch) as
an explicit state transition over the CURRENT authoritative C2 observation.

### ACT-CLINEMM-TDI-01-C4 — RECEIVING-BINDING FRESHNESS (F03/F04)

    datatype TdiAuthObs = TdiAuthResolved(identity) | TdiAuthUnavailable(reason)
    datatype TdiEffState = TdiEffState(identity, binding: nat, nextId: nat)
    datatype TdiEffectiveBinding = TdiEffResolved(binding, identity) | TdiEffUnavailable(reason)
    predicate TdiWellFormed(st)
    function TdiObserveEffective(st, obs): (TdiEffState, TdiEffectiveBinding)

The transition mirrors the production branch exactly:
- UNAVAILABLE current observation -> explicit `TdiEffUnavailable(reason)` AND
  state reset (binding=0, identity="") — invalidates any previously valid binding;
- UNCHANGED current identity (same identity, binding != 0) -> SAME effective binding;
- NEW / recovered identity -> mint a NEW effective binding (`nextId + 1`).

`TdiRecoverState/TdiRecoverBinding` apply the transition twice (unavailable then
the identity returns), so "recovery mints a NEW identity" is stated literally.

    datatype TdiReceiptC4 = TdiReceiptC4(binding: nat, revision, observedIdentity)
    predicate TdiReceiptAcceptedC4(r, currentBinding, currentRevision, currentObservedIdentity)

### Lemmas added (F03/F04 freshness boundary)

| Lemma | Obligation | Statement |
| --- | --- | --- |
| `F03C4_UnavailableInvalidatesEffectiveBinding` | F03 negative (retarget) | a current unavailable returns `TdiEffUnavailable(reason)`, state binding=0 and identity="" |
| `F03C4_NewIdentityMintsNewBinding` | F03 negative (superseded) | a new authoritative identity mints `TdiEffResolved(st.nextId+1, identity)` != old binding |
| `F03C4_Positive_UnchangedIdentityKeepsStableBinding` | F03 positive (stability) | unchanged identity keeps the SAME effective binding; state unchanged |
| `F03C4_RecoveryMintsNewBinding` | F03 negative (recovery) | after unavailability a valid current binding mints a NEW binding (nextId+1) != old binding |
| `F03C4_Positive_RecoveryIsResolved` | F03 positive (recovery reachable) | the recovered resolution IS resolved |
| `F04C4_StaleReceiptNotAcceptedAfterNewBinding` | F04 negative | a receipt bound to a different binding is not accepted |
| `F04C4_HostOnlyStaleObservationNotAccepted` | F04 negative (host-only) | an observation with no receiving binding (binding 0) never accepted against a valid current binding |
| `F04C4_RetargetInvalidatesOldReceipt` | F04 negative | after a new authoritative identity, an old-binding receipt is rejected |
| `F04C4_RecoveryInvalidatesOldReceipt` | F04 negative (recovery) | after unavailability+recovery an old-binding receipt is rejected even with the same identity string |
| `F04C4_Positive_CurrentBindingReceiptAccepted` | F04 positive non-vacuity | a receipt bound to the current binding (same revision+identity) IS accepted |
| `F04C4_PositiveReceiptCorrelatesWithResolvedBinding` | F04 positive (correlation) | the recorded binding is the SAME binding the consumer resolves |
| `F06C4_EffectiveBindingConfersNoAuthority` / `...AfterStep` | F06 | the transition confers no authority (granted set unchanged) |

### Correspondence harness (C4 rows)

`tools/formal-verification/verification/tdi01.correspondence-harness.dfy` gained
`EmitEffectiveC4` / `EmitReceiptC4` emitters and C4 rows per C4-R01..R05 variant:
- C4R01-INITIAL-VALID, C4R01-RETARGET-UNAVAILABLE, C4R01-RETARGET-STATE-INVALIDATED
- C4R03-UNCHANGED-STABLE, C4R03-UNCHANGED-SAME-BINDING
- C4R04-RECOVERY-NEW-BINDING, C4R04-OLD-RECEIPT-AFTER-RECOVERY-REJECTED
- C4R02-STALE-RECEIPT-NEW-BINDING-REJECTED, C4R02-CURRENT-BINDING-RECEIPT-ACCEPTED,
  C4R02-HOST-ONLY-STALE-OBSERVATION-REJECTED
- C4R05-INVALID-CONFIGURED-UNAVAILABLE

## Exact executed commands and results (pinned devShell, Dafny 4.11.0 / Z3 4.16.0 / Node 22.22.3)

Reached via the authorized native route (writable XDG_CACHE_HOME, repository flake):

    XDG_CACHE_HOME=/tmp/nixcache-c4 nix develop path:./tools/formal-verification --command dafny --version
      dafny: /nix/store/n51w75qrs753nhqj7snk1flf1j41kk7q-Dafny-4.11.0/bin/dafny (4.11.0)
      z3   : /nix/store/0zi7hwqgyplqa2acwrwpy3hlbrz1jgly-z3-4.16.0/bin/z3 (Z3 version 4.16.0 - 64 bit)
      node : /nix/store/k1yy2d1h7pvpac7m14vmaw23j529fpza-nodejs-22.22.3/bin/node (v22.22.3)
      4.11.0

    cd tools/formal-verification/verification \
      && XDG_CACHE_HOME=/tmp/nixcache-c4 nix develop path:.. --command dafny verify tdi01.toolchain-dependency-injection.dfy
    Dafny program verifier finished with 126 verified, 0 errors
    (baseline before C4: 107 verified, 0 errors -> 126 after: +19 new C4 lemmas)

    cd tools/formal-verification/verification \
      && XDG_CACHE_HOME=/tmp/nixcache-c4 nix develop path:.. --command dafny verify tdi01.correspondence-harness.dfy
    Dafny program verifier finished with 3 verified, 0 errors

    cd tools/formal-verification/verification \
      && XDG_CACHE_HOME=/tmp/nixcache-c4 nix develop path:.. --command dafny audit tdi01.toolchain-dependency-injection.dfy
    Dafny auditor completed with 0 findings

    cd tools/formal-verification/verification \
      && XDG_CACHE_HOME=/tmp/nixcache-c4 nix develop path:.. --command dafny audit tdi01.correspondence-harness.dfy
    Dafny auditor completed with 0 findings

## Audit (genuine native `dafny audit` + lexical guard)

The genuine pinned `dafny audit <file>` subcommand was executed on BOTH files and
reported `Dafny auditor completed with 0 findings` for each. The lexical guard is
SUPPLEMENTAL only:

    grep -nE '\bassume\b|\baxiom\b|\bextern\b|verify false|verify-false|\{:verify false\}|\{:axiom\}' \
      tdi01.toolchain-dependency-injection.dfy tdi01.correspondence-harness.dfy
    (ZERO matches -> exit 1)

No assume / axiom / extern / verify-false / bodyless proof / `{:axiom}`.

## Hashes observed

    sha256 c5caab7a3398bd43eadcf1dbe046c04d60f1e59ac6adb8251794d21e8655c636  tdi01.toolchain-dependency-injection.dfy
    sha256 30b7c55633256ec7ea6169ef8e1f596d9652d3f64eaad5347a80ddeb65cf021b  tdi01.correspondence-harness.dfy  (at W3 commit ce29a9d6b)
    sha256 28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8  tools/formal-verification/flake.lock (unchanged)

Note (W4): the correspondence harness was further extended by W4 (the W3 draft
C4 emitters that emitted the opaque `ee:<n>` token were finalised to
production-reproducible DECISION fields). The model `.dfy` is UNCHANGED by W4.
The current harness hash is recorded in tdi01.c4-w4-correspondence-evidence.md.

## Honest limits (what this does NOT establish)

1. **Abstraction boundary.** `TdiAuthObs` is an EXPLICIT OBSERVED INPUT — the
   current authoritative C2 resolution the host returns. The model does NOT prove
   filesystem immutability, symlink-retarget detection, digest matching, OS
   confinement or that a real binary exists. Those are the C2 resolver's own
   observed facts and the receiving-boundary witnesses.
2. **Model vs OS launch.** The model proves the abstract observed-binding
   transition, not an actual OS launch (no OS_MANAGED_LAUNCH claim).
3. **Non-vacuity** is established by the positive lemmas (unchanged stability,
   recovery reachable, current-binding receipt accepted, correlation) alongside
   the negative lemmas; no counterexample is excluded by a hidden premise.
