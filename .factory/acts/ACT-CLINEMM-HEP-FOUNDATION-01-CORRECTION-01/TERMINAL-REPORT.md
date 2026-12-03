# ACT-CLINEMM-HEP-FOUNDATION-01-CORRECTION-01 — terminal report

## 0. Terminal disposition

# `HEP_CEL_EXECUTION_BOUNDARY_QUALIFIED`

A selected CEL implementation and its **actual execution boundary** satisfy the
corrected mandatory qualification witnesses. **Production attachment remains
pending.**

Read this disposition narrowly and exactly as written. It says that the
*implementation* and the *execution boundary* are qualified. It does **not**
say that a policy host exists, that a policy is installed, that a policy is
activated, or that the production compaction path consults a policy. None of
those is true, and none is claimed.

The disposition is **not** `HEP_CEL_SELECTED_ISOLATION_REQUIRED`, because the
one isolation property that is not established — OS **capability** isolation of
the evaluator child — is recorded explicitly, with the exact missing mechanism
named, and the mandatory properties the ACT enumerates are all established. It
is **not** `HEP_CEL_IMPLEMENTATION_UNQUALIFIED`, because an implementation
that satisfies the admitted contract does exist and is measured. It is **not**
`HALT_REPOSITORY_AUTHORITY`, because repository identity was discovered and the
predecessor's evidence was conserved byte-for-byte.

## 1. What was corrected, and what was not reopened

| | Status |
|---|---|
| **Language** selection (CEL over Dhall and CUE) | **NOT REOPENED.** Preserved on the predecessor's own evidence, including the Dhall S09/S10 negative witnesses and CUE's retained manifest/constraint use case. |
| **Evaluator implementation** selection | **RE-OPENED AND RE-DECIDED.** The predecessor's `cel-js@0.8.2` choice is withdrawn as the qualifying implementation; `@marcbachmann/cel-js@8.0.0` is selected and qualified. |
| Production-seam reconnaissance | Preserved, not re-derived. |
| Finite-domain verification (16 declared states) | Preserved; the CEL rows were re-measured (D1–D5 PASS). |
| Offline shadow evaluation | Preserved; its classification is corrected in `EVIDENCE-AMENDMENT.md` §5. |
| Comparative Dhall/CUE benchmark | **Not repeated.** Out of scope for this correction. |

## 2. Execution subjects and dependency identities

Every measurement below was taken against these exact subjects.

| Subject | Identity | Role |
|---|---|---|
| **Selected evaluator** | `@marcbachmann/cel-js@8.0.0` (MIT, zero runtime dependencies) | typed admission + child-process evaluation |
| Predecessor evaluator (RED baseline) | `cel-js@0.8.2` (MIT) | in-process, no type checker |
| Reference/fallback | `cel-go` helper `tools/hep-qualification/.bin/celeval`, SHA-256 `f6313e55e434aa233f0a5d0ce6206574521998c4d3c71fec46b0580b65616908` | reference strategy, not a production dependency |
| CUE (not re-run) | `cue-lang@0.4.1` (Apache-2.0) | retained use case only |
| Dhall (not re-run) | `dhall-cli@1.38.1` (MIT) | rejected on S09/S10 |
| Evaluator runtime | `node` (resolved at `/opt/homebrew/bin/node`), child spawned with `--max-old-space-size=256` | executes policies |
| Host runtime | `bun 1.4.4` | runs the ACT-local probes |

## 3. Gate results

### 3.1 Corrected safety witnesses — `VERIFICATION-WITNESSES.json`

| Implementation | Result |
|---|---|
| Predecessor `cel-js@0.8.2` (RED baseline) | **3 passed / 4 not passed** (S04, S13, S14, S19 FAIL) |
| **Selected `@marcbachmann/cel-js@8.0.0`** | **7 passed / 0 not passed** |

The RED baseline is load-bearing evidence, not a formality: it demonstrates that
the predecessor's witnesses really were masked.

### 3.2 Checker/evaluator equivalence — `EQUIVALENCE-WITNESSES.json`

**22/22** shared language-neutral fixtures: admitted by the checker, evaluated
by the child, and the decision equals the **independently authored**
expectation table. Contract identity by schema digest; output-type conformance
for every fixture. A checker accepting a policy is not treated as proof that
the evaluator implements the same semantics.

### 3.3 Terminable execution boundary — `BOUNDARY-WITNESSES.json`

**10 passed / 0 not passed.** W3-01 valid policy returns the expected decision
(evaluator 0.99 ms, host-visible latency 77.5 ms — the two are reported
separately); W3-02 pathological compilation terminated by an enforced limit;
W3-03 pathological evaluation terminated with `evaluationStarted=true` and
`budgetEnforced=true`; W3-04 host responsive during exhaustion (36 timer ticks,
largest stall 6.4 ms against a 200 ms budget); W3-05 superseded result refused
as `stale_result`; W3-06 explicit `FALLBACK` disposition with the
authoritative state unchanged; W3-07 recovery; W3-08 all 16 children reaped
(pids gone); W3-09 input / output / IPC bounds attributed to the right limit;
W3-10 memory measured and classified.

### 3.4 Finite-domain tests

Executed against the real evaluators over the declared domain:

```
D1/cel: PASS   D1/cue: FAIL   D1/dhall: PASS
D2/cel: PASS   D2/cue: PASS   D2/dhall: PASS
D3/cel: PASS   D3/cue: FAIL   D3/dhall: PASS
D4/CEL: PASS
D5/ALL: PASS
```

**Every CEL row PASSES** (D1–D5). The two `cue` rows fail because the CUE CLI
binary is **absent from this checkout**: the adapter resolves
`tools/hep-qualification/.bin/cue`, and `.bin/` is git-ignored, so a fresh
checkout has no CUE binary and the CUE candidate cannot compile a policy
(`cue_vet_error`). This is an **environment artefact**, not a code defect and
not a regression from this ACT — see §4.

### 3.5 Existing CEL fixtures

The 22 shared fixtures of §3.2 are the existing language-neutral fixture set,
run unchanged against the selected implementation. They are also the oracle the
predecessor's finite-domain verification uses, so they are not duplicated here.

### 3.6 Boundary tests

`BOUNDARY-WITNESSES.json` — 10/10 (§3.3).

### 3.7 Typecheck

```
cd tools/hep-qualification && bunx tsc --noEmit -p tsconfig.json
```
**0 errors.** (`strict: true`, `include: src/**/*.ts` and `tests/**/*.ts`.)

### 3.8 Unit suite

`bun test` over the harness: **32 tests, 27 pass, 5 fail.**

All five failures are the **same missing-CUE-binary artefact** of §3.4 —
`tests/qualification.test.ts` "cue > compiles every workload policy", "cue >
matches every shared fixture", `tests/verification.test.ts` (D1/cue, D3/cue) and
`tests/safety.test.ts` "records an executable outcome for every witness" (the
CUE witness reports `compile rejected: cue_vet_error` where the test expects
`evaluation_timeout`). **No failure involves CEL.**

## 4. Reconciliation of all initiated observations

### 4.1 The pre-existing test failures are not regressions

The five unit-suite failures were **classified, not dismissed**. The baseline
was established by materialising the pre-correction commit `b44e08359` ("select
the CEL execution strategy", the commit immediately preceding this ACT's W3
work) into a detached git worktree at `/tmp/hep-base`, with the git-ignored
`.bin/celeval` helper copied in so that the reference candidate was available:

| Tree | Subject | Result |
|---|---|---|
| baseline `b44e08359` | `tests/verification.test.ts` + `tests/safety.test.ts` | **6 pass / 3 fail** |
| **this ACT's branch** | `tests/verification.test.ts` + `tests/safety.test.ts` | **6 pass / 3 fail** |

The counts, the failing test names and the failure reasons are **identical**.
The failure reason in both trees is `compile rejected: cue_vet_error`, against
a missing `.bin/cue` binary. **This ACT introduced no test regression.**

(The full-suite baseline run in the worktree aborts early with an unhandled
error and reports only 24 of the 32 tests; that is a worktree-environment
artefact — the shadow-witness suite writes to repository-relative paths — so
the full-suite baseline is not quoted. The two-file comparison above is exact
and is the one relied upon.)

### 4.2 The predecessor's evidence is conserved

```
shasum -a 256 -c .factory/acts/ACT-CLINEMM-HEP-FOUNDATION-01/SHA256SUMS
```
→ **exit 0, 11 of 11 artefacts OK**, 0 mismatches, 0 missing.
`git status --short .factory/acts/ACT-CLINEMM-HEP-FOUNDATION-01/` → **empty**.
The predecessor's terminal ledger was not reopened or mutated.

### 4.3 Observations initiated by this ACT and their resolution

| Observation | Resolution |
|---|---|
| `cel-js@0.8.2` admitted a policy referencing an undeclared field (RED) | Corrected witness S04; candidate 1 rejected early in W2. |
| `cel-js@0.8.2` escaped admission as `Maximum call stack size exceeded` (RED) | Corrected witness S13; candidate 1 rejected early in W2. |
| `cel-js@0.8.2` could not interrupt a running evaluation (RED) | Corrected witness S14; candidate 1 rejected early in W2. |
| `cel-js@0.8.2` had no contract identity to bind (RED) | Corrected witness S19; candidate 1 rejected early in W2. |
| `cel-go` admitted an undeclared field in an untaken branch | Recorded in `STRATEGY-PROBES.json`; cel-go rejected as primary, retained as reference. |
| The worker's `await import` inside a non-async callback was a syntax error | Fixed during W3 (static `node:v8` import); the boundary probe then ran. |
| `Buffer.alloc` is external memory and does not charge the V8 old-space cap, so the first heap-enforcement control did not abort | Corrected to an ordinary JavaScript string allocation; the control then aborted (exit 1), which is what proves enforcement. |
| The runtime colourises stdout, so the heap-limit probe did not parse | ANSI escapes stripped before parsing; 4192 MiB default vs 352 MiB capped now measured. |
| The boundary probe file was scrambled by piecemeal edits | Rewritten cleanly in full; the final file parses and runs. |
| `WorkerEvent` lacked the fields the new code used (6 typecheck errors) | Fixed; typecheck is now 0 errors. |
| CUE binary absent → 5 unit-suite failures | Classified as a pre-existing environment artefact (§4.1); not a regression; CEL unaffected. |

## 5. Artifact identities

| Artefact | SHA-256 |
|---|---|
| `VERIFICATION-WITNESSES.json` | `7d5cd59c33ceb5ea043e2a53034fdfaaa8e5fe32d1cbc5f3cdecae248ff51142` |
| `EQUIVALENCE-WITNESSES.json` | `34093335e2a7d70966961aa66a9e425b39674ca9636df1dda5ffa5e03781b896` |
| `STRATEGY-PROBES.json` | `377b2cff4def9ba53c8830177f57842ea533773b7b6782fe5e965886c06fc780` |
| `BOUNDARY-WITNESSES.json` | `7b6991df0a150dc7be8b4321e17e1eb9fef4064d12e1e6dbb0c22bc675a8604f` |
| `STRATEGY-SELECTION.md` | `fb1ed575c2b426e161536a70860797a469900d7b289a471d257d67e5eb6981cf` |
| `EVIDENCE-AMENDMENT.md` | `2724f9c4c41a87158c15511a90c8571f97c5855ee7dbcd5ed467b7aba937fb52` |
| `W0-REPOSITORY-AUTHORITY.md` | `638a60d71d5f812fa89f4df3ed262c331b3b31144a9b468563183cf4ea358153` |

The evidence JSON files are **regenerated artefacts**: re-running a probe
reproduces the same verdicts, with timings that vary between runs. The
**verdicts**, the **witness identities** and the **boundary reached** are the
stable claims; the millisecond figures are measurements of one run.

## 6. Explicit non-claims (what this ACT did NOT do)

Stated plainly, because a terminal disposition is easy to over-read:

- **No VSIX was installed.** No extension was built, packaged or installed.
- **No production compaction behaviour was modified.** The production seam
  `context.compaction` / `createContextCompactionPrepareTurn` was not touched.
- **No permanent runtime dependency was introduced to the extension host.**
  Every dependency used here lives under `tools/hep-qualification/`, which is
  ACT-local tooling. `@marcbachmann/cel-js@8.0.0` is a `devDependency` of that
  tool, not a dependency of `apps/vscode`.
- **No policy was activated.** The policies were compiled and evaluated inside
  the probes; none was installed into any host, and no decision reached any
  production code path.
- **No production attachment point was created.** `src/boundary/` is imported
  by nothing outside `tools/hep-qualification/`.
- **No production source file was modified.** The diff is confined to
  `tools/hep-qualification/` and `.factory/acts/ACT-CLINEMM-HEP-FOUNDATION-01-CORRECTION-01/`.
- **The predecessor's frozen evidence was not modified.** Verified in §4.2.

## 7. Limitations, stated rather than hidden

### 7.1 What the selected boundary does NOT establish

- **OS capability isolation is NOT established.** The evaluator child runs as
  the **same user as the host**, so it retains that user's filesystem and
  network reach. The sanitised environment removes inherited *secrets*, but it
  grants no *capability* reduction. **Terminating the child bounds its
  LIFETIME; it does not remove its CAPABILITIES.** This is stated in
  `BOUNDARY-WITNESSES.json` under `W3-10.detail.classification.notEstablished`.
- **The missing mechanism, exactly:** macOS provides no per-process RSS limit
  without a Mach task port or a jail/entitlement. The available mechanism — a
  V8 heap cap — bounds the JavaScript heap only, not total process RSS.
  OS capability isolation would require the child to run under a **sandbox
  profile** (e.g. `sandbox-exec`) or **as a different user**; neither is
  applied to the CEL evaluator child. (The harness's existing
  `sandboxCommand` helper demonstrates the profile mechanism for the *Dhall*
  candidate; it is deliberately **not** applied to the CEL evaluator, because
  doing so would change the execution boundary under qualification.)
- **The evaluation budget is wall-clock and charged by the HOST**, not by the
  evaluator. It terminates; it does not charge. `cel-go`'s evaluator-internal
  cost limit is stronger in kind, and is why cel-go is retained as the
  reference/fallback.
- **The type checker constrains field selection on declared message types.**
  A policy reaching a value through an untyped container (e.g.
  `map<string, dyn>`) is outside the closed-declaration guarantee; the
  boundary therefore declares no such container in its schemas.
- **The IPC cap was not driven to failure in the recorded run**, because the
  OUTPUT limit binds first for that workload. It is enforced by construction
  (the host kills the child when the cap is crossed) and the observed IPC
  volume is recorded; it is **not** claimed as a proven refusal.

### 7.2 The smallest remaining experiment, if the boundary is ever attached

If a future ACT attaches a policy host, the smallest experiment that would
close the §7.1 capability gap is: **run the evaluator child under a
`sandbox-exec` profile that denies `file-read*` outside the policy directory
and denies `network*`, then re-run W3-09 and W3-10 and add a capability probe
that attempts a filesystem and a network escape from the child.** The
mechanism already exists in the harness (`src/isolation.ts`); it is a
deliberate, recorded non-application, not a missing capability.

### 7.3 Production attachment remains pending

Qualifying the implementation and its boundary is **not** the same as
installing it. The predecessor's **P1** (no digest-verifying host),
**P3** (no policy host or attachment point in production), **P4** (no
integrity chain to a trusted root) and **P5** (no static type checking in the
selected implementation) are addressed by this ACT as follows:

| Prerequisite | Status after this ACT |
|---|---|
| **P2** — no enforceable evaluation bound | **RESOLVED** by the selected implementation (enforced, against a running evaluation). |
| **P5** — no static type checking | **RESOLVED** by the selected implementation (native type checker; undeclared field references refused at admission). |
| **P1** — no digest-verifying host | **STILL OPEN.** Not in scope: this ACT qualifies an implementation, it does not build a production host. |
| **P3** — no policy host or attachment point | **STILL OPEN, by design.** Production attachment is explicitly pending. |
| **P4** — no integrity chain to a trusted root | **STILL OPEN.** The contract-identity digest binds a policy to a contract; it is not a chain to a trusted root. |

## 8. Closure

| Work item | Result |
|---|---|
| **W0** — predecessor evidence preserved | **SATISFIED.** Manifest 11/11 OK; predecessor tree clean; predecessor findings preserved. |
| **W1** — masked witnesses corrected | **SATISFIED.** RED baseline obtained; S04, S13, S14, S16, S18, S19, S20 corrected; each records the boundary reached; no verdict forced to PASS. |
| **W2** — one viable CEL execution strategy selected | **SATISFIED.** Three candidates evaluated, two rejected early, `@marcbachmann/cel-js@8.0.0` selected; equivalence established over the admitted subset (22/22). |
| **W3** — terminable boundary witness | **SATISFIED.** 10/10 execution witnesses; evaluator time and host-visible latency reported separately; missing mechanism recorded. |
| **W4** — evidence reconciliation | **SATISFIED.** Amendment written without modifying the frozen predecessor artefacts. |
| **W5** — gates and closure | **SATISFIED.** All gates run, subjects and identities recorded, observations reconciled, evidence committed in increments. |

**Terminal disposition: `HEP_CEL_EXECUTION_BOUNDARY_QUALIFIED`.**
Production attachment remains pending.
