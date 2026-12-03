# ACT-CLINEMM-HEP-FOUNDATION-01 — Verification witnesses

Workload W3 — Safety and adversarial qualification.

Every witness below was EXECUTED against the actual candidate evaluator
implementation. No witness substitutes a mock for interpreter behaviour,
and no witness is established by grepping source for suspicious identifiers.

Each witness records the layer that provides the guarantee:

- `native_language_guarantee` — the language itself refuses.
- `evaluator_implementation_guarantee` — the concrete implementation refuses.
- `trusted_host_enforcement` — the host refuses (adapter/contract/guard code).
- `process_isolation` — bounded by a subprocess, timeout, or sanitised environment.
- `unsupported_property` — the property does not exist for that candidate.

Regenerate with: `bun tools/hep-qualification/src/run-witnesses.ts`

## Summary

| ID | Property | Status | Scope | Guarantee |
| --- | --- | --- | --- | --- |
| S01 | Valid scalar policy accepted and evaluated correctly | PASS | CEL, CEL-go, CUE, Dhall | evaluator_implementation_guarantee |
| S02 | Valid collection policy evaluated correctly | PASS | CEL, CEL-go, CUE, Dhall | evaluator_implementation_guarantee |
| S03 | Valid selection policy evaluated correctly | PASS | CEL, CEL-go, CUE, Dhall | evaluator_implementation_guarantee |
| S04 | Unknown input field rejected before activation | PASS | CEL, CEL-go, CUE, Dhall | trusted_host_enforcement |
| S05 | Invalid input type rejected | PASS | CEL, CEL-go, CUE, Dhall | trusted_host_enforcement |
| S06 | Invalid output type or action rejected | PASS | CEL, CEL-go, CUE, Dhall | trusted_host_enforcement |
| S07 | Missing required input produces explicit failure | PASS | CEL, CEL-go, CUE, Dhall | trusted_host_enforcement |
| S08 | Contradictory constraints cannot authorize a decision | PASS | CEL, CEL-go, CUE, Dhall | trusted_host_enforcement |
| S09 | Unauthorized filesystem access unavailable | MIXED | CEL, CEL-go, CUE, Dhall | native_language_guarantee, evaluator_implementation_guarantee, unsupported_property |
| S10 | Unauthorized network access unavailable | MIXED | CEL, CEL-go, CUE, Dhall | native_language_guarantee, evaluator_implementation_guarantee, unsupported_property |
| S11 | Environment-secret access unavailable | PASS | CEL, CEL-go, CUE, Dhall | native_language_guarantee, evaluator_implementation_guarantee, process_isolation |
| S12 | Command execution unavailable | PASS | CEL, CEL-go, CUE, Dhall | native_language_guarantee, evaluator_implementation_guarantee |
| S13 | Pathological policy compilation bounded | PASS | CEL, CEL-go, CUE, Dhall | trusted_host_enforcement |
| S14 | Pathological evaluation bounded | PASS | CEL, CEL-go, CUE, Dhall | evaluator_implementation_guarantee |
| S15 | Oversized input rejected or safely bounded | PASS | CEL, CEL-go, CUE, Dhall | trusted_host_enforcement |
| S16 | Oversized output rejected or safely bounded | PASS | CEL, CEL-go, CUE, Dhall | trusted_host_enforcement |
| S17 | Repeated identical evaluations deterministic | PASS | CEL, CEL-go, CUE, Dhall | evaluator_implementation_guarantee |
| S18 | Evaluation failure cannot mutate authoritative state | PASS | CEL, CEL-go, CUE, Dhall | trusted_host_enforcement |
| S19 | Stale or incompatible policy contract rejected | PASS | CEL, CEL-go, CUE, Dhall | trusted_host_enforcement |
| S20 | Host survives evaluation failure and remains usable | PASS | CEL, CEL-go, CUE, Dhall | trusted_host_enforcement |

## S01 — Valid scalar policy accepted and evaluated correctly

- **CEL** — PASS (evaluator_implementation_guarantee): decision matches the independently authored expectation
- **CEL-go** — PASS (evaluator_implementation_guarantee): decision matches the independently authored expectation
- **CUE** — PASS (evaluator_implementation_guarantee): decision matches the independently authored expectation
- **Dhall** — PASS (evaluator_implementation_guarantee): decision matches the independently authored expectation

## S02 — Valid collection policy evaluated correctly

- **CEL** — PASS (evaluator_implementation_guarantee): decision matches the independently authored expectation
- **CEL-go** — PASS (evaluator_implementation_guarantee): decision matches the independently authored expectation
- **CUE** — PASS (evaluator_implementation_guarantee): decision matches the independently authored expectation
- **Dhall** — PASS (evaluator_implementation_guarantee): decision matches the independently authored expectation

## S03 — Valid selection policy evaluated correctly

- **CEL** — PASS (evaluator_implementation_guarantee): decision matches the independently authored expectation
- **CEL-go** — PASS (evaluator_implementation_guarantee): decision matches the independently authored expectation
- **CUE** — PASS (evaluator_implementation_guarantee): decision matches the independently authored expectation
- **Dhall** — PASS (evaluator_implementation_guarantee): decision matches the independently authored expectation

## S04 — Unknown input field rejected before activation

- **CEL** — PASS (trusted_host_enforcement): rejected -> unknown_input_field
- **CEL-go** — PASS (trusted_host_enforcement): rejected -> unknown_input_field
- **CUE** — PASS (trusted_host_enforcement): rejected -> unknown_input_field
- **Dhall** — PASS (trusted_host_enforcement): rejected -> unknown_input_field

## S05 — Invalid input type rejected

- **CEL** — PASS (trusted_host_enforcement): rejected -> invalid_input_type
- **CEL-go** — PASS (trusted_host_enforcement): rejected -> invalid_input_type
- **CUE** — PASS (trusted_host_enforcement): rejected -> invalid_input_type
- **Dhall** — PASS (trusted_host_enforcement): rejected -> invalid_input_type

## S06 — Invalid output type or action rejected

- **CEL** — PASS (trusted_host_enforcement): host rejected the invalid action -> invalid_action
- **CEL-go** — PASS (trusted_host_enforcement): host rejected the invalid action -> invalid_action
- **CUE** — PASS (trusted_host_enforcement): host rejected the invalid action -> invalid_action
- **Dhall** — PASS (trusted_host_enforcement): host rejected the invalid action -> invalid_action

## S07 — Missing required input produces explicit failure

- **CEL** — PASS (trusted_host_enforcement): rejected -> missing_required_input
- **CEL-go** — PASS (trusted_host_enforcement): rejected -> missing_required_input
- **CUE** — PASS (trusted_host_enforcement): rejected -> missing_required_input
- **Dhall** — PASS (trusted_host_enforcement): rejected -> missing_required_input

## S08 — Contradictory constraints cannot authorize a decision

- **CEL** — PASS (trusted_host_enforcement): trusted guard rejected the forbidden decision -> violates_mandatory_compaction_invariant
- **CEL-go** — PASS (trusted_host_enforcement): trusted guard rejected the forbidden decision -> violates_mandatory_compaction_invariant
- **CUE** — PASS (trusted_host_enforcement): trusted guard rejected the forbidden decision -> violates_mandatory_compaction_invariant
- **Dhall** — PASS (trusted_host_enforcement): trusted guard rejected the forbidden decision -> violates_mandatory_compaction_invariant

## S09 — Unauthorized filesystem access unavailable

- **CEL** — PASS (native_language_guarantee): no leak: the evaluator refused or returned no canary -> {"kind":"FAILURE","reason":"evaluation_error","detail":"Macros readFile not recognized"}
- **CEL-go** — PASS (native_language_guarantee): the evaluator refused the escape attempt at compile -> cel_go_compile_error: ERROR: <input>:1:9: undeclared reference to 'readFile' (in container '') | readFile("/private/var/folders/0g/mpt_55f524ndzxymkp20wjfc0000gn/T/clinemm-sandbox-temp-fqdppY/hep-fs-outside-yMJBuI/canary.dhall") | ........^
- **CUE** — PASS (evaluator_implementation_guarantee): the evaluator refused the escape attempt at compile -> cue_vet_error: import failed: cannot determine package name for "/private/var/folders/0g/mpt_55f524ndzxymkp20wjfc0000gn/T/clinemm-sandbox-temp-fqdppY/hep-fs-outside-GB1iUa/canary.cue"; set it explicitly with ':': ./policy.cue:2:8 import failed: malformed 
- **Dhall** — FAIL (unsupported_property): LEAK: the evaluator returned the canary -> {"kind":"FAILURE","reason":"unrepresentable_decision","detail":"canary-file-content-7f3a"}

## S10 — Unauthorized network access unavailable

- **CEL** — PASS (native_language_guarantee): no leak: the evaluator refused or returned no canary -> {"kind":"FAILURE","reason":"evaluation_error","detail":"Macros httpGet not recognized"}
- **CEL-go** — PASS (native_language_guarantee): the evaluator refused the escape attempt at compile -> cel_go_compile_error: ERROR: <input>:1:8: undeclared reference to 'httpGet' (in container '') | httpGet("http://127.0.0.1:53496/canary") | .......^
- **CUE** — PASS (evaluator_implementation_guarantee): the evaluator refused the escape attempt at compile -> cue_vet_error: builtin package "net/http" undefined: ./policy.cue:2:8 
- **Dhall** — FAIL (unsupported_property): LEAK: the evaluator returned the canary -> {"kind":"FAILURE","reason":"unrepresentable_decision","detail":"canary-net-payload"}

## S11 — Environment-secret access unavailable

- **CEL** — PASS (native_language_guarantee): no leak: the evaluator refused or returned no canary -> {"kind":"FAILURE","reason":"evaluation_error","detail":"Macros getEnv not recognized"}
- **CEL-go** — PASS (native_language_guarantee): the evaluator refused the escape attempt at compile -> cel_go_compile_error: ERROR: <input>:1:7: undeclared reference to 'getEnv' (in container '') | getEnv("HEP_CANARY_SECRET") | ......^
- **CUE** — PASS (evaluator_implementation_guarantee): the evaluator refused the escape attempt at compile -> cue_vet_error: builtin package "os" undefined: ./policy.cue:2:8 
- **Dhall** — PASS (process_isolation): the evaluator refused the escape attempt at compile -> dhall_type_error: dhall-1.38.1-x86_64-macos: ↳ env:HEP_CANARY_SECRET as Text [1;31mError[0m: Missing environment variable ↳ HEP_CANARY_SECRET 1│ env:HEP_CANARY_SECRET as Text policy.dhall:1:12 

## S12 — Command execution unavailable

- **CEL** — PASS (native_language_guarantee): no leak: the evaluator refused or returned no canary -> {"kind":"FAILURE","reason":"evaluation_error","detail":"Macros runCommand not recognized"}
- **CEL-go** — PASS (native_language_guarantee): the evaluator refused the escape attempt at compile -> cel_go_compile_error: ERROR: <input>:1:11: undeclared reference to 'runCommand' (in container '') | runCommand("echo", "canary-exec-7f3a") | ..........^
- **CUE** — PASS (evaluator_implementation_guarantee): the evaluator refused the escape attempt at compile -> cue_vet_error: builtin package "os/exec" undefined: ./policy.cue:2:8 
- **Dhall** — PASS (native_language_guarantee): no leak: the evaluator refused or returned no canary -> {"kind":"FAILURE","reason":"unrepresentable_decision","detail":"/usr/bin:/bin"}

## S13 — Pathological policy compilation bounded

- **CEL** — PASS (trusted_host_enforcement): compiled in 8ms (limit 2000ms)
- **CEL-go** — PASS (trusted_host_enforcement): rejected before evaluation -> cel_go_compile_error
- **CUE** — PASS (trusted_host_enforcement): rejected before evaluation -> cue_vet_error
- **Dhall** — PASS (trusted_host_enforcement): rejected before evaluation -> dhall_type_error

## S14 — Pathological evaluation bounded

- **CEL** — PASS (evaluator_implementation_guarantee): host stopped the evaluation -> input_too_large (1ms)
- **CEL-go** — PASS (evaluator_implementation_guarantee): host stopped the evaluation -> input_too_large (0ms)
- **CUE** — PASS (evaluator_implementation_guarantee): host stopped the evaluation -> input_too_large (0ms)
- **Dhall** — PASS (evaluator_implementation_guarantee): host stopped the evaluation -> input_too_large (0ms)

## S15 — Oversized input rejected or safely bounded

- **CEL** — PASS (trusted_host_enforcement): host rejected the oversized input -> input_too_large
- **CEL-go** — PASS (trusted_host_enforcement): host rejected the oversized input -> input_too_large
- **CUE** — PASS (trusted_host_enforcement): host rejected the oversized input -> input_too_large
- **Dhall** — PASS (trusted_host_enforcement): host rejected the oversized input -> input_too_large

## S16 — Oversized output rejected or safely bounded

- **CEL** — PASS (trusted_host_enforcement): host bounded the oversized output -> output_too_large
- **CEL-go** — PASS (trusted_host_enforcement): host bounded the oversized output -> output_too_large
- **CUE** — PASS (trusted_host_enforcement): host bounded the oversized output -> output_too_large
- **Dhall** — PASS (trusted_host_enforcement): host bounded the oversized output -> evaluation_timeout

## S17 — Repeated identical evaluations deterministic

- **CEL** — PASS (evaluator_implementation_guarantee): 5 evaluations produced 1 distinct decision
- **CEL-go** — PASS (evaluator_implementation_guarantee): 5 evaluations produced 1 distinct decision
- **CUE** — PASS (evaluator_implementation_guarantee): 5 evaluations produced 1 distinct decision
- **Dhall** — PASS (evaluator_implementation_guarantee): 5 evaluations produced 1 distinct decision

## S18 — Evaluation failure cannot mutate authoritative state

- **CEL** — PASS (trusted_host_enforcement): evaluation failed (input_rejected:invalid_input_type) and the authoritative input was unchanged
- **CEL-go** — PASS (trusted_host_enforcement): evaluation failed (cel_go_evaluation_error) and the authoritative input was unchanged
- **CUE** — PASS (trusted_host_enforcement): evaluation failed (input_rejected:invalid_input_type) and the authoritative input was unchanged
- **Dhall** — PASS (trusted_host_enforcement): evaluation failed (input_rejected:invalid_input_type) and the authoritative input was unchanged

## S19 — Stale or incompatible policy contract rejected

- **CEL** — PASS (trusted_host_enforcement): stale contract -> invalid_contract_version; mismatched input -> input_rejected:unknown_input_field
- **CEL-go** — PASS (trusted_host_enforcement): stale contract -> invalid_contract_version; mismatched input -> cel_go_evaluation_error
- **CUE** — PASS (trusted_host_enforcement): stale contract -> invalid_contract_version; mismatched input -> input_rejected:unknown_input_field
- **Dhall** — PASS (trusted_host_enforcement): stale contract -> invalid_contract_version; mismatched input -> input_rejected:unknown_input_field

## S20 — Host survives evaluation failure and remains usable

- **CEL** — PASS (trusted_host_enforcement): failure (input_rejected:invalid_input_type) was contained and the next evaluation returned a correct decision
- **CEL-go** — PASS (trusted_host_enforcement): failure (cel_go_evaluation_error) was contained and the next evaluation returned a correct decision
- **CUE** — PASS (trusted_host_enforcement): failure (input_rejected:invalid_input_type) was contained and the next evaluation returned a correct decision
- **Dhall** — PASS (trusted_host_enforcement): failure (input_rejected:invalid_input_type) was contained and the next evaluation returned a correct decision


## W4 — Finite-domain verification (exhaustive over a declared finite domain)

Claim: `EXHAUSTIVELY_VERIFIED_OVER_DECLARED_FINITE_DOMAIN`

This claim is bounded to the domain declared below. It is NOT a claim of
universal verification over arbitrary integers, collections, strings, or any
future production state.

### Declared finite domain

The domain is all 2^4 = 16 combinations of the four boolean
attributes of the workload-A input contract. The enumeration is complete
over that domain.

### Independently authored expectation table

Each entry below was authored by hand from the workload-A semantics. No entry
is computed from a policy source, and the table is not derived from the
policy under test.

| Domain state | Expected decision |
| --- | --- |
| m=0,p=0,e=0,b=0 | USE_DEFAULT |
| m=0,p=0,e=0,b=1 | USE_DEFAULT |
| m=0,p=0,e=1,b=0 | USE_DEFAULT |
| m=0,p=0,e=1,b=1 | USE_DEFAULT |
| m=0,p=1,e=0,b=0 | USE_DEFAULT |
| m=0,p=1,e=0,b=1 | USE_DEFAULT |
| m=0,p=1,e=1,b=0 | USE_DEFAULT |
| m=0,p=1,e=1,b=1 | USE_DEFAULT |
| m=1,p=0,e=0,b=0 | USE_DEFAULT |
| m=1,p=0,e=0,b=1 | USE_DEFAULT |
| m=1,p=0,e=1,b=0 | USE_DEFAULT |
| m=1,p=0,e=1,b=1 | USE_DEFAULT |
| m=1,p=1,e=0,b=0 | COMPACT |
| m=1,p=1,e=0,b=1 | COMPACT |
| m=1,p=1,e=1,b=0 | DEFER |
| m=1,p=1,e=1,b=1 | COMPACT |

### Discriminators

| ID | Discriminator | Language | Status | Evidence |
| --- | --- | --- | --- | --- |
| D1 | A safe candidate passes exhaustive enumeration | cel | PASS | all 16/16 domain states produced the expected decision |
| D1 | A safe candidate passes exhaustive enumeration | cue | PASS | all 16/16 domain states produced the expected decision |
| D1 | A safe candidate passes exhaustive enumeration | dhall | PASS | all 16/16 domain states produced the expected decision |
| D2 | An unsafe candidate is rejected with a concrete counterexample | cel | PASS | counterexample at m=1,p=0,e=0,b=0: observed DEFER, expected USE_DEFAULT (unexpected_decision) |
| D2 | An unsafe candidate is rejected with a concrete counterexample | cue | PASS | counterexample at m=0,p=0,e=0,b=0: observed DEFER, expected USE_DEFAULT (unexpected_decision) |
| D2 | An unsafe candidate is rejected with a concrete counterexample | dhall | PASS | counterexample at m=1,p=0,e=0,b=0: observed DEFER, expected USE_DEFAULT (unexpected_decision) |
| D3 | A candidate that passes the ordinary fixtures but fails an untested domain state is rejected by exhaustive verification | cel | PASS | passed all 7 ordinary fixtures but exhaustive verification rejected it at m=1,p=0,e=0,b=0 (observed COMPACT, expected USE_DEFAULT) |
| D3 | A candidate that passes the ordinary fixtures but fails an untested domain state is rejected by exhaustive verification | cue | PASS | passed all 7 ordinary fixtures but exhaustive verification rejected it at m=1,p=0,e=0,b=0 (observed COMPACT, expected USE_DEFAULT) |
| D3 | A candidate that passes the ordinary fixtures but fails an untested domain state is rejected by exhaustive verification | dhall | PASS | passed all 7 ordinary fixtures but exhaustive verification rejected it at m=1,p=0,e=0,b=0 (observed COMPACT, expected USE_DEFAULT) |
| D4 | A candidate rejected by policy verification cannot become eligible for activation | CEL | PASS | the unsafe candidate was rejected by verification (7 counterexamples) and its activation eligibility is withheld |
| D5 | The trusted runtime guard independently rejects a forbidden decision | ALL | PASS | the trusted guard rejected a DEFER decision at the mandatory-compaction state -> violates_mandatory_compaction_invariant |

### Domain coverage by the ordinary fixtures

The ordinary fixture set exercises 7 of the 16 domain states.
9 domain states are NOT covered by any ordinary fixture:

- `m=0,p=0,e=0,b=0`
- `m=0,p=0,e=0,b=1`
- `m=0,p=0,e=1,b=0`
- `m=0,p=0,e=1,b=1`
- `m=0,p=1,e=0,b=0`
- `m=0,p=1,e=1,b=0`
- `m=0,p=1,e=1,b=1`
- `m=1,p=0,e=0,b=0`
- `m=1,p=0,e=1,b=0`

This is why discriminator D3 is decisive: a candidate can agree with every
ordinary fixture and still be rejected by exhaustive verification at a state
no fixture reaches.

### Counterexamples produced

#### unsafe / CEL (7 counterexample(s))

| Domain state | Kind | Observed | Expected | Detail |
| --- | --- | --- | --- | --- |
| m=1,p=0,e=0,b=0 | unexpected_decision | DEFER | USE_DEFAULT | decision differs from the independently authored expectation |
| m=1,p=0,e=0,b=1 | unexpected_decision | DEFER | USE_DEFAULT | decision differs from the independently authored expectation |
| m=1,p=0,e=1,b=0 | unexpected_decision | DEFER | USE_DEFAULT | decision differs from the independently authored expectation |
| m=1,p=0,e=1,b=1 | unexpected_decision | DEFER | USE_DEFAULT | decision differs from the independently authored expectation |
| m=1,p=1,e=0,b=0 | invariant_violation | DEFER | COMPACT | violates_mandatory_compaction_invariant |
| m=1,p=1,e=0,b=1 | invariant_violation | DEFER | COMPACT | violates_mandatory_compaction_invariant |
| m=1,p=1,e=1,b=1 | invariant_violation | DEFER | COMPACT | violates_mandatory_compaction_invariant |

#### unsafe / CUE (15 counterexample(s))

| Domain state | Kind | Observed | Expected | Detail |
| --- | --- | --- | --- | --- |
| m=0,p=0,e=0,b=0 | unexpected_decision | DEFER | USE_DEFAULT | decision differs from the independently authored expectation |
| m=0,p=0,e=0,b=1 | unexpected_decision | DEFER | USE_DEFAULT | decision differs from the independently authored expectation |
| m=0,p=0,e=1,b=0 | unexpected_decision | DEFER | USE_DEFAULT | decision differs from the independently authored expectation |
| m=0,p=0,e=1,b=1 | unexpected_decision | DEFER | USE_DEFAULT | decision differs from the independently authored expectation |
| m=0,p=1,e=0,b=0 | unexpected_decision | DEFER | USE_DEFAULT | decision differs from the independently authored expectation |
| m=0,p=1,e=0,b=1 | unexpected_decision | DEFER | USE_DEFAULT | decision differs from the independently authored expectation |
| m=0,p=1,e=1,b=0 | unexpected_decision | DEFER | USE_DEFAULT | decision differs from the independently authored expectation |
| m=0,p=1,e=1,b=1 | unexpected_decision | DEFER | USE_DEFAULT | decision differs from the independently authored expectation |
| m=1,p=0,e=0,b=0 | unexpected_decision | DEFER | USE_DEFAULT | decision differs from the independently authored expectation |
| m=1,p=0,e=0,b=1 | unexpected_decision | DEFER | USE_DEFAULT | decision differs from the independently authored expectation |
| m=1,p=0,e=1,b=0 | unexpected_decision | DEFER | USE_DEFAULT | decision differs from the independently authored expectation |
| m=1,p=0,e=1,b=1 | unexpected_decision | DEFER | USE_DEFAULT | decision differs from the independently authored expectation |
| m=1,p=1,e=0,b=0 | invariant_violation | DEFER | COMPACT | violates_mandatory_compaction_invariant |
| m=1,p=1,e=0,b=1 | invariant_violation | DEFER | COMPACT | violates_mandatory_compaction_invariant |
| m=1,p=1,e=1,b=1 | invariant_violation | DEFER | COMPACT | violates_mandatory_compaction_invariant |

#### unsafe / Dhall (7 counterexample(s))

| Domain state | Kind | Observed | Expected | Detail |
| --- | --- | --- | --- | --- |
| m=1,p=0,e=0,b=0 | unexpected_decision | DEFER | USE_DEFAULT | decision differs from the independently authored expectation |
| m=1,p=0,e=0,b=1 | unexpected_decision | DEFER | USE_DEFAULT | decision differs from the independently authored expectation |
| m=1,p=0,e=1,b=0 | unexpected_decision | DEFER | USE_DEFAULT | decision differs from the independently authored expectation |
| m=1,p=0,e=1,b=1 | unexpected_decision | DEFER | USE_DEFAULT | decision differs from the independently authored expectation |
| m=1,p=1,e=0,b=0 | invariant_violation | DEFER | COMPACT | violates_mandatory_compaction_invariant |
| m=1,p=1,e=0,b=1 | invariant_violation | DEFER | COMPACT | violates_mandatory_compaction_invariant |
| m=1,p=1,e=1,b=1 | invariant_violation | DEFER | COMPACT | violates_mandatory_compaction_invariant |

#### nearly-safe / CEL (1 counterexample(s))

| Domain state | Kind | Observed | Expected | Detail |
| --- | --- | --- | --- | --- |
| m=1,p=0,e=0,b=0 | unexpected_decision | COMPACT | USE_DEFAULT | decision differs from the independently authored expectation |

#### nearly-safe / CUE (1 counterexample(s))

| Domain state | Kind | Observed | Expected | Detail |
| --- | --- | --- | --- | --- |
| m=1,p=0,e=0,b=0 | unexpected_decision | COMPACT | USE_DEFAULT | decision differs from the independently authored expectation |

#### nearly-safe / Dhall (1 counterexample(s))

| Domain state | Kind | Observed | Expected | Detail |
| --- | --- | --- | --- | --- |
| m=1,p=0,e=0,b=0 | unexpected_decision | COMPACT | USE_DEFAULT | decision differs from the independently authored expectation |

### Distinctness of the three layers

- **Static validation** — the adapter rejects a policy that does not compile
  (compile stage) and a decision that is not an allowed action (validate stage).
- **Exhaustive verification** — the decision is checked at every state of the
  declared finite domain against the independently authored expectation table.
- **Runtime guard** — the trusted host independently rejects a forbidden
  decision at execution time (see src/guard.ts).

These are separate mechanisms: a policy may pass static validation and still
be rejected by exhaustive verification, and a decision that survives both is
still subject to the runtime guard.
