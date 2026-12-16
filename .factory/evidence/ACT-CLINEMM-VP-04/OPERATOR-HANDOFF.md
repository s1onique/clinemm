# ACT-CLINEMM-VP-04 — Operator Authorization and Packaging Handoff (W2.3 / W4.1)

```text
HANDOFF_STATUS=READY
EVIDENCE_CLASS=REAL_PRODUCTION_SEAM + REAL_EXTERNAL_ENGINEERING_SUBJECT
               NOT_LIVE_INSTALLED_EXTENSION
```

Everything below was **discovered from actual artifacts**, not invented. No
configuration name here was guessed; each is cited to the module that reads it.

---

## Part A — W2.3 Operator authorization of the external pack

### A.1 Pack identity (observed)

```text
PACK_PATH    = .factory/evidence/ACT-CLINEMM-VP-04/keycloak-round-c.verification-pack.json
PACK_ID      = keycloak-round-c
PACK_VERSION = 1.0.0
PACK_SHA256
    sha256 b5c37a28dca09b8074735c1beefd560049426beaa941d4285d05a3420c0e986e
```

### A.2 Predicates and their pinned identities (observed)

```text
PREDICATE_IDS =
  keycloak-java-test-population-executed
  keycloak-bootstrap-admin-credential-absent

PREDICATE_DEFINITION_DIGESTS =
  keycloak-java-test-population-executed
    sha256 36a0e83e438bcaccbc54735c90a325a6f6dae8ddad726c01bd4b93179174faf7
  keycloak-bootstrap-admin-credential-absent
    sha256 3713b84c1c4554e7dcf59498d19131bea919c74ab70509b82e29ce0d66728146

ORACLE_DIGESTS (as installed in the execution subject) =
  verification/java-test-population.oracle.ts
    sha256 140b7c46d1639ce0812e327c6611ac47f4e9d00936e66433aecde3358afe47fe
  verification/bootstrap-admin-credential.oracle.ts
    sha256 811e4ddb755eb3163a6245d62effe3aa68ddcaeba8e13af88880dce06439da3e
POLICY_CLOSURE_DIGESTS =
  Dockerfile.do
    sha256 b2beba6d4d6a336a9d75f059f7a9797b5a7ff9efe8c8bbd564b5afb3407ae7cb
  .helm/do/values.yaml
    sha256 b24325ad9090f49633ead4f9e7998c10d96fafb649b9cf86b68efbf44f25ce6d
  .helm/roz/values.yaml
    sha256 6f9af768c45e74cee446f6dd83110e826e869bb683443ed837d5316b9f4731f4
  docker-compose.local.yml
    sha256 f2efad7e994cf8514d06368ab2f487480940d281df1877bc135c984e1833f44d
  docker-compose.do.local.yml
    sha256 03ab5f5a4a519e8b1da9a600a5d318f2f73187eaf229fa1cf0ee07d31fb07b2e
```

> The oracle digests above are those of the oracles **as installed in the
> execution subject**. The operator must re-derive them from the real Keycloak
> checkout after copying the oracles there, and record any difference — see A.5.

### A.3 The oracles must be present inside the workspace scope

The authorization pins oracle and policy **bytes inside the workspace scope**, so
the two oracle files must be installed into the authorized checkout first:

```text
.factory/evidence/ACT-CLINEMM-VP-04/oracles/keycloak.java-test-population.oracle.ts
  -> <CANONICAL_WORKSPACE_SCOPE>/verification/java-test-population.oracle.ts
.factory/evidence/ACT-CLINEMM-VP-04/oracles/keycloak.bootstrap-admin-credential.oracle.ts
  -> <CANONICAL_WORKSPACE_SCOPE>/verification/bootstrap-admin-credential.oracle.ts
```


### A.4 AUTHORIZATION_MECHANISM (the incumbent one, not a new one)

```text
MECHANISM = operator-owned authorization store, read by
            resolveOperatorAuthorizedVerificationPack
            (apps/vscode/src/sdk/task-work-ledger/operator-authorized-verification-pack.ts)
STORE_LOCATION_ENV = CLINEMM_TWL_PACK_AUTHORIZATION_FILE     (must be ABSOLUTE)
STORE_DEFAULT_PATH = $HOME/.cline/verification-packs/authorizations.json
SCHEMA_VERSION     = 1
```

Two structural refusals the operator cannot bypass, by design:

1. **A store inside ANY open workspace root is refused before it is read**
   (`store_inside_workspace`). A committed `.cline/` file, a `.vscode/settings.json`
   entry or any model-written file therefore confers nothing.
2. **A relative `CLINEMM_TWL_PACK_AUTHORIZATION_FILE` is refused**
   (`relative_store_path`).

### A.5 The exact store document the operator writes

Template: `.factory/evidence/ACT-CLINEMM-VP-04/authorization-store.template.json`.
Its shape is fixed by the resolver's closed field sets:

```text
top level     : { schemaVersion, authorizations }
authorization : { workspaceScope, pack, predicates }
predicate     : { id, definitionDigest, oracle, verificationPolicyFiles }
file identity : { relativePath, digest }     // digest = BARE lowercase hex sha256
```

Procedure:

```text
1. Choose CANONICAL_WORKSPACE_SCOPE = the ABSOLUTE path of the Keycloak checkout
   being authorized (the real repository, or a committed copy of it).
2. Install the two oracles under <SCOPE>/verification/ and commit them there.
3. Recompute INSIDE <SCOPE>: sha256 of each oracle (-> predicates[i].oracle.digest)
   and of each closure member (-> verificationPolicyFiles[j].digest). If they
   differ from A.2, the A.2 values are stale for that copy — record the difference.
4. Compute each definitionDigest with the HOST function, never hand-rolled:
     predicateDefinitionDigest(catalog.entryFor(id))
5. Write the store OUTSIDE every workspace root at an absolute path and export
     CLINEMM_TWL_PACK_AUTHORIZATION_FILE=<that absolute path>
6. Start the session. A refusal is NAMED — oracle_digest_mismatch,
   definition_digest_mismatch, policy_closure_mismatch, store_inside_workspace,
   ambiguous_workspace_scope — and a named refusal is a HARD STOP, not a warning:
   attaching anyway would silently fall back to the built-in catalog.
```

### A.6 EFFECTIVE_CAPABILITY_SELECTION

```text
ENV_NAME = CLINEMM_TWL_LOCAL_QUALIFICATION
VALUE    = keycloak-java-test-population-executed,keycloak-bootstrap-admin-credential-absent
```

Why this is the correct channel, discovered rather than assumed:

- `readLocalQualificationCapabilitySelection` (the **no-catalog** reader) validates
  every token against the CLOSED built-in list `TWL_LOCAL_QUALIFICATION_CATALOG_IDS`
  = `[repository-hygiene, extension-typecheck]`; an external predicate ID is
  `malformed` there.
- With an authorized catalog the plural composition instead uses
  `readCapabilitySelectionInCatalog(input.catalog, env)` — the SAME environment
  variable read over the **ADMITTED** identities. That is why the external
  predicate IDs are selectable exactly here, and only here:

```text
product-executable-obligation-selection.ts
  const selection = input.catalog === undefined
    ? readLocalQualificationCapabilitySelection(env)
    : readCapabilitySelectionInCatalog(input.catalog, env)
```

```text
REQUIRED_SWITCHES (from the dogfood activation contract)
  CLINEMM_TASK_WORK_LEDGER=1
  CLINEMM_TWL_EXECUTABLE_QUALIFICATION=1
  CLINEMM_TWL_SEMANTIC_ATTESTATION=1     (so a semantic obligation is attestable)
DO NOT CARRY INTO A KEYCLOAK TASK
  extension-typecheck / repository-hygiene — ClineMM catalog identities, NOT
  applicable to the Keycloak workspace.
```

---

## Part B — W4.1 Operator packaging handoff

Values below were read from the tree. Anything this agent could **not** verify is
marked `OPERATOR-CONFIRMED`; nothing is predicted.

```text
DOGFOOD_VERSION        = 4.1.26          (apps/vscode/package.json "version", observed)
PACKAGING_TOOL         = @vscode/vsce ^3.6.0   (devDependency, observed)
BUILD_COMMAND          = cd apps/vscode && bun run package
                         ("package" = sync-parser-helper && lint && check-types
                          && build:webview && esbuild --production — observed)
EXPECTED_ARTIFACT_PATH = apps/vscode/<name>-<version>.vsix
                         (*.vsix is gitignored at .gitignore:7 — observed)
VSIX_INVOCATION        = OPERATOR-CONFIRMED — the operator runs their established
                         vsce packaging step after BUILD_COMMAND. No vsix script is
                         declared in package.json "scripts", so this agent does not
                         name one.
INSTALLATION_COMMAND   = OPERATOR-CONFIRMED — the operator installs the produced
                         artifact into their editor.
ACTIVATION_COMMAND     = the A.6 environment plus A.4's
                         CLINEMM_TWL_PACK_AUTHORIZATION_FILE.
DOGFOOD_SOURCE_HEAD    = the commit that carries this handoff — the HEAD AFTER the
                         VP-04 commit. It is deliberately NOT predicted here.
DOGFOOD_SOURCE_TREE    = recorded with that commit in the delivery record.
```

After packaging, the operator binds the ACTUAL artifact — never a prediction:

```text
SOURCE_HEAD / SOURCE_TREE / VERSION / ARTIFACT_PATH
ARTIFACT_SIZE_BYTES / ARTIFACT_SHA256 / INSTALLED_VERSION
```

```text
VSIX_PACKAGING=OPERATOR_ONLY   — this agent packaged nothing and installed nothing.
GUI_DOGFOOD=OPERATOR_ONLY      — no GUI session was driven.
```

---

## Part C — What this handoff does and does not establish

```text
ESTABLISHED (source-level, executably):
  - the external pack is admissible through the REAL production composition
  - both predicates are genuinely RED on the real Keycloak subject (R7, R8)
  - both oracles are falsifiable and cannot be satisfied vacuously
  - the operator authorization path refuses oracle tampering and
    workspace-contained stores
  - both predicates actually execute through the host runtime resolver

NOT ESTABLISHED:
  - no live installed-extension session            (W5 = OPERATOR ONLY)
  - no autonomous model adoption                   (W5)
  - no failure-to-success engineering journey      (W5)
  - no comparative economics                       (W6)
```

A live run should therefore begin from the RED state recorded here and is expected
to observe a genuine NOT_SATISFIED -> SATISFIED transition only if the model
actually repairs the two established defects on an isolated subject. No receipt is
pre-supplied, and nothing in this handoff settles an obligation on the model's
behalf.
