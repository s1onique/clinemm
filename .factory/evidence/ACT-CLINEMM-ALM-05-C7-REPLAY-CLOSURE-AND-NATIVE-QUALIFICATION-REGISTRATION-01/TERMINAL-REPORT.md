# ALM-05-C7 — reviewed D2 checkpoint

SUBJECT_HEAD=674ec0710697f8b9fe9ce317f5c611df3d78d7f7

DISPOSITION=ALM05_C7_REPLAY_OR_EXECUTABLE_NATIVE_CURRENT_RESIDUAL
ROOT=UNATTESTED
PRODUCTION_DELTA=NONE
MODEL_DELTA=NONE
LIVE_BEHAVIOR_NOT_OBSERVED

## Replay disposition supersession

The historical W4 SCOPED_NOT_REPRODUCED disposition
is not accepted as replay closure.

Controlled repeated terminal delivery produces two
committed command rows with distinct message timestamps
through the real receiving state path.

DOWNSTREAM_RECEIVING_REPLAY_DUPLICATION_REPRODUCED
UPSTREAM_DUPLICATE_SETTLEMENT_NOT_QUALIFIED

Runtime execution duplication was not observed.
Live duplicate-delivery reachability remains unqualified.

## Preserved evidence

- Dafny model: 33 verified, 0 errors.
- Oracle: 1 verified, 0 errors.
- Separate audits: 0 findings.
- Intended semantic mutants: 14/14 killed.
- Executable Python oracle: 13 distinct rows, exit 0.
- Failed C# backend retained separately.
- Q06 and Q07/Q10/Q11 executed witnesses preserved.
- W4 correspondence is PARTIAL_NOT_VALIDATED.

## Outstanding qualification

- Replay causal repair and conservation.
- Remaining Q01-Q17 executable correspondence.
- Independent validator and adverse controls.
- Native ALM-05 registration and strict receipt parser.
- Pinned native toolchain and native CQ CURRENT.
- Final subject-bound host verification.

This is an evidence checkpoint, not a D1 qualification
seal or native acceptance receipt.

Frozen corpus unchanged:
108 entries, 196249 bytes.
SHA256=bfe3fb9929478514a4e54635ed19d6373d0b4250518e4da55214521a6d477fad
