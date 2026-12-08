# FEM-03-PILOT-01 — Terminal Report (Execution Continuation)

**Disposition: `BLOCKED_PROVIDER_ENTITLEMENT`** (pair attempted once; zero incurred usage)

Frozen source identity: `06c45233a03877a8bda753f4778a15aed6f58651`
Frozen specification: `EXPERIMENT-SPEC.md` — unchanged.
Pre-execution amendments: `PRE-EXECUTION-AMENDMENTS.md` (six amendments recorded before execution).
Raw pair record: `PAIR-EXECUTION-RECORD.md`.

---

## 1. What was executed

Exactly one Arm A execution and one Arm B execution of the frozen capitalize smoke
scenario, through the incumbent headless CLI path, with identical pinned settings
(`minimax` / `MiniMax-M3`, `--thinking medium`, `-y`, `-t 180`), separate per-arm
`--config` data directories, and the existing `CLINE_CAPTURE_PROVIDER_REQUEST=full`
delivery capture. No new runner, framework, recorder, analyzer or policy mechanism was
written; the FAM analyzer was reused unchanged.

**Both arms halted on the first inference attempt at the provider entitlement
boundary:**

```
Token Plan usage limit reached: Upgrade your Token Plan or purchase Credits
for more usage. (2056)
```

Zero tokens delivered, zero estimated expenditure, no retries, no cancellations.

## 2. Comparative report

| Endpoint | Arm A (incumbent surface) | Arm B (INSTRUCTION_SURFACE_ABLATION) | Comparative result |
|---|---|---|---|
| Independent acceptance verdict | `REJECTED` (C1: no `utils.ts`) | `REJECTED` (C1: no `utils.ts`) | both failed; no correctness comparison |
| Physical model attempts | 1 | 1 | equal (1 each) |
| Input / output / cache-read / cache-write tokens | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 | equal (0) |
| Estimated inference expenditure | $0.000000 | $0.000000 | equal ($0) — no paid inference was consumed |
| Wall time | 16,703 ms (session); 16,635 ms (`durationMs`) | 16,526 ms (session); 16,472 ms (`durationMs`) | −177 ms / −1.06 % (halt latency only, **not** a work-flow difference) |
| Operator interventions | 0 | 0 | equal |
| Administrative tool activity | 0 tool_use blocks | 0 tool_use blocks | equal |
| Terminal execution status | exit 1; session `failed`; `finishReason: error` | exit 1; session `failed`; `finishReason: error` | identical halt |
| Actual treatment delivery | **DELIVERED** (resolved 10 rules / 82,472 B; delivered capture 69,259 B contains `Debug Harness`, no `FACTORY LEAN`) | **DELIVERED** (resolved 1 rule / 2,493 B; delivered capture 18,348 B contains `FACTORY LEAN` and `smallest safe, executable path`, no incumbent markers) | treatment established and mutually exclusive |

**Relative economic difference: undefined, not computed.** Both arms failed and both
incurred $0 usage, so there is no finite cost-per-success denominator and no
denominator is manufactured. The 25 % interpretation rule in spec §10 is not
applicable: it requires a measured pair with at least one verified outcome.

## 3. What the pair *did* qualify (execution-path and economic-accounting smoke)

1. The headless CLI path is usable for this experiment without any production change:
   `--config` gives authoritative per-arm data isolation, `-c` selects the workspace,
   and the incumbent rule resolver picks up each arm's instruction surface.
2. Treatment delivery is verifiable end-to-end: resolved surface **and** the surface
   the provider actually received both match the arm's intended condition, with the
   other arm's markers absent. Marker presence alone was not treated as sufficient.
3. Per-arm attribution of attempts, wall time, tokens and cost works; the FAM analyzer
   runs against both arm data directories and correctly reports no charged sessions.
4. The independent oracle discriminates on the delivered artifacts and runs outside
   both workspaces without provider credentials in the evaluated code's environment.

## 4. Exact operator action required to obtain the measurement

The only outstanding prerequisite is paid-inference entitlement for the pinned model:

- **Restore MiniMax quota** for the account behind the existing `minimax` credential
  (upgrade the MiniMax Token Plan, or purchase credits), **or** explicitly authorize a
  different provider/model pair for this experiment, since no model substitution is
  authorized today.

On the next authorized run, exactly one pair is required and no re-authoring is needed:
`PAIR-EXECUTION-RECORD.md` §1 reproduces the command verbatim. The arms are already
constructed and the treatment is already proven delivered; only the provider
entitlement was missing.

## 5. Constraints honoured

| Constraint | Status |
|---|---|
| No new production code | Honoured — no tracked production file modified |
| No new headless runner / framework / analyzer / recorder / policy | Honoured — incumbent CLI, incumbent capture, incumbent FAM analyzer |
| No VSIX build, extension install or automated GUI launch | Honoured — none performed |
| No protected stash modification | Honoured — no stash operation |
| No automatic second pair | Honoured — exactly one pair attempted |
| No speculative cleanup / additional review cycle | Honoured |
| Credentials never printed, exported or persisted into artifacts | Honoured — arm config directories live outside the repo and are not committed |
| Oracle containment, credentials excluded, finite timeout | Honoured — oracle runs outside both arms against delivered files only |
| Frozen specification preserved | Honoured — `EXPERIMENT-SPEC.md` unmodified; amendments recorded separately as pre-execution changes |

## 6. Scope statement

This result is **execution-path and economic-accounting smoke qualification only**. It
says nothing about production engineering quality, nothing about Factory's engineering
value, and nothing about relative economy of instruction surfaces. Arm A and Arm B were
both rejected by the oracle solely because the provider refused the request before the
agent could act.
