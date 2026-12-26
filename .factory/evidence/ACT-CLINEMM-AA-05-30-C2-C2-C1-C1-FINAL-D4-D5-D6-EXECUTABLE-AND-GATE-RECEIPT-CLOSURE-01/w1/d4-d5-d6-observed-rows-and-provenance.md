# W1 — the NINE freshly observed D4/D5/D6 direct rows

New ACT-owned witness (smallest additive row emitter, no new framework):
`apps/vscode/src/sdk/aa0530c2c2c1c1.d4d5d6.direct-observed-rows.test.ts`

Run command (actual, exit 0):

```
PATH=/nix/store/rzlg53qzyy6965hlgk65y7ymk7wd1g1k-nodejs-24.19.0/bin:$PATH \
  apps/vscode/node_modules/.bin/vitest run --root apps/vscode \
  --config vitest.config.ts src/sdk/aa0530c2c2c1c1.d4d5d6.direct-observed-rows.test.ts
```

Result: **9 passed / 9** (one test per key). Raw emitted rows are in
`w1/fresh-d4-d5-d6-observed-rows.txt`.

## Model predicate each emitted boolean means

| key | frozen model predicate | measured fixture state | value |
| --- | --- | --- | --- |
| `D4_LAWFUL_REFERENCE` | `ReferenceEstablishesCurrentEvidence(r)` | existing valid same-workspace file reference, attestation ACCEPTED, item reached `attested` | **true** |
| `D4_STALE_REFERENCE` | same | the retained artifact was EVICTED (removed) after being valid → reference unresolved, refused | **false** |
| `D4_FOREIGN_REFERENCE` | same | artifact exists OUTSIDE every authorized root → foreign to the admissibility boundary, refused | **false** |
| `D4_MALFORMED_REFERENCE` | same | well-framed but unknown/never-observed `command-job:` reference → refused, never turned into valid prose | **false** |
| `D5_EXISTENCE_ONLY` | `Settled(s) = artifactPresent && executableReceipt` | artifact exists but carries only one required marker; the REAL durable receipt verdict is `unverified`, item state ≠ `verified` | **false** |
| `D5_ATTESTATION_ONLY` | same | machine-required (`host_verification`) child offered a RESOLVABLE semantic reference → attestation refused, item state ≠ `verified` | **false** |
| `D5_ELIGIBLE` | same | host's connected deterministic verification executed against the produced artifact → durable receipt verdict `verified`, item state `verified` | **true** |
| `D6_OBSERVATION_GRANT_IS_NOT_WRITER` | `HostMayWrite(p) = liveOwner && liveContext && supportedContainment && capabilityLive` | live observation grant + pinned location with NO independent publication grant → no writer capability minted, route refused, destination unchanged | **false** |
| `D6_UNSUPPORTED_CONTAINMENT_WITHHOLDS` | same | the REAL production park guard (`createVscodeRepositoryCustodyPublicationHost`, no containment option) declares `unsupported` → route refused `destination_containment_unsupported`, destination + audited workspace unchanged | **false** |

Each value is read back from ACTUAL ledger state / transition readback or the
actual host decision return — never from a constant, an oracle row, or a
reason-string proxy. `D5_ELIGIBLE` is explicitly a FIXTURE receipt, NOT a real
operator host verification of any production obligation.

## Decisive environment discriminator recorded honestly

The three D4 runtime-reference cases and `D5_ATTESTATION_ONLY` were FIRST bound
to `CommandJobManager` jobs (the `command-job:` reference kind). In this
environment the manager's job spawn fails: `start(...)` returns
`state = "spawn_failed"` and `observeTerminalJob(jobId)` is `undefined`.

Discriminator (executed): the UNCHANGED incumbent matrix
`apps/vscode/src/sdk/__tests__/task-work-ledger.runtime-evidence-references01.rer01.matrix.test.ts`
rows 1 and 10 fail IDENTICALLY at
`expect(manager.observeTerminalJob(started.jobId)?.ownerSessionId).toBe(...)`
with `undefined`. So `spawn_failed` is an **environment limitation**, not a
fixture binding error.

Those four keys were therefore rebound to the spawn-free **file-reference**
admissibility seam — the SAME production resolver
(`defaultVerificationDeps(...).resolveEvidenceRef`), the SAME model predicate
`ReferenceEstablishesCurrentEvidence`, and the SAME admissibility boundary
(containment in the authorized roots). The runtime-observation reference kind
itself remains observed only through the predecessor's own environment, and is
NOT claimed here.

Residual limitation: the `command-job:` (runtime observation) reference kind
could not be exercised in this sandbox because `CommandJobManager` cannot spawn.
The file-reference kind of the same predicate WAS exercised for all four D4
keys.
