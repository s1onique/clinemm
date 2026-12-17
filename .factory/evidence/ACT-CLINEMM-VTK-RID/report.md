# ACT-CLINEMM-VTK-RID — Recovery Attribution Conservation Formal Qualification

ACT_ID=ACT-CLINEMM-VTK-RID-RECOVERY-ATTRIBUTION-CONSERVATION-FORMAL-QUALIFICATION-01
SHORT_ID=VTK-RID
EPIC=VTK

## Disposition (honest, bounded)

DISPOSITION=D2 VTK_RID_FORMAL_QUALIFICATION_PARTIAL

The verified formal core model was authored and machine-checked; the
production differential correspondence, adversarial semantic mutation controls,
full gate receipts, and production-seam witnesses were NOT executed in this
session. Exact unestablished boundary is recorded below. This is NOT a D1
claim and NOT a universal TypeScript equivalence claim.

## Entry identity

ENTRY_HEAD=0b8e1670b95ab1e25cf70c67865271253244c0a7
ENTRY_TREE=d73a7f07ae0797045ffd8a1035f333070b1714c3
Tracked worktree was clean at entry. Known-exempt untracked directory
`tools/formal-verification/verification/harness_vtk05_correspondence-py/` was
left untouched. No protected stash was popped or modified.

## Toolchain (resolved actual)

Dafny=4.11.0
Z3=4.16.0 (64 bit)
Invocation (verified in this session):
`dafny verify tools/formal-verification/verification/vtk_rid.recovery-attribution.dfy`
Result: `Dafny program verifier finished with 113 verified, 0 errors`.

## Formal model

File: `tools/formal-verification/verification/vtk_rid.recovery-attribution.dfy`

Model domain: finite `seq<Occurrence>`; `Role`/`Block`/`RawAttr`/`OptRef`/`HMsg`;
canonical grouping `GroupEnd`/`GroupsFrom`; independent relation `ValidMapB`
(`IsPartitionB` + `GroupsRuleB` + `ContentMatch`, no call to `Restore`);
`Restore` (content always preserved; ghost `ok` status; narrow two-field
attribution); attribution views `ASource`/`ARestoredCanonical`; host composition
`Prepare`/`Build`/`Host`; provider-facing `Wire`.

Supported shapes: text, tool_result, tool_call, opaque blocks; the narrow
two-field recovery marker (`runtimeAuthority="execution_stagnation_recovery"`,
non-blank ref via the ASCII-whitespace `NonBlank` predicate). Origin is the
occurrence index (ghost identity, never a runtime field).

## Theorem obligations (machine-checked in the model)

THEOREM_FV01=PROVED_IN_MODEL — FV01_ContentEquivalence / FV01_PlainFallbackPreservesContent / RestoreOut
THEOREM_FV02=PROVED_IN_MODEL — FV02_CanonicalValidMap / FV02_SuccessImpliesValidMap / FV02_ValidCanonicalImpliesSuccess
THEOREM_FV03=PROVED_IN_MODEL — FV03_AttributionSoundness
THEOREM_FV04=PROVED_IN_MODEL — FV04_AttributionCompleteness (under RecoveryShape)
THEOREM_FV05=PROVED_IN_MODEL — FV05_AttemptIsolation (ordered equality with multiplicity)
THEOREM_FV06=PROVED_IN_MODEL — FV06_FailClosed / FV06_ValidMappingNotFallback
THEOREM_FV07=PROVED_IN_MODEL — FV07_HostComposition (identity retention K; builder isolation via BuildFoldA/Cond/HostCond)
THEOREM_FV08=PROVED_IN_MODEL — FV08_WireRetirement / FV08_AuthorityDoesNotChangeWire

Nonvacuity witnesses: Witness_FV01..Witness_FV08 (concrete instances WRec/WRec2/WGroup3).

No proof bypass used: no assume/axiom/verify-false/bodyless lemmas/decreases *.

## NOT EXECUTED (exact unestablished boundary)

- Production differential correspondence (CP01–CP10, expected==model==TS): NOT RUN.
- Eight semantic mutation controls M01–M08 (VTK adversarial runner): NOT RUN.
- Gate receipts G01–G09 beyond the single `dafny verify` above: NOT RUN.
- Production-seam tests (codec/builder/host hook/observer/compaction/wire): NOT RUN in this session.
- Registration in the existing VTK qualifier selector: NOT DONE.
- Source-to-symbol blob binding and evidence hashes: NOT CAPTURED.

## Limitations

LIVE_UNOBSERVABLE=provider receipt/acceptance/comprehension from local proof/test evidence.
UNIVERSAL_TS_EQUIVALENCE=NOT_ESTABLISHED.
RID_DOGFOOD_DEPENDENCY=NONE. RID live qualification is an independent operator track.
