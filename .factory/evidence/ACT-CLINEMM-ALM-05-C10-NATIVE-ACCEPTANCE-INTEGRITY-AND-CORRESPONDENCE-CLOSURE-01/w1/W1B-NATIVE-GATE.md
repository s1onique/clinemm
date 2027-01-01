# W1b — independent NATIVE acceptance boundary re-validates content (C9-P0-02)

ACT: `ACT-CLINEMM-ALM-05-C10-NATIVE-ACCEPTANCE-INTEGRITY-AND-CORRESPONDENCE-CLOSURE-01`
Scope: `tools/formal-verification/status/alm05.composed.receipt.ts` (qualification
code only; PRODUCTION_DELTA=NONE).

## 1. RED (reproduced at the actual native parser)

W0 probe (`w0/repro-c9-defects.ts`) drove the ACTUAL incumbent
`parseAlm05ComposedReceipt` with synthetic Git provenance and a structurally
complete, DIGEST-CORRECT receipt whose 44 phase artifacts were all empty bytes:

```
W1b_digest_correct_empty_artifacts:
  acceptanceValid: true
  acceptanceReasons: []
  artifactCount: 44
```

The parser verified declared structure and artifact digests only; it never
invoked content validation, so producer success and a structurally complete
receipt were sufficient. Driver-only validation was not a boundary control.

## 2. Causal repair

`parseAlm05ComposedReceipt` gains a new ordered step 11 (after schema/subject/
scope, invocation/argv/root confinement, Git provenance, source closure, phase
roster + artifact digests, oracle, mutations, adverse controls and metadata):
the independent content derivation is re-run over the SAME confined evidence
reader and the immutable model blob:

```
validateAlm05ReceiptContent({
  receipt: root,
  readArtifact: (name) => options.evidence.readText(`${invocationRoot}/${name}`),
  readModelSource: () => options.provenance.readBlobText(executionCommit, ALM05_MODEL_SOURCE_PATH),
})
```

- the reader is the existing confined `evidence.readText` (no second scheme);
- the model source is read through the independent Git `provenance` at the
  recorded execution commit (never the working tree, never the receipt);
- an unresolved invocation root refuses (`ALM05_CONTENT_INVOCATION_ROOT_UNRESOLVED`);
- EVERY content reason is propagated as `ALM05_CONTENT_REFUSED:<reason.code>`,
  so refusal reaches the selector/adapter acceptance path and `acceptanceValid`
  can never be true while any content derivation refuses.

Path confinement and fail-closed admission are unchanged (relative-path,
traversal, foreign subject/owner, stale source, altered bytes and duplicate
identity negatives are the incumbent controls and remain GREEN).

## 3. GREEN (executed)

Command: `~/.bun/bin/bun test tools/formal-verification/status/alm05.composed.receipt.test.ts`

- **39 pass / 0 fail**, 86 expect() calls, 1 file (was 35 tests before W1b).
- 4 new W1b controls (`describe("ALM-05 C10 W1b …")`):
  1. a digest-correct receipt whose artifacts are EMPTY is refused at the native
     gate (`ALM05_CONTENT_REFUSED:ALM05_CONTENT_ARTIFACT_EMPTY`);
  2. a structurally clean fixture yields ZERO structural reasons and is refused
     ONLY by the content re-validation (the 7 frozen manifest
     `capture_insufficient` cells);
  3. an unreadable/absent model blob through provenance refuses
     (`ALM05_CONTENT_REFUSED:ALM05_CONTENT_MODEL_SOURCE_ABSENT`);
  4. a content-invalid oracle row (altered canonical field, digest re-bound to
     the tampered bytes) is refused
     (`ALM05_CONTENT_REFUSED:ALM05_CONTENT_ORACLE_ROW_FIELD_MISMATCH`).
- The 35 incumbent receipt controls are conserved; the only behavioural change
  in the synthetic positive is the truthful one: it is now refused by the
  manifest's own capture-insufficient declarations.

W0 probe re-run after the repair:

```
W1b_digest_correct_empty_artifacts:
  acceptanceValid: false
  acceptanceReasons: [ ALM05_CONTENT_REFUSED:ALM05_CONTENT_ARTIFACT_EMPTY (…), … ]
```

## 4. Honest limitation

The native gate can no longer accept a digest-correct-but-content-invalid
receipt. It also cannot yet accept a VALID one, because the frozen manifest
declares 7 cells `capture_insufficient` (`E:Q05`, `R:Q06b`, `R:Q06c`, `R:Q09`,
`R:Q12`, `R:Q14`, `R:Q15`) — exactly the W2 witnesses. No synthetic receipt was
indexed, no accepted index/status/CURRENT was written, and no fixture is claimed
as native acceptance.
