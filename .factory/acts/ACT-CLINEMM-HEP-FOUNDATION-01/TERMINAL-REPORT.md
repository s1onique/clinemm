# ACT-CLINEMM-HEP-FOUNDATION-01 — Terminal report

**Terminal disposition: `HEP_FOUNDATION_QUALIFIED_SHADOW_ONLY`**

One candidate was selected through executable qualification, finite-domain
verification was demonstrated, real production-seam shadow execution was
demonstrated, and incumbent behaviour was conserved. **No production
activation is authorized by this ACT, and HEP is NOT declared production-ready.**

## 1. Exact repository identity

| Element | Value |
|---|---|
| Branch | `main` |
| Entry head (W0) | `74d8597e203f406c6088e23c85ad62a29924baee` |
| Harness commit | `31cd7d54e` — the executable qualification harness |
| Evidence commit | `b2bf6d373013343b8befd78a0bcb9327a1d3e59d` |
| Closure commit | this report and the `SHA256SUMS` manifest, committed immediately after the evidence commit |
| Production source changed | **NONE.** `git status` showed only two new untracked directories; no tracked file was modified. |

Because no tracked file changed, the repository's own packaging and
build-compatibility gates are **not applicable** to this ACT: no production
artefact is affected. The applicable gates are the qualification tool's own,
recorded in §5.

## 2. Terminal disposition rationale

| Required property | Status | Evidence |
|---|---|---|
| One candidate selected through executable qualification | MET | CEL / `cel-js` 0.8.2 — §3 |
| Finite-domain verification demonstrated | MET | 11 witnesses, 0 non-pass, 16-state domain — §7 |
| Real production-seam shadow execution demonstrated | MET | `REAL_PRODUCTION_SEAM`, 5 receipts — §8 |
| Incumbent behaviour conserved | MET | 0 conservation FAILs across 5 executions — §8 |
| No production activation authorized | MET | P1–P5 remain open — §10 |

## 3. Candidate comparison and selection

**Selected: CEL.** Runtime implementation `cel-js` 0.8.2 (MIT); `cel-go` 0.26.1
(Apache-2.0) retained as the type-checking / cost-limit reference.

| Candidate | Model | Cold init | Compile med/p95 | Evaluation med/p95 |
|---|---|---|---|---|
| CEL (`cel-js`) | in-process | 91.9 ms | 0.0 / 0.3 ms | 0.042 / 0.079 ms |
| CEL-go (`cel-go`) | subprocess | 109.2 ms | 6.2 / 11.7 ms | 6.022 / 6.559 ms |
| CUE (`cue-cli`) | subprocess | 125.4 ms | 9.5 / 11.2 ms | 9.837 / 13.214 ms |
| Dhall (`dhall-cli`) | subprocess | 237.9 ms | 40.1 / 44.1 ms | 41.090 / 56.835 ms |

CEL was selected because: all twenty mandatory safety properties pass under
both implementations; its capability boundary is a **language** guarantee
(no import mechanism, no host functions — 8/8 probed host identifiers refused); it is the fastest candidate on every measured axis
(evaluation median 0.042 ms in-process); and its packaging footprint is the smallest
(cel-js@0.8.2, MIT, pure JavaScript, no native binary, no subprocess).

## 4. Rejected candidates and decisive reasons

**Dhall — rejected on the mandatory safety gate.** S09 (filesystem) and S10
(network) FAIL. The Dhall CLI resolves imports itself, so a sanitised child
environment does not bound its reach: an absolute-path import, a `../`
traversal import and an `http://` import each returned a canary payload. No
enforcement layer available on this host closes that escape — macOS
`sandbox-exec` exists but cannot be applied here (`sandbox_apply: Operation
not permitted`), so the property is recorded as `unsupported_property` rather
than enforced.

**CUE — rejected on the comparative criteria.** No mandatory safety failure
(v0.18 exposes no `os`/`net/http` builtin and rejects path escapes), but its
capability boundary is an evaluator-level guarantee rather than a language
guarantee, evaluation is ~232.6× slower than in-process CEL, and packaging requires a 35 MB native binary.
CUE is retained for **declarative manifests and constraint contracts**, where
unification is the desired property.

## 5. Executable gates

| Gate | Result |
|---|---|
| Comparative language + adversarial + verification + shadow + identity suites | **32 tests, 0 failures** (5 files, `bun test tools/hep-qualification/tests/`) |
| TypeScript typecheck of the qualification tool | **0 errors** (`bun x tsc -p tools/hep-qualification/tsconfig.json --noEmit`) |
| Adversarial safety witnesses | 80 executed, 78 PASS, 2 FAIL (the two Dhall escapes) |
| Exhaustive verification witnesses | 11 executed, 0 non-pass |
| Production-seam shadow witnesses | 5 receipts, 0 conservation FAILs |
| Repository packaging / build gates | NOT APPLICABLE — no tracked file changed |
| Pre-commit secret scan | gitleaks: no leaks found |

Two harness-fragility defects were found and fixed rather than papered over:
a test that misread a load-induced `evaluation_timeout` as policy
nondeterminism, and a safety assertion that rejected a budget event as a
behavioural failure. Both now distinguish the two explicitly. The subprocess
evaluators also received a measured startup allowance, because a
subprocess candidate's wall clock contains its own process startup, which is
an implementation cost rather than a property of the policy.

## 6. Native guarantees versus host-enforced guarantees

**Native / evaluator guarantees:** CEL exposes no import mechanism, no host
functions and no macros (8/8 probed identifiers refused);
CUE v0.18 exposes no I/O builtin package and rejects path escapes.

**Host-enforced guarantees:** the input contract (unknown fields, wrong types,
missing fields rejected before evaluation); the protected invariant
(`guard.ts`, digest-bound); execution ownership (`effective = incumbent`);
and the execution limits (source bytes, input bytes, collection cardinality,
output bytes, compile and evaluation duration). For `cel-js` the evaluation
bound is host-enforced only — `cel-go` additionally enforces an
evaluator-internal cost limit.

**Not enforced:** the Dhall capability boundary (no available layer).

## 7. Verification domain and limitations

Claim: **`EXHAUSTIVELY_VERIFIED_OVER_DECLARED_FINITE_DOMAIN`** — and nothing
stronger. The domain is 16 declared states (domain SHA-256 `fd500433827ece29e76a2759896a7957ea4629051bc30815ffcce3b946ee4211`); the
independently authored expectation table is SHA-256
`f2e4b8e4f62ce4b1b28e9ecb83593a4c99d94e0dd957891ad60962e50f9bd7a3`. No claim is made over arbitrary integers, collections,
strings or future production states.

## 8. Real production seam exercised

Seam: `context.compaction`, `sdk/packages/core/src/extensions/context/compaction.ts`,
`createContextCompactionPrepareTurn` — the seam selected in W1 and invoked
here exactly as production invokes it. **No production code was modified**: the
seam already publishes its decision and inputs through the existing
observation-only diagnostics channel, and the candidate is evaluated after the
seam has returned.

| Scenario | Incumbent | Candidate | Effective |
|---|---|---|---|
| session-hep-shadow-agreement#1#0 | USE_DEFAULT | USE_DEFAULT | **USE_DEFAULT** |
| session-hep-shadow-disagreement#1#0 | USE_DEFAULT | COMPACT | **USE_DEFAULT** |
| session-hep-shadow-invalid-policy#1#0 | USE_DEFAULT | compile_rejected:cel_parse_error | **USE_DEFAULT** |
| session-hep-shadow-evaluator-failure#1#0 | USE_DEFAULT | evaluation_error | **USE_DEFAULT** |
| session-hep-shadow-evaluation-timeout#1#0 | USE_DEFAULT | evaluation_timeout | **USE_DEFAULT** |

The decisive row is the **disagreement** execution: `candidate=COMPACT` against
`incumbent=USE_DEFAULT` with `effective=USE_DEFAULT`. The candidate decision
is never fed back, so the effective decision is the incumbent whatever the
candidate says, fails, or times out.

Conservation witnesses C1–C10 are **measured** from observed values (a witness
not exercised by an execution is reported `NOT_APPLICABLE`, not as a pass):
0 FAILs and 20 NOT_APPLICABLE entries across the five executions.

## 9. Production semantic delta

**NONE.** The seam's published decision, its compacted continuation and its
provider-call behaviour are identical with and without the shadow evaluation;
the effective decision is the incumbent in every execution. The policy hook
changes nothing that production does.

## 10. Unresolved safety and isolation requirements

These are prerequisites for any future activation and are **not** resolved here:
**P1** no digest-verifying host exists (repository edits are not runtime-detectable);
**P2** the in-process evaluator has no enforceable evaluation bound;
**P3** no policy host or attachment point exists in production;
**P4** verification receipts have no integrity chain to a trusted root;
**P5** the selected implementation provides no static type checking.
See `THREAT-MODEL.md` §4 for the minimum experiment each requires.

## 11. Dependency and packaging implications

The selected candidate adds `cel-js` 0.8.2 (MIT) to the extension host:
pure JavaScript, no native binary, no subprocess, no platform-specific
artefact. The `cel-go` reference helper (Apache-2.0, 13.6 MB) exists only
inside this ACT's qualification tool and is **not** a production dependency.
The rejected candidates would have required a 35 MB (CUE) or 26 MB (Dhall)
native binary plus platform builds.

## 12. Source changes and test results

- **New:** `tools/hep-qualification/` — the qualification harness (adapters,
  shared contract, capability probes, shadow witness, policy identity,
  runners, policies, vendored Prelude, cel-go reference helper) and its tests.
- **New:** `.factory/acts/ACT-CLINEMM-HEP-FOUNDATION-01/` — the evidence.
- **Modified:** none. No tracked repository file was changed by this ACT.
- **Tests:** 32 tests, 0 failures; typecheck 0 errors.

## 13. Evidence locations

`POLICY-SEAM-MAP.md`, `LANGUAGE-QUALIFICATION.md`, `LANGUAGE-QUALIFICATION.json`,
`VERIFICATION-WITNESSES.md`, `VERIFICATION-WITNESSES.json`, `BENCHMARK-RAW.json`,
`SHADOW-WITNESS.jsonl`, `POLICY-IDENTITY.json`, `THREAT-MODEL.md`,
`W0-REPOSITORY-AUTHORITY.md`, and the `SHA256SUMS` manifest — all under
`.factory/acts/ACT-CLINEMM-HEP-FOUNDATION-01/`.

## 14. What was proven, measured, inferred, simulated, unavailable, not executed

| Class | Content |
|---|---|
| **PROVEN** (executed against the real implementation) | the 20 mandatory safety properties; the two Dhall capability escapes; finite-domain verification over 16 states; the real-seam shadow execution and incumbent conservation; the empty host surface (8/8 refused) |
| **MEASURED** | compile / evaluation / cold-initialization latency (median + p95, 25 samples, 10 cold); policy, evaluator, contract, domain and invariant digests |
| **INFERRED** | that a host which enforces the recorded digests would detect policy substitution; that CUE's unification is the better fit for manifests |
| **SIMULATED** | nothing — no scenario was simulated in place of an execution |
| **UNAVAILABLE** | an authorised local model endpoint, so the agent authoring experiment was not executed; OS sandbox application on this host; memory-consumption figures |
| **NOT EXECUTED** | the agent authoring assessment; an SMT translator (assessed only, per the ACT) |

## 15. Recommended next ACT

A **HEP-ACTIVATION-PREREQUISITES** ACT that closes P1–P5 before any activation
is considered: a digest-verifying policy host (P1), a terminable evaluation
boundary (P2), a DEFAULT_OFF opt-in attachment point that is incapable of
applying a candidate decision (P3), receipt integrity anchored in the existing
PCK/FWL evidence authority (P4), and an admission rule that never relies on
language-level type safety (P5).

## 16. Evidence manifest

`SHA256SUMS` in this directory is the manifest of every evidence artefact. It
is generated from the artefacts themselves and excludes itself. The
`SHA256SUMS` file name is the manifest referenced throughout this report.

## 17. Terminal observation reconciliation

Every terminal observation initiated during this ACT is classified here, as W8
requires. None of them contributes a result to the recorded evidence unless it
is explicitly named as the source.

| Observation | Classification | Disposition |
|---|---|---|
| The standalone witness run that hung and was terminated with SIGTERM | **CANCELLED — cause diagnosed, result superseded** | It hung because the loopback canary server was spawned DETACHED and therefore kept the parent process alive. The probe now kills the server and does not detach it. The recorded witness result comes from the later isolated run of `run-witnesses.ts` (80 witnesses, 78 PASS, 2 FAIL) and is the only witness evidence relied on. **No result derives from the cancelled run**, and nothing it would have produced was needed to reach the selection. |
| An early scratch command whose receipt was evicted | **UNAVAILABLE — superseded** | Its output was superseded by the deliberate, reproducible probes that produced `SHADOW-WITNESS.jsonl` and `POLICY-IDENTITY.json`. The evicted receipt carries no evidence. |
| An early one-shot command whose job record is no longer retrievable | **UNAVAILABLE — superseded** | Superseded by the loopback canary probe that produced the recorded S10 network leak. Nothing in this report depends on it. |
| Scratch and temporary instrumentation | **REMOVED** | A leftover scratch file was deleted before closure; the worktree is clean at the closure commit. |

No cancelled, unavailable or unexecuted observation contributes to any recorded
result. Where an observation was cancelled, its cause was diagnosed with
executable evidence and the defect was fixed, rather than the observation
being silently dropped.
