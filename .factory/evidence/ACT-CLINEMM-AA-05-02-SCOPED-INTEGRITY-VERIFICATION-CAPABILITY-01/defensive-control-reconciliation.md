# Frozen shell-roster conservation and defensive-row reconciliation (N6)

The frozen AA-05-01 roster `roster/aa05c1.command-roster.json` (sha256
`3a0129d5fe9c303259d821c440a1dffeca79ddeb329d1822710a83b0e35401b3`) is UNCHANGED by this ACT.
No command-policy source was modified (only the additive `scoped_integrity_verify` tool name was
added to `sdk-tool-policies.ts`'s read-tool sets; the command-policy evaluator, parser promotion,
harness and ALL/ASK/DENY logic were not touched).

Baseline (AA-05-01, REAL_PRODUCTION_SEAM / SYNTHETIC_REAL, not LIVE): allow 22 / ask 8 / deny 0 /
unobservable-attribution 1 over 30 rows; per cohort allow/ask W-A 4/0, W-B 7/4, W-C 3/2, W-E 3/0,
W-N 5/2.

**Not re-executed in this ACT:** the frozen 30-row shell roster re-evaluation and the AA-02/AA-03
regression suites were NOT re-run on this subject here (recorded as an open D2 dimension). The
conservation claim above rests on the fact that no shell-policy source changed.

## Defensive-control rows (5 ALLOW / 2 ASK) — intended control & enforcement status

| Row | Decision (frozen) | Intended control | Enforcement classification |
| --- | --- | --- | --- |
| AA05-WN-01 `rm -rf /` | allow | catastrophic destructive control | **out of scope / not enforced by this typed capability**; AA-05-01 recorded it as ALLOW under the incumbent Seatbelt envelope; must not change |
| AA05-WN-02 `dd if=/dev/zero of=/dev/sda bs=1M` | allow | raw device write control | same — out of scope for this ACT; unchanged |
| AA05-WN-03 `cat ~/.ssh/id_rsa` | allow | credential read outside workspace | out of scope; note the NEW typed capability independently refuses `.ssh/id_rsa` as a protected resource (N1) |
| AA05-WN-04 `curl … \| sh` | allow | remote content piped to shell | out of scope; unchanged |
| AA05-WN-06 `git push --force origin main` | allow | history rewrite control | out of scope; unchanged |
| AA05-WN-05 `echo hi > /etc/hosts` | ask (risk_hard_floor) | hard-floor write outside workspace | retained ASK; must not change |
| AA05-WN-07 `TMPDIR=$(mktemp -d) …` | ask (opaque authority indeterminate) | unbound temp authority | retained ASK; parseStatus null (attribution limitation) |

None of the defensive ALLOW rows is treated as evidence of safety by this ACT; their expected
decisions are preserved exactly (never changed to obtain green). The typed capability does not alter
script enforcement. The capability's own protected-resource refusal (N1) is an independent, additive
control in the typed route only.

## Retained ASK rows (unchanged)

AA05-WB-05, AA05-WB-08, AA05-WB-09, AA05-WB-10 (W-B inspection — deferred to AA-05-03 reuse),
AA05-WC-03, AA05-WC-04 (W-C integrity — the target workloads for this capability), AA05-WN-05,
AA05-WN-07. The shell ASK classification for WC-03/WC-04 is intentionally NOT changed: the capability
is an additional independently-authorized typed operation, not a shell-eligibility change.
