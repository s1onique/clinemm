# ACT-CLINEMM-VE-BRQ-04-B-C3 — RED / causal discriminator / GREEN (bounded repairs)

Three defects were reproduced first and then repaired, each at its own owning
boundary, with the adjacent valid control preserved. No speculative hardening.

## RED-1 (W1) — mandatory predecessor fixture was a PASSING SKIP

Owning boundary: `apps/vscode/src/sdk/__tests__/task-work-ledger.brq04bc2.relative-readback.test.ts`
(the R03 mandatory predecessor-fixture test).

Observed source BEFORE (confirmed verbatim):

    const fixturePath = path.resolve(
        process.cwd(),
        "../../.factory/acts/ACT-CLINEMM-VE-BRQ-04-B-C1/c01/relative-snapshot-v4.json",
    )
    if (!fs.existsSync(fixturePath)) {
        expect(true).toBe(true)
        return
    }

Cause: (a) launch-directory-dependent path; (b) an absent mandatory fixture was
asserted as a PASS (`expect(true).toBe(true)`) and returned — the witness
qualified nothing when the fixture could not be found.

Repair: repository-relative resolution from `import.meta.url`
(`new URL("../../../../../.factory/...", import.meta.url)`), explicit availability
assertion (`expect(fs.existsSync(fixturePath), "...").toBe(true)`), and the
fixture `schemaVersion` is asserted `=== 4` before `snapshotValid(fixture) === false`.
The predecessor fixture bytes are untouched.

GREEN: this file 15/15 PASS (`gate-ts-relative-witnesses.txt`); observed fixture
identity: `.factory/acts/ACT-CLINEMM-VE-BRQ-04-B-C1/c01/relative-snapshot-v4.json`
(manifest sha256 entry verified in `predecessor-manifest-verification.txt`).

## RED-2 (R07) — durable sidecar reader refused the current host's own v4

Owning boundary: `apps/vscode/src/sdk/task-work-ledger/snapshot-store.ts`
`TWL_SNAPSHOT_SUPPORTED_SCHEMA_VERSIONS` used by `SidecarTWLSnapshotStore.read`.

Causal discriminator (observed probe, isolated valid fixture, same input to both
readers):

    COMPLETE v4 snapshotValid= true
    STORE_READ_THREW TWLSnapshotError: [twl-snapshot] unsupported ledger schemaVersion 4

`contracts.snapshotValid` accepted the complete v4 relative snapshot while the
durable sidecar reader refused it (`[2, 3]`), so the actual recovery/adoption
route could not read back a valid historical relative record (`schema_unsupported`).

Repair: allow-list `[2, 3, 4]` (matches `contracts.TWL_SUPPORTED_SCHEMA_VERSIONS`
and `Transition.upgradeSnapshot` which adopts v3/v4 and upgrades v2). Nothing else
widened: v4 must still carry coherent relative state (snapshotValid + kernel), a
v2/v3 snapshot must still carry NO relative state, and the pre-B v2/v3-only reader
still refuses v4 (B-C1 C01 conserved).

GREEN: `R07: the durable sidecar reader adopts a valid v4 relative snapshot` +
`recovery ... mints no new receipt, credit, settlement or authority` + legacy v3
control in `gate-ts-relative-witnesses.txt` (24/24 PASS).

## RED-3 (R08) — refused item spec was SILENTLY DROPPED (decode fallback)

Owning boundary: `apps/vscode/elm/task-work-ledger/src/Codec.elm` `decodeItemSpecs`
(production initialize / breakdown decoder).

RED (observed on the unmodified compiled kernel, before the repair):

    R08: production initialize refuses a baseline-relative criterion (default OFF)
      → promise resolved "{ …(4) }" instead of rejecting
    R08: production breakdown refuses a baseline-relative child criterion
      → promise resolved "{ …(4) }" instead of rejecting

Cause: `Decode.oneOf [ field "items" (list decodeItemSpec), succeed [] ]` conflated
an ABSENT optional field with a PRESENT but REFUSED item spec. When
`decodeItemSpec` failed (the `decodeAdmittedCriterion` refusal of
`baseline_relative`), `oneOf` fell through to `succeed []`: initialize/breakdown
SUCCEEDED with an empty item list — the refused proposal was dropped and the
transition was committed (breakdown advanced the revision with zero children).

Repair (single focused fix-forward, incumbent pattern): decide PRESENCE with
`decodeOptionalField "items" (Decode.list decodeItemSpec) |> Decode.map (Maybe.withDefault [])`
— absent still yields `[]`; a present, refused or malformed spec fails the WHOLE
decode closed. Kernel rebuilt (`81f2c840…`, input digest `c3f5b7f1…`).

GREEN + adjacent valid control (`gate-ts-relative-witnesses.txt`,
`gate-elm-suite.txt`):

    R08: production initialize refuses a baseline-relative criterion (default OFF)  PASS
    R08: production breakdown refuses a baseline-relative child criterion          PASS
    R08: ordinary absolute ingress still initializes and breaks down (conserved)   PASS
    R08: host item-spec channel carries no criterion at all                        PASS
    elm-test 83/83 PASS (39 incumbent + 44 new; no new Codec regression)
