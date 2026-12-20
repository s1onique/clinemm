# W1 — seam / receipt / testbed readiness and admission (per side, at the comparison pins)

Readiness was asserted from observed evidence only; no sandbox setting was taken as authority.

## OpenCode (stable pin bd15a6c20e7fc1af357e209f5627f184e644c40c / tree 2ecf21f6)

| Requirement | Observation | Verdict |
| --- | --- | --- |
| exact comparison source in a disposable non-production root | preserved bare snapshot /private/tmp/chp-opencode-stable is the pin itself (shallow, tags/v2.6.6) — it is a bare object store, NOT a checked-out work tree; materializing a work tree would create a new checkout | NOT materialized (no checkout created by this ACT) |
| pre-existing local dependencies | `ls /private/tmp/chp-opencode-stable/node_modules` -> absent; package.json is a Bun workspace (`packageManager: bun@1.4.4`) with a `postinstall` hook (`bun run --cwd packages/core fix-node-pty`) | NO pre-existing dependency tree; installing is PROHIBITED by the ACT |
| checked-in focused test route | not exercised (a workspace test run requires the installed dependency tree) | NOT ADMISSIBLE |
| service/network/model routes | none used; forbidden by the ACT | n/a |

OpenCode executable admission: **NOT_EXECUTED** — exact reopen: "A disposable offline root with pre-existing
installed OpenCode v2.6.6 dependencies (no download/install/upstream hook), plus a reviewed minimal unit seam for
packages/core/src/config/plugin/policy.ts (ctx.provider.transform + providers.remove) and, for CHP03-A/B, for
packages/core/src/session/execution.ts and the session store". Source-level (static) observations at the pin remain
valid and are the comparative evidence class for this side.

## ClineMM (refreshed pin 2767b0f3797b2278df961dd3edd9eeefcbe8f62c / tree 1709f3cc)

| Requirement | Observation | Verdict |
| --- | --- | --- |
| exact comparison source | workspace HEAD 0e59d0c33 is POST-PIN; `git diff --stat 2767b0f3 HEAD` shows apps/vscode/src/sdk/dogfood-feature-profile.ts CHANGED (39 lines) and tools/formal-verification/status/* CHANGED. The whole diff is 68 files / 32834 insertions. A test run at HEAD therefore does NOT execute the pin's gate bytes | HEAD execution NOT attributable to the pin |
| pre-existing local dependencies | root node_modules and apps/vscode/node_modules exist at HEAD only; a detached pin work tree would need dependency materialization and possibly a compiled Elm kernel artifact | not established for the pin without a hidden rebuild |
| post-pin receipts | BRQ-04-C3-C2 (commit 208ccecfb/e057d234a) RESTORED dogfoodDefault: true for twl-baseline-relative-admission; at the pin it is false. VTK-CQ-06-C2-C1 (97541f971/a91be4b89) also postdates the pin | conservation FAILS on the registry default -> post-pin receipts CANNOT be transferred to this pin |
| exact-pin receipts | none found whose executed subject is the pin itself for the CHP03-A/B/C seams; CHP-04-A was source-only (no execution) | NO reusable exact-pin receipt |

ClineMM executable admission: **NOT_EXECUTED** for CHP03-A/B/C — exact reopen: "A disposable offline root holding
the pinned tree with identity-bound pre-existing dependencies and any required compiled Elm kernel artifact, or an
exact-pin qualification receipt whose subject/artifact/transitive-source conservation is demonstrated".

## Receipt-reuse decisions (explicit)

| Candidate receipt | Subject | Why not reused |
| --- | --- | --- |
| .factory/evidence/ACT-CLINEMM-CHP-04-A/* | pin 2767b0f3 (source refresh only) | no executed product behaviour; it is the source-epoch receipt, not an executable receipt |
| ACT-CLINEMM-VE-BRQ-04-C3 / -C3-C1 witnesses | pre-pin subjects | superseded by the pin; a rerun at the pin is not available |
| ACT-CLINEMM-VE-BRQ-04-C3-C2 witnesses | post-pin (208ccecfb) | registry default differs from the pin (dogfoodDefault true vs false) -> conservation fails |
| ACT-CLINEMM-VTK-CQ-06-C2-C1 | post-pin (97541f971) | subject postdates the pin; not a matching comparison source |
| harness-parity Factory tests (41) | this ACT's substrate | Factory-substrate tests, not product comparison evidence |

## Honest evidence class for this ACT's W2

STATIC_PRODUCTION_PATH at the exact pins (refreshed + semantically corrected by W0) for the three selected contracts;
NOT_EXECUTED for every W2 case cohort on both sides. No TEST_EXECUTED / REAL_PRODUCTION_SEAM / LIVE claim is made and
no feature is promoted.
