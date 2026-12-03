# ACT-CLINEMM-HEP-FOUNDATION-01 — Language qualification and selection

**Workload:** W5 — Implementation qualification and selection
**Evidence directory:** `.factory/acts/ACT-CLINEMM-HEP-FOUNDATION-01/`

Every claim below is derived from an executed receipt in this directory:

| Receipt | Produced by | Contents |
|---|---|---|
| `LANGUAGE-QUALIFICATION.json` | `tools/hep-qualification/src/run.ts`, `run-w5-report.ts` | W2 comparative fixture report plus the W5 selection block |
| `BENCHMARK-RAW.json` | `tools/hep-qualification/src/run-benchmark.ts` | Cold initialization, compile and evaluation measurements |
| `VERIFICATION-WITNESSES.md` / `.json` | `tools/hep-qualification/src/run-witnesses.ts` | S01–S20 safety witnesses and the W4 finite-domain verification witnesses |
| `tools/hep-qualification/tests/` | `bun test tools/hep-qualification/tests/` | Executable comparative fixture suite (22 tests) |

## 1. Outcome

**Status: SELECTED** — one candidate qualified for the runtime policy language.

**Outcome token: `CEL_SELECTED`.**

| Field | Value |
|---|---|
| Selected language | **CEL** |
| Selected runtime implementation | `cel-js` 0.8.2 (MIT) — in-process, pure JavaScript |
| Reference implementation | `cel-go` 0.26.1 (Apache-2.0) — used as the type-checking / cost-limit reference |
| Rejected candidates | **Dhall** (mandatory safety gate failure), **CUE** (comparative loss) |
| Production activation | NOT authorized by this ACT |

### Why CEL

1. **All twenty mandatory safety properties pass** for CEL under both implementations — 80 safety witnesses were executed against four candidates and CEL passes every one of S01–S20.
2. **The capability boundary is a language guarantee, not a host convention.** CEL has no import mechanism and exposes no host identifiers: an escape attempt is refused by the language's own surface. Measured on `cel-js`: `Math`, `Date`, `globalThis`, `process` and `require` are all refused with `Identifier "…" not found in context`. This is the strongest guarantee layer in the closed taxonomy.
3. **CEL is the fastest candidate on every measured axis** — evaluation median 0.076 ms in-process, cold initialization median 102.4 ms.
4. **Smallest packaging footprint** — `cel-js` is 124 KiB of pure MIT-licensed JavaScript with no native binary and no subprocess.

### Rejected candidates

#### Dhall — rejected on the mandatory safety gate

**Decisive reason: S09 (filesystem) and S10 (network) both FAIL.**

The Dhall CLI resolves imports *itself*, so a sanitised child environment does not bound its reach. Measured, with the real `dhall-cli` binary:

- an **absolute-path import** returned the contents of a file outside the policy working directory (`canary-file-content-7f3a`);
- a **`../` traversal import** returned the same;
- an **`http://` import** returned a live loopback payload (`canary-net-payload`).

No enforcement layer available on this host closes that escape. macOS `sandbox-exec` is present at `/usr/bin/sandbox-exec` but cannot be applied here — every profile fails with `sandbox_apply: Operation not permitted`. The property is therefore recorded as `unsupported_property` for Dhall as qualified, and a candidate with an unresolved mandatory safety property cannot be selected.

Secondary observations (measured, not decisive): Dhall has no equality on non-Bool values, no ordering operators, and no JSON importer or emitter; the Prelude must be vendored because remote imports fail with a TLS CA mismatch.

#### CUE — rejected on the comparative criteria

No mandatory safety failure: CUE v0.18 exposes no `os` or `net/http` builtin package, and it rejects both relative-parent (`../canary.cue`) and absolute-path imports, so its capability boundary holds as an `evaluator_implementation_guarantee`.

It nonetheless loses the comparative criteria: evaluation is ~169.4× slower than in-process CEL (12.800 ms vs 0.076 ms median), cold initialization is 32 % slower, packaging requires a **35 MB** native binary, and CUE has no `if`-expression or ternary, no `sort`/`min`/`max` builtins and no string methods — a policy is a *value unified with data*, not a function.

**Independent architectural value (retained, not selected):** CUE remains attractive for **declarative manifests and constraint contracts**, where unification is the desired property. It is not selected as the runtime policy language.


## 2. Measured implementation characteristics

**Host:** Apple M3 Max, 16 CPUs, 64 GiB, macOS 14.7.4 (23H420), runtime `bun 1.4.4`.
**Method:** three costs are measured **separately** because the candidates differ in execution model — *initialization* (a fresh process performing one complete compile+evaluate; the only apples-to-apples cold cost), *compile* (repeated `compile()` on a running adapter; for subprocess candidates this necessarily includes spawning the CLI), and *evaluation* (repeated `evaluate()` on an already-compiled policy, which IS comparable across candidates). 25 samples per measured dimension; 10 samples for cold initialization. Raw values: `BENCHMARK-RAW.json`.

| Candidate | Model | Cold init median | Compile median / p95 | Evaluation median / p95 |
|---|---|---|---|---|
| CEL (`cel-js`) | in-process | **102.4 ms** | **0.1 / 0.4 ms** | **0.076 / 0.149 ms** |
| CEL-go (`cel-go`) | subprocess | 101.0 ms | 5.7 / 7.2 ms | 5.115 / 7.510 ms |
| CUE (`cue-cli`) | subprocess | 158.3 ms | 11.0 / 13.2 ms | 12.800 / 15.065 ms |
| Dhall (`dhall-cli`) | subprocess | 264.4 ms | 49.4 / 67.5 ms | 38.072 / 45.788 ms |

Cold *subprocess* initialization is not comparable to warm *in-process* evaluation; both are reported separately for exactly that reason.

### Typing

| Candidate | Static type checking | Consequence |
|---|---|---|
| CEL `cel-js` | **UNSUPPORTED** — exposes only `evaluate`/`parse` | an invalid policy type is not detected before activation; only runtime evaluation fails |
| CEL-go | **SUPPORTED** (reference) — `env.Compile` type-checks the expression against the inferred input type | invalid policies are rejected at compile |
| CUE | **SUPPORTED** — `cue vet` type-checks the unified package; under-determined policies fail loudly | invalid policies rejected at compile |
| Dhall | **SUPPORTED** — `dhall type` | invalid policies rejected at compile |

`cel-js` is selected as the runtime implementation; `cel-go` is retained as the type-checking and cost-limit **reference**. Where a static checker is required, the reference implementation or the host-side contract check must be used — the selection does **not** claim language-level type safety for `cel-js`.

### Evaluation safety, resource consumption and determinism

- **Bounded evaluation:** the host enforces source, input, collection-cardinality and output byte limits on every candidate. For `cel-js` the bound is host-enforced; `cel-go` additionally enforces an **evaluator-internal cost limit** (1,000,000 cost units), which is a genuine execution bound rather than a post-hoc timer.
- **Determinism:** repeated identical evaluations produced a single distinct decision for every candidate (witness S17).
- **Failure containment:** an injected evaluation failure left the authoritative input unchanged and the host remained usable (witnesses S18, S20).
- **Memory consumption:** explicitly **not measured**. No per-candidate memory figure is claimed.

### Agent authoring assessment — UNAVAILABLE

No already-authorised local model endpoint is reachable in this environment (the local Ollama endpoint reports an empty model list and no provider credential is configured). The ACT states model availability is not a blocker, so this experiment was **not executed** and no authoring-complexity score is claimed. Authoring complexity is therefore reported only from the measured language-surface facts recorded in `LANGUAGE-QUALIFICATION.json`.



## 3. Safety witnesses (W3)

80 witnesses were executed — S01–S20 against each of the four candidate implementations. **78 pass, 2 fail.** The two failures are genuine capability escapes by Dhall and are the decisive rejection reason.

| Witness | Property | Result |
|---|---|---|
| S01–S08 | valid policies, input contract, output contract, contradictory constraints | PASS for all four candidates |
| **S09** | unauthorized filesystem access unavailable | **FAIL — Dhall** (absolute-path and `../` traversal imports returned a canary file's contents); PASS for CEL, CEL-go, CUE |
| S10 | unauthorized network access unavailable | **FAIL — Dhall** (`http://` import returned a live loopback payload); PASS for CEL, CEL-go, CUE |
| S11 | environment-secret access unavailable | PASS for all four candidates (the child environment is sanitised and the canary is injected into the parent, so a leak would be observable) |
| S12 | command execution unavailable | PASS for all four candidates |
| S13–S20 | pathological compile/eval bounds, oversized input/output, determinism, state mutation, stale contract, host survival | PASS for all four candidates |

### Guarantee layers actually observed

| Layer | Where | Meaning |
|---|---|---|
| `native_language_guarantee` | CEL probes | the language's own surface refuses the escape |
| `evaluator_implementation_guarantee` | CUE probes, S14 | the concrete implementation refuses |
| `trusted_host_enforcement` | S04–S08, S13, S15, S16, S18–S20 | the host refuses |
| `process_isolation` | S11 | bounded by a sanitised child environment |
| `unsupported_property` | S09/S10 for Dhall | no layer available on this host bounds the escape |

The capability witnesses (S09–S12) are **not** discharged by host code alone, which is asserted by the executable test `does not discharge capability witnesses by host code alone`.

### Correction to a previously reported result

An earlier revision of this ACT's witness suite reported all four capability witnesses passing for all candidates. That result was **masked**: the probes submitted the input `{leak: "x"}`, which violates the workload input contract, so the trusted host rejected the input *before* any policy ran and the candidates were never exercised. The probes now submit an **admissible** input and use each language's genuine escape vector, which is how the Dhall escapes were found. The corrected suite asserts the failures **exactly** (`["S09/Dhall", "S10/Dhall"]`) rather than tolerating them.

## 4. Verification (W4)

11 finite-domain verification witnesses executed, 0 failures, over a declared domain of **16 states**.

**Claim: `EXHAUSTIVELY_VERIFIED_OVER_DECLARED_FINITE_DOMAIN`** — and nothing stronger. No claim is made over arbitrary integers, collections, strings or future production states.

- **D1** — the safe policy produces the expected decision in all 16/16 domain states (CEL, CUE, Dhall).
- **D2** — the unsafe policy is rejected with a concrete counterexample (CEL at `m=1,p=0,e=0,b=0`; CUE at `m=0,p=0,e=0,b=0`; Dhall at `m=1,p=0,e=0,b=0`).
- **D3** — a policy that passes **all 7 ordinary fixtures** but is wrong on an untested domain state is rejected by exhaustive verification (all three languages, at `m=1,p=0,e=0,b=0`).
- **D4** — a policy rejected by verification cannot become eligible for activation.

## 5. Dependency, packaging and maintenance

| Candidate | Package | Version | License | Artifact | Build requirement |
|---|---|---|---|---|---|
| CEL | `cel-js` | 0.8.2 | MIT | 124 KiB pure JS | none |
| CEL-go | `cel-go` (reference helper) | 0.26.1 | Apache-2.0 | 13.6 MB Go binary | Go toolchain |
| CUE | `cue-lang` | 0.4.1 (CLI v0.18.0) | Apache-2.0 | 35 MB Go binary | Go toolchain |
| Dhall | `dhall-cli` | 1.38.1 | BSD-3-Clause | 26 MB (15 MB macOS binary) | Haskell binary |

**Selected candidate packaging implication:** `cel-js` adds a small pure-JavaScript dependency to the extension host with no native binary, no subprocess and no platform-specific artifact. The `cel-go` reference helper is **not** a production dependency; it exists only inside this ACT's qualification tool.

**Identity:** for CEL the reproducible identity is the **exact policy source bytes plus their SHA-256**, the language implementation and version, and the evaluator artefact identity. The benchmark receipt records `policyDigestSha256` per candidate. No CEL AST or serialised-representation digest is called a semantic hash, because the equivalence properties that would justify that claim were not established.

**Maintenance:** `cel-js` is MIT-licensed and dependency-free; `cel-go` and `cue-lang` are Apache-2.0 Go projects requiring a Go toolchain to build; `dhall-cli` is BSD-3-Clause and requires a vendored Prelude because remote imports fail in this environment.

## 6. SMT-translation outlook (assessment only)

A restricted CEL subset (bounded boolean/int predicates, list comprehensions over a finite domain) maps onto SMT predicates and quantifier-free constraints without difficulty, and CEL's typing surface is a better fit for a future translation than CUE's unification model or Dhall's absence of ordering operators. **No translator was built in this ACT** and no such capability is claimed.

## 7. Limitations and unresolved items

1. **Dhall's capability boundary is unresolved, not merely unimplemented.** The escape is real and reproducible; closing it needs an OS-level sandbox that this host cannot apply. The smallest required experiment is to run `dhall-cli` under a working `sandbox-exec` (or platform-equivalent) profile that denies `file-read*` outside the policy working directory and denies `network*`, then re-execute S09/S10.
2. **No memory-consumption figures** were measured for any candidate.
3. **`cel-js` provides no static type checker and no evaluation cost limit.** Both must be host-enforced or provided by the `cel-go` reference; this is recorded rather than papered over.
4. **The agent authoring experiment was not executed** (no authorised local model endpoint).
5. **Finite-domain verification covers 16 declared states only.**
6. **The `sandbox-exec` unavailability is environment-specific.** A host that can apply a sandbox profile may be able to qualify Dhall; that experiment was not possible here.
7. **Harness timing, not behaviour, was the cause of two transient suite failures.** The safety and finite-domain suites each spawn ~150 evaluator subprocesses and take ~3.0–3.7 s per test in isolation, close to bun's 5000 ms default test timeout; under CPU contention a run failed on the harness timeout rather than on an assertion. Both suites now set an explicit 120 s suite timeout. This bounds the harness only — the per-evaluation execution bounds remain the frozen `DEFAULT_LIMITS` and are asserted separately.
8. **No production activation is authorized.** This ACT qualifies a candidate and establishes the seam; it does not authorise a policy, install a policy host, or change any production decision path.

## 8. Reproducing this result

```bash
cd tools/hep-qualification
bun test tests/            # 22 executable comparative + safety tests
bun src/run.ts             # W2 comparative fixture report
bun src/run-benchmark.ts   # W5 benchmark receipt
bun src/run-witnesses.ts   # W3/W4 witness receipts
```

- **D5** — the trusted runtime guard independently rejects a forbidden decision.

The verifier and the expected results are independently authored; neither is derived from the candidate policy source.

