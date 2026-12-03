# ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01

> Status: IN PROGRESS
> Owner: EPIC-CLINEMM-TELEMETRY-CONSOLIDATION-AND-LIFECYCLE-RELIABILITY
> Item: TEL-02
> Entry head: `e83541289b0ad72f35decbe92d97107655aa4d6f` (branch `main`)
> Predecessor: ACT-CLINEMM-TELEMETRY-RECON-AND-CONSOLIDATION-01 (TEL-01, `RECON_COMPLETE_LIVE_UI_PENDING`)

## Mission

Bounded repair of the **demonstrated observability defects** and delivery of a usable
dogfood diagnostic workflow, so that the next real erroneous `Your turn` or `Paused`
incident is immediately capturable, durable, accessible and causally useful.

**This ACT does not claim that either lifecycle defect has been repaired.** TEL-03
(lifecycle causal qualification), TEL-04 (`Your turn` eradication) and TEL-05 (`Paused`
eradication) remain open.

## Contract authority

The frozen successor contract is
`docs/acts/ACT-CLINEMM-TELEMETRY-RECON-AND-CONSOLIDATION-01/SUCCESSOR-CONTRACT.md`.
This ACT supplements and, where explicitly stated, supersedes it. The predecessor's
reconnaissance is accepted as `RECON_COMPLETE_LIVE_UI_PENDING`; TEL-01 is NOT reopened
and no second general diagnostic inventory is conducted.

## Work breakdown

| Item | Title | Verification condition |
|---|---|---|
| `tel02-w0-authority` | Repository authority and ledger registration | ENTRY_HEAD/branch/tree discovered; TEL-02 registered in the canonical FWL ledger; this ACT record created |
| `tel02-w1-red` | RED witnesses R1..R8 | Executable counterexamples for every listed observability boundary, each recorded RED or `NOT_REPRODUCED` |
| `tel02-w2-capture` | Correct manual incident capture | Capture → persistence → acknowledgement separated; no dependency on a prior automatic incident; frozen evidence; truthful acknowledgement |
| `tel02-w3-export` | Canonical AICE export union | Every applicable evidence domain present with explicit availability + identity scope; foreign evidence excluded and reported; privacy contract preserved |
| `tel02-w4-activation` | Dogfood activation decisions O-1..O-5 | Host-ownership / post-terminal decisions resolved with measured overhead; provider raw payloads excluded; counter-only collectors contextual |
| `tel02-w5-ux` | Operator UX | Exactly two primary diagnostic Command Palette entries; bug button captures without a prior incident; Open Diagnostics exposes the retained incidents |
| `tel02-w6-docs` | Canonical `docs/diagnostics.md` | Quick start first; comprehensive collector catalog below; reconciled with shipped behaviour |
| `tel02-w7-qualification` | Executable qualification | Q01..Q21 executed, dogfood profile suite executed at its discovered path, typecheck / lint / build gates run, overhead measured |
| `tel02-w8-delivery` | Exact-head dogfood delivery | VSIX built from the qualified HEAD with recorded path, byte size, SHA-256 |
| `tel02-w9-closure` | Closure and handoff | Evidence registered through existing FWL conventions; final report delivered with an honest terminal disposition |

## Terminal dispositions

- `FLIGHT_RECORDER_DOGFOOD_QUALIFIED`
- `FLIGHT_RECORDER_SOURCE_READY_LIVE_UI_PENDING`
- `CAPTURE_INSUFFICIENT`
- `HALT_P0`

## Working notes

### W0 — Repository authority (2026-01-12)

- `ENTRY_HEAD` = `e83541289b0ad72f35decbe92d97107655aa4d6f` — identical to the accepted
  predecessor `FINAL_HEAD`, so the checkout resolves to the predecessor evidence anchor.
- Branch: `main`. Working tree: **clean** (no tracked dirt, no stashes).
- `TEL-02` registered in the canonical ledger as
  `EPIC-CLINEMM-TELEMETRY-CONSOLIDATION-AND-LIFECYCLE-RELIABILITY/TEL-02`.

---

## W0 - W9 outcome summary

| Item | Outcome |
|---|---|
| W0 | Repository authority established. `ENTRY_HEAD` = `e83541289b0ad72f35decbe92d97107655aa4d6f` (identical to the accepted predecessor `FINAL_HEAD`), branch `main`, clean tracked tree, no stashes. TEL-02 registered in the canonical ledger as `EPIC-CLINEMM-TELEMETRY-CONSOLIDATION-AND-LIFECYCLE-RELIABILITY/TEL-02`. This record created at `.factory/acts/ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01.md`. |
| W1 | The R1..R8 counterexamples were obtained against the real production seams and EXECUTED (8/8). R1, R2, R4 and R3 (in a weaker form) are RED; R5 is RED on the operator path and CHARACTERIZED on the automatic path (see the W2 scope note); R6, R7 and R8 are CHARACTERIZED. The witness is preserved as `flight-recorder-consolidation01.w1-red.tel02.red-only.test.ts`, excluded from the base sweep like the repository's existing red-only witnesses. |
| W2 | Manual capture implemented and qualified: a manual report with **no prior automatic incident** produces a retained, persisted incident; capture precedes any dialog; the subject binding distinguishes the operator-observed subject from the host-resolved subject and **preserves a mismatch**; the evidence is **sealed** (frozen) at the capture boundary; the acknowledgement distinguishes `persisted` / `partial_capture` / `persistence_failed` and never claims durability before persistence succeeds; the retention bounds are enforced. **Scope note (honest):** the freeze applies to the MANUAL operator capture. The AUTOMATIC lifecycle incident keeps its live, owner-matched join, because its causal continuation evidence is captured *after* the incident opens and the AICE01 contract requires that a real owner-matched record reaches the export path; sealing the automatic incident at its open was demonstrated to break the AICE01/CECC01 witnesses and was reverted. |
| W3 | The canonical AICE ZIP now carries an **evidence inventory** (`evidence-index.json` plus eleven per-source `evidence-*.jsonl` members) with an **explicit disposition** for every inventoried collector and **independent availability and identity-scope classification**. Foreign-task and cross-epoch records are excluded and the exclusion is accounted for; the field-selection privacy contract is preserved; per-member byte sizes and hashes are maintained and validated after decompression. |
| W4 | O-1/O-2 **retain opt-in activation** with the evidence gap exposed: both collectors are observational and bounded, but their arming is re-derived from the operator's own toggle on every state post, so a dogfood default would override that toggle. O-3 keeps the raw provider payloads out of the canonical ZIP (with the reason stated) and includes the safe model-behaviour metadata. O-4/O-5 include the counter-only snapshots as contextual evidence with **no per-task attribution**. |
| W5 | The **two primary diagnostic commands** exist and are visible: `ClineMM: Capture Task Incident` and `ClineMM: Open Diagnostics`. The 28 legacy diagnostic ids remain contributed and registered (programmatically callable) and are only hidden from the palette. The task-header bug button now **captures** (no export, no save dialog) and acknowledges truthfully. The Open Diagnostics Quick Pick exposes every required action with the destructive deletion separate and explicitly confirmed. A compact, data-only recording status is surfaced on the existing task-header surface. |
| W6 | `docs/diagnostics.md` updated **in place**: the compact quick start comes first, the comprehensive collector catalog stays below it, and the command visibility, capture-vs-export, subject binding, frozen evidence, exact-vs-contextual evidence, privacy, retention and the remaining unobservable boundaries are reconciled with the shipped behaviour. An executable guard fails if the document drifts. The TEL-01 material is preserved unchanged and labelled historical. |
| W7 | All 21 adversarial controls (Q01..Q21) are executed against the real production seams. The dogfood diagnostic profile suite was executed at its **real discovered path**. The typecheck (extension and webview), lint, build and ledger-validation gates all pass, and the full Vitest sweep was compared **name-by-name against the pristine baseline**: the branch introduces **no new deterministic failure** and adds 33 passing tests. Performance was measured and recorded, not thresholded. |
| W8 | The exact-head dogfood VSIX was **BUILT** from the qualified source subject: source HEAD `017642d0a22648b2344ae9a625edab16ae647ca8` (branch `main`, clean tree), extension version `4.1.26`, production build profile, packaged with the lockfile-pinned `vsce package --no-dependencies`. Artifact `dist/clinemm-tel02.vsix`, **65,972,250 bytes**, **SHA-256 `7bcd78151b7ba9729d8a8481f9361842249c2458852c2b7dc327326c3b01befe`**. The package was inspected after extraction: both primary command contributions are present, the 32-entry `commandPalette` menu set is present, and the packaged bundle carries the capture/export implementation markers. **Native dogfood UI qualification is NOT possible on this substrate** (the branded VS Code dies with SIGSEGV and `kill EPERM` under the debug harness, the same limitation recorded by TCRR01), so the two-entry workflow was **not** clicked through and the status is honestly `LIVE_UI_PENDING`. A live-equivalent qualification harness against the packaged bytes was added instead. |
| W9 | Closure: the evidence is registered in the canonical ledger (`TEL02-EVID-*`), the source and artifact identities are recorded, the TEL-01 live-UI obligation stays **OPEN**, and TEL-03 / TEL-04 / TEL-05 remain visible. |

## Terminal disposition

`FLIGHT_RECORDER_SOURCE_READY_LIVE_UI_PENDING`

The production source subject is complete and qualified, and the exact-head dogfood
VSIX has been BUILT and inspected. The native dogfood UI click-through could **not**
be executed on this substrate (the branded VS Code dies with SIGSEGV and `kill EPERM`
under the debug harness - the same limitation already recorded by
ACT-CLINEMM-TRANSIENT-CONTAINMENT-RECONCILIATION-REPAIR01), so live UI qualification
is NOT claimed.

## Artifact identity

| Field | Value |
|---|---|
| Source HEAD | `017642d0a22648b2344ae9a625edab16ae647ca8` (branch `main`, clean tree) |
| Extension version | `4.1.26` |
| Build profile | production (`bun run package` -> check-types + webview + lint + esbuild `--production`) |
| Packaging | lockfile-pinned `apps/vscode/node_modules/.bin/vsce package --no-dependencies` |
| Artifact path | `dist/clinemm-tel02.vsix` |
| Byte size | `65,972,250` |
| SHA-256 | `7bcd78151b7ba9729d8a8481f9361842249c2458852c2b7dc327326c3b01befe` |

## What the operator still has to do (the shortest procedure)

1. **Install** `dist/clinemm-tel02.vsix` into an isolated VS Code profile (do NOT
   replace an active dogfood installation).
2. Exercise the two-entry workflow:
   - open a task, press the **bug icon** -> the acknowledgement must read
     `Capture retained (<incidentId>)` with **no** preview and **no** Save dialog;
   - run `ClineMM: Open Diagnostics` -> **Latest retained incident** must list it, and
     **Export selected incident** must write the canonical ZIP;
   - open the ZIP's `evidence-index.json` -> every inventoried collector must carry a
     disposition, an availability and an identity scope;
   - open the Command Palette -> exactly **two** diagnostic entries must be visible,
     while the legacy ids must still be callable programmatically.
3. **Record** the installed artifact's path, byte size and SHA-256, and close the
   remaining live-UI obligation (TEL-01's retained live-UI item and TEL-02's T16).

## Remaining epic items (still open)

- **TEL-03** - lifecycle causal qualification.
- **TEL-04** - `Your turn` eradication.
- **TEL-05** - `Paused` eradication.

The next real lifecycle incident takes priority over the planned campaign ordering. No
lifecycle hypothesis was repaired without its own RED and causal discriminator, and
**neither lifecycle defect is claimed to be repaired by this ACT**.

---

## CORRECTION-01 — the complete manual seal, strict incident identity and a functional operator path

**Authorization:** C1 GO for this bounded correction.
**Supersedes:** the TEL-02 disposition for the items listed below. The TEL-02
receipts under `.factory/evidence/ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01/`
remain **historical** and were not rewritten.

### What the correction found

The TEL-02 implementation carried six demonstrated forensic-correctness defects,
reproduced as executable RED witnesses against the real production seams:

| | Defect | Where it lived |
|---|---|---|
| R1 | The manual seal covered **three** of the canonical collectors; the rest were read from the **live** rings at export time, so a record written after the capture changed the exported artifact. | `incident-evidence-seal.ts` |
| R2 | An explicit incident id that was not retained fell through to the **active task's** incident, so the operator's artifact carried another subject's evidence. The persisted store also ranked by **revision** (a per-incident write counter) rather than by capture time, and accepted any artifact carrying an `incidentId` and an `observations` array. | `automatic-incident-export-runtime.ts`, `automatic-incident-persistence.ts` |
| R3 | The privacy-safe projection ran at **export** time, so a value-bearing phase slot reached the **persisted** snapshot; the model-behavior payload also forwarded arbitrary property **names**. | `incident-evidence-inventory.ts` |
| R4 | The availability followed the **global ring** rather than the subject's records, so a nonempty ring with no matching record reported `AVAILABLE`; a disarmed collector's retained records were reported as unavailable; an `UNOBSERVED`-epoch manual report **discarded** its task-scoped evidence. | `incident-evidence-inventory.ts` |
| R5 | The byte bound was enforced on the **retained** copy only: the unbounded original was persisted and returned, so the artifact could exceed the budget (and be refused) and the object the operator was told about was not the object that was kept. | `manual-incident-capture.ts` |
| R6 | The Quick Pick only **printed** that the traces and the settings existed, reported the last element of a concatenation as "the latest incident", read the live rings for the inspection, and the deletion left the manual store reachable. | `diagnostics-quick-pick.ts` |

### What the correction did

- The manual seal is now **derived from the canonical evidence inventory** - one
  projection implementation, not two - and it acquires the **complete canonical
  inventory** at the capture boundary. A manual export reads the **retained**
  snapshot and never consults a live recorder; a source that was not acquired stays
  explicitly unavailable.
- The explicit incident id resolves **exactly that id** or the resolution fails. The
  persisted store selects by **chronological** order, validates every artifact with a
  shared validator, cross-checks it against the durable index, and the persisted
  fallback is **subject-scoped**.
- The evidence authority is split into independent facts: the availability follows the
  **subject-selected** records, the arming state is reported separately, the epoch is
  required only when the subject knows it, the session is honoured where the source
  carries one, and the privacy-safe projection is applied **before** the snapshot is
  durable.
- **One** bounded incident object is retained, persisted, acknowledged, returned and
  exported; the bound is enforced over the bytes the persister measures, and a
  truncation is reported explicitly. The explicit deletion clears every store.
- The Quick Pick is **functional**: the traces and the activation settings are real
  submenus that invoke the existing registered commands, selecting an incident
  exposes its actions immediately, "latest" is the chronologically newest incident, a
  memory-only capture is distinguished from a retained one, and the acknowledgement is
  visible and names the captured incident.

### What was deliberately NOT changed

The **automatic** incident path keeps its live-join semantics, and the predecessor's
automatic witnesses still pass. No lifecycle execution semantics were touched. The
activation precedence was not changed, and Host Ownership and Post-Terminal Authority
remain opt-in. No new command and no new protocol field was introduced.

### Disposition

**FLIGHT_RECORDER_SOURCE_READY_LIVE_UI_PENDING.** The source is qualified; the
packaging and the native UI qualification remain delegated to the operator. No VSIX was
built or installed by this correction.
