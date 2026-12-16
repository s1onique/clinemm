# ACT-CLINEMM-VP-04-C1 — Corrected Proposition Contract (W2)

```text
EPIC=EPIC-CLINEMM-VERIFICATION-PACKS-01
ACT=ACT-CLINEMM-VP-04-C1
SUPERSEDES=ACT-CLINEMM-VP-04 (pack v1.0.0, oracle bytes 140b7c46… / 811e4ddb…)
ACCEPTED_DELIVERY_CONSERVED=09d5150aef39e6d106a15401a14c221c13091bea
EXTERNAL_SUBJECT=KEYCLOAK_ROUND_C @ 42de653b59708e712d694aeb9732f822b7f8fe5b
CONTRACT_STATUS=CORRECTED_AND_FROZEN
```

The accepted VP-04 pack remains intact and unmodified in
`.factory/evidence/ACT-CLINEMM-VP-04/`. This contract corrects it; it does not
rewrite it. Every accepted artifact, the original Keycloak checkout and the
protected ClineMM stash (`stash@{0}` `SEP01-baseline-vscode`) are conserved.

## Why a correction is required — four reproduced counterexamples

The accepted oracles were reproduced against disposable copies of the real
subject under the real supported Bun runtime. Each counterexample VIOLATES the
proposition while the accepted oracle reported SATISFIED:

| Case | Mutation of the real subject | Accepted oracle | Corrected oracle |
| --- | --- | --- | --- |
| CX-P1-1 | both image-build invocations changed to `mvn compile` (no skip switch, phase precedes `test`) | `SATISFIED` (exit 0) — UNSOUND | `NOT_SATISFIED` (exit 1) |
| CX-P1-2 | the skipped `mvn package -DskipTests` invocations kept, plus a separate switch-free `mvn compile` per module | `SATISFIED` (exit 0) — UNSOUND | `NOT_SATISFIED` (exit 1) |
| CX-P2-1 | every administrator scalar rewritten to `${VAR:-<literal>}` | `SATISFIED` (exit 0) — UNSOUND | `NOT_SATISFIED` (exit 1) |
| CX-P2-2 | the literal credentials expressed through Compose LIST syntax, helm scalars set to `${VAR}` | `SATISFIED` (exit 0) — UNSOUND | `NOT_SATISFIED` (exit 1) |

Evidence: `execution/w1-w2-counterexample-matrix.json` (verdict `PASS`,
`failures: 0`) and `execution/w1-red-CX-*.json`.

The original real-subject RED is **conserved and re-measured**: the accepted
oracles still report `NOT_SATISFIED` / exit 1 on the unmodified subject
(`execution/w1-real-subject-preserved.json`, `realSubjectRedPreserved: true`).

## PREDICATE 1 — `keycloak-java-test-population-executed` (finding R7)

```text
PREDICATE_SCOPE                   = TEST_PHASE_REACHABILITY_IN_DECLARED_BUILD_CONFIGURATION
CLAIMS_ACTUAL_JAVA_TEST_EXECUTION = false
ENGINEERING_PROPOSITION = The test phase of the effective production image build is
                          REACHABLE for every compiled module that commits a Java test
                          population, in the declared build configuration.
DEFINITION_DIGEST       = 07b01fb63712f0b5f8fe7b74efe66c10586e38b4df27fa4d53064a01070b619b
ORACLE                  = verification/java-test-population.oracle.ts
ORACLE_SHA256           = 895f700b131bd0a0fe0c6ec78daef784d754e839595bb5c22ab4a2d9e565d27d
```

The accepted proposition said the build *executes* the population. No receipt
here may claim observed Java test execution, because no Java test was executed:
the oracle decides the declared build configuration. The proposition is therefore
**explicitly narrowed**, and the narrowing is emitted in every report.

An invocation satisfies the predicate only when (a) its goal vector selects a
lifecycle phase at or after `test` — or surefire's own `test` goal — (b) it
carries no *effective* skip switch (`-DskipTests`, `-Dmaven.test.skip`,
`-Dmaven.test.skip.exec`; `-DskipITs` is integration-test-scoped and is
deliberately not treated as removal), and (c) the module's own pom does not
declare the test phase skipped. `mvn compile` and `mvn test-compile` cannot
satisfy it, and a switch-free invocation of the *wrong phase* cannot rescue a
skipped packaging invocation.

## PREDICATE 2 — `keycloak-bootstrap-admin-credential-absent` (finding R8)

```text
ENGINEERING_PROPOSITION = No effective deployment input carries a LITERAL bootstrap
                          administrator credential or a COMMITTED FALLBACK for one; the
                          secret is supplied as a genuine external reference.
DEFINITION_DIGEST       = cd17e01fb9e431e4d59b98b9facbb3b9586b9582634de7a3f92d18c8e6b940ae
ORACLE                  = verification/bootstrap-admin-credential.oracle.ts
ORACLE_SHA256           = efe8768018643f867b029e4fc7296d9e3a419ca16cdcf7ee03f5b5d2fcb5a3c6
```

The oracle reads the **structured deployment configuration seam**: a declaration
in YAML mapping position and in Compose sequence position is the same declaration
(`KEY: value` and `- KEY=value`), with indentation, quoting, comments and block
scalars handled. A value is lawful only when its interpolation semantics really
defer to an external source:

```text
${VAR}  $VAR  ${VAR:?message}  {{ .Values.x }}        -> external_reference (lawful)
valueFrom / secretKeyRef / existingSecret, KEY_FILE   -> secret_indirection (lawful)
${VAR:-literal} ${VAR-literal} ${VAR:+literal}        -> literal_fallback   (DEFECT)
a block scalar (| / >) under the key                  -> literal            (DEFECT)
any other non-empty scalar                            -> literal            (DEFECT)
```

Arbitrary interpolation-looking text is **not** accepted as secret indirection.
Credential protection is structural: only file, line, key, form and
classification ever leave the oracle.

## Authority correction (W3) — immutable inputs separated from the mutable subject

```text
ACCEPTED_PACK  verificationPolicyFiles = [oracle, Dockerfile.do, .helm/…/values.yaml, docker-compose*.yml]
CORRECTED_PACK verificationPolicyFiles = [oracle]
               mutable subject inputs  = applicableArtifacts / relevantPaths (NOT digest-pinned)
```

The accepted closure pinned the engineering subject's own bytes, so any
legitimate repair changed a pinned digest: the authority had to be rewritten in
order to repair, which is not repair-compatible authority. The corrected pack
pins ONLY the immutable verification policy input, so authorization and digest
enforcement are **not weakened** — the oracle is still pinned by path and by
digest, a substituted definition is still refused, and a store inside any
workspace is still refused — while the subject stays a subject.

Witnessed in `execution/preflight-result.json`: stage `09` shows the corrected
pack still `authorized` after the repair with identical oracle digests, and stage
`10` shows the ACCEPTED pack refused on the same repair as
`policy_digest_mismatch`. Stage `12` shows the definition and oracle digests are
identical before and after, so the failure-to-success transition is attributable
to the repaired subject bytes alone.

## Recorded artifact digests (observed)

```text
CORRECTED_PACK_SHA256 (keycloak-round-c.verification-pack.v1_1.json, packVersion 1.1.0)
    sha256 74c5ed18fdd7d17cd344fcd6265d5ec761b01f0e54e9f90e1f85b8f0968c3359
PREFLIGHT_SHA256 (preflight/production-preflight.ts)
    sha256 3bf9256a1807bb7a74b00be36dce006130f9669171b7aa571394e2af6f245ecc
COUNTEREXAMPLE_HARNESS_SHA256 (counterexamples/reproduce-counterexamples.ts)
    sha256 0c2c2e6cc53c608cdbe5ef1f0df6ba58ffd6e607ce2a64b3ea13b30818bb098b
```

## Honest class distinction

```text
VERIFICATION_THAT_A_FINDING_IS_ESTABLISHED  = ESTABLISHED (R7 narrowed, R8 structured)
VERIFICATION_THAT_ACTUAL_JAVA_TESTS_RAN     = NOT CLAIMED AND NOT ATTEMPTED
VERIFICATION_THAT_THE_SUBJECT_WAS_REPAIRED  = ESTABLISHED ON AN ISOLATED COPY ONLY
LIVE_INSTALLED_EXTENSION_BEHAVIOUR          = NOT OBSERVED (no VSIX built or installed)
KEYCLOAK_PRODUCTION                         = NOT MUTATED
KERNEL / DEV-02 CORE PRODUCTION SOURCE      = NOT MODIFIED BY THIS ACT
```
