# W1 — Candidate branches and the genuine RED

## Candidate 1 — ordinary command authority: **RED_REPRODUCED**

New witness: `apps/vscode/src/sdk/aa0530c2c1.command-route-reservation.composition.test.ts`
(cases A1–A4). It uses a fixture-local, host-created/pinned session evidence store
and an ordinary configured bounded project root that *encompasses* the host
namespace (`$HOME`-child permitted by the incumbent filter).

Pre-repair run (frozen RED):

- the bounded encompassing root is kept by the incumbent root filter
  (`resolveActiveWorkspaceRootsForSandbox`), `writableRoots = [root]`,
  `readonlyRoots = []`;
- the host session-evidence store is **covered by the granted write root** and by
  **no withheld root** — the capability selected by the actual owning route grants
  mutation authority over the host-managed session-evidence namespace.

Violated source contract: the host-managed session-evidence namespace is
host-only, yet the ordinary capability builder derived writable authority over it
from an ordinary configured workspace root. This is a **source-selected policy
RED**, not a claimed native write.

## Candidate 2 — namespace identity unavailable: **HALT_RED_NOT_REPRODUCED**

`isHostManagedSessionEvidenceTarget` (`evidence-location.ts:559`) returns `false`
only when `canonicalSessionsDirectory()` (→ `resolveRealPath`,
`host-verification.ts:212`) returns `null`. That requires an artificial path,
because `resolveSessionDataDir()` (`paths.ts:194`) is always absolute under
`$HOME/.cline` in every supported configuration. Callers still apply canonical
containment and the independent nested-repository boundary.

Therefore "identity not established" is **not** "unprotected" in any supported
state, and the conditional helper result alone is not a reproduced production
violation. Recorded branch: HALT_RED_NOT_REPRODUCED with that invariant and
external canonicalization premise. **No production change** for this candidate.

## Branch summary

| Candidate | Branch | Production change |
| --- | --- | --- |
| 1 — ordinary command authority reservation | `RED_REPRODUCED` | bounded repair in `sandbox-policy.ts` (W2) |
| 2 — canonical namespace identity unavailable | `HALT_RED_NOT_REPRODUCED` | NONE |

`GENUINE_RED_REQUIRED_BEFORE_ANY_FURTHER_PRODUCTION_REPAIR` respected: the repair in
W2 exists only because candidate 1 produced a genuine RED first.
