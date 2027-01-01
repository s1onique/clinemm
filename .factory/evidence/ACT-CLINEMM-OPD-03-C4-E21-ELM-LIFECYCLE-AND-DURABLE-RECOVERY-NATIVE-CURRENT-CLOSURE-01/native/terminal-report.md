# OPD-03 C4 native qualification subject — terminal report

TERMINAL_DISPOSITION=SUBJECT_QUALIFIED OPD03_C4_NATIVE_FORMAL_EXECUTABLE_SUBJECT

## What this subject qualifies

This subject binds the **composed formal + executable closure** of
ACT-CLINEMM-OPD-03-C4 on the committed source subject
`6a1069c2276d6b8a7be4fbcd10fa6ed48f87dbac`:

- the versioned Dafny lifecycle-authority model (47 verified, 0 errors) and the
  compiled-oracle harness (4 verified, 0 errors), fresh `dafny verify` with
  `dafny audit` reporting 0 findings;
- the frozen 78-row compiled oracle roster;
- the strict compiled-Elm correspondence comparator driving the REAL
  `decideOpd03Lifecycle` bridge over the REAL compiled Elm kernel (30 frozen
  rows, 7 adverse controls plus a CONTROL row);
- the 24-mutant semantic campaign (14 proof mutants re-rejected against the
  47-obligation model with the base hash unchanged, 10 executable mutants
  rejected by real production witnesses with byte-exact restore);
- the pinned Elm regeneration (elm 0.19.2, artifact SHA-256
  `ee174424871667b31d777bb4a49182353945ead5156c176a0e69a91a1d045921`,
  byte-identical to the committed artifact) and the six host gates.

## Scope limits (explicit, not implied)

1. This is a **SOURCE** qualification of the named closure. It is not
   `LIVE_QUALIFICATION`; no VSIX was built, installed or launched, and no live
   provider was exercised.
2. The ACT-level disposition remains **D2**: the ACT's own D1 additionally
   requires independent native acceptance, strict `CURRENT` for the full OPD-03
   scope, root attestation and the remaining executable roster rows. This
   subject does not assert D1.
3. Solver identity is explicitly excluded (`requireSolverIdentity=false`): no
   independent z3 executable is on PATH here, so no solver version is asserted.
4. The model does not model persistent IO, the React presentation or the runtime
   transport; those remain refinement obligations discharged by executable
   witnesses.
