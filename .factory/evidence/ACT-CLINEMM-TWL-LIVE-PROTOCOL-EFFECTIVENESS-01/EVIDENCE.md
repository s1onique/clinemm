# ACT-CLINEMM-TWL-LIVE-PROTOCOL-EFFECTIVENESS-01 — frozen live evidence

W0 record. The live session below was **read only**: no message, compaction,
metadata or marker file in it was written, rewritten or truncated by this ACT.

## Source identity

| Item | Value |
| --- | --- |
| DOGFOOD_SOURCE_HEAD | `053c11d7986f6f64a36018816a3a66248591a810` |
| LIVE_SESSION | `1796049719416_4jl1g` |
| ACT under which the session ran | `ACT-QWEN-IQ3S-KEYCLOAK-ROUND-C-01` |
| Evidence directory | `~/.vscodium-roz/cline-data/sessions/1796049719416_4jl1g/` |
| TWL kernel | `apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js` (compiled Elm, schema v3) |

## Artifact identity

Three identity points are recorded because the live session was **still being
written by its own host process** while this ACT read it (the message file grew
from 963,284 to 1,381,134 bytes across the capture window). Nothing here wrote
to it; the growth is the dogfood session's own activity.

**A. Capture-time read (W0 first observation)**

| Artifact | Bytes | SHA-256 |
| --- | --- | --- |
| `1796049719416_4jl1g.messages.json` | 963,284 | `3aeb1197ebb9202aa7a90b6dd9b5425093167d167c9c7c84c279db1bc45f97f3` |
| `1796049719416_4jl1g.compaction.json` | 101,689 | `53d4ee5584ee6c5a6e4344e0799df5bf786b478639e1df5cc5f17a931c5c9231` |
| `1796049719416_4jl1g.json` (session metadata) | 2,303 | `4f01a8dba8b17dab55578cd1b8d022cb477d5791d534ec292a8c27377eaa2882` |

**B. FROZEN SNAPSHOT — the evidence of record**

Copied read-only (no modification of the source) to
`<repo>/tmp/twl-evidence-ACT-CLINEMM-TWL-LIVE-PROTOCOL-EFFECTIVENESS-01/`.
`tmp/` is git-ignored, and the snapshot is **deliberately not committed**
(see SECURITY below).

| Artifact | Bytes | SHA-256 |
| --- | --- | --- |
| `1796049719416_4jl1g.messages.json` | 1,381,134 | `20baceaf7d5bb88a41d173ddd94b8562e1ea92a445690ae2c3cd4b86a400f252` |
| `1796049719416_4jl1g.compaction.json` | 95,868 | `e3836899cff928d6ad040645778682f0eeb5a10aa75580e69787fb029dd27298` |
| `1796049719416_4jl1g.json` (session metadata) | 2,303 | `4f01a8dba8b17dab55578cd1b8d022cb477d5791d534ec292a8c27377eaa2882` |

**C. Live session at handoff** — still growing; it is NOT the artifact of
record. Any later re-read will not reproduce (B).

## SECURITY — the frozen trace contains third-party credentials

The dogfood task audited another repository read-only, and that repository's
committed configuration values were read into the session. The frozen snapshot
therefore contains **live credential-shaped values belonging to a third party**,
e.g. a `KC_BOOTSTRAP_ADMIN_PASSWORD` value and a `REDSMS_API_KEY` value inside
`.helm` values files. Consequences and handling:

- the snapshot is kept **outside version control** (`tmp/`, git-ignored);
- this document reproduces **no** such value — only TWL tool-result fragments,
  references and counts;
- the finding is recorded as an operational obligation for the operator: the
  audited repository's checked-in secrets, and the local session store that now
  holds them, need rotation/remediation by their owners. It is not a TWL defect
  and is not repaired by this ACT.

No TWL snapshot / initialization marker sidecar was present in the session
directory at capture time, so the durable ledger sidecar (`*.twl.json` /
marker) is **not** part of this evidence set; the committed state observed by
the model is the one carried in the tool results themselves.

## ACT-reported observations (authoritative for this ACT)

22 actual TWL invocations; 11 unsuccessful; 4 stale-proposal refusals; 3
missing-argument failures; 4 attestation refusals; 7 committed mutations; 4
successful inspections; zero accepted attestations; 16 charged rounds; zero
explicit yields in the snapshot; 20 complete objective copies in the extracted
TWL trace; 202,280 decoded objective bytes in a 249,648-byte trace.

## Independent recount (supplementary, whole session file)

Measured with `bun` over the frozen `messages.json` (no privileged tooling):

| Quantity | Value |
| --- | --- |
| TWL tool calls / tool results | 60 / 60 |
| Committed dispositions | 20 |
| Non-success dispositions (refused / stale / commit_failed) | 31 |
| `stale_proposal` occurrences | 5 |
| `expectedRevision is required` occurrences | 1 |
| `attestation_evidence_unresolved` occurrences | 14 |
| Copies of `projection.activeObjective` in tool results | 51 |
| Decoded objective bytes in those copies | 513,264 |
| Longest single objective length | 10,064 chars |

The two count sets describe different windows of the same session (the ACT's
figures come from a 249,648-byte extracted TWL trace, the recount covers the
whole 963,284-byte message file). Both show the same four defects; neither is
contradicted by the other.


## Sanitization

Only tool-result fragments are reproduced below. The session's user/assistant
prose and the audited repository's file contents are **not** reproduced. No
credential, token, header or secret was observed in the TWL exchange surface;
`evidenceRefs` in the trace are descriptive prose about git output and source
line ranges, never secrets.

### Bounded extract — the competing revision identities (W1)

```
{"ok":false,"operation":"select","disposition":"stale_proposal",
 "reason":"proposal formed at revision 5, engineering revision is 2",
 "revision":6,"engineeringRevision":2}
{"ok":false,"operation":"checkpoint","disposition":"stale_proposal",
 "reason":"proposal formed at revision 6, engineering revision is 2",
 "revision":7,"engineeringRevision":2}
{"ok":false,"operation":"checkpoint","disposition":"stale_proposal",
 "reason":"proposal formed at revision 7, engineering revision is 2",
 "revision":8,"engineeringRevision":2}
{"ok":false,"operation":"checkpoint","disposition":"stale_proposal",
 "reason":"proposal formed at revision 8, engineering revision is 2",
 "revision":9,"engineeringRevision":2}
```

The model copied `revision` (the durable counter) because the schema described
`expectedRevision` as "the committed ledger revision … `inspect` returns the
current revision". Four consecutive refusals followed, and the refusal itself
re-published the durable counter, so the next attempt was stale again.

### Bounded extract — the missing argument (W1)

```
{"ok":false,"operation":"select","disposition":"refused",
 "reason":"expectedRevision is required for mutation proposals",
 "revision":1,"engineeringRevision":1}
```

### Bounded extract — the unresolvable evidence (W2)

Request actually sent by the model:

```
{"operation":"attest_completion","itemId":"root","expectedRevision":22,
 "evidenceRefs":["git rev-parse HEAD output 42de653b…",
                 ".gitlab-ci.yml L258-264 helm upgrade flags",
                 ".helm/roz/values.yaml L185-186, L243-248",
                 "startup.sh L4,L7",
                 "pg-index-diff-20260624T070800Z/index_delta_db1_to_db2.sql 6 CREATE INDEX statements"]}
```

Response:

```
{"ok":false,"operation":"attest_completion","disposition":"refused",
 "reason":"attestation_evidence_unresolved:root",
 "revision":24,"engineeringRevision":24,"projection":{...}}
```

Every reference is prose describing an observation, and the host resolver
accepted only absolute filesystem paths inside the authorized roots. The
refusal named neither the unusable references nor any accepted form, so the
model repeated the same shape of request.

### Bounded extract — the scheduling/accounting gap (W3)

The committed snapshot carried a mandatory `root` obligation with
`activeItemId = null` while ordinary execution continued and `quantum.roundsUsed`
stayed `0`; no `yield_to_parent` effect appears in the captured trace. The
runtime therefore executed outside the ledger's accounting.

### Bounded extract — projection amplification (W4)

Every TWL result carried `projection.activeObjective` verbatim. 51 copies of a
10,064-character objective (513,264 bytes) in the whole session; 20 copies /
202,280 bytes in the ACT's extracted trace.

## Measurement basis for the W4 before/after

Same captured workload, same objective text, one field:

| | before | after |
| --- | --- | --- |
| per model-facing copy | 10,064 chars (whole session max) | ≤ 320 chars |
| whole session (51 copies) | 513,264 bytes | ≤ 16,320 bytes (removed ≥ 496,944, ≈96.8%) |
| ACT trace window (20 copies) | 202,280 bytes | ≤ 6,400 bytes (removed ≥ 195,880) |

The complete objective is unchanged in the durable snapshot and in
`binding.projection()` (the operator path); only the routine model-facing copy
is bounded, and it now states `activeObjectiveChars` / `activeObjectiveTruncated`
so the bound is never mistaken for the real objective.
