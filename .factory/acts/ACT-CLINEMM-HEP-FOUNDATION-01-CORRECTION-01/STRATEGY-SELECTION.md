# ACT-CLINEMM-HEP-FOUNDATION-01-CORRECTION-01 — W2 CEL execution-strategy selection

## 0. What is and is not reopened

**The LANGUAGE decision is not reopened.** CEL remains the selected policy
language, for the reasons the predecessor established and this correction
preserves: the Dhall capability escapes (S09/S10) still stand, CUE remains
retained for declarative manifests and constraint contracts, and nothing in
this correction bears on either.

What this correction re-opens is narrower and is a DIFFERENT question:

| Question | Predecessor answer | This correction |
|---|---|---|
| Which **language** expresses the policy? | CEL | **unchanged: CEL** |
| Which **evaluator implementation** executes CEL, and under what **execution boundary**? | `cel-js@0.8.2`, in-process | **re-decided below** |

The predecessor conflated the two. Its §3 selected "CEL / `cel-js` 0.8.2" as
one thing, and its P2/P5 open items then recorded that this implementation
"exposes no static type checker" and that "the in-process evaluator has no
enforceable evaluation bound" — i.e. the predecessor's own evidence showed
that its evaluator choice could not satisfy the mandatory safety properties it
had claimed. That contradiction is what W2 resolves.

## 1. Candidates evaluated (exactly the three permitted)

Per the authorisation, and reusing the existing fixtures and the corrected
witnesses, exactly three execution strategies were evaluated:

1. **Existing `cel-js@0.8.2` with external enforcement** — the predecessor's
   implementation, exercised through the corrected boundary contract
   (`src/boundary/legacy-cel.ts`).
2. **`@marcbachmann/cel-js@8.0.0`** as the targeted typed JavaScript
   alternative (`src/boundary/typed-cel.ts`).
3. **Existing `cel-go` helper** as the reference / fallback strategy
   (`tools/hep-qualification/celgo/`, probed by `src/boundary/run-strategy-probes.ts`).

No three production adapters were built: candidate 1 is a thin adapter over
the existing implementation, candidate 2 is the single new adapter, and
candidate 3 was probed through its existing ACT-local helper binary.

## 2. Measurement subjects

| Subject | Identity |
|---|---|
| Candidate 1 | `cel-js@0.8.2` (MIT), in-process, `parse()` + `evaluate()` only |
| Candidate 2 | `@marcbachmann/cel-js@8.0.0` (MIT), typed `Environment`, child-process evaluation |
| Candidate 3 | `cel-go@v0.26.1` (Apache-2.0), ACT-local helper binary `tools/hep-qualification/.bin/celeval` |
| Corrected witnesses | `tools/hep-qualification/src/boundary/witnesses.ts` (S04, S13, S14, S16, S18, S19, S20) |
| Equivalence probe | `tools/hep-qualification/src/boundary/run-equivalence.ts` (22 shared fixtures) |
| Candidate probes | `tools/hep-qualification/src/boundary/run-strategy-probes.ts` |

## 3. Corrected-witness results (the decisive comparison)

Both JavaScript candidates were executed against the IDENTICAL corrected
witness suite. The `cel-go` candidate was probed with the same discriminating
expressions through its existing helper.

| Witness | Property | Candidate 1 `cel-js@0.8.2` | Candidate 2 `@marcbachmann/cel-js@8.0.0` | Candidate 3 `cel-go` |
|---|---|---|---|---|
| S04 | Policy-level field checking (untaken branch) | **FAIL** | **PASS** (admission) | **FAIL** |
| S04 | Policy-level field checking (taken branch) | **FAIL** | **PASS** (admission) | **FAIL** |
| S13 | Compilation bound, enforced | **FAIL** (stack exhaustion) | **PASS** (structural limit) | **PASS** (recursion limit 250, compile phase) |
| S14 | Evaluation budget enforced on a running evaluation | **FAIL** (observed post-return only) | **PASS** (SIGKILL on a running child) | **PASS** (evaluator-internal cost limit) |
| S16 | Output bound, distinguished from budget/admission | PASS | **PASS** | not exercised |
| S18 | Genuine evaluator failure, state conserved | PASS | **PASS** | not exercised |
| S20 | Recovery after a genuine evaluator failure | PASS | **PASS** | not exercised |
| S19 | Contract identity reuse refused before evaluation | **FAIL** | **PASS** | not exercised |
| | **Total** | **3 passed / 4 not passed** | **7 passed / 0 not passed** | — |

Machine-readable: `VERIFICATION-WITNESSES.json` (both JavaScript candidates,
same run).


### Candidate 1 — `cel-js@0.8.2` — REJECTED

The RED baseline is not a formality; it is the proof that the predecessor's
witnesses were masked:

- **S04 FAIL**: `parse()` returns a chevrotain CST, not a typed AST. There is
  no type checker to consult, so a policy naming an undeclared field is
  ADMITTED. The host's input-key validation is not a substitute — it validates
  the INPUT, never the POLICY.
- **S13 FAIL**: the pathological 10,004-byte source (inside the 64 KiB source
  limit) escaped admission as `Maximum call stack size exceeded` after 46.6 ms.
  A stack exhaustion is an incidental crash, not an enforced termination bound.
- **S14 FAIL**: evaluation is in-process, so the budget can only be OBSERVED
  after the evaluation returns. The witness records `evaluationStarted=false`
  and `budgetEnforced=false`: it cannot prove evaluation began, and it cannot
  interrupt anything.
- **S19 FAIL**: there is no contract identity to bind a policy to.

This candidate cannot establish a mandatory property by external enforcement
either: the missing capability is a type checker, and no amount of host-side
enforcement creates one that is equivalent to the evaluator's own semantics.
**Rejected early, as the ACT directs.**

### Candidate 2 — `@marcbachmann/cel-js@8.0.0` — SELECTED

- **Closed input declarations**: `Environment.registerVariable(name, {schema})`
  with `unlistedVariablesAreDyn: false`. Unlisted identifiers are compile
  errors, not dynamic values. The declared schema is the host's
  `INPUT_CONTRACTS`, expressed as typed schemas in `src/boundary/schemas.json`.
- **Static rejection of undeclared field references**: native, in the
  evaluator's own type checker. Measured: both the untaken-branch and the
  taken-branch policy are refused at admission with `type_check_failed`, while
  the host accepted the input — so the refusal is the EVALUATOR's, not the
  host's input validation.
- **Output-type checking**: the type checker returns the inferred output type
  (`string`, `list<string>`, `map<string, string>`), and each is compared with
  the declared output type for its workload and additionally checked against
  the runtime value (§5).
- **Bounded compilation**: the parser enforces structural limits. The
  pathological 10,004-byte source is refused in 0.8 ms with an enforced
  structural limit; a valid policy compiles in 0.6 ms.
- **Terminable evaluation**: evaluation runs in a sanitised child process; the
  parent enforces the budget by SIGKILLing it, so the budget is enforced
  against a RUNNING evaluation. The child emits `eval-start` before the
  expression runs, which is the proof that evaluation began — something a
  post-return timer cannot provide.
- **No host extension functions**: the environment registers only the declared
  variable and the CEL built-ins. Measured, all REFUSED by the type checker:
  `globalThis`, `process.env`, `Math.PI`, `require('fs')`, `__dirname`,
  `Date.now()` (6/6).
- **No unauthorized capabilities**: the child runs with a sanitised
  environment (`isolatedEnv()`), the policy has no import mechanism, and it
  cannot reach the host's filesystem, network or process table.
- **Deterministic results**: the corrected-witness suite and the equivalence
  probe were executed repeatedly across this ACT and produced byte-identical

### Candidate 3 — `cel-go` helper — REJECTED as primary, RETAINED as reference

The helper is genuinely strong on two axes, and its strengths are recorded
here rather than discarded:

- **Bounded compilation**: refused the pathological source at the COMPILE
  phase — `expression recursion limit exceeded: 250`.
- **Terminable evaluation**: a genuine evaluator-internal budget —
  `operation cancelled: actual cost limit exceeded` — which is a stronger
  bound than a wall-clock kill, because it is charged by the evaluator.

But it fails the mandatory S04 property, and it fails it in the most
instructive way possible:

```
cel-go-undeclared-field-untaken-branch:
  {"ok":true,"value":"A","type":"dyn","cost":2}
cel-go-undeclared-field-taken-branch:
  {"ok":false,"error":"no such key: unknownField","phase":"eval"}
```

The untaken-branch policy **compiled and evaluated successfully**, returning
`"A"`. The helper infers the type of `h` from the JSON value as
`map<string, dyn>`, and field SELECTION on a map is not statically
constrained by the checker. So an undeclared field reference is admitted, and
its only discovery is a RUNTIME key error in whichever branch executes. This is
exactly the masking the correction set out to remove: the reference is
invisible until it is taken.

Additionally, cel-go's `matches` is RE2-based and therefore **linear**: the
catastrophic-backtracking vector that the S14 discriminator uses does not exist
in that implementation. That is a real robustness advantage of cel-go, and it
is also why cel-go cannot serve as the S14 witness subject — the blowup
mechanism the witness needs is absent, so the property would be untested
rather than proven.

Finally, cel-go costs a 13.6 MB native binary and a subprocess per evaluation,
and its checker/evaluator separation would require the same equivalence
argument the ACT requires (a checker accepting a policy does not prove the
evaluator implements the same semantics).

**Decision: cel-go is rejected as the primary strategy and retained as the
reference/fallback implementation**, for its evaluator-internal cost limit and
its compile-phase recursion bound. It is not a production dependency: the
helper exists only inside this ACT's ACT-local tooling.

## 4. Selection

**Selected execution strategy: `@marcbachmann/cel-js@8.0.0`, with typed
admission in the host process and evaluation in a sanitised child process.**

It is the smallest viable strategy: it is the only candidate that satisfies
every mandatory property, it is pure JavaScript with **zero runtime
dependencies** (`@marcbachmann/cel-js` 8.0.0 declares no dependencies), no
native binary, and no subprocess-per-evaluation beyond the single child
process that the terminable-evaluation property requires.

| Candidate | Decisive reason |
|---|---|
| `cel-js@0.8.2` (predecessor) | No type checker, no enforceable evaluation bound, no contract identity — 4 of 7 corrected witnesses FAIL |
| `cel-go` helper | Undeclared field references are not statically rejected (map-typed inference); RE2 removes the S14 blowup vector; 13.6 MB native binary |

## 5. Checker/evaluator equivalence over the admitted subset

The ACT requires this explicitly, because admission happens in the host
process while evaluation happens in the child process — two different
processes. Equivalence is established three ways, all measured
(`EQUIVALENCE-WITNESSES.json`, `tools/hep-qualification/src/boundary/run-equivalence.ts`):

1. **Contract identity**: the child reports the SHA-256 digest of the schema
   it actually loaded; the parent compares it against its own and refuses the
   evaluation on mismatch (`checker/evaluator contract mismatch`). Measured
   digests agree: `d161e9ed720c503ba2435aead7c2c70dc01549acdf53d7a26cf2dd3000a9ec59`.
2. **Semantic equivalence**: all **22** shared, language-neutral fixtures are
   admitted by the checker and then evaluated, and the decision must equal the
   INDEPENDENTLY AUTHORED expectation in `src/contract.ts` — a literal table
   never derived by re-running a policy. Result: **22/22 agree**.
3. **Output-type conformance**: for every fixture, the statically inferred
   output type equals the declared output type for its workload
   (`string` / `list<string>` / `map<string, string>`), and the RUNTIME value
   is independently checked against that declared type. Result: 22/22 on both
   counts.

The admitted subset is therefore closed: the checker admits exactly the
policies whose semantics the evaluator reproduces, over the fixtures that
define the contract.

## 6. Honest limitations of the selection

- The selected evaluator has **no evaluator-internal cost limit**. The
  execution budget is enforced by the HOST, by killing the child process.
  This is an enforceable bound (proven by S14: `budgetEnforced=true` against a
  running evaluation), but it is coarser than cel-go's cost accounting: it
  terminates rather than charging.
- **Memory containment is a W3 matter, not a W2 claim.** Terminating the child
  bounds the child's lifetime; it does not by itself bound the child's memory
  or provide OS capability isolation. W3 measures this honestly.
- The type checker constrains **field selection on declared message types**.
  A policy that reaches a value through an untyped container (e.g. a
  `map<string, dyn>`) is outside the closed-declaration guarantee; the
  boundary therefore declares no such container in its schemas.
- The predecessor's finite-domain verification and Dhall negative witnesses
  are unaffected by this selection and remain valid as recorded.

  verdicts and decisions on every run.
