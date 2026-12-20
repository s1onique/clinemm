# ACT-CLINEMM-CHP-04-A — operator delta brief

## Pins (historical -> refreshed)
- ClineMM: 20a7e05108e92839a271618815cb31de9ea8c14a / 05bc7738ff8c6b71ece1c7a8e082e0e54c1d1da9 (clinemm-current) -> 2767b0f3797b2278df961dd3edd9eeefcbe8f62c / 1709f3ccda1f3d06c13c1dfe2dce2ecab3a4b71a (new immutable key clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c).
- OpenCode stable: v2.6.6 bd15a6c20e7fc1af357e209f5627f184e644c40c / 2ecf21f6f88ff20ee383e342f582af77cd90c9a2 — unchanged (no strictly newer stable tag verifiable without upstream fetch/execution).
- Historical CHP-01 pin b7898382/a6d30518 and all prior snapshot keys/leaves conserved.

## Changed conclusions of consequence
- cm.verification.baseline: UNQUALIFIED/KEEP; availability CODE_PRESENT_UNREACHABLE at both pins. New source (baseline-relative observation/settlement, coordinator methods, opt-in gate twl-baseline-relative-admission default OFF in every profile). No production caller. Evidence class: STATIC_PRODUCTION_PATH only.
- cm.qualification.cq: PARTIAL_OVERLAP/KEEP; new CI runner admission / unattended qualification / dependency-commitment / canonical-artifact-binding source and workflow file; still source-level, no hosted runner activation or operational success claim.
- cm.verification.twl: PARTIAL_OVERLAP/KEEP; TWL v4 relative snapshot schema surface changes.
- cm.verification.formal: CLINEMM_ONLY/KEEP; gate kernel/qualify changes.
- cm.sandbox, cm.capture.provider, cm.policy.shadow, cm.resource.admission, obs.trace: CHANGED_REVIEWED because dogfood-feature-profile.ts gained one appended registry entry; their own entries/defaults unchanged.

## Conservative current matrix
Counts unchanged: 97 IDs; UNQUALIFIED 1; PARTIAL_OVERLAP 80; CLINEMM_ONLY 8; OPENCODE_ONLY 8; intent KEEP 84, ADOPT 7, ADAPT 6, UNREVIEWED 0; coverage rows 22 (20 PARTIAL, 2 EXAMINED). These are classification counts, not feature parity scores.

## Unresolved items
cm.verification.baseline remains UNQUALIFIED; cm.qualification.cq remains PARTIAL_OVERLAP (hosted/unattended execution not observed); all evidence stays STATIC_PRODUCTION_PATH (no TEST_EXECUTED/LIVE promotion).

## Newly discovered capabilities / adoption candidates
CI runner admission, unattended qualification, external dependency commitment, TWL baseline-relative settlement — recorded as in-domain refinements linked to existing rows; no quota; no new canonical IDs.

## Why our harness not OpenCode (source-qualified, current pin)
Only static source-qualified distinctions at the pinned trees are asserted (e.g. host OS sandbox selector, provider request capture, incident archive, request-bound instruction provenance, single-host workspace selector). No superiority, security, cost or runtime claim.

## CHP-03 selective experiment shortlist (design only, max 5)
1. Completion/settlement + execution evidence correspondence: cm.verification.verifiedexecution and cm.verification.baseline at exact pins (2767b0f3 vs bd15a6c2), safe isolated fixture; compare host obligation admission/settlement and evidence receipt correspondence.
2. Recovery/notification state ownership: session.recovery / session.background.result / cm.background.elm at exact pins.
3. Configuration precedence: policy.managed / policy.provider / policy.config at exact pins.
4. Diagnostic/provenance correspondence: obs.trace / cm.capture.incident / cm.instructions.provenance at exact pins.
5. Verified Execution kernel route: cm.verification.twl at exact pins.
No runtime behavior, activation, isolation, performance, cost or superiority is claimed from static evidence.
