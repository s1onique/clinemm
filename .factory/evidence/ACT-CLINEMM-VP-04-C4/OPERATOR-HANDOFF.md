# ACT-CLINEMM-VP-04-C4 — Operator Handoff (Final Operator Preparation)

```text
PACK        keycloak-round-c.verification-pack.v2.3.json   (packVersion 2.3.0)
            sha256 e7c1c1ef15f2bd5078fd180977cdd120afe9f80914bd082f05ee072af19a5996
ORACLES     oracles/java-test-population.oracle.ts          sha256 a99b414de18369c1…
            oracles/bootstrap-admin-credential.oracle.ts    sha256 05ecb941ddf51481…
DEFINITIONS keycloak-java-test-population-executed          7ef6551add7e94f6…
            keycloak-bootstrap-admin-credential-absent      3c2ab1f5460d0db0…
TEMPLATE    authorization-store.template.json               sha256 320e17f5155f1b08…
CONTRACT    PROPOSITION-CONTRACT.md
EVIDENCE    execution/w5-p2-nonvacuity-controls.json        (stageFailures 0)
            execution/w4-operator-authorization-template.json
            execution/production-lifecycle-journey.json     (stageFailures 0)
```

## Governed scope

```text
KUBERNETES HELM DEPLOYMENT LANES      IN SCOPE (.helm/do, .helm/roz)
COMPOSE                               AUDIT EVIDENCE ONLY — outside the mandatory contract
```

The Compose files are neither modified nor deleted; the production deployment never
uses them.

## What this pass changed, in one paragraph

The P2 oracle no longer accepts a Secret that merely exists somewhere in the chart.
It discovers the **intended Keycloak workload/container** structurally, reads
`envFrom.prefix` as the `EnvFromSource` field it is, and treats an **empty
declaration with no established injection** as a defect. The pack version, the P2
oracle digest and the P2 definition digest are therefore refreshed; P1 is untouched.

## What the operator must do

1. **Review the pack and the oracles.** The authorized closure of each predicate is
   its ORACLE ALONE. Subject inputs (`Dockerfile.do`, the Helm values/templates) are
   `relevantPaths`/`applicability` inputs, deliberately NOT digest-pinned, so a
   legitimate subject repair cannot invalidate the authorization.
2. **Choose the disposable workspace.** This pass never grants authority and never
   picks the workspace: the operator selects it and binds it into the template (see
   step 3). The workspace must contain the subject and the two oracle files at
   `verification/java-test-population.oracle.ts` and
   `verification/bootstrap-admin-credential.oracle.ts`.
3. **Bind and place the authorization store OUTSIDE every workspace root.**

   ```bash
   cd .factory/evidence/ACT-CLINEMM-VP-04-C4/handoff

   # binds workspaceScope to the operator-selected disposable workspace
   VP04C4_OPERATOR_WORKSPACE="$OPERATOR_WORKSPACE" \
     bun run prepare-operator-authorization.ts

   mkdir -p "$HOME/.cline/verification-packs"
   cp ../authorization-store.template.json \
      "$HOME/.cline/verification-packs/keycloak-round-c.v2.3.json"
   ```

   A store inside any workspace is refused as `store_inside_workspace`; a store with
   two authorizations for the same workspace is refused as
   `ambiguous_workspace_scope`.

4. **Install the authorized oracle bytes into the subject** (byte-exact).

   ```bash
   mkdir -p "$OPERATOR_WORKSPACE/verification"
   cp oracles/java-test-population.oracle.ts          "$OPERATOR_WORKSPACE/verification/"
   cp oracles/bootstrap-admin-credential.oracle.ts    "$OPERATOR_WORKSPACE/verification/"
   ```

5. **Run the predicates exactly as the pack declares them.**

   ```bash
   cd "$OPERATOR_WORKSPACE"
   bun run verification/java-test-population.oracle.ts
   bun run verification/bootstrap-admin-credential.oracle.ts
   ```

   Exit codes are the contract: `0` SATISFIED, `1` NOT_SATISFIED (a real defect),
   `2` REFUSED (the proposition could not be established — never read this as
   satisfied).


## Complete external predicate selection and extension activation command

This is the whole activation, in the order it must run. It selects the **external**
predicates (the operator's own authorization store, not a built-in list), then
activates the extension against the operator-selected disposable workspace. No VSIX
is packaged or installed: the extension is launched as a development host.

```bash
set -euo pipefail
cd /path/to/clinemm-fourth

# 0. inputs the operator owns
export OPERATOR_WORKSPACE="/absolute/path/to/operator-selected-disposable-workspace"
export ACT_DIR="$PWD/.factory/evidence/ACT-CLINEMM-VP-04-C4"
export PACK_AUTH_STORE="$HOME/.cline/verification-packs/keycloak-round-c.v2.3.json"

# 1. EXTERNAL PREDICATE SELECTION — bind the template to the chosen workspace
( cd "$ACT_DIR/handoff" && \
  VP04C4_OPERATOR_WORKSPACE="$OPERATOR_WORKSPACE" bun run prepare-operator-authorization.ts )
mkdir -p "$(dirname "$PACK_AUTH_STORE")"
cp "$ACT_DIR/authorization-store.template.json" "$PACK_AUTH_STORE"

# 2. install the AUTHORIZED oracle bytes into the subject
mkdir -p "$OPERATOR_WORKSPACE/verification"
cp "$ACT_DIR/oracles/java-test-population.oracle.ts"       "$OPERATOR_WORKSPACE/verification/"
cp "$ACT_DIR/oracles/bootstrap-admin-credential.oracle.ts" "$OPERATOR_WORKSPACE/verification/"

# 3. build the extension bundle (NO VSIX is produced, NO VSIX is installed)
bun --cwd apps/vscode run compile

# 4. EXTENSION ACTIVATION — external store + predicate selection + dev host
CLINEMM_TWL_PACK_AUTHORIZATION_FILE="$PACK_AUTH_STORE" \
CLINEMM_TWL_EXECUTABLE_QUALIFICATION=1 \
CLINEMM_TWL_LOCAL_QUALIFICATION="keycloak-java-test-population-executed,keycloak-bootstrap-admin-credential-absent" \
CLINEMM_RUNTIME_PROFILE=dogfood \
code --extensionDevelopmentPath="$PWD/apps/vscode" --new-window "$OPERATOR_WORKSPACE"
```

| Variable | Role |
| --- | --- |
| `CLINEMM_TWL_PACK_AUTHORIZATION_FILE` | the **external** authorization store `resolveOperatorAuthorizedVerificationPack` reads; outside every workspace root |
| `CLINEMM_TWL_EXECUTABLE_QUALIFICATION=1` | the operator's mandate that executable qualification obligations are admitted at all |
| `CLINEMM_TWL_LOCAL_QUALIFICATION` | the **predicate selection**: comma-separated ids the operator wants admitted as obligations, intersected by the host with the approved pack identities |
| `CLINEMM_RUNTIME_PROFILE=dogfood` | the dogfood profile; an explicit operator override always wins over a profile default |

Selection is by predicate identity from the external store; anything the pack does
not approve is not admitted.

## Required domain toolchain (exact)

| Predicate | Requires | Used for |
| --- | --- | --- |
| P1 | `mvn` (offline-resolvable repository) + `xmllint` (libxml2) | `help:effective-pom` per test-owning module, read with a COUNT-BASED XPath query |
| P2 | `helm` | `helm template` render — the evaluation path of `${VAR}` in values, and the manifests that decide classification |

`docker` and `docker compose` are **NOT** required: the Compose lane is audit
evidence outside the mandatory contract. A missing tool produces a REFUSAL, never a
silent pass.

## Controlled execution environment

```text
runtime            bun (pack declares `runtime: bun`, argv `run verification/<oracle>.ts`)
working directory  the subject root (the predicate reads the repository it runs in)
network            NOT required: P1 runs Maven offline (-o); P2 renders locally
scratch            fresh vp04c4-* directories beneath the platform temp root only
deletion           GUARDED: only vp04c4-* dirs beneath the temp root are removed
credentials        never emitted; only file, structural locator, key and classification
                   leave an oracle — no value and no digest of a value
```

## Regenerating this ACT's evidence

```bash
bun "$ACT_DIR/controls/reproduce-p2-nonvacuity.ts"
bun "$ACT_DIR/handoff/prepare-operator-authorization.ts"
VP04C2_W2_SCRATCH="$(mktemp -d "${TMPDIR:-/tmp}/vp04c4-lifecycle-XXXXXX")" \
  bun "$ACT_DIR/lifecycle/production-lifecycle-journey.ts"
```

Each writes only into this ACT's `execution/` and never mutates the subject
checkout: the journeys run on disposable `rsync` copies under the platform temp root.

## Boundaries observed by this ACT

```text
KEYCLOAK_PRODUCTION       NOT MUTATED — isolated copies only
COMPOSE FILES             NOT MODIFIED, NOT DELETED (audit evidence only)
C3 EVIDENCE               NOT REWRITTEN (conserved byte-for-byte)
VSIX                      NOT BUILT OR INSTALLED (operator-only)
LIVE AUTHORIZATION        NOT GRANTED, NOT REQUESTED (operator-only)
OPERATOR WORKSPACE        NOT SELECTED BY THIS ACT (operator-only)
PUSH                      NOT PERFORMED
KERNEL / PRODUCTION SRC   NOT MODIFIED
NEW PARSER / FRAMEWORK    NOT ADDED
NEW RECEIPT / SETTLEMENT  NOT ADDED
```

## Known limitations to carry forward

1. The intended Keycloak container is identified by a **structural signal**: a
   Keycloak server image repository (`keycloak`, `keycloak-*`) or the conventional
   container name `keycloak`. A subject that runs Keycloak under an unrelated image
   name and an unrelated container name is REFUSED rather than guessed at — the
   proposition is not satisfied vacuously, but the operator must then extend the
   signal deliberately.
2. `envFrom.prefix` is modelled as the Kubernetes `EnvFromSource` field. A chart
   that emits `prefix` *inside* `secretRef` emits a field Kubernetes does not
   define; such a chart is classified as if no prefix were present, which is what
   the cluster would do with the unknown field.
3. The lifecycle journey settles the two **executable** obligations durably
   (`verifiedCount: 2`, two distinct host-issued receipts, two receipts each). The
   `root` semantic obligation stays outstanding inside that journey; no task-level
   completion authority is claimed from the journey itself.

