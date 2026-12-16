# ACT-CLINEMM-VP-04-C3 — Corrected Proposition Contract (Operator Readiness)

```text
EPIC=EPIC-CLINEMM-VERIFICATION-PACKS-01
ACT=ACT-CLINEMM-VP-04-C3
SUPERSEDES=ACT-CLINEMM-VP-04-C2 (pack v2.0.0)
ACCEPTED_ANCHOR=23672886d40c752f00f216102849edcebede2307
PACK=keycloak-round-c.verification-pack.v2.2.json (packVersion 2.2.0, sha256 0b589f3c62e48ebe…)
CONTRACT_STATUS=CORRECTED_AND_FROZEN
VP03=CONSERVED  C2_PRODUCTION_LIFECYCLE=CONSERVED  C1_CLOSURE=CONSERVED
```

C1 and C2 remain **conserved and unmodified**. This ACT corrects two concrete
oracle defects in a successor pack; it does not rewrite them.

## Operator amendment — production deployment lanes only

CI/CD inspection of the real subject: `grep -n compose .gitlab-ci.yml` is **empty**;
the only repository references to `docker-compose.local.yml` /
`docker-compose.do.local.yml` are `README.md` and two `.gitignore` entries. They are
**local-development artifacts**, so the amendment applies:

```text
COMPOSE DISCOVERY + INTERPOLATION CLASSIFICATION  REMOVED from the oracle
COMPOSE PATHS IN relevantPaths                    REMOVED from the pack
PREDICATE SCOPE                                   KUBERNETES_HELM_DEPLOYMENT_LANES
DOCKER / COMPOSE IN OPERATOR PREREQUISITES        REMOVED
COMPOSE FILES ON DISK                             UNTOUCHED (not modified, not deleted)
HISTORICAL COMPOSE FINDINGS                       AUDIT EVIDENCE ONLY (C2 pack + this ACT)
```

## PREDICATE 1 — `keycloak-java-test-population-executed` (oracle v2.1.0)

```text
PREDICATE_SCOPE                   = TEST_PHASE_REACHABLE_IN_EFFECTIVE_MAVEN_CONFIGURATION
CLAIMS_ACTUAL_JAVA_TEST_EXECUTION = false
MECHANISM                         = mvn -o -B help:effective-pom + xmllint --xpath (COUNT-BASED)
ORACLE_SHA256                     = a99b414de18369c1417b9eec77ec8a23aa007bf6a0d7b6ee1a99516d52cb3712
DEFINITION_DIGEST                 = 7ef6551add7e94f68d104c3b4867ef46171d78c47695d9fcd659aa6c8384edc4
```

### W1 defect (reproduced, then corrected)

C2 flattened **every** failed `xmllint` invocation into `""`, and `""` means "this
skip switch is not configured". Both fault controls therefore produced **false
satisfaction** of a defect that was really present.

| Control | C2 (before) | C3 (after) |
| --- | --- | --- |
| reader **absent** (`VP04C3_XMLLINT=/nonexistent/xmllint`) | `SATISFIED` exit 0 — FALSE | `REFUSED` exit 2 |
| reader **present, every invocation fails** | `SATISFIED` exit 0 — FALSE | `REFUSED` exit 2 |

Both controls run on a subject where the defect **is** present
(`phone-providers/keycloak-event-listener-kafka/pom.xml` child surefire
`<skipTests>true</skipTests>`), so `SATISFIED` is unambiguously wrong.

The correction is twofold: **availability is established before any observation**
(`xmllint --version`, `mvn -v`), and **every observation is count-based**
(`concat(count(<path>), ':', string(<path>))`), so libxml2 can no longer exit
non-zero for an empty node set; any remaining non-zero exit is a real invocation
failure and is REFUSED.

### Bounded Maven invocation and profile configuration

| Shape | Result |
| --- | --- |
| `RUN [--mount=…] … && cd /app/<module> && mvn …` (plain `-D` properties) | IN SHAPE |
| `-Pprod` / `--activate-profiles` (PROFILE CONFIGURATION) | `REFUSED` — the query resolves the DEFAULT profile set |
| `-pl` / `--projects` / `-f` / `--file` / `-rf` (module selection) | `REFUSED` |
| `WORKDIR` other than `/app`, `./mvnw`, shell expansion in the tail | `REFUSED` |

No general Dockerfile interpreter is implemented: anything the bounded reader
cannot account for is refused rather than guessed. Evidence:
`execution/w1-reader-fault-controls.json` (`stageFailures: 0`, six controls).
## PREDICATE 2 — `keycloak-bootstrap-admin-credential-absent` (oracle v2.2.0)

```text
PREDICATE_SCOPE   = KUBERNETES_HELM_DEPLOYMENT_LANES
ORACLE_SHA256     = 8fb6994f662df7e11102f749a2adb6bb283370b1cde864502573724095950287
DEFINITION_DIGEST = dbd1b375dc0820f674e410556e295148a34d5332eac0ebf65ac361cdb6ec1bbc
```

### W2 defect (reproduced, then corrected)

C2 called a rendered `ExternalSecret` governed key `secret_indirection`
**unconditionally**, and called **any** container `valueFrom` — including
`configMapKeyRef` — `secret_indirection`. Neither claim is supported by the
manifests. C3 establishes the chain explicitly:

```text
ExternalSecret spec.target.name  ->  GENERATED SECRET IDENTITY
  ->  the workload's ACTUAL Secret reference consuming the key
      (envFrom.secretRef naming that identity, or env.secretKeyRef naming it AND the key)
```

| Observation (real rendered manifests) | Result |
| --- | --- |
| real subject | `NOT_SATISFIED` — the rendered ConfigMap carries the credential as DATA |
| lawful repair (credential leaves DATA position; the consumed ExternalSecret supplies it) | `SATISFIED`, chain ESTABLISHED |
| **negative control A** — ExternalSecret preserved, workload `secretRef` **removed** | `NOT_SATISFIED` (`unconsumed_secret`) |
| **negative control B** — ExternalSecret preserved, `secretRef` **redirected** to a decoy | `NOT_SATISFIED` (`unconsumed_secret`) |
| ConfigMap reference | recorded `secret=false` — never accepted as secret injection |

Evidence: `execution/w2-injection-chain.json` (`stageFailures: 0`, six observations).

## W3 — production lifecycle, driven once with the refreshed pack

`lifecycle/production-lifecycle-journey.ts` composes the **real** VP-03 modules; **no
new receipt type, no new settlement reader, no new harness**.

```text
stageFailures = 0        pack sha256 = 0b589f3c62e4…
oracle bytes changed by repair = NO        authorization conserved after repair = YES
items verified = 2 (executable)           receipts per item = 2        distinct receipt ids = 2
```

Observed (`execution/production-lifecycle-journey.json`): both mandatory external
executable obligations admitted, **legitimate non-satisfaction** first, repair of the
isolated subject only (`oraclesConserved: true`), the same authorization still
admitted the repaired subject, two genuine host-issued receipts (`executed_check`,
distinct ids), and durable settlement with both items `verified`.

`authorization-store.template.json` was **generated from the refreshed pack and the
real subject** and handed to `resolveOperatorAuthorizedVerificationPack`:
`verdict TEMPLATE_VALIDATED`, `kind authorized`, in a fresh temporary destination
(`execution/w3-authorization-template.json`, template sha256 `5fe869b4d145de3e…`).
The template is **never** regenerated for arbitrary modified oracle bytes: its digests
are those of the real bytes above.

## Honest class distinction

```text
CX_P1-3 CHILD REACTOR + READER FAULT CONTROLS   ESTABLISHED (real Maven, real xmllint)
W2 INJECTION CHAIN + NEGATIVE CONTROLS          ESTABLISHED (real helm template)
COMPOSE LANE                                    NOT_EXECUTED_BY_DESIGN (amendment; audit evidence only)
DOCKER AVAILABLE                                NO (and no longer required by this contract)
ACTUAL JAVA TESTS RAN                           NOT CLAIMED AND NOT ATTEMPTED
KEYCLOAK PRODUCTION                             NOT MUTATED (isolated copies only)
KERNEL / PRODUCTION SOURCE                      NOT MODIFIED BY THIS ACT
LIVE INSTALLED EXTENSION                        NOT OBSERVED (no VSIX built or installed)
```

