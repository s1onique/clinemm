# HCE-02 / W4 — Executable qualification

Deterministic fixtures. Real production `AgentRuntime` loop. ZERO paid provider
requests (scripted models only). Envelope witnesses: `resource-admission.test.ts`,
`agent-runtime.resource-admission.qualification.hce02.test.ts`,
`agent-runtime.resource-admission.red01.test.ts`, and
`provider-quota-classification.hce02.test.ts`.

## W4.1 — Admission invariants — PASS

| Witness | Result |
| --- | --- |
| Logical limit = 0 | 0 logical admissions, run `failed` |
| Logical limit = 1 | exactly 1 admitted, run `failed` |
| Logical limit = N (1/16/64/256) | exactly N admitted, run `failed`, model received no request beyond N |
| Concurrent competing admissions (10 in flight, limit 3) | exactly 3 ok, 3 charged, no oversubscription |
| Denied operation | no provider invocation (`model.requests` unchanged) |
| Failed admitted operation | remains charged (not refunded) |
| Limits disabled (DEFAULT OFF) | 26 admissions on a 25-tool-call model, status `completed` (incumbent conserved) |

Physical-attempt confinement is qualified at the agent-owned dispatch seam: the
`maxPhysicalAttempts` witness proves dispatch denial (see W4.3). It does NOT
claim containment over SDK-internal transport retries (opaque; disclosed in W0).

## W4.2 — Ownership and lifetime — PASS

| Scenario | Result |
| --- | --- |
| Same-task runtime recreation (shared `resourceBudget`) | second runtime admits 0 (budget conserved) |
| Same-task `restore()` (epoch reset) | no new admission |
| Same-item / continuation (repeated `run()`) | total admissions capped by one budget |
| New independent task (new envelope) | independent fresh allowance |
| Model switch / TWL yield | enforced by the same shared envelope object (same code path as recreation) |

Restart durability (across processes) is NOT claimed; see W5 disclosure. Within a
host process the task authority owns one envelope and passes it across runtime
recreation, which is the qualified lifetime.

## W4.3 — Retry and provider-error matrix — PASS

| Fixture | Result |
| --- | --- |
| Temporary throttle (retryable, attempts=3) | retried, 2 dispatches, `completed` |
| Physical budget exhausted (attempts=1) | 1 dispatch then `failed`; no further transport call |
| Provider quota exhausted (`insufficient_quota`, errorRetryable=true) | NOT retried (1 dispatch); subsequent continuation dispatches 0 |
| Unknown/transient (`503`) within budget | bounded retry preserved |
| Operator cancellation mid-stream (limit set) | status `aborted`, 1 dispatch — cancellation semantics preserved |

Classifier (`isProviderQuotaExhaustion`) unit matrix: 402 → true; structured codes
(`insufficient_quota`, `billing_hard_limit_reached`) → true; explicit exhaustion
phrasing → true; bare 429 / "rate limit" → false; generic "Provider returned
error" / 503 → false.

## W4.4 — Completion and recovery conservation — PASS

| Witness | Result |
| --- | --- |
| Resource exhaustion | status `failed` with `error`; NOT `completed`; admitted message retained |
| Explicit reauthorization (larger envelope) | inference resumes; old envelope's consumed count preserved (not reset) |
| Ordinary repeated continuation on exhausted budget | 0 further dispatches |
| HCE-01 completion-drain batch (w4/w5 green) | pass |
| CHRP-01 parked-result conservation (9 tests, incl. duplicate/stale/foreign) | pass |

No false completion, no automatic semantic acknowledgment, no obligation loss, no
duplicate completion commitment, no repeated paid inference on unchanged blocker.

## W4.5 — Necessity / ablation — PASS

- DEFAULT OFF (no limits): 25-tool-call model → 26 admissions, `completed`
  (incumbent behavior conserved).
- Enabled (limit 3): same model → 3 admissions, `failed`.
- `red01` witness captured the pre-repair RED (26>3 and 4≠1) and now passes
  GREEN against the repair. The bounded behavior is produced solely by the
  envelope; removing it restores the RED.

## W4.6 — Scaling / performance — PASS

Limits 1/16/64/256 exercised on the real loop; for each, accepted logical
requests == limit, denied == 1, provider invocations after exhaustion == 0, no
per-request bookkeeping collection (O(1) counters). Budget-exhaustion transition
is the single denial that ends the run.

## W4.7 — Canonical gates

| Gate | Result |
| --- | --- |
| HCE-02 focused witnesses | PASS (resource-admission 8, red01 2, qualification 17, quota-classification 5) |
| Existing runtime request/retry | agent-runtime.test.ts 152 + request-budget-authority 3 PASS |
| Existing abort/recovery | recovery-qualification 22 PASS; output-limit-recovery-accounting 4 PASS |
| error-classification suite | 45 PASS |
| HCE-01 + CHRP-01 conservation | PASS (23) |
| Typecheck (shared, llms, agents) | PASS |
| Git diff check | see W5 |

### Pre-existing baseline failures (by identity)
`agent-runtime.abort-cause-retention.red01.test.ts` — 4 failing tests (R1, R2, R3,
R5). This is a **pre-existing RED witness file for a different ACT**
(`ACT-CLINEMM-SDK-ABORT-CAUSE-RETENTION01`), present unchanged at ENTRY_HEAD
(verified `git show HEAD:<path>`), designed to fail before that ACT's repair. It
does not touch resource admission and is NOT a regression of HCE-02.
