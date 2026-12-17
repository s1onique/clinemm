# ACT-CLINEMM-VTK-RID-C1 — Operational Refinement and Production Correspondence

ACT_ID=ACT-CLINEMM-VTK-RID-C1-OPERATIONAL-REFINEMENT-AND-PRODUCTION-CORRESPONDENCE-01
SHORT_ID=VTK-RID-C1
EPIC=VTK

## Disposition (honest, bounded)

DISPOSITION=D2 VTK_RID_FORMAL_QUALIFICATION_PARTIAL

F01 (verified operational refinement), F02 (independent source oracle), F03
(exact ECMAScript whitespace), FV-07 nonidentity retention composition and
FV-08 representable forbidden envelope are machine-checked, and the eight
semantic mutation controls M01–M08 were executed and rejected (8/8). The
production correspondence harness CP01–CP10, canonical VTK target registration
and the G01–G09 gate receipts beyond the verification/mutation evidence below
were NOT executed/established in this session. This is NOT a D1 claim.

## Entry identity and reconciliation

- Branch: `main`. ENTRY_HEAD=`11e75a6c5222263f53863d1e374314591260f1fc`,
  ENTRY_TREE=`f6dc15aee5904c60014c4ba0621c8d1b307db185` (clean tracked worktree).
- PREDECESSOR_HEAD=`d01d425051f4bf10a5ee7d8ca7bbda6f4a2e5fcc`,
  PREDECESSOR_MODEL_BLOB=`687801ed9ed1a467fc8fddb183a4b6cc4fafe398` (HEAD carries
  the identical predecessor model blob; d01d4250 is not an ancestor of HEAD,
  merge-base `db520d1c5`). Predecessor range `0b8e1670..d01d4250` contains only
  the model commit; the digest range `db520d1c5..d01d4250` additionally contains
  `0b8e1670` (DOGFOOD-BUILD-UNBLOCK-01: removal of the unused
  `agentMessagesToMessages` import in `session-runtime-orchestrator.ts`,
  non-semantic cleanup; the same removal is `0d423ea54` immediately below
  ENTRY_HEAD). HEAD also contains VTK-07-C1 (`ef23ef975`).
- Predecessor evidence directories `.factory/evidence/ACT-CLINEMM-VTK-RID/`,
  `ACT-CLINEMM-RID-02/`, `ACT-CLINEMM-RID-02-C1/` were left untouched. Known-
  exempt `tools/formal-verification/verification/harness_vtk05_correspondence-py/`
  left untouched.

## Toolchain (resolved actual)

- Dafny 4.11.0 (`/run/current-system/sw/bin/dafny`, Z3 4.16.0).
- Bun 1.4.4 at `~/.bun/bin/bun` (not on PATH).
- `nix develop path:./tools/formal-verification` is blocked in this environment
  (read-only `fetcher-cache-v4.sqlite` under `~/.cache/nix`); dafny/bun were
  invoked directly. Reopen condition: writable nix cache.
- Predecessor baseline on the admitted model: `dafny verify
  tools/formal-verification/verification/vtk_rid.recovery-attribution.dfy` →
  exit 0, `113 verified, 0 errors`.

## F01 — verified operational refinement

Executable implementation (does NOT call `ValidMapB`, `Restore` or
`ContentMatch`; no validity precondition):

- `OpConsumeExact(S, blocks, hi, j, c)` — ordered member-span consumption with
  an explicit block cursor over the candidate entry's block sequence.
- `OpWalkFrom(S, Q, M, g)` — target-group cursor walk over the canonical span
  map; checks role fold, ordered consumption, non-ambiguous origin.
- `RestoreOperational(S, Q)` — decides success from the span/cursor walk and
  publishes `HeadAttrs(S,M)` only after all checks pass, otherwise returns `Q`
  unchanged with `NoAttrs(|Q|)`.

Refinement chain (machine-checked): `OpWalkFromEq`, `GroupsBounds`,
`OpWalkValidMap`; `F01_OperationalRefinesReference` (`RestoreOperational(S,Q) =
Restore(S,Q)` on arbitrary finite S, Q); `F01_OperationalSuccessImpliesValidMap`,
`F01_OperationalCompleteCanonical`, `F01_OperationalFailClosed`,
`F01_OperationalContent`, `F01_OperationalAmbiguousRejected`.

Nonvacuity witnesses: `Witness_F01_OperationalGroup3Positive`,
`Witness_F01_OperationalRecoveryBeforeAfter` (C1 three-result historical RED
shape with recoveries before and after), `Witness_F01_ExactExhaustionRejects`
(`WOrdExtraBlockQ`), `Witness_F01_OrphanTargetRejected` (`WOrdOrphanQ`),
`Witness_M02_HeadPlusTailRejected` (`WGroup3HeadTailQ` — head+tail only).

## F02 — independent source-occurrence oracle

- `EligibleRecovery(occ)` derives eligibility from the INPUT marker and declared
  recovery shape only.
- `ASourceIndependentFrom` / `ASourceIndependent` scan original occurrences in
  increasing source index; they do NOT call `Groups`, `Canonical`, `Restore`,
  `HeadAttrs`, `ValidMapB` or any output-derived map. Order and multiplicity are
  preserved (repeated text, distinct refs, stale refs).
- `ASourceEqualsIndependent`: `ASource(S) == ASourceIndependent(S)` under
  `RecoveryShape`; `F02_EligibleSingletonGroup`, `F02_IndependentOracleSound`.
- Strengthened `FV04_AttributionCompletenessIndependent` and
  `FV05_AttemptIsolationIndependent`; predecessor `FV04_AttributionCompleteness`
  and `FV05_AttemptIsolation` retained as corollaries.
- Nonvacuity witnesses: `Witness_F02_SameTextDistinctRef`,
  `Witness_M04_OrdinaryEqualTextNotAttributed`, `Witness_M05_StaleNotRestamped`.

## F03 — exact ECMAScript reference eligibility

- `IsWS(c)` recognizes exactly the 25 code points of ECMAScript WhiteSpace ∪
  LineTerminator: `0009 000A 000B 000C 000D 0020 00A0 1680 2000-200A 2028 2029
  202F 205F 3000 FEFF`.
- `NonBlank(r)` requires at least one non-trim character; the reference value is
  preserved verbatim (never trimmed, rewritten or refreshed).
- Representation: Dafny `char` is a Unicode scalar value, not a UTF-16 code
  unit; the 25 code points are BMP, non-surrogate, so the predicate agrees with
  the JS code-unit predicate for well-formed strings. Ill-formed (unpaired
  surrogate) strings are explicitly OUT OF DOMAIN; the adapter must report them
  rather than normalize.
- RED discriminator (recorded): predecessor 4-character predicate disagreed with
  JS `trim()` on 21 code points (`000B 000C 00A0 1680 2000-200A 2028 2029 202F
  205F 3000 FEFF`). Production helper located:
  `runtimeOwnedAttributionMetadata` in
  `sdk/packages/core/src/runtime/config/agent-message-codec.ts`.
- NOTE: the executable F03 whitespace/Unicode differential matrix against the
  actual production helper was NOT run in this session.

## FV-07 — nonidentity retention composition

- K is a boolean retention relation over ORIGINAL source indices; original index
  is preserved (`Retained(origin, occ)`), never renumbered.
- `ARetainedIndependent(S,K)` derives expected attribution from S and K only;
  reconstructed content without an original origin carries `NoAttr`.
- `RetainLen`, `RetainCorrespond`, `RecoveryShapeRetained`,
  `FV07_RetentionComposition` (`AOfH(HostRetained(S,K)) ==
  ARetainedIndependent(S,K)`), `ARetainedAllTrue`, `HostOriginsBound`.
  Predecessor `FV07_HostComposition` (identity K) retained.
- Witnesses: `FV07_Witness_IdentityRetention`, `FV07_Witness_RetainOneOfTwo`
  (equal text, distinct refs — only `att-new` retained),
  `FV07_Witness_ReconstructedNoticeHasNoMarker` (`WSummaryNotice`),
  `Witness_M06_BuilderDoesNotMergeRecovery` (`WToolThenRecovery`: result-only
  user message followed by an attributed recovery instruction).

## FV-08 — representable forbidden wire envelope

- `WireField` includes `WFAuthority(a)` and `WFRecoveryRef(refValue)`, so a
  well-typed mutant CAN insert forbidden metadata fields (M07).
- `EmitFields`/`EmitWireMsg`/`EmitEnvelope` emit only the two allowed keys
  (`WFRole`, `WFBlocks`).
- Independent `WireSpec(m, w)`: exactly the two allowed keys, role/content equal
  to the prepared message, no forbidden field anywhere.
- `FV08_EmittedEnvelopeConforms`, `FV08_EnvelopeNonInterference`
  (`EmitEnvelopeIgnoresAttr`), `FV08_ForbiddenAuthorityRejected`,
  `FV08_ForbiddenRefRejected`.

## Verification result

- Model: `tools/formal-verification/verification/vtk_rid.recovery-attribution.dfy`.
- `dafny verify tools/formal-verification/verification/vtk_rid.recovery-attribution.dfy`
  → exit 0, **230 verified, 0 errors** on the committed subject (model sha256
  measured by the mutation runner: `ef09bed8c72dddae7a4c36455b718bf4a335d084d4cb581bb076c5f888c769d6`).
- Verification hygiene: no `assume`, axioms, `{:verify false}`, bodyless
  lemmas, `decreases *` or disabled checks introduced; checked termination
  retained. Proof-unit count is a verifier unit count, not independent property
  count.

## W3 — Semantic mutation controls M01–M08 (executed)

Runner: `tools/formal-verification/verification/vtk_rid.mutants.ts`
(`~/.bun/bin/bun tools/formal-verification/verification/vtk_rid.mutants.ts --json`).
Each mutant is generated in a disposable temp dir from the committed model by
ONE semantic edit and submitted to `dafny verify`; the temp dir is removed
afterwards (no residue). Result: 8/8 REJECTED (exit 4, verifier reports
semantic errors), expected_rejected=8, campaign exit 0.

- M01 CONTENT-ONLY-CODEC-STRIPS-ATTRIBUTION (`HeadAttrs` → `NoAttrs(|M|)`) —
  rejected at `HeadAttrsAt`, `Witness_F01_OperationalRecoveryBeforeAfter`.
- M02 HEAD-PLUS-TAIL-COMPARISON (`OpConsumeExact` skips interior members) —
  rejected at `OpConsumeExactConcat`, `Witness_M02_HeadPlusTailRejected`.
- M03 EXACT-EXHAUSTION-REMOVED (`if j >= hi then true`) — rejected at
  `OpConsumeExactConcat`.
- M04 ATTRIBUTE-BY-EQUAL-CONTENT (`HeadAttrs` matches by content across source) —
  rejected at `HeadAttrsAt`.
- M05 RESTAMP-REF-TO-LATEST (`HeadAttrs` re-stamps to latest eligible ref) —
  rejected at `HeadAttrsAt`.
- M06 UNCONDITIONAL-USER-AFTER-TOOL-MERGE (`BuilderMerges` drops `next.attr ==
  NoRef` guard) — rejected at `BuildFoldA`.
- M07 WIRE-LEAKS-RECOVERY-METADATA (`EmitFields` emits `WFRecoveryRef(r)`) —
  rejected at `FV08_EmittedEnvelopeConforms`.
- M08 ALWAYS-PLAIN-FALLBACK (`Restore` success condition `if false`) — rejected
  at `F01_OperationalRefinesReference`, `RestoreOkEquiv`, `RestoreAttrLen`.

Note: Dafny reports the root rejected obligation in the dependency chain; the
root failure propagates by the verifier's standard postcondition assumption for
downstream lemmas. All eight mutants parsed, resolved and typechecked before
reaching their named semantic obligation.

## NOT EXECUTED (exact unestablished boundary)

- CP01–CP10 actual TypeScript correspondence (three-way expected==model==TS,
  compiled model executable, MODEL_ONLY_INVALID_CANDIDATE, source-bridge
  categories): NOT RUN.
- F03 whitespace/Unicode differential matrix against the actual production
  helper `runtimeOwnedAttributionMetadata`: NOT RUN.
- Canonical VTK target registration (selector/registry binding in
  `tools/formal-verification/gate/`), source-to-symbol/blob binding: NOT DONE.
- Gate receipts G01–G09 beyond the model verify, mutation campaign and
  repository-hygiene check: NOT RUN. Production-seam suites (RID-02/C1,
  codec/builder/orchestrator, compaction, observer) were not re-run in this
  session; incumbent C1 receipts are conserved historical evidence only.

## Limitations

UNIVERSAL_TS_EQUIVALENCE=NOT_ESTABLISHED.
LIVE_UNOBSERVABLE=provider receipt/acceptance/comprehension from local
proof/test evidence.
RID_DOGFOOD_DEPENDENCY=NONE. RID live qualification is an independent operator
track.

