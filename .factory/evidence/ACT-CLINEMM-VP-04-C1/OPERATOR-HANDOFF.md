# ACT-CLINEMM-VP-04-C1 — Refreshed Operator Authorization and Packaging Handoff

```text
ACT=ACT-CLINEMM-VP-04-C1
SUPERSEDES=ACT-CLINEMM-VP-04/OPERATOR-HANDOFF.md (pack v1.0.0)
ACCEPTED_DELIVERY_CONSERVED=09d5150aef39e6d106a15401a14c221c13091bea
PACK=keycloak-round-c @ 1.1.0
PACK_SHA256=74c5ed18fdd7d17cd344fcd6265d5ec761b01f0e54e9f90e1f85b8f0968c3359
QUALIFICATION_RESULT=PASS (preflight stageFailures 0, counterexample failures 0)
VSIX=NOT BUILT, NOT INSTALLED (operator-only)
PUSH=NOT PERFORMED
```

## 1. What the operator authorizes

Two corrected audit-confirmation predicates for Keycloak Round C, both drawn
from the existing audit population. They establish that a finding is correctly
established; neither asserts that the system is correct, and neither is a repair
oracle.

| Predicate | Finding | Definition digest | Oracle digest |
| --- | --- | --- | --- |
| `keycloak-java-test-population-executed` | R7 (Java tests skipped) | `07b01fb63712f0b5f8fe7b74efe66c10586e38b4df27fa4d53064a01070b619b` | `895f700b131bd0a0fe0c6ec78daef784d754e839595bb5c22ab4a2d9e565d27d` |
| `keycloak-bootstrap-admin-credential-absent` | R8 (bootstrap administrator) | `cd17e01fb9e431e4d59b98b9facbb3b9586b9582634de7a3f92d18c8e6b940ae` | `efe8768018643f867b029e4fc7296d9e3a419ca16cdcf7ee03f5b5d2fcb5a3c6` |

The P1 proposition is NARROWED and says so in every report:

```text
PREDICATE_SCOPE                   = TEST_PHASE_REACHABILITY_IN_DECLARED_BUILD_CONFIGURATION
CLAIMS_ACTUAL_JAVA_TEST_EXECUTION = false
```

## 2. What changed from the accepted handoff, and why

```text
1. ORACLE SOUNDNESS. Four reproduced counterexamples defeated the accepted oracles:
   `mvn compile`, skip-then-compile, `${VAR:-literal}` interpolation and Compose
   list-syntax literals were all ACCEPTED. All four are now rejected, and the
   original real-subject RED results are conserved.
2. AUTHORITY COMPOSITION. The authorized verification-policy closure is now the
   ORACLE ALONE. The mutable engineering-subject inputs (Dockerfile.do, the helm
   values, the compose files) remain declared as applicability and relevance
   inputs but are not digest-pinned, so a legitimate repair of the subject cannot
   invalidate the authorization. Digest enforcement is untouched: oracle bytes are
   still pinned by path and digest, substituted definitions are still refused, and
   a store inside any workspace is still refused.
3. PREFLIGHT INTEGRITY. The preflight no longer records unconditional success and
   no longer deletes an environment-supplied path: machinery success and
   expectation satisfaction are recorded separately, and disposability of a
   scratch root is established before anything is removed.
```

## 3. The observed authority journey (unchanged authority, repairable subject)

```text
authorize corrected pack      -> resolveOperatorAuthorizedVerificationPack: authorized
execute DEFECTIVE subject     -> R7 NOT_SATISFIED, R8 NOT_SATISFIED (machinery OK)
                              -> settlement: UNSATISFIED, UNSATISFIED
repair ISOLATED COPY ONLY     -> Dockerfile.do skip switches removed;
                                 literal administrator credentials replaced by ${VAR}
re-resolve SAME authorization -> authorized, identical oracle digests
re-execute                    -> R7 SATISFIED, R8 SATISFIED
                              -> settlement: SETTLED, SETTLED
accepted pack on same repair  -> REFUSED: policy_digest_mismatch (the defect corrected)
```

## 4. Operator actions NOT performed here

```text
VSIX_PACKAGING               = NOT PERFORMED (requires explicit operator instruction)
VSIX_INSTALL_OR_LAUNCH       = NOT PERFORMED
LIVE_DOGFOOD_ADOPTION        = DEFERRED (explicitly deferred pending correction)
KEYCLOAK_PRODUCTION_MUTATION = NOT PERFORMED (all writes stayed in disposable copies)
GIT_PUSH                     = NOT PERFORMED
CORE_PRODUCTION_SOURCE       = NOT MODIFIED (DEV-02 core authority conserved)
```

## 5. How to reproduce the qualification

```bash
export PATH="$HOME/.bun/bin:$PATH"

# W1/W2 — the four counterexamples and their corrections
bun .factory/evidence/ACT-CLINEMM-VP-04-C1/counterexamples/reproduce-counterexamples.ts

# W3/W4 — the production-seam preflight and failure-to-success journey
bun .factory/evidence/ACT-CLINEMM-VP-04-C1/preflight/production-preflight.ts
```

Both write their receipts into
`.factory/evidence/ACT-CLINEMM-VP-04-C1/execution/`. The scripts are re-runnable
and idempotent: every subject mutation happens in a disposable copy under
`VP04C1_SCRATCH` (default `/tmp/vp04c1`), and the real subject
(`VP04C1_SUBJECT`, default `/tmp/vp04/keycloak-subject`) is never written to.

## 6. Evidence inventory

```text
execution/w1-w2-counterexample-matrix.json    the four-case matrix (PASS, failures 0)
execution/w1-red-CX-P1-1.json                 `mvn compile`                RED then rejected
execution/w1-red-CX-P1-2.json                 skip + separate compile      RED then rejected
execution/w1-red-CX-P2-1.json                 ${VAR:-literal} fallback     RED then rejected
execution/w1-red-CX-P2-2.json                 Compose list-syntax literal  RED then rejected
execution/w1-real-subject-preserved.json      original real-subject RED conserved
execution/preflight-result.json               the 13-stage production-seam journey
```

## 7. Known limitations, stated honestly

```text
1. NO JAVA TEST WAS EXECUTED ANYWHERE IN THIS QUALIFICATION.
   The corrected P1 predicate decides TEST-PHASE REACHABILITY IN THE DECLARED BUILD
   CONFIGURATION and emits `claimsActualJavaTestExecution: false`. Establishing
   that the surefire population actually ran would require executing the image
   build with dependency resolution and a Maven/JDK substrate; that is NOT claimed
   and was NOT attempted. R7 is established at the reachability level only.

2. THE SETTLEMENT READER IS A QUALIFICATION FIXTURE, NOT THE LIVE HOST STORE.
   It consumes only the emitted receipts and the authorized definition digests, so
   it is independent of the producer, but it is not the live obligation store. No
   live dogfood adoption was performed.

3. THE SETTLEMENT IS NOT AN INSTALLED-EXTENSION OBSERVATION.
   Evidence class: REAL_PRODUCTION_SEAM + REAL_EXTERNAL_ENGINEERING_SUBJECT, and
   explicitly NOT_LIVE_INSTALLED_EXTENSION. No VSIX was built, installed or launched.

4. THE EXTENSION TYPECHECK GATE FAILS ON A PRE-EXISTING, UNRELATED DEFECT.
   `sdk/packages/shared/src/runtime/prefix-forensics-analyzer.ts(43,8): error TS5097`
   reproduces at the accepted delivery 09d5150a with this ACT's changes removed and
   is outside this ACT's scope. It is reported as an inherited baseline failure, not
   as a regression of this delivery. No file outside
   `.factory/evidence/ACT-CLINEMM-VP-04-C1/` was modified by this ACT.

5. THE REPAIR IS A QUALIFICATION FIXTURE ON AN ISOLATED COPY.
   It demonstrates that the corrected authority admits a repaired subject without
   any change to the authorized oracle or verification policy. It does NOT deliver
   the Keycloak repair to the upstream repository and does NOT mutate the original
   checkout.
```

## 8. Operator-facing authorization file

`authorization-store.template.json` in this directory is the refreshed template: it
pins the corrected pack, both definition digests, both oracle digests, and a
verification-policy closure containing the ORACLE ALONE. Replace
`<ABSOLUTE_SUBJECT_ROOT>` with the absolute path of the workspace that will be
verified, and place the file outside every open workspace folder (the default host
location is `~/.cline/verification-packs/authorizations.json`).
