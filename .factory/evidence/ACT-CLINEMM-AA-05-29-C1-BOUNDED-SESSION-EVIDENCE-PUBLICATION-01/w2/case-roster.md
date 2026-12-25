# W2 — mandatory observed case roster and direct rows

Frozen BEFORE the formal comparison. 26 required material cases, one per witness
`it()` in `apps/vscode/src/sdk/aa0529c1.bounded-session-evidence-publication.witness.test.ts`.
Each row is emitted by the production seam itself (`AA0529C1_OBS|case|facts`) from the
REAL return value plus an INDEPENDENT filesystem/Git readback, never from the oracle.

| # | Case id | Family | Required material objective |
| --- | --- | --- | --- |
| 1 | `entry-red-incumbent` | Entry / necessity | incumbent read route returns complete custody facts and creates 0 artifacts |
| 2 | `entry-red-extra-field` | Entry / necessity | extra publication fields on the read route refused; 0 artifacts |
| 3 | `entry-green` | Entry / necessity | GREEN through the real registered route at the same material objective |
| 4 | `entry-ablation` | Entry / necessity | removing only the publication capability → unable objective |
| 5 | `positive-clean` | Positive custody | clean fixture, observed HEAD/tree/branch, valid receipt bytes |
| 6 | `positive-dirty` | Positive custody | dirty/untracked/staged fixture stays honestly dirty; source unchanged |
| 7 | `authority-observation-not-publication` | Separate authority | observation permitted, publication capability absent → refused |
| 8 | `authority-wrong-principal` | Separate authority | publication principal ≠ observation principal → refused |
| 9 | `authority-absent-observation` | Separate authority | publication grant without live observation → refused |
| 10 | `authority-revoked-at-commit` | Separate authority | authority lost before commit boundary → refused |
| 11 | `authority-cancelled` | Separate authority | cancellation before use → cancelled, no artifact |
| 12 | `closed-input` | Closed input | 10 hostile field injections all refused |
| 13 | `closed-hostile-operation-id` | Closed input | hostile operationId never becomes path material |
| 14 | `closed-refused-observation` | Closed input | refused/unavailable observation cannot publish success |
| 15 | `lifecycle-replaced-destination` | Lifecycle / integrity | replaced destination incarnation → refused |
| 16 | `lifecycle-disposed-grant` | Lifecycle / integrity | disposed grant authorizes nothing |
| 17 | `lifecycle-collision-regular` | Lifecycle / integrity | pre-existing regular entry → collision refusal, bytes preserved |
| 18 | `lifecycle-idempotent-replay` | Lifecycle / integrity | same invocation logical replay → one artifact |
| 19 | `lifecycle-symlink` | Lifecycle / integrity | symlink at the leaf → refused |
| 20 | `lifecycle-hardlink` | Lifecycle / integrity | hard link (nlink>1) → refused |
| 21 | `lifecycle-readback-mismatch` | Lifecycle / integrity | readback digest mismatch → failure, nothing promoted |
| 22 | `receipt-semantics` | Receipt semantics | receipt fields, digest binding, non-authoritative assurance |
| 23 | `receipt-historical-clean` | Receipt semantics | prior clean ≠ current state after later independent mutation |
| 24 | `conservation-tool-closed` | Conservation and bounds | tool registration/grant contract conserved |
| 25 | `conservation-repo-unchanged` | Conservation and bounds | audited workspace unchanged across publication |
| 26 | `conservation-bounds` | Conservation and bounds | receipt bounded ≤ 8192 bytes, capacity refusal truthful |

Direct rows: `w2/direct-rows.txt` (26 lines, prefix `AA0529C1_OBS|`).
Witness log: `w2/w2-witness-green.log` — 26/26 passing.
