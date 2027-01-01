# OPD-02-C9 — PARTIAL REPORT (explicit non-final D2)

ACT: `ACT-CLINEMM-OPD-02-C9-RECEIPT-BINDING-INDEPENDENT-QUALIFICATION-AND-NATIVE-CURRENT-01`
Disposition: **D2 `OPD02_C9_QUALIFICATION_PARTIAL_EXACT_REOPEN_REQUIRED`** — the root is NOT attested.

This is a PARTIAL delivery record. It is not the final seal and claims no complete qualification.

## Bounded policy facts

| Field | Value |
| --- | --- |
| `PRODUCTION_DELTA` | `NONE` — every production TS/Elm/vendor byte is unchanged |
| `EXISTING_FORMAL_MODEL_DELTA` | `NONE` — the four frozen `.dfy` models are byte-exact |
| `TWL_DELTA` | `NONE` |
| `DEDICATED_TESTBED` | `NONE` |
| `INCIDENT_CAUSALITY` | `CAPTURE_INSUFFICIENT` (unchanged) |
| `ARTIFACT_QUALIFICATION` | `NOT_EXECUTED_OPERATOR_OWNED` |
| `LIVE_QUALIFICATION` | `PENDING_OPERATOR` |
| `OVERALL_OPD_DISPOSITION` | `NOT_PROMOTED` |
| `PUSH` | `NONE` |
| `NATIVE_ACCEPTED_ID` / `STRICT_CURRENT` | `NOT_OBSERVED` — never claimed |
| `A02_ADMISSION` / `NATIVE_SCOPED_PASS` | `NOT_OBSERVED` — never claimed |

## Delivered and executed (settled predicates)

1. **W0 custody** (attested): actual entry `HEAD 303942ab71e4a2b068f47bec923d0f927498f827`,
   `TREE 8176e0f253b762d5ebe797f8a48bfd15fb010619`, clean porcelain, no lock markers,
   protected stash and four foreign worktrees preserved, frozen participant closure hashed,
   fresh C9 DAG installed and read back.
2. **RB1–RB4 reproduced against intact C8** on a clean subject: the frozen C8 runner printed
   `observed_rows=49 observed_acquisitions=1` while claiming 261 comparisons and
   `c8_qualifying=true`; the RB2/3/4 defects were confirmed from the actual frozen source.
3. **Versioned C9 successor** (additive `opd02c9.*` only): complete 262-record observed raw
   pair, fixed roster from the frozen `ROSTER_C6`/`ADDITIVE_ROSTER_C6`, 26-entry invoked
   closure including C9 itself, one pure comparison dispatch, post-dispatch reverify of real
   bytes and of the retained trusted C2 invocation object.
4. **Executed C9 GREEN** on `919297bb`: `c9_compared_rows=261` (56+137+19+12+9+28),
   `c9_policy_rows=56 c9_policy_fields=137 passed=137`, `c9_strict observed=19 refused=0
   substituted=0`, `c9_post_dispatch_reverify_failures=0`, `c9_verdict=ADMITTED_GREEN`,
   `c9_branded=true`.
5. **23-arm control corpus** (`c9ctl_ALL_PASS=true`) incl. E9 `W4-16-rt-reconnaissance` detail
   collapse (`mismatches=1 slot=detail passed=136/137`), wrong diagnosis, wrong input identity,
   strict substitution/refusal, forged shallow / JSON-round-trip / spread receipts, control-path
   non-branding, refusal zero-consumption.
6. **Disjoint independent replay** (`c9replay_ALL_PASS=true`): two independent invocations,
   disjoint run ids and scratch, identical expected policy (`37cf1e8ff6f8`, 14729 B), identical
   expected transport (`9cd5d3cb654c`, 2149 B), identical observed raw (`ab80a92287e1`, 262
   records), identical 262 per-field outcomes, cardinalities `56,137,19,12,9,28`.
7. **Real byte-level drift arms** GREEN (driver drift, artifact replacement, artifact
   disappearance, closure drift, closure absence) on isolated outside-repo scratch.

## Blocked and NOT settled

**W1** — blocked. The drift clause's "restore exact bytes and fresh run" arm is unsatisfied
(`c9drift_FAILURES=2`). Cause is external, not a C9 defect: `dafny build --target:js` exits 3
with `Cannot find module 'bignumber.js'`, because the gitignored
`tools/formal-verification/node_modules` symlink targets
`/nix/store/4493vqhcxh9d7kar6cgdyrs1hhr2pi0i-source/node_modules`, which no longer exists
(0 of 33,039 store entries match `bignumber`; the manifest pins `bignumber.js 9.3.1`).

**W4** — blocked. The CTX execution-owner evidence root does not exist. The current owner is
`ACT-CLINEMM-CTX-01-C7-SOURCE-BOUND-SEGMENT-AND-NATIVE-CURRENT-CLOSURE-01`
(`ctx01c2.composed.campaign.ts:41`); `<root>/segments/seg-01..seg-05/<attempt>/manifest.json` is
absent, so the typed refusal is `SEGMENT_ABSENT:seg-01..seg-05` with
`AGGREGATE_MISSING:M01..M14`. No manifest was fabricated, no ownership was usurped, no
validator was loosened.

**W2, W3, W5, W6, W7** — not started / not settled: they inherit the same pinned-environment
prerequisite, and the integrated phases additionally require the missing CTX owner evidence.

## Exact reopen condition

Restore the pinned nix store path backing `tools/formal-verification/node_modules` so that
`bignumber.js 9.3.1` resolves inside
`nix develop --offline --no-write-lock-file path:./tools/formal-verification`, then re-run
`opd02c9.drift-controls.ts` and `opd02c9.trusted-invocation.ts`, and separately obtain the CTX
execution-owner segment evidence from its owning ACT.

## Evidence index

- `W0-custody-and-readiness.md` — custody, frozen closure, DAG readiness
- `W1-receipt-binding-and-complete-dispatch.md` — RB1–RB4 discriminators, C9 GREEN, 23 controls, replay
- `W1-drift-controls-and-environment-regression.md` — drift arms and the external regression
- `W4-ctx-owner-segment-absence.md` — CTX owner identity and typed missing prerequisite
- `SHA256SUMS` — authoritative repository-relative digests of the above (excludes itself)
