# ACT-CLINEMM-TDI-01-C3 — W3 formal verification evidence (F01–F06)

Subject: ACT-CLINEMM-TDI-01-C3-PRODUCTION-COMPOSITION-AND-NATIVE-QUALIFICATION-CLOSURE-01
Exact integrated subject for this record: HEAD 14c52c8b1f8db1eaa8b289d19423ea0d1f1b1731,
tree c1959a74f6aadd1702a0daba6a9c3981e4cd5079 (composition commit, parent 3945d5f37).

## What was strengthened (bounded, additive, reuses the C1 vocabulary)

`tools/formal-verification/verification/tdi01.toolchain-dependency-injection.dfy`
gained a C3 layer AFTER the C1 successor layer. No C1 contract was redefined,
weakened or deleted; the C3 layer only adds the origin contract (F01) and the
shared receiving-binding receipt contract (F04), plus one conservation and one
composition lemma.

### ACT-CLINEMM-TDI-01-C3 — THE OPERATOR CONFIGURATION ORIGIN (F01)

Mirrors `apps/vscode/src/sdk/trusted-toolchain-configuration.ts` (the
operator-owned configuration origin whose selector is
`CLINEMM_TRUSTED_TOOLCHAIN_CONFIGURATION` -> absolute JSON path) as a
THREE-WAY deterministic decode:

    datatype TdiOrigin =
      | TdiOriginConfigured(dirs: seq<string>, reqs: seq<TdiReq>, revision: string)
      | TdiOriginUnconfigured
      | TdiOriginInvalid(reason: string, revision: string)

    function TdiComposeOrigin(o, available, ident): TdiOutcome

- `configured` delegates to the ONE incumbent resolver `TdiResolveC1`
  (no second resolution authority, no ambient input exists in this model).
- `unconfigured` is the INTENTIONAL legacy ambient lane: `TdiUnavailable("not_configured")`.
- `invalid` is FAIL-CLOSED: it composes the EMPTY required inventory
  (`TdiResolveC1([], available, ident, [])`), which can never resolve.

| Lemma | Obligation | Statement |
| --- | --- | --- |
| `F01C3_InvalidOriginIsFailClosed` | F01 negative | an invalid origin == `TdiUnavailable("toolchain_required_inventory_empty")` and is explicitly unavailable (via `F02_EmptyInventoryCannotQualify`) |
| `F01C3_InvalidIsDistinctFromUnconfigured` | F01 | invalid outcome <> unconfigured outcome — "malformed configuration" is never conflated with "nothing provisioned" |
| `F01C3_UnconfiguredNeverQualifies` | F01 | absent configured authority is `TdiUnavailable("not_configured")` and never a resolved binding |
| `F01C3_ConfiguredOriginIsCarried` | F01 positive carriage | a configured origin reaches the single resolver verbatim |
| `F01C3_Positive_ConfiguredOriginResolves` | F01 positive non-vacuity | a configured, pinned, uniquely present requirement DOES resolve through the origin |

### ACT-CLINEMM-TDI-01-C3 — ONE SHARED RECEIVING BINDING (F04)

    datatype TdiReceiptC3 = TdiReceiptC3(binding: string, revision: string,
                                          observedIdentity: string)
    predicate TdiReceiptAcceptedC3(r, currentBinding, currentRevision,
                                   currentObservedIdentity)

A readiness observation is accepted ONLY when the consumer currently resolves
the SAME opaque binding, the SAME trusted configuration revision and the SAME
observed identity.

| Lemma | Obligation | Statement |
| --- | --- | --- |
| `F04C3_DifferentBindingNotAccepted` | F04 negative | a receipt taken in a different binding (including a host-only receipt with no receiving binding) is never accepted |
| `F04C3_StaleRevisionNotAccepted` | F04/F03 negative | a receipt recorded under an OLDER configuration revision is never accepted by a successor |
| `F04C3_DifferentIdentityNotAccepted` | F04 negative | an observation of a different identity than the consumer currently resolves is never accepted |
| `F04C3_Positive_SharedBindingAccepted` | F04 positive non-vacuity | the SAME binding, revision and observed identity IS accepted |

### Conservation and composition

| Lemma | Obligation | Statement |
| --- | --- | --- |
| `F06C3_OriginGrantsNothing` | F06 | the configuration origin confers no authority (`TdiGrantsAfter(g, ...) == g`) |
| `F01C3_F06C3_Composition` | F01–F06 | whatever the origin decided, an unavailable outcome yields ZERO spawns and NO fallback |

## Exact executed command and result

Effective toolchain observed in this host:

    dafny --version                      -> 4.11.0
    (dafny -> /nix/store/hjbzcay8rlj69la10j51x1yz37cipgnv-Dafny-4.11.0/bin/Dafny)
    nix-store -q --references <dafny>    -> /nix/store/3zr28jvx0x53785am0q4v7xj6y09rprj-z3-4.16.0
    /nix/store/3zr28...-z3-4.16.0/bin/z3 --version -> Z3 version 4.16.0 - 64 bit
    /opt/homebrew/bin/node --version     -> v26.0.0

Dafny 4.11.0 and Z3 4.16.0 match the pins in
`tools/formal-verification/flake.nix` (`pkgs.dafny`, `pkgs.z3`): the Dafny
package declares the pinned Z3-4.16.0 as its solver dependency, so the
effective SMT solver IS the pinned one. Node was the host's
`/opt/homebrew/bin/node` v26.0.0 — NOT the flake's `nodejs_22` pin (the pinned
devShell could not be built; see limits). The TDI verification itself runs
purely on `dafny verify` and does NOT depend on Node.

    cd tools/formal-verification/verification \
      && dafny verify tdi01.toolchain-dependency-injection.dfy

    Dafny program verifier finished with 95 verified, 0 errors

(84 verified / 0 errors before the C3 additions -> 95 verified / 0 errors after.)

    cd tools/formal-verification/verification \
      && dafny verify tdi01.correspondence-harness.dfy

    Dafny program verifier finished with 2 verified, 0 errors

## Audit (forbidden constructs)

    grep -nE '\bassume\b|\baxiom\b|\bextern\b|verify false|verify-false|\{:verify false\}|\{:axiom\}' \
      tdi01.toolchain-dependency-injection.dfy tdi01.correspondence-harness.dfy

ZERO matches in either file: no assume / axiom / extern / verify-false /
bodyless proof, no `{:axiom}`. The audit is a lexical gate over the complete
proof closure; combined with `dafny verify` reporting 0 errors it leaves zero
unresolved audit findings on these two files.

## Hashes observed

    sha256 7f492e00296b621dabf38fd16453dcf25a7718e72c2ff797a38a95d3a0d215ba  tdi01.toolchain-dependency-injection.dfy
    sha256 c7619d05aaf2d852e788b93acaae95a8afc3e733f677038760b7cdd8ddec2205  tdi01.correspondence-harness.dfy
    sha256 28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8  tools/formal-verification/flake.lock (unchanged by C3)

## Honest limits (what this does NOT establish)

1. **Abstraction boundary.** The model decides over EXPLICIT OBSERVED FACTS
   (`available`, `ident`, `currentSignatures`, `host`/`managed` route outcomes,
   the `TdiReceiptC3` fields). It does NOT prove that a file is immutable, that
   a permission bit means non-writability, how a version string is extracted,
   that a digest matches bytes on disk, that a symlink retarget is detected, or
   that a launch actually happened. Those are OS premises evidenced only by the
   real receiving-boundary witnesses (C3-R01/R02a/R02b/R02c).
2. **The pinned nix devShell was NOT available.** `nix develop
   path:./tools/formal-verification` failed with `attempt to write a readonly
   database` against `~/.cache/nix/fetcher-cache-v4.sqlite`, so the flake's
   pinned `z3` and `nodejs_22` were not exercised. `z3` and `node` are NOT on
   PATH; the effective Node in this host is `/opt/homebrew/bin/node` =
   v26.0.0 (NOT the flake's nodejs_22 pin). The effective SMT solver was the
   one bundled with the pinned Dafny 4.11.0.
3. **Predecessor supersession.** The C1 `TdiSelection` contract is conserved
   and reused; the C3 origin only decides WHICH selection reaches it.
4. Historical 84/0 is NOT C3 evidence; the 95/0 above is the C3 observation on
   the strengthened model.

## Residual carried forward

This formal record does not itself satisfy the native-registration obligation
(W6): the pinned Z3/Node identity and the native receipt remain outstanding.
See the ledger item `tdi-c3-native`.
