# ACT-CLINEMM-VP-04-C3 — Operator Handoff

```text
PACK        keycloak-round-c.verification-pack.v2.2.json   (packVersion 2.2.0)
ORACLES     oracles/java-test-population.oracle.ts           sha256 a99b414de18369c1…
            oracles/bootstrap-admin-credential.oracle.ts     sha256 8fb6994f662df7e1…
TEMPLATE    authorization-store.template.json                 sha256 5fe869b4d145de3e…
CONTRACT    PROPOSITION-CONTRACT.md
EVIDENCE    execution/w1-reader-fault-controls.json
            execution/w2-injection-chain.json
            execution/w3-authorization-template.json
            execution/production-lifecycle-journey.json
```

## Governed scope

```text
KUBERNETES HELM DEPLOYMENT LANES      IN SCOPE (.helm/do, .helm/roz)
COMPOSE                               AUDIT EVIDENCE ONLY — outside the mandatory contract
```

The Compose files are **not** modified or deleted; they are simply no longer part of
the mandatory proposition, because the production deployment never uses them
(`grep -n compose .gitlab-ci.yml` is empty).

## What the operator must do

1. **Review the pack and the oracles.** The authorized closure of each predicate is
   its ORACLE ALONE. The subject inputs (`Dockerfile.do`, the Helm values/templates)
   are `relevantPaths`/`applicability` inputs, deliberately NOT digest-pinned, so a
   legitimate subject repair cannot invalidate the authorization.
2. **Place the two oracle files** in the subject at
   `verification/java-test-population.oracle.ts` and
   `verification/bootstrap-admin-credential.oracle.ts`.
3. **Write the authorization store OUTSIDE every workspace root**, modelled on
   `authorization-store.template.json`. A store inside any workspace is refused as
   `store_inside_workspace`.
4. **Point the extension at it**:

```bash
export CLINEMM_TWL_PACK_AUTHORIZATION_FILE="$HOME/.cline/verification-packs/authorizations.json"
```

5. **Keep the domain toolchain present** (see below). A missing tool produces a
   REFUSAL, never a silent pass.

## Exact activation command

```bash
# 1. unused-check the pack schema and the oracle digests
bun .factory/evidence/ACT-CLINEMM-VP-04-C3/handoff/validate-authorization-template.ts

# 2. install the authorized oracles into the subject
cp .factory/evidence/ACT-CLINEMM-VP-04-C3/oracles/java-test-population.oracle.ts \
   <subject>/verification/java-test-population.oracle.ts
cp .factory/evidence/ACT-CLINEMM-VP-04-C3/oracles/bootstrap-admin-credential.oracle.ts \
   <subject>/verification/bootstrap-admin-credential.oracle.ts

# 3. authorize the subject (store OUTSIDE every workspace root)
export CLINEMM_TWL_PACK_AUTHORIZATION_FILE="$HOME/.cline/verification-packs/authorizations.json"

# 4. run the predicates exactly as the pack declares them
cd <subject>
bun run verification/java-test-population.oracle.ts
bun run verification/bootstrap-admin-credential.oracle.ts
```

Exit codes are the contract: `0` SATISFIED, `1` NOT_SATISFIED (a real defect),
`2` REFUSED (the proposition could not be established — never read this as satisfied).

## Required domain toolchain (exact)

| Predicate | Requires | Used for |
| --- | --- | --- |
| P1 | `mvn` (offline-resolvable repository) + `xmllint` (libxml2) | `help:effective-pom` per test-owning module, read with a COUNT-BASED XPath query |
| P2 | `helm` + vendored chart dependencies | `helm template` render — the evaluation path of `${VAR}` in values |

`docker` and `docker compose` are **NOT** required: the Compose lane is audit
evidence outside the mandatory contract.

## Controlled execution environment

```text
runtime            bun (pack declares `runtime: bun`, argv `run verification/<oracle>.ts`)
working directory  the subject root (the predicate reads the repository it runs in)
network            NOT required: P1 runs Maven offline (-o); P2 renders locally
scratch            fresh vp04c3-* directories beneath the platform temp root only
deletion           GUARDED: only vp04c3-* dirs directly under the temp root are removed
credentials        never emitted; only file, locator, key and classification leave an oracle
```

## Regenerating evidence

```bash
bun .factory/evidence/ACT-CLINEMM-VP-04-C3/controls/reproduce-w1-reader-faults.ts
bun .factory/evidence/ACT-CLINEMM-VP-04-C3/controls/reproduce-w2-injection-chain.ts
bun .factory/evidence/ACT-CLINEMM-VP-04-C3/handoff/validate-authorization-template.ts
bun .factory/evidence/ACT-CLINEMM-VP-04-C3/lifecycle/production-lifecycle-journey.ts
```

Each writes into `execution/` and never mutates the subject checkout: the journeys run
on disposable `rsync` copies under the platform temp root.

## Boundaries observed by this ACT

```text
KEYCLOAK_PRODUCTION       NOT MUTATED — isolated copies only
COMPOSE FILES             NOT MODIFIED, NOT DELETED (audit evidence only)
VSIX                      NOT BUILT OR INSTALLED (operator-only)
LIVE AUTHORIZATION        NOT GRANTED, NOT REQUESTED (operator-only)
PUSH                      NOT PERFORMED
KERNEL / PRODUCTION SRC   NOT MODIFIED
NEW PARSER / FRAMEWORK    NOT ADDED
NEW RECEIPT / SETTLEMENT  NOT ADDED
```

## Known limitation to carry forward

The W2 journey settles the two **executable** obligations durably
(`verifiedCount: 2`, two distinct host-issued receipts, two receipts each). The
`root` semantic-attestation obligation is settled separately by the ACT's own
attestation; no task-level completion authority is claimed from the journey itself.
