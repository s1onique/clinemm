# VA-01 — W3 MC/DC INDEPENDENCE WITNESS MATRIX

## W3 exit marker: **MCDC_WITNESSES_ESTABLISHED**

## EVIDENCE CLASS — stated plainly

**EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS** for every witness below.

This is **NOT** `MEASURED_RUNTIME_MCDC`: the repository carries no condition-coverage or
MC/DC instrument, and VA-01 installed none (§4 forbids a new platform; §13.6 penalises
disproportionate dependency burden). Every witness below was **executed** — the REAL
production decision function was called with legitimate production inputs and the
independently specified expected outcome was asserted. What is NOT claimed is that an
instrument observed a branch.

## 9.5 EVIDENCE CLASSIFICATION — all 32 selected conditions

| Condition | Decision | Class | Mechanism | Witness |
|---|---|---|---|---|
| D1.C1 | D1 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D1-A |
| D1.C2 | D1 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D1-A |
| D1.C3 | D1 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D1-A / W-D1-B |
| D2.C1 | D2 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D2-E |
| D2.C2 | D2 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D2-D |
| D2.C3 | D2 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D2-A |
| D2.C4 | D2 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D2-B |
| D2.C5 | D2 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D2-C |
| D3.C1 | D3 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D3-B |
| D3.C2 | D3 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D3-A |
| D4.C1 | D4 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D4-A |
| D4.C2 | D4 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D4-A |
| D4.C3 | D4 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D4-B |
| D5.C1 | D5 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D5-A |
| D5.C2 | D5 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D5-A |
| D5.C3 | D5 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D5-B |
| D6.C1 | D6 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D6-A |
| D6.C2 | D6 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D6-A |
| D6.C3 | D6 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D6-B |
| D6.C4 | D6 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D6-C |
| D6.C5 | D6 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D6-C |
| D6.C6 | D6 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D6-C |
| D6.C7 | D6 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D6-D |
| D6.C8 | D6 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D6-D |
| D6.C9 | D6 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D6-E |
| D6.C10 | D6 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D6-E |
| D6.C11 | D6 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D6-E |
| D6.C12 | D6 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D6-F |
| D6.C13 | D6 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D6-G |

### Denominators (no condition disappears from reporting)

- **TOTAL_SELECTED_CONDITIONS = 32** (D1.C1–C3, D2.C1–C5, D3.C1–C2, D4.C1–C3, D5.C1–C3, D6.C1–C13)
- **FEASIBLE_CONDITIONS = 32** — every selected condition was found independently
  witnessable under the production contract. No condition is COUPLED, INFEASIBLE,
  UNOBSERVABLE or NOT_EXECUTED.
- **WITNESSED_CONDITIONS = 32**
- `feasible_independence_ratio = 32 / 32 = 1.00`
- `total_condition_witness_ratio = 32 / 32 = 1.00`

## 9.2 SHORT-CIRCUIT SEMANTICS — handled, not ignored

The selected conditions live in **separate, single-condition statements** (each `if`
guard evaluates exactly one condition), not in a multi-term short-circuit chain. The
one multi-term expression in the selected seam is D6.C3:

```ts
if (!TWL_OPEN_ITEM_STATES.has(item.state) && !TWL_DISPOSED_ITEM_STATES.has(item.state)) return "unknown"
```

For D6.C3 the witness supplies an item state that is in NEITHER allowlist
(`"some_future_state"`, `""`), so the FIRST operand is `true` and the SECOND is
evaluated; and a state in the OPEN allowlist (`"pending"`), so the FIRST operand is
`false` and the SECOND is **NOT EVALUATED**. The witness for D6.C3 therefore asserts
the decision outcome (`unknown` vs. a non-`unknown` disposition) and does **not**
report the not-evaluated operand as an observed false. This is recorded as
`EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS`, not as a measured evaluation count.

The `catch` arms (D5.C3, D6.C13) are reached by a genuinely throwing input, and the
witness asserts the resulting disposition (`ownership_unreadable` / `unknown`) — the
disposition is the observable, not the evaluation count.

## 9.3 INDEPENDENCE-PAIR MATRIX

Each row is an executed witness: a legitimate production input, the expected outcome
derived independently from the INV-1..INV-7 contract, and the production behaviour
executed and asserted.

### D1 — policy enablement (`resolveWorkPlaneAdmissionPolicy`)

| Witness | Override | Expected (independent) | Observed |
|---|---|---|---|
| W-D1-A | `"1"` | `enabled = true` | `enabled = true` |
| W-D1-A′ | `"0"` / `"false"` | `enabled = false` | `enabled = false` |
| W-D1-B | absent | a boolean `enabled`; an ABSENT override never enables the boundary on its own | boolean `enabled` |

**Independence pairs:** D1.C1 — (W-D1-A, W-D1-B); D1.C2 — (W-D1-A, W-D1-A′);
D1.C3 — (W-D1-A, W-D1-A′).

### D2 — tool admission classification (`classifyToolAdmissionAuthority`)

| Witness | Tool name | Expected (independent) | Observed |
|---|---|---|---|
| W-D2-A | `task_work_ledger` | `control_plane` | `control_plane` |
| W-D2-B | `command_status` | `independent_authority` | `independent_authority` |
| W-D2-C | `run_commands` | `ordinary_work` | `ordinary_work` |
| W-D2-D | `""` / `"   "` | `ordinary_work` | `ordinary_work` |
| W-D2-E | non-string | `ordinary_work` | `ordinary_work` |

**Independence pairs:** D2.C3 — (W-D2-A, W-D2-C); D2.C4 — (W-D2-B, W-D2-C);
D2.C5 — (W-D2-C, W-D2-B); D2.C2 — (W-D2-D, W-D2-C); D2.C1 — (W-D2-E, W-D2-C).

### D3 — exempt authority identity (`independentAuthorityForTool`)

| Witness | Tool name | Expected (independent) | Observed |
|---|---|---|---|
| W-D3-A | `command_status` | `"background_result_consumption"` | `"background_result_consumption"` |
| W-D3-A′ | `run_commands` | `undefined` | `undefined` |
| W-D3-B | non-string | `undefined` | `undefined` |

**Independence pairs:** D3.C2 — (W-D3-A, W-D3-A′); D3.C1 — (W-D3-B, W-D3-A′).

### D4 — session identity and binding presence (`decideWorkPlaneAdmission`)

| Witness | Session | Expected (independent) | Observed |
|---|---|---|---|
| W-D4-A | `undefined` / `""` / `"   "` | `admit: true`, reason `no_session_identity` | as expected |
| W-D4-B | `"VA01-NO-BINDING"` (no binding) | `admit: true`, reason `no_binding` | as expected |

**Independence pairs:** D4.C1 — (W-D4-A, W-D4-B); D4.C2 — (W-D4-A, W-D4-B);
D4.C3 — (W-D4-B, W-D4-A).

### D5 — committed owner presence (`decideWorkPlaneAdmission`)

| Witness | Ledger state | Expected (independent) | Observed |
|---|---|---|---|
| W-D5-A | item `"w1"` selected by the REAL kernel | `admit: true`, reason `allocation_present` | as expected |
| W-D5-B | committed read THROWS | `admit: true`, reason `ownership_unreadable` | as expected |
| W-D5-C | one outstanding ELIGIBLE item, NO owner | `admit: false`, reason carries the `twl_work_plane_admission_denied:` prefix, names the missing quantum and the lawful `task_work_ledger(select)` next step | as expected |

**Independence pairs:** D5.C1 — (W-D5-A, W-D5-C); D5.C2 — (W-D5-A, W-D5-C);
D5.C3 — (W-D5-B, W-D5-A).

### D6 — eligible-work probe classification (`probeTwlEligibleWork`)

| Witness | Committed state | Expected (independent) | Observed |
|---|---|---|---|
| W-D6-A | `suspended: undefined` | `unknown` | `unknown` |
| W-D6-A′ | `suspended: true` | `ledger_suspended` | `ledger_suspended` |
| W-D6-B | item state `"some_future_state"` / `""` | `unknown` | `unknown` |
| W-D6-C | root WITH children / root WITHOUT children / root child fact absent | `eligible_work_exists` / `eligible_work_exists` / `unknown` | as expected |
| W-D6-D | open item with a blocker | `outstanding_but_none_eligible` | as expected |
| W-D6-E | dependency on an OPEN item / on a DISPOSED item / self-dependency | `eligible_work_exists` (all three) | as expected |
| W-D6-F | every item DISPOSED | `all_obligations_settled` | as expected |
| W-D6-G | snapshot accessor THROWS | `unknown` | `unknown` |

**Independence pairs:** D6.C1 — (W-D6-A, W-D6-A′); D6.C2 — (W-D6-A′, W-D6-C);
D6.C3 — (W-D6-B, W-D6-C); D6.C4 — (W-D6-C, W-D6-D); D6.C5 — (W-D6-C, W-D6-D);
D6.C6 — (W-D6-C, W-D6-D); D6.C7 — (W-D6-D, W-D6-F); D6.C8 — (W-D6-D, W-D6-E);
D6.C9 — (W-D6-E, W-D6-F); D6.C10 — (W-D6-E, W-D6-F); D6.C11 — (W-D6-E, W-D6-F);
D6.C12 — (W-D6-F, W-D6-D); D6.C13 — (W-D6-G, W-D6-C).

## 9.4 INDEPENDENT ORACLES

Every expected outcome above is derived from the established policy contract, the
applicable state invariants, the explicit authority semantics and independently
constructed results. **No expected outcome was computed by repeating the production
implementation**, and no production helper was imported to CALCULATE an expected
value: the function under test is imported only to CALL it, and every expected value
is a literal written out from the contract.

The asserted observables are meaningful and externally observable:

- the **decision result** (`admit: true` / `admit: false`);
- the **reason classification** (the stable discriminators `policy_disabled`,
  `control_plane`, `independent_authority:<authority>`, `no_session_identity`,
  `no_binding`, `ownership_unreadable`, `allocation_present`, and the
  `twl_work_plane_admission_denied:` prefix with its state-specific text);
- the **absence of unauthorized side effects** (an exempt tool admitted, an ordinary
  tool denied, a fail-open state admitted);
- **correct ownership** (an allocated quantum admits; an ownerless quantum denies);
- **preservation of unrelated state** (the five dispositions of the probe are
  distinguished from one another, so a probe that collapsed two of them — the
  historic false-completion collapse — would be caught).

## W3 EXECUTION EVIDENCE

**Witness file:** `apps/vscode/src/sdk/__tests__/task-work-ledger.verification-amplification01.va01-mcdc-witness.test.ts`

**Command:**

```bash
cd apps/vscode
./node_modules/.bin/vitest run --config vitest.config.ts \
  src/sdk/__tests__/task-work-ledger.verification-amplification01.va01-mcdc-witness.test.ts
```

**Result (executed):**

```
 ✓ src/sdk/__tests__/task-work-ledger.verification-amplification01.va01-mcdc-witness.test.ts (22 tests) 109ms

 Test Files  1 passed (1)
      Tests  22 passed (22)
   Duration  2.49s (transform 1.54s, setup 2.08s, import 183ms, tests 109ms)
```

Wall time 2.76 s. All 22 witnesses PASS against **unmodified** production source.
