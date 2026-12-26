# W1 — genuine protected subject, actual reachability, FROZEN BRANCH

ACT: ACT-CLINEMM-AA-05-30-C2-SESSION-EVIDENCE-RESERVATION-REACHABILITY-AND-AUTHORITY-CLOSURE-01

W1_BRANCH = **RED_REPRODUCED**
FROZEN BEFORE ANY PRODUCTION CHANGE (see `W1-RED-RAW.log`, produced against the unmodified ENTRY tree).

## Genuine protected subject (positive control)

Fixture (disposable tmpdir only): root `<tmp>/c2-probe-XXXX`, repo `<root>/repo` (with `.git`), sessions dir `<root>/session-data/sessions`.

Session A is established through the REAL host producer seam
`attachTaskWorkLedgerForStartedSession({ sessionId:"c2-session-a", mode:"act",
objective, completionCondition, sessionsDir, workspaceRoots:[repo] })`
(which calls `openTWLEvidenceLocation` with `sessionsDir` and `workspaceRoots`, and
publishes the live grant through `liveEvidenceLocations`).

Observed (literal):

| Observation | Value |
| --- | --- |
| `bindingAName` (host binding established) | `true` |
| `getLiveTWLEvidenceLocation("c2-session-a")` present | `true` |
| `location.path` (fixture-relative) | `session-data/sessions/c2-session-a.evidence` |
| directory exists (`statSync().isDirectory()`) | `true` |
| `location.roots().length` (live incarnation re-validation) | `1` |
| store outside the audited repo | `true` |

The directory was created BY THE HOST (`openTWLEvidenceLocation` `mkdirSync(entryPath)`
after the audited-repository decision), not by the test and not by spelling.

## Inherited controls re-observed in the same process

| Case | Observed |
| --- | --- |
| P1a-style: sessions dir INSIDE the audited root (`openTWLEvidenceLocation` with `workspaceRoots:[root]`) | `{"kind":"refused","cause":"evidence_location_inside_audited_repository"}` |
| External store, own/disjoint root (`taskRoot = repo`) | `admitted=false, classification="outside"` |
| Store-shaped lookalike inside the repo under the encompassing root | `admitted=false, classification="inside"` (refused by the independent nested-repository `.git` boundary) |

## The reachable authority state

An ordinary distinct task B is established through the SAME real host seam with a
legitimate BROADER configured root that CONTAINS the host session-data directory:

```
attachTaskWorkLedgerForStartedSession({ sessionId:"c2-session-b", mode:"act",
  sessionsDir, workspaceRoots:[root] })
```

Observed (literal):

| Observation | Value |
| --- | --- |
| `bindingBName` — the host ACCEPTED the encompassing task scope | `true` |
| `getLiveTWLEvidenceLocation("c2-session-b")` present | `false` (the host refuses B's OWN grant: store would be inside an audited root) |
| the store of session A immediately after B's establishment | `storeStillExists=true`, `locationAAfterB=true` (unchanged, still host-managed) |

## RED — the owning boundary crossed

| Probe | Target | taskRoot | admitted | classification |
| --- | --- | --- | --- | --- |
| control | `…/c2-session-a.evidence/note.md` | `repo` (disjoint) | `false` | `outside` |
| **RED** | `…/c2-session-a.evidence/note.md` | `root` (encompassing, host-accepted) | **`true`** | **`inside`** |
| re-control | `…/c2-session-a.evidence/note.md` | `repo` (disjoint) | `false` | `outside` |

Causal discriminator: the SAME host-established store, the SAME process, the SAME
target — only the (host-accepted) authorised task root differs. The verdict flips.
The owner is `evaluateEditMutationScope`, called pre-approval at
`sdk-interaction-coordinator.ts:1040-1041` (`handleEditorOrApplyPatchApproval`, which
returns `refused:true` BEFORE any approval card) and again at dispatch
(`sdk-diff-edit-coordinator.ts:125`). The decision consults only canonical
containment + the nested-repository boundary; it has no host-store identity or
host-namespace input (source trace in W0).

This is NOT the C1 P2a lookalike: the subject is the authentic host-created,
host-pinned, session-bound evidence entry, established by the real producer, and it
is still live (`roots()` returns 1) at the moment of the admission decision.

## Why this is reachable

`workspaceRoots` is supplied by the caller of the identity boundary; in production it
is `[config.cwd]` (`vscode-session-host.ts` L732/740/953) while the editor task root
is `SdkController.getWorkspaceRoot()` (VS Code workspace folder) / the session `cwd`
(`sdk-diff-edit-coordinator.ts:125`, `sdk-interaction-coordinator.ts:1040`). Nothing
in either seam refuses a workspace folder that CONTAINS the host session-data
directory (default `~/.cline/data/sessions`). An operator opening, e.g., their home
directory or any ancestor of the session-data directory therefore reaches exactly the
observed state.

## Permitted action

W2 minimal repair at the proven owning incumbent boundary
(`evaluateEditMutationScope`, the single central scope boundary already used by every
editor mutation route), reusing the authoritative host session-data NAMESPACE
(`resolveSessionDataDir()`, the same resolver the host identity boundary uses to
place the store).
