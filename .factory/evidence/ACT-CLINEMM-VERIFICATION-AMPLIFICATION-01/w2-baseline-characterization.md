# VA-01 — W2 BASELINE CHARACTERIZATION AND DECISION INVENTORY

## W2 exit marker: **BASELINE_CHARACTERIZED**

## 8.1 BASELINE SOURCE AND ENVIRONMENT

| Fact | Value |
|---|---|
| BASELINE_SOURCE_HEAD | `eb2a18039133ebee95650628e169177327e03871` (branch `main`, clean tree at entry) |
| Production source under test | `apps/vscode/src/sdk/task-work-ledger/before-tool-admission.ts` |
| Production source SHA-256 | `f7d879d39593b2528df60c5919dd6b40cc7f9d3a03037c10b6032d103233200b` |
| Test runner | **vitest 4.x** (`apps/vscode/node_modules/.bin/vitest`, repo devDependency `vitest ^4.0.18`) |
| Node runtime | `v26.0.0` (`/opt/homebrew/bin/node`) — satisfies `engines.node >=22` |
| Package manager / task runner | **bun 1.4.4** (`~/.bun/bin/bun`); repo pins `bun 1.4.2` in `engines` |
| OS | darwin (macOS), zsh |
| Dependency state | `node_modules` present and installed at the checkout; no install performed by this ACT |
| Pre-existing failures in the focused suites | **NONE** — both focused suites are fully green at BASELINE_SOURCE_HEAD |
| Execution cold or warm | **WARM** for the measured repetitions (vitest transform cache at `apps/vscode/node_modules/.vite` is populated by the first run) — reported explicitly per VA-01 §8.2 |

### Exact commands

```bash
# FOCUSED SUITE A (the incumbent production-seam suite for the selected seam)
cd apps/vscode
./node_modules/.bin/vitest run --config vitest.config.ts \
  src/sdk/__tests__/task-work-ledger.work-plane-admission01.test.ts

# FOCUSED SUITE B (the incumbent unit suite for the selected decisions)
cd apps/vscode
./node_modules/.bin/vitest run --config vitest.config.ts \
  src/sdk/__tests__/post-attestation-completion-liveness01.pacl01.test.ts
```

Both files are matched by the canonical `vitest.config.ts` include pattern `src/sdk/**/*.test.ts`.

## 8.2 BASELINE FUNCTIONAL TESTS — EXECUTED

### Focused suite A — `task-work-ledger.work-plane-admission01.test.ts`

| Metric | Value |
|---|---|
| Passed | **3** |
| Failed | 0 |
| Skipped | 0 |
| Errors | 0 |
| Test files | 1 passed / 1 total |
| Vitest-reported duration | 3.58 s (transform 1.51 s, setup 2.15 s, import 206 ms, tests 1.11 s) |

Named cases:

1. `GREEN — two ownerless ordinary proposals reach admission, both are DENIED, and none is implemented`
2. `ABLATION — the SAME fixture and composition with the policy DISABLED preserves existing behavior`
3. `QUALIFIED — a mixed response denies its ordinary work at admission; the work must be proposed again`

### Focused suite B — `post-attestation-completion-liveness01.pacl01.test.ts`

| Metric | Value |
|---|---|
| Passed | **15** |
| Failed | 0 |
| Skipped | 0 |
| Errors | 0 |
| Test files | 1 passed / 1 total |
| Vitest-reported duration | 4.26 s (transform 2.04 s, setup 2.03 s, import 191 ms, tests 1.94 s) |

### Measured repetitions — focused suite A (warm), `/usr/bin/time -p` wall time

| Repetition | Wall time (s) | Result |
|---|---:|---|
| warm-up (first run) | 3.92 | 3 passed |
| 1 (measured) | 3.83 | 3 passed |
| 2 (measured) | 3.52 | 3 passed |
| 3 (measured) | 3.50 | 3 passed |

**Median of the three measured repetitions: 3.52 s** (individual: 3.83 / 3.52 / 3.50).
Focused suite B single execution wall time: **4.52 s**.

These are **warm** numbers: the first execution populated the Vite transform cache. They are
reported as warm and are NOT presented as equivalent to uncached execution.

## 8.3 BASELINE COVERAGE

| Metric | Status | Note |
|---|---|---|
| Statement coverage | **NOT_AVAILABLE** | The canonical vitest coverage gate (`test:vitest:coverage`) exists, but it is a whole-suite instrument; the VA-01 budget does not admit running it for a single focused file, and no per-file coverage report was collected. |
| Branch coverage | **NOT_AVAILABLE** | Same reason. |
| Function coverage | **NOT_AVAILABLE** | Same reason. |
| Condition coverage | **NOT_AVAILABLE** | No existing condition-coverage instrument is present in the repository. |
| Existing MC/DC evidence | **NOT_AVAILABLE** | No MC/DC instrument exists in the repository at BASELINE_SOURCE_HEAD. |
| Test inventory (what DOES exist) | **MEASURED** | Suite A: 3 tests; Suite B: 15 tests. |

**No coverage metric is inferred from branch coverage, and no MC/DC claim is made from
structural inspection.** VA-01 will produce *executed source-level independence
witnesses* (§W3), which are explicitly NOT `MEASURED_RUNTIME_MCDC`.

## 8.4 DECISION INVENTORY (frozen)

Atomic condition occurrences are enumerated by their **source location** in
`apps/vscode/src/sdk/task-work-ledger/before-tool-admission.ts` (line numbers at
BASELINE_SOURCE_HEAD).

### D1 — POLICY ENABLEMENT — `resolveWorkPlaneAdmissionPolicy()` (L134–L145)

| ID | Expression | Line | Domain | Externally observable outcome |
|---|---|---:|---|---|
| D1.C1 | `override !== undefined` | 142 | `true`/`false`/`undefined` | which branch supplies `enabled` |
| D1.C2 | `fromProfile !== undefined` | 144 | `true`/`false`/`undefined` | which branch supplies `enabled` |
| D1.C3 | `enabled` (final) | 145 | boolean | `policy_disabled` vs. enforcement |

### D2 — TOOL ADMISSION CLASSIFICATION — `classifyToolAdmissionAuthority()` (L99–L106)

| ID | Expression | Line | Domain | Externally observable outcome |
|---|---|---:|---|---|
| D2.C1 | `typeof toolName === "string"` | 100 | string / non-string | `name` = `""` or trimmed |
| D2.C2 | `name.length === 0` | 101 | length | `ordinary_work` |
| D2.C3 | `name === TASK_WORK_LEDGER_TOOL_NAME` | 102 | equality | `control_plane` |
| D2.C4 | `Object.hasOwn(INDEPENDENT_AUTHORITY_TOOLS, name)` | 103 | membership | `independent_authority` |
| D2.C5 | fallthrough | 105 | — | `ordinary_work` |

### D3 — EXEMPT AUTHORITY IDENTITY — `independentAuthorityForTool()` (L108–L111)

| ID | Expression | Line | Domain | Externally observable outcome |
|---|---|---:|---|---|
| D3.C1 | `typeof toolName === "string"` | 109 | string / non-string | `name` = `""` or trimmed |
| D3.C2 | `!Object.hasOwn(INDEPENDENT_AUTHORITY_TOOLS, name)` | 110 | membership | `undefined` vs. authority id |

### D4 — SESSION IDENTITY AND BINDING PRESENCE — `decideWorkPlaneAdmission()` (L459–L475)

| ID | Expression | Line | Domain | Externally observable outcome |
|---|---|---:|---|---|
| D4.C1 | `typeof input.sessionId === "string"` | 471 | string / non-string | `sessionId` = `""` |
| D4.C2 | `sessionId.length === 0` | 472 | length | `admit: true, reason: "no_session_identity"` |
| D4.C3 | `!binding` | 475 | binding present / absent | `admit: true, reason: "no_binding"` |

### D5 — COMMITTED OWNER PRESENCE — `decideWorkPlaneAdmission()` (L478–L487)

| ID | Expression | Line | Domain | Externally observable outcome |
|---|---|---:|---|---|
| D5.C1 | `owner !== null` | 487 | owner id | `admit: true, reason: "allocation_present"` |
| D5.C2 | `owner !== undefined` | 487 | owner id | `admit: true, reason: "allocation_present"` |
| D5.C3 | `catch` arm | 484–485 | read throws | `admit: true, reason: "ownership_unreadable"` |

### D6 — ELIGIBLE-WORK PROBE CLASSIFICATION — `probeTwlEligibleWork()` (L330–L450)

| ID | Expression | Line | Domain | Externally observable outcome |
|---|---|---:|---|---|
| D6.C1 | `snapshot.suspended === undefined` | 367 | `true`/`false`/`undefined` | `unknown` |
| D6.C2 | `snapshot.suspended` | 368 | boolean | `ledger_suspended` |
| D6.C3 | `!TWL_OPEN_ITEM_STATES.has(item.state) && !TWL_DISPOSED_ITEM_STATES.has(item.state)` | 419 | 8 wire states + unknown | `unknown` for an unrecognized state |
| D6.C4 | `item.itemId === TWL_ROOT_ITEM_ID` | 437 | root vs. non-root | root handled as container |
| D6.C5 | `item.childItemIds === undefined` | 438 | established / not | `unknown` |
| D6.C6 | `item.childItemIds.length > 0` | 439 | child count | root skipped (decomposed parent) |
| D6.C7 | `!TWL_OPEN_ITEM_STATES.has(item.state)` | 442 | wire state | item is not outstanding |
| D6.C8 | `(item.blockers ?? []).length > 0` | 446 | blocker count | item is ineligible |
| D6.C9 | `dependency !== item.itemId` | 449 | self-dependency | self-dependency is resolved |
| D6.C10 | `!disposed.has(dependency)` | 449 | dependency target state | dependency resolved vs. unresolved |
| D6.C11 | `unresolvedDependencies.length > 0` | 452 | count | item is ineligible |
| D6.C12 | `outstanding > 0` | 456 | outstanding count | `outstanding_but_none_eligible` vs. `all_obligations_settled` |
| D6.C13 | `catch` arm | 458 | snapshot throws | `unknown` |

### Denominator

- **TOTAL_SELECTED_CONDITIONS = 32** atomic condition occurrences across **6** selected decisions (D1–D6).
- **FEASIBLE_CONDITIONS** is determined in W3 (coupled / infeasible / unobservable conditions are
  classified there, and none may disappear from reporting).

### Existing incumbent coverage of the selected decisions (observed, not inferred)

| Decision | Incumbent suite that exercises it | Observed |
|---|---|---|
| D1 | Suite A case 2 (ABLATION — policy disabled) | policy-disabled path covered |
| D2 | Suite B L967/L970 + `terminal-completion-drain01.tcd01.c24-c-bridge.test.ts` L306/L490–L494 | control-plane, independent-authority and ordinary-work classes covered |
| D3 | Suite B (authority reason string) | partially covered |
| D4 | — | **no focused observation found** |
| D5 | Suite A cases 1 and 3 | allocation-present path covered by the mixed-response witness |
| D6 | Suite B L633–L664, L774–L937 | 4-way classification + malformed + unknown covered |

### Existing coverage facilities available (inventory for W3/W4)

- `apps/vscode` has a canonical vitest coverage gate (`test:vitest:coverage`) and a coverage
  ratchet script (`scripts/check-code-coverage-ratchet.py` with
  `.factory/quality/code-coverage-baseline.json`). No condition/MC/DC instrument exists.
- No mutation-testing dependency is present in `package.json` (no StrykerJS, no mutator).
- The canonical typecheck gate is `apps/vscode` `check-types`; the canonical lint gate is
  `apps/vscode` `lint` (biome). The canonical vitest gate is `test:vitest`.
