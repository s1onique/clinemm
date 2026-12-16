# ACT-CLINEMM-VP-04-C4 — Corrected Proposition Contract (Final Operator Preparation)

```text
EPIC=EPIC-CLINEMM-VERIFICATION-PACKS-01
ACT=ACT-CLINEMM-VP-04-C4
SUPERSEDES=ACT-CLINEMM-VP-04-C3 (pack v2.2.0)
ACCEPTED_SOURCE_ANCHOR=2b98413dad2a5b8e08005959529783596a7fd89b
PACK=keycloak-round-c.verification-pack.v2.3.json  (packVersion 2.3.0)
     sha256 e7c1c1ef15f2bd5078fd180977cdd120afe9f80914bd082f05ee072af19a5996
CONTRACT_STATUS=CORRECTED_AND_FROZEN
C1_CLOSURE=CONSERVED   C2_LIFECYCLE=CONSERVED   C3_DELIVERY=CONSERVED
```

C3 remains **conserved and unmodified**: no file under
`.factory/evidence/ACT-CLINEMM-VP-04-C3/` was rewritten by this pass, and its
production-lifecycle evidence is preserved. This ACT adds a successor pack and a
successor oracle; it does not rewrite its predecessors.

## Why this pass exists — three P2 non-vacuity defects in v2.2.0

C3's P2 oracle answered `SATISFIED` in three situations where the governed
administrator keys never reach the Keycloak process. Each is a *non-vacuity*
defect: the proposition was satisfied without establishing its own subject.

```text
CX-P2-5  WORKLOAD CORRELATION WAS CHART-WIDE
         C3: consumptions.some(r => r.secret && r.referenceName === secret.secretName)
             — ANY workload consuming the Secret satisfied the chain.
         C4: the INTENDED KEYCLOAK WORKLOAD/CONTAINER is discovered structurally and
             only ITS consumption establishes injection. No intended container ->
             REFUSED (the destination is not established).

CX-P2-6  envFrom.prefix WAS IGNORED
         C3: envFrom read as importsAllKeys: true, so a prefixed import was accepted.
         C4: `prefix` is read as the EnvFromSource field it is; Kubernetes prepends it
             to EVERY imported name, so a prefixed import never delivers the governed
             key and is classified `prefixed_import` (a defect).

CX-P2-7  EMPTY DECLARATIONS WERE EXCLUDED FROM THE DEFECT SET
         C3: entry.valueClass !== "secret_indirection" && entry.valueClass !== "empty"
             — an empty declaration with no injection anywhere was SATISFIED.
         C4: an empty declaration is `empty_without_injection` (a defect) unless the
             SAME governed key is established as injected into the intended container.
```

### Established structural facts (from the real rendered manifests)

```text
INTENDED KEYCLOAK CONTAINER   StatefulSet release-name-keycloakx / container keycloak
                              image quay.io/keycloak/keycloak:26.0.7
                              signal: image repository basename "keycloak"
                              (both .helm/do and .helm/roz)
INJECTION IMPORTS             envFrom.secretRef   release-name-secret   prefix ""
                              envFrom.configMapRef keycloakx-custom-cm   prefix ""
REAL SUBJECT                  the rendered ConfigMap carries the bootstrap administrator
                              credential as DATA -> NOT_SATISFIED
```

The structural identification is a data-shape rule (Keycloak server image
repository, or the conventional `keycloak` container name), never a match on a
provider or configuration string. A subject with neither signal is REFUSED rather
than guessed at.

## Evidence — three negative controls under real Bun and real Helm

`controls/reproduce-p2-nonvacuity.ts` → `execution/w5-p2-nonvacuity-controls.json`
(`stageFailures: 0`). Every control starts in a **genuinely fresh** `mkdtemp`
directory holding a disposable copy of the real external subject; the committed
C3 qualification artifacts are never read for writing and never overwritten.

| # | Control | v2.2.0 (C3) | v2.3.0 (C4) | Discriminator |
| --- | --- | --- | --- | --- |
| 00 | real subject | `NOT_SATISFIED` exit 1 | `NOT_SATISFIED` exit 1 | conserved RED |
| 01 | lawful repair | `SATISFIED` exit 0 | `SATISFIED` exit 0 | conserved GREEN |
| 02 | **NC-A** `envFrom.prefix: PRE_` | `SATISFIED` exit 0 — **FALSE ACCEPT** | `NOT_SATISFIED` exit 1 | `prefixed_import` |
| 03 | **NC-B** Secret consumed by a decoy (non-Keycloak) workload | `SATISFIED` exit 0 — **FALSE ACCEPT** | `NOT_SATISFIED` exit 1 | `unconsumed_secret` |
| 04 | **NC-C** governed keys declared EMPTY, injected nowhere | `SATISFIED` exit 0 — **VACUOUS ACCEPT** | `NOT_SATISFIED` exit 1 | `empty_without_injection` |

Each control changes exactly ONE condition and holds the others fixed, so the
independent influence of each corrected condition is established rather than
inferred from aggregate coverage.

A fidelity defect in the first NC-A attempt is worth recording honestly: `prefix`
was initially emitted *inside* `secretRef`, which is not the Kubernetes field at
all, and the control correctly failed to discriminate (`stageFailures: 1`).
Emitting `prefix` at the `EnvFromSource` item level — the real field — made NC-A
discriminate. The control was not weakened to make it pass.

## Refreshed digests

```text
ORACLE P1  java-test-population.oracle.ts            a99b414de18369c1417b9eec77ec8a23aa007bf6a0d7b6ee1a99516d52cb3712
ORACLE P2  bootstrap-admin-credential.oracle.ts      05ecb941ddf51481ff0e0f4871f8395c7f85232013ee52779164c83ef6b1ffbc
DEFINITION P1 (predicateDefinitionDigest)            7ef6551add7e94f68d104c3b4867ef46171d78c47695d9fcd659aa6c8384edc4
DEFINITION P2 (predicateDefinitionDigest)            3c2ab1f5460d0db02fd9a68a09d867e78a608e4f22520a4aeeafce929855aca0
PACK      keycloak-round-c.verification-pack.v2.3.json  e7c1c1ef15f2bd5078fd180977cdd120afe9f80914bd082f05ee072af19a5996
TEMPLATE  authorization-store.template.json            320e17f5155f1b08a689a22b819da18bac564ea0f5ca18c117f7487de31b3085
```

P1's oracle bytes and definition digest are **unchanged** from C3: this pass
corrects P2 only.

## Template qualification through the production resolver

`handoff/prepare-operator-authorization.ts` →
`execution/w4-operator-authorization-template.json`:

```text
composeTrustedVerificationCatalog            composed (strict production schema)
predicateDefinitionDigest                    recomputed from the production pin function
resolveOperatorAuthorizedVerificationPack    verdict authorized, 2 predicates
boundary control (store INSIDE workspace)    refused  store_inside_workspace
authority granted by this pass               NO
operator $HOME touched                       NO
```

The template's `workspaceScope` is the **only** free value and it is the
operator-selected disposable workspace:

```text
VP04C4_OPERATOR_WORKSPACE=<path>  ->  bound template
(absent)                          ->  explicit token
                                      __OPERATOR_SELECTED_DISPOSABLE_WORKSPACE__
```

C3 pinned a dead scratch path in this field; that is the defect this pass
corrects, and it is why the template is now parameterized instead of hard-coded.

## Production lifecycle — the incumbent chain, executed once

`lifecycle/production-lifecycle-journey.ts` (the incumbent VP-03 composition,
conserved; no new receipt type, no new settlement reader, no new harness) →
`execution/production-lifecycle-journey.json`:

```text
stageFailures = 0                      pack sha256 = e7c1c1ef15f2bd50…
obligations admitted = 2 (executable)  legitimate non-satisfaction first
oracle bytes changed by repair = 0      authorization conserved after repair = YES
items verified = 2                      receipts per item = 2   distinct receipt ids = 2
durable settlement: verifiedCount 2, mandatoryOutstanding ["root"]
```

The `root` semantic obligation stays outstanding inside that journey, so no
task-level completion authority is claimed from the journey itself.

## Honest class distinction

```text
CX-P2-5/6/7 NEGATIVE CONTROLS                   ESTABLISHED (real Bun 1.3.14, real helm 3.20.2)
LAWFUL REPAIR ACCEPTED BY BOTH ORACLE VERSIONS   ESTABLISHED
TEMPLATE QUALIFICATION                           ESTABLISHED (real production resolver)
PRODUCTION LIFECYCLE                             ESTABLISHED (real production seam, isolated subject)
COMPOSE LANE                                     NOT_EXECUTED_BY_DESIGN (amendment; audit evidence only)
ACTUAL JAVA TESTS RAN                            NOT CLAIMED AND NOT ATTEMPTED
KEYCLOAK PRODUCTION                              NOT MUTATED (isolated copies only)
LIVE INSTALLED EXTENSION                         NOT OBSERVED (no VSIX built or installed)
OPERATOR AUTHORIZATION                           NOT GRANTED, NOT REQUESTED (operator-only)
KERNEL / PRODUCTION SOURCE                       NOT MODIFIED BY THIS ACT
```

