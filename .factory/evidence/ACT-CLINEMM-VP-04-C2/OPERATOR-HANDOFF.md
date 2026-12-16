# ACT-CLINEMM-VP-04-C2 — Operator Handoff

```text
PACK        keycloak-round-c.verification-pack.v2.json   (packVersion 2.0.0)
ORACLES     oracles/java-test-population.oracle.ts
            oracles/bootstrap-admin-credential.oracle.ts
TEMPLATE    authorization-store.template.json
CONTRACT    PROPOSITION-CONTRACT.md
EVIDENCE    execution/*.json
```

## What the operator must do

1. **Review the pack and the oracles.** The authorized closure of each predicate
   is its ORACLE ALONE. The subject inputs (`Dockerfile.do`, the Helm values, the
   Compose files) are `relevantPaths`/`applicability` inputs and are deliberately
   NOT digest-pinned, so a legitimate subject repair cannot invalidate the
   authorization.
2. **Place the two oracle files** in the subject at
   `verification/java-test-population.oracle.ts` and
   `verification/bootstrap-admin-credential.oracle.ts`.
3. **Write the operator authorization store OUTSIDE every workspace root**,
   modelled on `authorization-store.template.json`. The template is validated
   against the production resolver; regenerate its digests against your own
   subject with `handoff/validate-authorization-template.ts`.
4. **Point the extension at it** through the operator store environment variable
   (never a workspace-relative path — a store inside any workspace is refused as
   `store_inside_workspace`).
5. **Keep the domain toolchain present**: `mvn` (offline-resolvable repository),
   `xmllint` (libxml2) and `helm`. Missing tools produce a REFUSAL, never a
   silent pass.

## Required domain toolchain (exact)

| Predicate | Requires | Used for |
| --- | --- | --- |
| P1 | `mvn` + `xmllint` | `help:effective-pom` per test-owning module; Maven's own inheritance, not ours |
| P2 (Helm) | `helm` + vendored chart dependencies | `helm template` render — the evaluation path of `${VAR}` in values |
| P2 (Compose) | structured YAML parse only | Compose interpolation semantics |

`docker compose config` is **not** used: Docker is absent in this environment, so
Compose interpolation is classified from its documented semantics rather than
executed. If you require executed Compose interpolation, provide Docker and this
limitation disappears.

## Regenerating evidence

```bash
bun .factory/evidence/ACT-CLINEMM-VP-04-C2/counterexamples/reproduce-p2-counterexamples.ts
bun .factory/evidence/ACT-CLINEMM-VP-04-C2/lifecycle/production-lifecycle-journey.ts
bun .factory/evidence/ACT-CLINEMM-VP-04-C2/handoff/validate-authorization-template.ts
bun run verify:repository-hygiene
```

Each writes into `execution/` and never mutates the subject checkout: the journeys
run on disposable `rsync` copies under `/tmp`.

## Boundaries observed by this ACT

```text
KEYCLOAK_PRODUCTION       NOT MUTATED — only isolated copies
VSIX                      NOT BUILT OR INSTALLED (operator-only)
PUSH                      NOT PERFORMED
KERNEL / PRODUCTION SRC   NOT MODIFIED
NEW MAVEN/YAML PARSER     NOT ADDED
NEW RECEIPT/SETTLEMENT    NOT ADDED
```

## Known limitation to carry forward

The W2 journey settles the two **executable** obligations durably
(`verifiedCount: 2`, two distinct host-issued receipts). The `root`
semantic-attestation obligation remains outstanding, so task-level completion
authority is intentionally **not** claimed from that journey.
