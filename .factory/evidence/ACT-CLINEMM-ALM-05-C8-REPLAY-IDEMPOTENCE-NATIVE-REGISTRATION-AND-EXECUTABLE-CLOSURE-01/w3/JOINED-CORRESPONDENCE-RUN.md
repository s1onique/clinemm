# ALM-05 C8 W3b — FINAL JOINED D/E/R/V/T CORRESPONDENCE RUN

ACT: ACT-CLINEMM-ALM-05-C8-REPLAY-IDEMPOTENCE-NATIVE-REGISTRATION-AND-EXECUTABLE-CLOSURE-01
Item: `c8-correspondence-run`
Evidence class: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT (scripted model, inert executor,
no OS process, no live provider call).

## Producer

`tools/formal-verification/status/alm05.correspondence.joined-run.ts` — fail-closed.
Exit 0 ONLY for an accepted, zero-reason joined verdict.

Inputs consumed (all ACTUAL artifacts, never pasted constants):

| Source | Artifact |
| --- | --- |
| D | `w5/oracle-rows-py.txt` (13 tab-separated rows) + `w5/oracle-rows-py.exit` (`0`) — the C8 verified-oracle run |
| E | the committed Elm authority `Domain.elm` + production `sdk/packages/shared/src/llms/tools.ts` |
| R/T | the witness observations JSONL emitted by the real receiving/conservation witnesses |

## R/T observation capture

`apps/vscode/src/sdk/__tests__/alm05.observations.emitter.ts` (inert by default: it
writes nothing unless `ALM05_OBSERVATIONS_OUT` is set; it only records facts a witness
has ALREADY computed — never the manifest's expected values).

Witnesses that emit (21 R keys):

| Key | Witness |
| --- | --- |
| Q01 | `alm05c6.q01-real-host-decision.test.ts` |
| Q02, Q03, Q03b, Q14, Q16 | `alm05c6.q02-q16-controls.test.ts` |
| Q04 | `alm05c6.q04-executed-untrusted-envelope.test.ts` |
| Q05 | `alm05c4.trust-recovery-witnesses.test.ts` (strict-decoder unknown-reason rejection) |
| Q05b | `alm05c6.q05-q13-authority-freshness.test.ts` (stale/current proposal readback) |
| Q05c | `alm05c6.q05-q13-authority-freshness.test.ts` (generation advance + captured guard) |
| Q06, Q06b, Q06c, Q12 | `alm05c8.q-remaining-receiving.test.ts` |
| Q07, Q10, Q11 | `alm05c7.q07-q11-recovery-controlplane.test.ts` |
| Q08 | `alm05c8.q08-replay-idempotence.test.ts` |
| Q09 | `alm05c7.q08-terminal-replay-receiving.test.ts` (two identical-text occurrences NOT merged) |
| Q13 | `alm05c6.q13-held-learn-off.test.ts` (zero cards, no pending identity) |
| Q15 | `alm05c5.q15-full-composition.test.ts` (both command tool routes, one joined row) |

T arm (Q17) — `tools/formal-verification/status/alm05.correspondence.conservation.ts`:
ACTUALLY runs the preserved ALM-03 roster (11 files, **83** tests) and the ALM-04
roster (4 files, **30** tests) and ACTUALLY SHA-256-hashes the frozen workload-ledger
corpus, then emits the single T observation. No number is invented; the counts come
from the real vitest output and `corpusUnchanged` from the real digest.

## Observed result (executed)

```
bunx vitest run src/sdk/__tests__/alm05          → 17 files / 68 tests passed
  ALM05_OBSERVATIONS_OUT=<jsonl>                 → 21 R observations (one per key)
bun tools/.../alm05.correspondence.conservation.ts → 1 T observation
    {"arm":"T","key":"Q17","facts":{"alm03Tests":"83","alm04Tests":"30",
     "corpusUnchanged":"true"}}
bun tools/.../alm05.correspondence.joined-run.ts \
    --oracle-stdout <w5 oracle rows> --oracle-exit <w5 exit> \
    --observations <merged R+T> --out <report>
→ EXIT 0
```

Joined verdict (verbatim from the producer):

```json
{
  "schema": "ALM05_JOINED_CORRESPONDENCE_RUN",
  "version": "1.0.0",
  "sourceDigest": "1febcad3d04fe5ec77e3f1fb4b83a69d0c2b665d7d078fb8fd7d9abe7f4922cc",
  "rowCounts": { "D": 13, "E": 1, "RT": 22 },
  "comparableCount": 36,
  "accepted": true,
  "reasons": []
}
```

- **comparableCount 36** = 13 D + 1 E + 21 R + 1 T — exactly the frozen manifest's
  required (arm,key) cells over the 22 preserved Q keys (no denominator shrink).
- **reasons `[]`** — zero applicable mismatches: not a summary count, the independent
  comparator (`alm05.correspondence.validator.ts`) accepted every required cell.
- The independent validator's own adverse controls remain GREEN:
  `bun test tools/formal-verification/status/alm05.correspondence.validator.test.ts`
  → 20 pass / 0 fail (78 expect() calls).

## Source digest (bound input roster)

```
tools/formal-verification/verification/alm05.typed-policy-refusal.dfy
  4a63b5c18a1a510790db92eb66f86da293f13e9756ff3e3b3e9050322b64eade
tools/formal-verification/verification/alm05.typed-policy-refusal.oracle.dfy
  fe8e8fd4c8ff61ec115a51959493fc3239bbddb77aea2857c236f578caceeba1
tools/formal-verification/verification/alm05.correspondence.manifest.ts
  93965bbcb08a014773d24149ec09e82b532ecdcf11b8da3b8745995f94b8fe31
tools/formal-verification/verification/alm05.correspondence.collectors.ts
  b889eb49e4b8d6d398c92ccbe19edc72ac2f368d3e7325a3386fd70eec962db5
tools/formal-verification/status/alm05.correspondence.validator.ts
  0f19d38c5fc3c29f7f5cf5a1a96c8ef9e215664652a1667424b7963d279cab67
apps/vscode/elm/learn-decision-authority/src/Domain.elm
  fe996ae58e5d0713c41fd1eda51c158ebd9a4bd42e40c63ae18098aed81920a7
sdk/packages/shared/src/llms/tools.ts
  9acb9962d02ccd2d64dd5fce8967f2c8769fc71816e681d7cd3b9dcd15593952
```

Digest of the roster binding: `1febcad3d04fe5ec77e3f1fb4b83a69d0c2b665d7d078fb8fd7d9abe7f4922cc`.

## Honest limitations

- No native CQ campaign, native receipt or native CURRENT is claimed here: the pinned
  dev shell is blocked by the read-only per-user Nix fetcher cache (recorded at
  `w5/NATIVE-TOOLCHAIN.md`, item `c8-native-toolchain`). That is the separate
  `c8-native-current` obligation.
- R/T facts are SYNTHETIC_INERT observations: scripted model and inert executor, no
  live provider call and no OS process. They are real production-seam observations,
  not live behaviour.
- The D arm consumes the C8 oracle stdout produced by the supported Python backend.
  The C7 C# failure (exit 3) is preserved as a failed-backend record, not a pass.
- No generated oracle build tree is committed in evidence (the oracle ran in a
  confined `/tmp` directory; the generated `*-py` output was removed from the tree).
