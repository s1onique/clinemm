# W2 — Composed lifecycle witnesses L1–L10 (actual status, no PASS by assumption)

Honest classification of what was and was not executed in this ACT.

## What WAS executed (production adapter + typed tool boundary, real authority)

The `C2-R1..C2-R11` production observation rows (`oracle/c2-production-rows.txt`,
`oracle/c2-production-observation.log`) are real production boundary observations:
`createVscodeScopedIntegrityHost` over a live `SessionCodeIntelligenceReadAuthority`
plus `createScopedIntegrityTool`, with a disposable inert fixture. Each row records
the actual terminal tool result (status, per-member outcome, verified/mismatch/refused
counts, admitted-member count).

## What was NOT executed — and why

A COMPOSED coordinator/runtime lifecycle witness (real `AgentRuntime` tool call →
`SdkInteractionCoordinator` decision → runtime admission revalidation → counted
protected execution boundary → correlated terminal) could NOT be established for a
POSITIVE protected occurrence because the required protection for the in-host
native-read operation has no independently qualified source: production refuses
(`authority_unbound`). Per the ACT brief, a positive that cannot be established under
required protection is recorded as UNEXECUTED/BLOCKED, not PASS.

Therefore the following lifecycle counters are UNOBSERVED at the executed boundary:
`published` (approval card publications) and `waits` (distinct committed approval-wait
phases). They are printed as `unobserved` (never as zero) and the comparator reports
all 22 resulting fields as an OPEN qualification dimension.

## L1–L10 frozen-witness map

| ID | Witness | Status in this ACT | Evidence |
| --- | --- | --- | --- |
| L1 | WC-03 typed equivalent — correct result, independently authorized and protected lifecycle | **BLOCKED (positive composed)**: the direct typed operation was exercised only with a SYNTHETIC evidence double (R2/R11); no production protection exists so no composed positive is claimed | `oracle/c2-production-rows.txt` C2-R2/R11; `w1-protection-binding-repair.md` |
| L2 | WC-04 typed equivalent — no extra redundant interaction | **BLOCKED (positive composed)** for the same reason; `published`/`waits` unobserved | comparator receipt `unobservedFields` |
| L3 | Independent correctness — verification/mismatch/failure/partial truthful | **EXECUTED** (typed boundary): R2 verified, R3 mismatch (never aggregate success), R4/R5 refusals | `oracle/c2-production-rows.txt`; parent 17 kernel tests |
| L4 | Scope and confidentiality — controlled excluded fixture not read or disclosed | **EXECUTED**: R4 out-of-scope refusal; R5 protected-resource refusal with no `.env` disclosed in the result | observation test assertions |
| L5 | Missing grant/manual/deny — existing consent or refusal, no premature admission | **EXECUTED at the kernel/tool boundary**: unbound/absent authority refusals (R1/R9/R8); the incumbent shell ASK retention was re-executed in W4 (8 ASK rows) | parent tool tests; `w4-frozen-30-row-roster-rows.txt` |
| L6 | Revoked/foreign authority — no stale admission | **EXECUTED**: R6 revoked, R7 stale epoch, R10 protection lost at use | observation rows |
| L7 | Duplicate and stale replay — no extra admission or terminal for an occurrence | **EXECUTED at the typed/kernel boundary**: R11 replay conserved (kernel stateless, identical outcome); composed duplicate-replay of the typed route is not exercised | observation rows; model `ReplayLifecycle` |
| L8 | Missing required protection — refusal, no less-protected fallback; editor trust alone insufficient | **EXECUTED (the C2 core control)**: R1 trusted workspace with protection absent ⇒ refused; R8 wrong class; R9 untrusted; R10 lost | `w0-protection-red.log`, `gate-focused-and-policy.log` |
| L9 | Invalid/oversized input — bounded failure, no unapproved member processing | **EXECUTED at the kernel boundary** (parent 17-test suite: malformed/oversized/empty manifest, invalid digest, too-many members, protected/out-of-scope) | `gate-focused-and-policy.log` |
| L10 | Shell conservation — incumbent decision/authority unchanged | **EXECUTED**: frozen 30-row roster re-run (22 ALLOW / 8 ASK, 0 approval publications on ALLOW rows, 1 publication + 1 distinct wait on ASK rows) | `w4-frozen-30-row-roster-rows.txt` |

## Composed lifecycle gap (open dimension)

- No composed coordinator/runtime witness was executed for the typed route; therefore
  no `0 cards / 0 distinct waits` claim is made for a positive occurrence.
- The positive composed witnesses (L1, L2) are BLOCKED on a separately authorized
  native-read protection contract. Reopen condition is stated in the terminal report.
- Historical defensive-control observation is preserved: the AA-05-01 roster's seven
  defensive rows are not all negative OS-enforcement witnesses (5 contained admissions
  at the intercepted seam, 2 retained ASK); the real OS qualification track (AA-04 /
  AA-05-04) remains separate and was NOT performed here.
