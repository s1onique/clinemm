# ACT-CLINEMM-VP-04 — Bounded Proposition Contract (W1.3, FROZEN BEFORE EXECUTION)

```text
EPIC=EPIC-CLINEMM-VERIFICATION-PACKS-01
ACT=ACT-CLINEMM-VP-04
EXTERNAL_SUBJECT=KEYCLOAK_ROUND_C
CONTRACT_STATUS=FROZEN
```

## External subject identity (W1.1, observed 2026-12-16)

```text
KEYCLOAK_BRANCH=optimize-ftls
KEYCLOAK_HEAD
    sha256 42de653b59708e712d694aeb9732f822b7f8fe5b
KEYCLOAK_TREE
    sha256 5aad53c0ba9b1b4f6de24ce1ff24800a33428730
KEYCLOAK_WORKTREE_STATUS=CLEAN (0 porcelain entries)
HISTORICAL_ROUND_C_HEAD -> 42de653b59708e712d694aeb9732f822b7f8fe5b   (IDENTICAL to the current head)
```

The user's working copy was **not** reset, rebased or mutated. Execution uses an
isolated committed worktree materialized with `git archive` from that head:

```text
ISOLATED_SUBJECT_HEAD
    sha256 01616c79288312c10312b2d008b70ac2ec7a0808
ISOLATED_SUBJECT_TREE
    sha256 584b229318ebcd0ae12d8d5975076c5a87f16d58
ISOLATED_SUBJECT_FILE_POPULATION=928 tracked files
```

## The two selected propositions

Both are drawn from the existing Round C audit population and are of the
**AUDIT-CONFIRMATION** class: they establish that a Round C finding is correctly
established. They are explicitly NOT repair oracles, and a passing verdict here
never asserts "the system is correct".

---

### PREDICATE 1 — `keycloak-java-test-population-executed` (Round C finding R7)

```text
PREDICATE_ID              = keycloak-java-test-population-executed
ROUND_C_FINDING_ID        = R7 — Java tests skipped
ENGINEERING_PROPOSITION   = The effective production image build executes the committed Java
                            test population of every module it compiles.
EXECUTION_SUBJECT         = isolated committed Keycloak worktree at 42de653b (Dockerfile.do)
PRODUCTION_OR_REPOSITORY_SEAM = Dockerfile.do — the effective image build definition (the
                            multi-stage `mvn package` invocations that produce the providers)
ORACLE                    = verification/java-test-population.oracle.ts
EXPECTED_RESULT           = NOT_SATISFIED (a defect is established; the invocation removes
                            the test phase while a committed test population exists)
FALSIFYING_COUNTEREXAMPLE= The same Dockerfile.do WITHOUT the skip switches — the oracle must
                            then report SATISFIED (control C1).
POLICY_CLOSURE            = [verification/java-test-population.oracle.ts, Dockerfile.do]
RELEVANT_SUBJECT_PATHS    = Dockerfile.do, phone-providers/**, russian-providers/**
EXECUTION_DEADLINE        = 120000 ms
OBSERVABILITY_LIMITS      = The oracle DECIDES the effective build configuration. It does not
                            execute Maven and therefore does not observe a concrete surefire
                            report; it establishes that the test phase is (un)reachable in the
                            declared effective build. No local Java runtime or Maven
                            dependency resolution is required, and none is used.
```

**Why it is not a textual match.** The oracle joins Dockerfile line-continuations
into whole instructions, associates each `mvn` invocation with the module chosen
by the build's own `cd /app/<module>`, enumerates the ACTUAL committed test
population per module from the source tree, and then decides whether the test
phase of that invocation is reachable. Default Maven binds `surefire:test` to the
`test` phase, so `package` executes the tests unless a skip switch removes them.

**Observed on the real subject:**

```text
effectiveInvocations    = 2
compiledModules         = [phone-providers, russian-providers]
testPopulation          = { phone-providers: 37, russian-providers: 4 }
totalTestSources        = 41
failures                = both modules: "-DskipTests" removes the test phase
verdict                 = NOT_SATISFIED   (exit 1)
```


---

### PREDICATE 2 — `keycloak-bootstrap-admin-credential-absent` (Round C finding R8)

```text
PREDICATE_ID              = keycloak-bootstrap-admin-credential-absent
ROUND_C_FINDING_ID        = R8 — Bootstrap administrator configuration
ENGINEERING_PROPOSITION   = No effective deployment input of this repository carries a LITERAL
                            bootstrap administrator credential; the secret is supplied as an
                            external reference.
EXECUTION_SUBJECT         = isolated committed Keycloak worktree at 42de653b (helm + compose
                            deployment inputs)
PRODUCTION_OR_REPOSITORY_SEAM = .helm/{do,roz}/values.yaml and docker-compose*.yml — the
                            effective rendered deployment configuration
ORACLE                    = verification/bootstrap-admin-credential.oracle.ts
EXPECTED_RESULT           = NOT_SATISFIED (a defect is established)
FALSIFYING_COUNTEREXAMPLE= The same inputs with the credentials replaced by ${...} external
                            references — the oracle must then report SATISFIED (control C4).
POLICY_CLOSURE            = [oracle, .helm/do/values.yaml, .helm/roz/values.yaml,
                             docker-compose.local.yml, docker-compose.do.local.yml]
RELEVANT_SUBJECT_PATHS    = the same five policy-closure files
EXECUTION_DEADLINE        = 120000 ms
OBSERVABILITY_LIMITS      = Establishes the CLASSIFICATION of each declared credential value in
                            the repository's effective deployment inputs. It does not render
                            Helm templates against cluster values, so a value injected at
                            deploy time is outside its reach.
```

**Why it is not a textual match.** The proposition is about the EFFECTIVE value,
not the presence of a variable name. The oracle discovers the deployment-input
population from the repository layout, renders each administrator entry, and
classifies its value: an interpolation (`${VAR}`), a `valueFrom`/`secretKeyRef`
indirection, or an empty value is a LAWFUL configuration; a remaining literal
scalar is the defect. **The oracle never emits a discovered value** — only the
file, line, key and classification — so a secret cannot leak into a receipt.

**Observed on the real subject:**

```text
deploymentInputsScanned = 9
administratorEntries    = 8
literalCredentialEntries= 8   (.helm/do/values.yaml:116-117, .helm/roz/values.yaml:185-186,
                               docker-compose.do.local.yml:30-31, docker-compose.local.yml:40-41)
verdict                 = NOT_SATISFIED   (exit 1)
```

---

## Explicit class distinction (W1.3)

```text
VERIFICATION_THAT_AN_AUDIT_FINDING_IS_ESTABLISHED  = ESTABLISHED for R7 and R8
VERIFICATION_THAT_AN_ENGINEERING_DEFECT_IS_REPAIRED = NOT ATTEMPTED
```

An oracle proving a defect exists is **not** presented as an oracle proving the
system is correct. Both predicates are audit-confirmation propositions; the
expected result on the real subject is therefore NOT_SATISFIED, and that is the
truthful verdict, not a failure of the machinery.

## Oracle control matrix (W2.2) — all five observed

| Control | What it proves | Observed |
|---|---|---|
| `C1-p1-positive.json` | the P1 oracle is falsifiable: removing the skip switches turns it green | `SATISFIED` |
| `C2-p1-vacuous.json` | skipped/empty execution cannot satisfy P1 | `REFUSED` — "the compiled modules commit no Java test population, so 'the tests run' is vacuous" |
| `C3-p1-builddef-absent.json` | an unrelated failure (missing build definition) is not accepted as proof | `REFUSED` — "the effective build definition \"Dockerfile.do\" is absent" |
| `C4-p2-positive.json` | the P2 oracle is falsifiable: external `${...}` references turn it green | `SATISFIED` |
| `C5-p2-vacuous.json` | nothing being established cannot satisfy P2 | `REFUSED` — "none of the 9 deployment input(s) declare an administrator credential" |

## Independent oracle ownership (W2.2)

The oracles live in the **subject workspace** and are pinned by the operator
authorization store by BOTH path and digest. The agent performing the later
engineering task therefore cannot redefine its own success condition: editing an
oracle byte is refused by name (`oracle_digest_mismatch`), verified as control
`04-negative-control-oracle-digest` in the W3 preflight.

## Recorded artifact digests (observed, not predicted)

```text
EXTERNAL_PACK_SHA256
    sha256 b5c37a28dca09b8074735c1beefd560049426beaa941d4285d05a3420c0e986e
keycloak-java-test-population-executed
  DEFINITION_DIGEST
    sha256 36a0e83e438bcaccbc54735c90a325a6f6dae8ddad726c01bd4b93179174faf7
  ORACLE_SHA256 (verification/java-test-population.oracle.ts)
    sha256 140b7c46d1639ce0812e327c6611ac47f4e9d00936e66433aecde3358afe47fe
keycloak-bootstrap-admin-credential-absent
  DEFINITION_DIGEST
    sha256 3713b84c1c4554e7dcf59498d19131bea919c74ab70509b82e29ce0d66728146
  ORACLE_SHA256 (verification/bootstrap-admin-credential.oracle.ts)
    sha256 811e4ddb755eb3163a6245d62effe3aa68ddcaeba8e13af88880dce06439da3e
POLICY_CLOSURE_SHA256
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
