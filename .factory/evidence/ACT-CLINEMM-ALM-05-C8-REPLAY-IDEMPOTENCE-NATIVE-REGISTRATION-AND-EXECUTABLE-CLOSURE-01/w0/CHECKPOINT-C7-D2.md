# C8 W0c — C7 D2 checkpoint custody (verified)

C7 evidence directory:
`.factory/evidence/ACT-CLINEMM-ALM-05-C7-REPLAY-CLOSURE-AND-NATIVE-QUALIFICATION-REGISTRATION-01/`

The operator followed the review: the C7 D2 checkpoint is present as an
evidence-only commit.

## Observed facts

| Fact | Observed |
| --- | --- |
| C7 evidence commit | be9cb2194 `evidence(alm05-c7): preserve D2 checkpoint and correct replay disposition` |
| SHA256SUMS members | 73 |
| TERMINAL-REPORT.md in manifest | yes (1) |
| Manifest self-included | no (0) |
| Tracked files in C7 evidence dir | 74 (73 members + SHA256SUMS) |
| `shasum -a 256 -c SHA256SUMS` | 73 members verified, 0 non-OK |
| Tracked `oracle-build` paths | 0 |
| D2 disposition | preserved in TERMINAL-REPORT.md ("reviewed D2 checkpoint"; "Replay disposition supersession" supersedes the historical W4 SCOPED_NOT_REPRODUCED) |

## Disposition

The C7 evidence checkpoint is committed, its 73-member manifest verifies
against actual bytes, the D2 disposition is preserved, and no generated
oracle-build tree is committed. No production edit performed here; no C7
evidence overwritten. The C8 replay repair is recorded separately under W1
(R1-REPLAY-IDEMPOTENCE.md).
