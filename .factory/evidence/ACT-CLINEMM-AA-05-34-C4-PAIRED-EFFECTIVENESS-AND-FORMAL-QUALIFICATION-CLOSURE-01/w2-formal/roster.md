# AA-05-34-C4 — W2 FORMAL QUALIFICATION: DECLARED ROSTER, HASHES, RECEIPTS

ACT: ACT-CLINEMM-AA-05-34-C4-PAIRED-EFFECTIVENESS-AND-FORMAL-QUALIFICATION-CLOSURE-01
Scope: qualification-only. PRODUCTION_DELTA=NONE, CORPUS_DELTA=NONE,
EXISTING_FORMAL_MODEL_DELTA=NONE.

## Toolchain actually used (observed)

- Dafny: `/run/current-system/sw/bin/dafny --version` -> `4.11.0` (exit 0).
- Bun: `~/.bun/bin/bun --version` -> `1.4.4` (exit 0).

## Wrapper diagnostic — recorded SEPARATELY from the child exit

Every Dafny invocation in this ACT came back with a wrapper diagnostic
`[toolchain-diagnostic] outcome=CONTAINMENT_UNAVAILABLE reported=OTHER_COMMAND_FAILURE
readiness=UNKNOWN`. This is the wrapper's own containment/preparation report and is
DECOUPLED from the child process. The child exits and outputs recorded below are
actual observed child evidence. The containment diagnostic is NOT resolved by this
ACT and no containment PASS is claimed; host toolchain readiness for these
invocations stays UNKNOWN as reported by the wrapper. Recorded so no reader treats
the child exit alone as a containment qualification.

## Declared roster — INCLUDED (exact path + SHA-256 of qualified bytes)

| Path | SHA-256 | Role |
| --- | --- | --- |
| tools/formal-verification/verification/aa0524.context-bound-toolchain-readiness.dfy | 9834b0287d3f2f5ac0e784a792d7e35ac17a4fa041f3b1e0220aad422bc0d473 | context-bound readiness consumer (R1–R7) |
| tools/formal-verification/verification/aa0524c1.dogfood-readiness-provider.dfy | ac73f1a59ccb456e5890123cb4cdb86e2bafc52b95519a020a8ad774041f3400 | provider provenance/TTL/owner/revision/disposal/revoke (C1–C7) |
| tools/formal-verification/verification/aa0524c2.actual-verification-producer.dfy | 9b7f5c2ea6ae6365dd27dcf46a85c16b2bc45cf7c3ac96a90f6583c7935bbfca | producer consent/attempt/start/intake (V1–V8), `C2Catalog()` four-tool contract |
| tools/formal-verification/verification/aa0527c1.nix-toolchain-verification.dfy | 6ff8632e43fd74d727c31d67d9cfeb2f2c83d2ac4626b4d4beb89cd49a4a4e6d | `SCatalog()` five-tool successor, fixed argv/no shell/consent/classify (X1–X7) |
| tools/formal-verification/verification/aa0531c1.generic-prerequisite-verification-composition.dfy | 88ffb58212d72b119fc2944c4a97972f0be9eb3340bea3ceeda5ee75cc42087d | generic prerequisite-verification composition |
| tools/formal-verification/verification/aa0532c3c2.actual-execution-context-composition.dfy | a9717153109b636278c94b90be4453caf9508ae5c0cf8b30e97212ed9e51d786 | actual execution-context composition, unestablished context, exact material binding |
| tools/formal-verification/verification/aa0532.execution-context-and-exact-output-retention.dfy | 2b0c8b391c8b0f3da1a48e6e218dd0949622b8a893d6ce260bb3b37790523857 | execution-context and exact output retention |
| tools/formal-verification/verification/aa0532c4c3.w02-receiving-projection.dfy | 79316987e6ded56c4f1b75be643e12d4e28806bb5c29716e2bb04a7a2a46005a | receiving projection |
| tools/formal-verification/verification/aa0534c4.dafny-readiness-and-effective-projection.dfy | 389272f60dbac155d871367f85db99deed1a258d97253893c0b4cd2944e56157 | NEW C4 successor (this ACT) |
| tools/formal-verification/verification/aa0534c4.correspondence-harness.dfy | b64087bfc8c02ae999927426afcaa692302ecfdc1b18d12888bd1270e007d06c | NEW C4 executable oracle harness (this ACT) |
| tools/formal-verification/verification/aa0523.sdt-dogfood-workload.dfy | 7c6574a68b066c23fbdd5017da61686464e9740da28f8d2b18744c80fc864e1a | transitive `include` closure of the roster (proved together, not separately declared) |

### Declared OMISSIONS (justified, not silently dropped)

- The AA-05-24 / C1 / C2 / AA-05-27-C1 property suites are NOT re-declared as
  separate obligations: they are the SAME obligations already proved inside the
  roster rows above, and the C4 successor composes them via `include` rather
  than restating them. No whole-repository proof sweep was run.
- The sealed AA-05-33-C2 F1–F4 / C3 oracle harnesses and the AA-05-33-C3
  comparator are NOT selected: their 21-key panel is a DIFFERENT panel, so
  inheriting them would be an unrelated suite.
- `aa0532c4c2` / `aa0532c4` W02 residual-composition models are NOT selected:
  they govern residual composition rather than the readiness/effective-context
  predicate at issue in this ACT.

## Fresh `dafny verify` receipts (child exit + child output)

| Contract | Result | Child exit | Command job |
| --- | --- | --- | --- |
| aa0524.context-bound-toolchain-readiness.dfy | 41 verified, 0 errors | 0 | cmd_my6cuz1q96lbw8r8 |
| aa0524c1.dogfood-readiness-provider.dfy | 29 verified, 0 errors | 0 | cmd_my6cuz1qa50jsh6n |
| aa0524c2.actual-verification-producer.dfy | 42 verified, 0 errors | 0 | cmd_my6cuz1qahgomo9o |
| aa0527c1.nix-toolchain-verification.dfy | 75 verified, 0 errors | 0 | cmd_my6cuz1q70o0bqlu |
| aa0531c1.generic-prerequisite-verification-composition.dfy | 67 verified, 0 errors | 0 | cmd_my6cv7lnm7rhaz87 |
| aa0532c3c2.actual-execution-context-composition.dfy | 25 verified, 0 errors | 0 | cmd_my6cv7lo9p8wbuf6 |
| aa0532.execution-context-and-exact-output-retention.dfy | 30 verified, 0 errors | 0 | cmd_my6cv7lo8op617m5 |
| aa0532c4c3.w02-receiving-projection.dfy | 24 verified, 0 errors | 0 | cmd_my6cv7lock2y28nh |
| aa0534c4.dafny-readiness-and-effective-projection.dfy (NEW) | 86 verified, 0 errors | 0 | cmd_my6cthadtomcjly4 |
| aa0534c4.correspondence-harness.dfy (NEW) | 4 verified, 0 errors | 0 | cmd_my6cue9dhopiucm7 |

## Separate `dafny audit` receipts (distinct from verification, Dafny §13.6.1.8)

| Contract | Result | Child exit | Command job |
| --- | --- | --- | --- |
| aa0534c4.dafny-readiness-and-effective-projection.dfy | "Dafny auditor completed with 0 findings" | 0 | cmd_my6cut8g4f7tbk3b |
| aa0534c4.correspondence-harness.dfy | "Dafny auditor completed with 0 findings" | 0 | cmd_my6cut8gsf4ha730 |

No assumption/suppression was added by this ACT; the audit emits 0 findings and
needs no ACT-owned justification. No predecessor byte was touched, so any
pre-existing audit posture of the inherited roster is unchanged by this ACT.

## Executable harness receipt

`dafny run --target:py tools/formal-verification/verification/aa0534c4.correspondence-harness.dfy`
-> child exit 0, verifier "4 verified, 0 errors", then emitted the declared oracle
rows `AA0534C4_W4|<key>|<field>=<value>...` (command job cmd_my6culsizptckvbr).
Adversarial checkpoints observed in that oracle output:

- `D06` -> `catalog_size=2+|outcome=VERIFIED_AVAILABLE|readiness=KNOWN_AVAILABLE`
  (six-member catalog, matched-positive liveness).
- `E01` -> `readiness=KNOWN_AVAILABLE`; `E01_BASELINE`
  (explicitly labelled `arm=CONTROLLED_C2_EQUIVALENT_LABEL_ONLY`) ->
  `readiness=UNKNOWN|reason=EFFECTIVE_CONTEXT_UNESTABLISHED`
  — the C2 false-negative discriminator, labelled as a controlled baseline.
- `E02` -> `readiness=UNKNOWN|reason=EFFECTIVE_BINDING_MISMATCH`
  (foreign binding with EQUAL labels).
- `E08` / `N12` -> `readiness=UNKNOWN|reason=EFFECTIVE_CONTEXT_UNESTABLISHED`
  (unestablished native effective context despite a host positive).
- `N05a..N05e` -> `VERIFICATION_INCONCLUSIVE|reason=identity_evidence_missing`
  (malformed version grammar never promotes).
- `N13` / `N14` / `N15` / `N16` -> passive triggers launch nothing, readiness
  confers zero authority, refusal attempts/starts 0, repeated status
  `probe_starts=0`.

BOUNDED PRESENTATION LIMITATION: the harness `NatToken` saturates at `2+`, so the
six-member `catalog_size` / `roster_size` renders as `2+`. That token is a bounded
presentation form, NOT a count claim; the cardinality is proved in
`D1_CatalogIsOldUnionDafny` (`|DCatalog()| == 6`). Reported here so the `2+` is
not misread as a measurement.

## Subject preservation re-check (at manifest time)

- apps/vscode/src/sdk/vscode-runtime-builder.ts ->
  3dd78b9b4ebd1b698e1ec96e6545dd68034c21a9ad993035d32fd57f7736ff99 (C3 seal digest, MATCH)
- apps/vscode/src/sdk/aa0534c3.effective-context-projection.witness.test.ts ->
  b2f38a3f345c8697f7fef987d8c3cd61e256c4efbf25c5cb3eb84daaba688a53 (C3 seal digest, MATCH)
- apps/vscode/src/sdk/aa0534c2.early-readiness-delivery.witness.test.ts ->
  73140713ebb2a583686a5e298707570a6d95bb3f61d8511aa719e60b2ca4191b (C2 witness digest, MATCH)

No existing formal model and no production file was modified by this ACT.
