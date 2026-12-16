# ACT-CLINEMM-VP-04-C2 — Corrected Proposition Contract (Real Oracle Convergence)

```text
EPIC=EPIC-CLINEMM-VERIFICATION-PACKS-01
ACT=ACT-CLINEMM-VP-04-C2
SUPERSEDES=ACT-CLINEMM-VP-04-C1 (pack v1.1.0, oracle bytes 895f700b… / efe87680…)
ACCEPTED_DELIVERY_CONSERVED=1e1b6eb299fcd3a08ece714b57ea0cd368d55229
C1_AUTHORIZATION_CONSERVATION=ACCEPTED (immutable oracle closure only; subject inputs unpinned)
CONTRACT_STATUS=CORRECTED_AND_FROZEN
```

C1 and the accepted VP-04 pack are **conserved and unmodified**. This contract
corrects C1; it does not rewrite it. The original Keycloak checkout
(`/tmp/vp04/keycloak-subject`, `dfc38ea`) and the protected stash are untouched.

## Why a further correction is required — C1's hand-written readers

C1 replaced the accepted oracles' shape-matching with a **hand-written reader**.
Reproduced under the real runtime on disposable copies of the real subject, that
reader has holes, each leaving a literal credential or a dead test population
**invisible**:

| Case | Mutation of the real subject | C1 | C2 |
| --- | --- | --- | --- |
| CX-P1-3 | a **child reactor** pom sets surefire `<skipTests>true</skipTests>`; the aggregator declares nothing | `SATISFIED` exit 0 — UNSOUND | `NOT_SATISFIED` exit 1 |
| CX-P2-3 | `"KC_BOOTSTRAP_ADMIN_PASSWORD": <placeholder>` (a **quoted key**) | `SATISFIED` exit 0 — UNSOUND | `NOT_SATISFIED` exit 1 |
| CX-P2-4 | the credential expressed in a YAML **flow mapping** | `SATISFIED` exit 0 — UNSOUND | `NOT_SATISFIED` exit 1 |

Evidence: `execution/w1-p2-counterexamples.json` (`stageFailures: 0`).
Every synthetic control uses the placeholder `vp04c2-synthetic-placeholder`;
**no discovered credential value is ever emitted**.

## PREDICATE 1 — `keycloak-java-test-population-executed`

```text
PREDICATE_SCOPE                   = TEST_PHASE_REACHABLE_IN_EFFECTIVE_MAVEN_CONFIGURATION
CLAIMS_ACTUAL_JAVA_TEST_EXECUTION = false
MECHANISM                         = mvn -o -B help:effective-pom + xmllint --xpath
ORACLE                            = verification/java-test-population.oracle.ts
```

C2 does **not** parse Maven POM inheritance itself (a new Maven parser is
forbidden, and would be a surrogate). It asks **Maven** for the effective
configuration per module and reads Maven's own answer. The committed test
population is attributed to the **nearest enclosing** Maven module, so a reactor
child owns its tests instead of hiding behind its aggregator — which is exactly
CX-P1-3. `mvn`/`xmllint` unavailable, or an effective POM that cannot be
produced, is a **REFUSAL**, never "no skip".

## PREDICATE 2 — `keycloak-bootstrap-admin-credential-absent`

```text
ORACLE = verification/bootstrap-admin-credential.oracle.ts
READER = Bun.YAML.parse (existing runtime structured parser)
```

The evaluation path is **established per mechanism, never assumed**:

```text
Compose  ${VAR} $VAR ${VAR:?msg}           -> external_reference (Compose interpolates)
         ${VAR:-lit} ${VAR-lit} ${VAR:+lit}-> literal_fallback   (DEFECT)
         any other scalar                  -> literal            (DEFECT)

Helm     ${VAR} in values is DATA. `helm template` renders it VERBATIM into the
         ConfigMap, so it reaches the workload AS THE PASSWORD -> literal (DEFECT).
         C1 called that external_reference; that is the defect C2 removes.
         secretKeyRef / existingSecret / ExternalSecret-backed secretRef
                                           -> secret_indirection (lawful)
```

The Helm question is therefore answered from the **rendered manifests**, and the
Compose question from Compose's own interpolation semantics over a structured
parse. No Helm interpolation is implemented or assumed here.

## W2 — the production journey actually passed

`lifecycle/production-lifecycle-journey.ts` composes the **real** VP-03 modules
(composer → operator resolver → activation → attach → tool `request_verification`
→ `CommandJobManager` → coordinator settlement). **No new receipt type, no new
settlement reader, no new generic harness.**

```text
declarative external pack -> composeTrustedVerificationCatalog      REAL
  -> resolveOperatorAuthorizedVerificationPack                      REAL
    -> resolveProductExecutableObligationsActivation                REAL
      -> attachTaskWorkLedgerForStartedSession                      REAL
        -> request_verification -> CommandJobManager (real subprocess)
          -> host-issued receipts -> coordinator durable settlement REAL
```

Observed (`execution/production-lifecycle-journey.json`, `stageFailures: 0`,
all eight stages `ok`):

| Step | Observation |
| --- | --- |
| 1–2 | both mandatory external executable obligations admitted |
| 3 | **legitimate non-satisfaction**: both `unverified`, cause `fail` |
| 4 | repair of the **isolated** subject only; `oraclesConserved: true` |
| 5–6 | both re-verified, cause `executed_check`, two **distinct** receipts |
| 7 | the same authorization still admitted the repaired subject |
| 8 | durable settlement: both items `verified`, 2 receipts each |

The repair moved the R7 skip switches out of the build and each literal
administrator credential out of DATA position into the chart's own secret
mechanism, so credential injection is preserved rather than merely deleted.

**Honest limitation:** at step 8 the completion outcome is `not_persisted` and
`qualificationAuthority` is `unsatisfied`, because the `root` semantic-attestation
obligation is outstanding by design. W2 requires the two **executable**
obligations to settle durably, which they did; no task-level completion authority
is claimed from this journey.

## W3 — the operator template is validated by the production resolver

`authorization-store.template.json` is generated from the real pack and the real
subject and then **handed to `resolveOperatorAuthorizedVerificationPack`**:
`verdict TEMPLATE_VALIDATED`, `kind authorized`, in a **fresh** evidence
destination (`/tmp/vp04c2w3`); previous evidence untouched
(`previousEvidenceTouched: false`). One authorization per workspace scope — the
resolver correctly refused an earlier two-entry variant as
`ambiguous_workspace_scope`, and that refusal is reported rather than hidden.

## Honest class distinction

```text
CX_P1-3 / CX_P2-3 / CX_P2-4 ESTABLISHED        = YES (real Maven, real Helm render)
ACTUAL_JAVA_TESTS_RAN                          = NOT CLAIMED AND NOT ATTEMPTED
COMPOSE_INTERPOLATION_EXECUTED                 = NO (docker absent; documented semantics only)
HELM_EVALUATION_PATH                           = ESTABLISHED BY REAL `helm template`
AUTHORIZED_ORACLE_BYTES_CHANGED_BY_REPAIR      = NO (digests identical before/after)
KEYCLOAK_PRODUCTION                            = NOT MUTATED (isolated copies only)
KERNEL / PRODUCTION SOURCE                     = NOT MODIFIED BY THIS ACT
LIVE_INSTALLED_EXTENSION                       = NOT OBSERVED (no VSIX built or installed)
```
