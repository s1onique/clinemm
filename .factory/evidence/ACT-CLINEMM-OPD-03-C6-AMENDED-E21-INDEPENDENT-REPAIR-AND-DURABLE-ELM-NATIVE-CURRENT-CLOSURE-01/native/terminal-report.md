# OPD-03 C6 native qualification subject — terminal report

TERMINAL_DISPOSITION=SUBJECT_QUALIFIED OPD03_C6_NATIVE_FORMAL_EXECUTABLE_SUBJECT

## What this subject qualifies

This subject binds the **composed formal + executable closure** of
ACT-CLINEMM-OPD-03-C6 on the committed source subject
`355a6565ad211f6e1583b6e8350375502b7887c1`:

- the CAUSE-SENSITIVE successor lifecycle-authority model
  (`opd03c6.lifecycle-authority.dfy`, 59 verified, 0 errors) and its successor
  compiled-oracle harness (`opd03c6.compiled-oracle.harness.dfy`, 4 verified,
  0 errors), fresh `dafny verify` with the pinned Z3 4.16.0 solver supplied
  explicitly by path, and a separate `dafny audit` reporting 0 findings;
- the frozen 102-row cause-axis compiled oracle roster
  (`opd03c6.oracle-rows.txt`: 60 block A = 10 diagnoses x 6 host-fact profiles,
  42 block B = 7 provenances x 6 profiles), emitted by the EXECUTED compiled
  harness with exit 0 and a cardinality fixed before execution;
- the strict correspondence comparator driving the REAL
  `decideOpd03Lifecycle` bridge over the REAL compiled Elm kernel: 30 frozen
  production rows ACTUALLY EXECUTED (0 mismatches), 12 exact agreements, 6
  documented fault-class refinements, 1 successor discharge (the exhausted
  applied-stop row the cause-blind C4 model could not express) and
  unresolvedCount 0;
- the loaded-artifact binding: the digest is computed from the bytes the
  production bridge actually resolves
  (`apps/vscode/elm/pause-authority/vendor/pause-authority.js`,
  SHA-256 `ee174424871667b31d777bb4a49182353945ead5156c176a0e69a91a1d045921`);
- the successor-anchored 24-ID mutant impact accounting: 14 proof mutants
  re-executed against the successor model and rejected AT THE INTENDED LEMMA
  with the base hash unchanged, plus 10 executable arms proven unchanged by
  exact input equivalence (the mutated production source was last changed at
  `5926668b7`, before that campaign ran); N+J = 24, survivors 0.

## Scope limits (explicit, not implied)

1. This is a **SOURCE** qualification of the named closure. It is not
   `LIVE_QUALIFICATION`; no VSIX was built, installed or launched, and no live
   provider was exercised.
2. The ACT-level disposition remains **D2**: D1 additionally requires the
   complete E01–E26 independently accepted roster, the sealed evidence
   manifest, root attestation and the outstanding host-owned gates. This
   subject does not assert D1.
3. SOLVER IDENTITY IS ASSERTED, not excluded (C6 differs from C4 here): the
   solver path is supplied explicitly to the pinned Z3 4.16.0 binary, so the
   registration declares `requireSolverIdentity=true`.
4. The host reported `CONTAINMENT_UNAVAILABLE reported=OTHER_COMMAND_FAILURE`
   around the Dafny invocations. Recorded honestly; the verifier's own output
   and exit code were observed directly and are reproduced in
   `verification.log`.
5. The model does not model persistent IO, the React presentation or the
   runtime transport; those remain refinement obligations discharged by
   executable witnesses.
