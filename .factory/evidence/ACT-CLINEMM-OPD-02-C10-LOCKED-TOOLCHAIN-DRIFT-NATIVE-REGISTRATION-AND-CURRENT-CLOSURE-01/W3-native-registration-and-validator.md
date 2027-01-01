# C10 W3 (REGISTRATION) — typed native subject, adapter, validator, campaign wiring

Status: PARTIAL ACT EVIDENCE for item `c10-registration`.
Classification: SYNTHETIC_REAL local structural controls only. The positive
fixture proves SCHEMA and LOGIC; it is **not** a qualification, publishes no
accepted index entry and asserts no CURRENT.

## 1. What was added (additive, qualification-only)

| Artefact | Role |
| --- | --- |
| `tools/formal-verification/verification/opd02c10.composed.roster.ts` | the typed family roster: ACT id, execution-owner ACT id, subject id, scope, receipt schema + version, the ORDERED phase roster, final phase id, confined ACT-owned evidence root, receipt filename, entrypoint, and the committed whole-file source-input closure (22 entries) |
| `tools/formal-verification/status/opd02c10.composed.receipt.ts` | the independent typed parser/validator (`OPD02_C10_COMPOSED_BINDING_KIND`, `OPD02_C10_REQUIRED_COUNTS`, `parseOpd02C10ComposedReceipt`) |
| `tools/formal-verification/status/composed-proof-family.ts` | additive `OPD02_C10_ADAPTER` registered in `COMPOSED_PROOF_FAMILY_ADAPTERS` (now ten, never more) |
| `tools/formal-verification/status/registrations.ts` | additive `buildOpd02c10Registrations()` enrollment wired into `buildRegistrations()` |
| `tools/formal-verification/verification/opd02c10.composed.campaign.ts` | the ONE authoritative runner entrypoint |
| `tools/formal-verification/status/opd02c10.composed.registration.test.ts` | the local registration + rejection corpus controls |

`PRODUCTION_DELTA=NONE`: no production source, no frozen model and no C7/C8/C9
qualification byte was edited. The legacy
`vtk-target.opd01-canonical-adversarial-gate` remains explicitly unbound
(`binding: { kind: "none" }`); no global CQ policy or cohort was changed.

## 2. The typed subject as actually enrolled (observed)

```
total_registrations=34
enrolled=1
binding_kind=opd02c10-composed-proof-receipt
phases=["TRUSTED_COMPILED_CORRESPONDENCE","BINDING_DRIFT_CONTROLS","PROOF_VERIFY","PROOF_AUDIT","PROOF_MUTANTS","EXECUTABLE_MUTANTS","CTX_OWNER_CONSUME","NATIVE_SCOPED_PASS"]
inputs=22
disposition=NOT_QUALIFIED
```

* subject id: `opd02c10.canonical-adversarial-gate`
* family: `OPD-02-C10`, kind `ACT_LOCAL_QUALIFICATION`
* receipt path: `<evidence root>/native/campaign-receipt.json`
* confined evidence root:
  `.factory/evidence/ACT-CLINEMM-OPD-02-C10-LOCKED-TOOLCHAIN-DRIFT-NATIVE-REGISTRATION-AND-CURRENT-CLOSURE-01`
* execution-owner ACT: this ACT
* historical disposition: **NOT_QUALIFIED** — no independent acceptance exists
  yet, and a registration never claims CURRENT.

## 3. The validator is independent, not a self-assertion reader

`parseOpd02C10ComposedReceipt` derives acceptance from structure and REAL bytes:

* re-measures every committed source input's digest through the evidence view
  and refuses when a recorded digest differs from the evaluated snapshot;
* re-measures each confined phase artefact: the recorded `sha256` must equal the
  digest of the bytes in the snapshot, and the recorded byte count must equal the
  real UTF-8 length (`OPD02C10_ARTEFACT_DIGEST_MISMATCH` /
  `OPD02C10_ARTEFACT_BYTES_MISMATCH` / `OPD02C10_ARTEFACT_NOT_IN_SNAPSHOT`);
* requires the recorded ORDERED phase roster to be the frozen sequence with each
  phase exit 0, the final phase to be the independent validator, and the verdict
  to be `PASS` — but `PASS` alone is never sufficient;
* requires the frozen roster counts (56 policy rows / 137 fields, 19 strict,
  12 semantic, 9 wrapper, 28 additive, 14 drift arms, 12 proof mutants, 21
  adverse modules, 10 executable classes) and refuses any deviation;
* requires the complete raw pair (`correspondence.rawPairComplete`), so a
  49-only or summary-shaped receipt is refused;
* requires every clean-marker predicate (proof verify, proof audit, assumption
  closure, mutant restore, executable baseline/restore, CTX owner admission,
  native scoped PASS, A02 admission, AFV freshness).

## 4. The campaign refuses rather than claiming success

`opd02c10.composed.campaign.ts` walks the frozen phase roster and requires a
concrete evidence artefact per phase. Observed real invocation:

```
opd02c10_campaign phase_roster=8 final=FINAL_COMPOSED_QUALIFICATION
opd02c10_phase=TRUSTED_COMPILED_CORRESPONDENCE REFUSED OPD02C10_CORRESPONDENCE_PHASE_ARTEFACT_ABSENT ...
opd02c10_phase=CTX_OWNER_CONSUME REFUSED OPD02C10_CTX_OWNER_EVIDENCE_ABSENT the independently admitted external CTX owner evidence is absent
opd02c10_campaign_refusals=8
opd02c10_campaign_verdict=REFUSED_INCOMPLETE_PHASES
opd02c10_campaign_receipt_written=false
```

Missing CTX owner evidence and missing executable artefacts are typed
refusals, never substituted with a local green. No receipt is written.
